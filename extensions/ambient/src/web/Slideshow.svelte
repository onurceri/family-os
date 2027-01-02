<script lang="ts">
	import { fade } from 'svelte/transition';
	import { photoUrl } from './data.js';
	import { photoFit, type Size } from './photo-fit.js';

	/**
	 * The family's photos, one after the other with a crossfade, in its box: filling it, or
	 * whole when filling would cut much of it away (`photoFit`). It shows the next photo that loads,
	 * fetches the one after it in advance and skips photos that fail.
	 * `shown` is the photo on screen (null while there is none), so the caller can lay its text
	 * out for a photo or for none.
	 */
	let {
		ids,
		seconds,
		running,
		shown = $bindable(null),
	}: {
		ids: readonly string[];
		seconds: number;
		running: boolean;
		shown?: string | null;
	} = $props();

	/** The photo on screen with its own size, known once it has loaded. */
	let current = $state.raw<(Size & { url: string }) | null>(null);
	let box = $state<Size>({ width: 0, height: 0 });

	let position = 0;
	let failures = 0;

	const reducedMotion = () =>
		typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const fadeMs = $derived(reducedMotion() ? 0 : 1500);

	function load(url: string): Promise<Size | null> {
		return new Promise((resolve) => {
			const image = new Image();
			image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
			image.onerror = () => resolve(null);
			image.src = url;
		});
	}

	$effect(() => {
		const list = ids;
		if (!running || list.length === 0) {
			shown = null;
			current = null;
			return;
		}
		let cancelled = false;
		failures = 0;

		async function advance() {
			while (!cancelled && failures < list.length) {
				const url = photoUrl(list[position % list.length] as string);
				position++;
				const size = await load(url);
				if (size) {
					if (cancelled) return;
					shown = url;
					current = { ...size, url };
					failures = 0;
					// Preload the next one so the crossfade never waits for the network.
					void load(photoUrl(list[position % list.length] as string));
					return;
				}
				failures++;
			}
		}
		void advance();
		const slide = setInterval(() => void advance(), seconds * 1000);
		return () => {
			cancelled = true;
			clearInterval(slide);
		};
	});
</script>

<div
	class="absolute inset-0"
	bind:clientWidth={box.width}
	bind:clientHeight={box.height}
	data-testid="slideshow"
>
	{#each current ? [current] : [] as photo (photo.url)}
		<img
			src={photo.url}
			alt=""
			class="absolute inset-0 size-full {photoFit(photo, box) === 'cover'
				? 'object-cover'
				: 'object-contain'}"
			transition:fade={{ duration: fadeMs }}
		/>
	{/each}
</div>
