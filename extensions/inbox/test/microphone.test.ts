import { describe, expect, it, vi } from 'vitest';
import { createMicrophone } from '../src/web/microphone.js';

function pending() {
	const stop = vi.fn();
	const stream = { getTracks: () => [{ stop }] };
	let answer = () => {};
	const request = vi.fn(
		() =>
			new Promise<typeof stream>((resolve) => {
				answer = () => resolve(stream);
			}),
	);
	return { stop, stream, request, answer: () => answer() };
}

describe('microphone', () => {
	it('asks once while an answer is pending', async () => {
		const p = pending();
		const microphone = createMicrophone(p.request);
		const first = microphone.open();
		expect(await microphone.open()).toBeNull();
		p.answer();
		expect(await first).toBe(p.stream);
		expect(p.request).toHaveBeenCalledOnce();
		expect(p.stop).not.toHaveBeenCalled();
	});

	it('stops the tracks of an answer that comes after the box is gone', async () => {
		const p = pending();
		const microphone = createMicrophone(p.request);
		const first = microphone.open();
		microphone.close();
		p.answer();
		expect(await first).toBeNull();
		expect(p.stop).toHaveBeenCalledOnce();
	});
});
