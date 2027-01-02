<script lang="ts">
	import { tick } from 'svelte';
	import { menuDrop, menuNudge } from './menu-place.js';

	/**
	 * A small "?" next to a setting that opens a longer explanation, for what does not fit in the
	 * one line under it. Click or Enter opens it, Escape or a click elsewhere closes it; the text
	 * is announced as the button's description.
	 */
	let { text, label }: { text: string; label: string } = $props();
	let open = $state(false);
	let button = $state<HTMLElement>();
	let bubble = $state<HTMLElement>();
	/** Moves the bubble off its centred place so it stays inside the window. */
	let shift = $state(0);
	let up = $state(false);

	async function toggle() {
		open = !open;
		if (!open) return;
		shift = 0;
		up = false;
		await tick();
		if (!button || !bubble) return;
		const box = bubble.getBoundingClientRect();
		const window = document.documentElement;
		shift = menuNudge(box, window.clientWidth);
		up = menuDrop({
			anchor: button.getBoundingClientRect(),
			height: box.height,
			viewport: window.clientHeight,
		}).up;
	}
	const id = `help-${Math.random().toString(36).slice(2, 9)}`;
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') open = false;
	}}
	onpointerdown={(e) => {
		if (open && !(e.target as Element).closest(`[data-help="${id}"]`)) open = false;
	}}
/>

<span class="relative inline-flex align-middle" data-help={id}>
	<button
		bind:this={button}
		type="button"
		aria-label={label}
		aria-expanded={open}
		aria-describedby={open ? id : undefined}
		onclick={toggle}
		class="text-ink-soft hover:text-ink focus-visible:ring-ring grid size-6 place-items-center rounded-full border text-xs font-bold outline-none focus-visible:ring-2"
		>?</button
	>
	{#if open}
		<span
			bind:this={bubble}
			{id}
			role="tooltip"
			style:margin-left="{shift}px"
			class="bg-surface text-ink shadow-lit absolute left-1/2 z-40 w-72 max-w-[80vw] -translate-x-1/2 rounded-xl border p-3 text-sm leading-relaxed font-normal {up
				? 'bottom-full mb-2'
				: 'top-full mt-2'}">{text}</span
		>
	{/if}
</span>
