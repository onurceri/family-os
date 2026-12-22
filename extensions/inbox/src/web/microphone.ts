/** What the guard needs of a `MediaStream`. */
type Stoppable = { getTracks(): { stop(): void }[] };

/**
 * Asks for the microphone once at a time, and never keeps it for a box that is gone: the browser
 * may answer long after (the person reads the permission question first).
 */
export function createMicrophone<T extends Stoppable>(request: () => Promise<T>) {
	let asking = false;
	let closed = false;
	return {
		/** The stream; null while another ask is pending, or when closed before the answer. */
		async open(): Promise<T | null> {
			if (asking || closed) return null;
			asking = true;
			try {
				const stream = await request();
				if (!closed) return stream;
				for (const track of stream.getTracks()) track.stop();
				return null;
			} finally {
				asking = false;
			}
		},
		close(): void {
			closed = true;
		},
	};
}
