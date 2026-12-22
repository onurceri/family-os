import type { Clock, JobContext, JobLane, JobQueue, Logger } from '@famos/sdk';
import { ownerOf } from './features.ts';
import type { Registry } from './registry.ts';

export interface WorkerOptions {
	/** Poll interval when the queue is empty. */
	idleMs?: number;
	/** How often expired leases are returned to the queue. */
	recoverEveryMs?: number;
	/**
	 * How long a handler gets to stop after its timeout aborted it. A job's lease is its timeout
	 * plus this, and its retry is not scheduled before the first attempt has stopped or this has passed.
	 */
	abortGraceMs?: number;
	/**
	 * How long `stop` waits for the jobs in progress before handing them back to the queue. With
	 * the rest of the shutdown it has to fit in the 10 s Docker gives a container to stop.
	 */
	stopGraceMs?: number;
}

export interface Worker {
	start(): void;
	/**
	 * Stops polling, aborts the jobs in progress and waits a bounded time for them. A job cut
	 * short goes back to the queue without counting the attempt. Calling it again waits for the
	 * same stop.
	 */
	stop(): Promise<void>;
	/** Wakes the loop immediately (called after a commit that enqueued jobs). */
	wake(): void;
	/** Processes due jobs until none are left; for tests and the CLI. */
	drain(): Promise<number>;
}

const LANES: readonly JobLane[] = ['default', 'long'];

/** The time a handler gets to stop once its timeout aborted it. */
const ABORT_GRACE_MS = 30_000;
const STOP_GRACE_MS = 5_000;

/** The abort reason of a job interrupted because the worker stops. */
class WorkerStoppedError extends Error {
	constructor() {
		super('The server is shutting down');
		this.name = 'WorkerStoppedError';
	}
}

class JobTimeoutError extends Error {
	constructor(name: string, ms: number) {
		super(`Job ${name} timed out after ${ms} ms`);
		this.name = 'JobTimeoutError';
	}
}

/** Waits until `work` has settled (either way) or `ms` have passed; true when it settled. */
async function settledWithin(work: Promise<unknown>, ms: number): Promise<boolean> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([
			work.then(
				() => true,
				() => true,
			),
			new Promise<boolean>((resolve) => {
				timer = setTimeout(() => resolve(false), ms);
			}),
		]);
	} finally {
		clearTimeout(timer);
	}
}

export function createWorker(deps: {
	queue: JobQueue;
	registry: Registry;
	/** The context a job's handler gets: its extension's own, by the job's name. */
	ctxFor: (job: string, signal: AbortSignal) => JobContext;
	clock: Clock;
	logger: Logger;
	/** Jobs of turned-off extensions stay queued until it is turned on again. */
	isOn?: (extensionId: string) => boolean;
	/** Runs before each look for a job, so cached settings can follow what others wrote. */
	beforeStep?: () => Promise<void>;
	options?: WorkerOptions;
}): Worker {
	const { queue, registry, clock } = deps;
	const logger = deps.logger.child({ component: 'worker' });
	const idleMs = deps.options?.idleMs ?? 1000;
	const recoverEveryMs = deps.options?.recoverEveryMs ?? 30_000;
	const defs = [...registry.jobs.values()];
	const abortGraceMs = deps.options?.abortGraceMs ?? ABORT_GRACE_MS;
	const leaseOf = (name: string) => (registry.jobs.get(name)?.timeoutMs ?? 60_000) + abortGraceMs;
	const stopGraceMs = deps.options?.stopGraceMs ?? STOP_GRACE_MS;
	const namesOf = (lane: JobLane) => defs.filter((j) => j.lane === lane).map((j) => j.name);

	interface InFlight {
		readonly id: string;
		readonly controller: AbortController;
		readonly done: Promise<void>;
		/** When the job timed out: what to record if the stop cannot wait for its handler. */
		timedOut?: { message: string; retryAt: number };
		/** The stop gave up on it and settled the job in the queue itself. */
		abandoned: boolean;
	}
	const inFlight = new Set<InFlight>();

	let running = false;
	let stopping = false;
	let stopped: Promise<void> | undefined;
	let lastRecover = 0;

	async function recoverIfDue() {
		if (clock.now() - lastRecover < recoverEveryMs) return;
		lastRecover = clock.now();
		const recovered = await queue.recoverExpired();
		if (recovered > 0) logger.warn({ recovered }, 'recovered expired job leases');
	}

	/** Runs one job of a lane if available. Returns false when the lane had nothing due. */
	async function step(lane: JobLane): Promise<boolean> {
		await recoverIfDue();
		await deps.beforeStep?.();
		const isOn = deps.isOn ?? (() => true);
		const active = namesOf(lane).filter((name) => isOn(ownerOf(name)));
		if (active.length === 0) return false;
		const job = await queue.claim(active, leaseOf);
		if (!job) return false;
		// Claimed while the stop began: handed back before it starts.
		if (stopping) {
			await queue.release(job.id);
			return false;
		}

		const def = registry.jobs.get(job.name);
		const log = logger.child({ job: job.name, jobId: job.id, attempt: job.attempt });
		if (!def) {
			await queue.fail(job.id, `No handler for job "${job.name}"`, clock.now() + 60_000);
			return true;
		}
		let timeout: ReturnType<typeof setTimeout> | undefined;
		const controller = new AbortController();
		let attempt: Promise<void> | undefined;
		let finished!: () => void;
		const current: InFlight = {
			id: job.id,
			controller,
			done: new Promise<void>((resolve) => {
				finished = resolve;
			}),
			abandoned: false,
		};
		inFlight.add(current);
		try {
			const payload = def.payload.parse(job.payload);
			attempt = def.handle(deps.ctxFor(job.name, controller.signal), payload, {
				id: job.id,
				attempt: job.attempt,
				maxAttempts: job.maxAttempts,
				signal: controller.signal,
			});
			await Promise.race([
				attempt,
				new Promise<never>((_, reject) => {
					timeout = setTimeout(
						() => reject(new JobTimeoutError(job.name, def.timeoutMs)),
						def.timeoutMs,
					);
				}),
			]);
			if (current.abandoned) return true;
			await queue.complete(job.id);
			log.debug({}, 'job succeeded');
		} catch (error) {
			if (current.abandoned) return true;
			// A timeout that came first keeps its own reason, and counts.
			if (controller.signal.reason instanceof WorkerStoppedError) {
				await queue.release(job.id);
				log.info({}, 'job interrupted by shutdown; it runs again');
				return true;
			}
			const message = error instanceof Error ? error.message : String(error);
			const retryAt = () => clock.now() + def.backoff(job.attempt);
			if (error instanceof JobTimeoutError && attempt) {
				current.timedOut = { message, retryAt: retryAt() };
				controller.abort(error);
				// The retry waits for the first attempt to stop, so two never write side by side; a
				// handler that ignores the signal is given up on when its lease would run out.
				const settled = await settledWithin(attempt, abortGraceMs);
				if (current.abandoned) return true;
				if (!settled) log.warn({}, 'a timed out job did not stop; retrying anyway');
			}
			const state = await queue.fail(job.id, message, retryAt());
			log[state === 'dead' ? 'error' : 'warn']({ err: error, state }, 'job failed');
		} finally {
			clearTimeout(timeout);
			inFlight.delete(current);
			finished();
		}
		return true;
	}

	/**
	 * One loop per lane, one job at a time in each. The lanes share the single SQLite connection;
	 * Kysely's driver hands it out one holder at a time (a transaction keeps it until it ends), so
	 * their queries interleave but never their transactions.
	 */
	function createLoop(lane: JobLane) {
		let busy = false;
		let wokenWhileBusy = false;
		let current: Promise<unknown> = Promise.resolve();
		let timer: ReturnType<typeof setTimeout> | undefined;

		const schedule = (ms: number) => {
			clearTimeout(timer);
			if (running) timer = setTimeout(loop, ms);
		};

		function loop() {
			if (busy) {
				wokenWhileBusy = true;
				return;
			}
			busy = true;
			current = step(lane)
				.catch((error: unknown) => {
					logger.error({ err: error, lane }, 'worker loop error');
					return false;
				})
				.then((didWork) => {
					busy = false;
					const again = didWork || wokenWhileBusy;
					wokenWhileBusy = false;
					schedule(again ? 0 : idleMs);
				});
		}

		return {
			start: () => schedule(0),
			async stop() {
				clearTimeout(timer);
				await current;
			},
			wake() {
				if (busy) wokenWhileBusy = true;
				else schedule(0);
			},
		};
	}

	const loops = LANES.map(createLoop);

	async function halt() {
		running = false;
		stopping = true;
		for (const job of inFlight) job.controller.abort(new WorkerStoppedError());
		const settled = await settledWithin(
			Promise.all([...loops.map((l) => l.stop()), ...[...inFlight].map((job) => job.done)]),
			stopGraceMs,
		);
		if (settled) return;
		// Their handlers ignore the signal: the queue is settled for them, and nothing they do
		// from here on is recorded. The database closes under them, which fails their writes.
		for (const job of inFlight) {
			job.abandoned = true;
			logger.warn({ jobId: job.id }, 'a job did not stop in time for the shutdown');
			try {
				if (job.timedOut) await queue.fail(job.id, job.timedOut.message, job.timedOut.retryAt);
				else await queue.release(job.id);
			} catch (error) {
				// Its lease runs out later and recovers it.
				logger.error({ err: error, jobId: job.id }, 'handing back a job failed');
			}
		}
	}

	return {
		start() {
			if (running) return;
			running = true;
			stopping = false;
			stopped = undefined;
			logger.info({ jobs: defs.map((j) => j.name) }, 'worker started');
			for (const l of loops) l.start();
		},
		stop() {
			stopped ??= halt();
			return stopped;
		},
		wake() {
			if (!running) return;
			for (const l of loops) l.wake();
		},
		async drain() {
			// Lanes run side by side; a job in one may enqueue work for the other, so repeat until both are empty.
			let count = 0;
			for (;;) {
				const done = await Promise.all(
					LANES.map(async (lane) => {
						let n = 0;
						while (await step(lane)) n++;
						return n;
					}),
				);
				const total = done.reduce((a, b) => a + b, 0);
				if (total === 0) return count;
				count += total;
			}
		},
	};
}
