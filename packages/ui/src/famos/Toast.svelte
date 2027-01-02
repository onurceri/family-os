<script lang="ts">
	import { overDialog } from './toast-host.js';

	/**
	 * Bottom notice with an optional action ("Added to calendar · Undo"). The app owns the queue;
	 * this only renders the current message. Lies over sheets (and inside an open
	 * `Dialog`, which nothing outside can cover), stays above the phone tab bar, and on phones also
	 * above a floating add button (`--fab-clearance`) and the preview bar (`--preview-bar-height`),
	 * which set those root properties while shown. Desktop keeps `md:bottom-6`, and an open side
	 * panel keeps its side of the window: the notice never lies over Save and Cancel.
	 */
	let {
		message,
		actionLabel,
		onaction,
		onhold,
		onrelease,
	}: {
		message: string;
		actionLabel?: string;
		onaction?: () => void;
		/** The pointer or focus is on the notice: the app keeps it on screen. */
		onhold?: () => void;
		/** The pointer and focus have left it. */
		onrelease?: () => void;
	} = $props();
</script>

<!-- The outer element stays put for Svelte; the notice itself may move into an open dialog. -->
<div class="contents">
	<div
		use:overDialog
		role="status"
		onmouseenter={onhold}
		onmouseleave={onrelease}
		onfocusin={onhold}
		onfocusout={onrelease}
		class="bg-ink text-wall fixed start-0 end-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom)+max(var(--fab-clearance,0px),var(--preview-bar-height,0px)_-_12px))] z-[62] mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-full px-4 py-2.5 text-sm font-semibold shadow-lg md:bottom-6 [:root:has([data-side-panel])_&]:start-4 [:root:has([data-side-panel])_&]:end-[23.5rem] xl:[:root:has([data-side-panel])_&]:end-[27.25rem]"
	>
		<span>{message}</span>
		{#if actionLabel && onaction}
			<button type="button" class="text-wall font-bold underline" onclick={onaction}
				>{actionLabel}</button
			>
		{/if}
	</div>
</div>
