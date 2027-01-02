/**
 * On the very first visit the service worker does not control the page yet, so the reads it makes
 * are not kept for offline use. This names them to the worker (`KEEP_READS`), which reads the
 * allow-listed ones again and keeps them: the past ones and those still to come, until a reload
 * puts the worker in control.
 */
type Worker = { postMessage(message: { type: 'KEEP_READS'; urls: string[] }): void };
type Watch = (onUrls: (urls: string[]) => void) => void;

const watchResources: Watch = (onUrls) => {
	new PerformanceObserver((list) => onUrls(list.getEntries().map((e) => e.name))).observe({
		type: 'resource',
		buffered: true,
	});
};

let watching = false;

export function keepFirstReads(
	worker: Worker | null,
	controlled: () => boolean = () => navigator.serviceWorker.controller !== null,
	watch: Watch = watchResources,
): void {
	if (!worker || watching || controlled()) return;
	watching = true;
	watch((urls) => {
		if (controlled()) return;
		const reads = urls.filter((url) => url.includes('/api/v1/'));
		if (reads.length > 0) worker.postMessage({ type: 'KEEP_READS', urls: reads });
	});
}
