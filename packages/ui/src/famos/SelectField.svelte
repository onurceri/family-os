<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import type { HTMLSelectAttributes } from 'svelte/elements';
	import { cn } from '../utils.js';
	import { portal } from './portal.js';
	import { lockPageScroll } from './sheet-gesture.js';
	import { selectPlace } from './select-place.js';
	import { wide } from './wide.svelte.js';

	/**
	 * The one dropdown of the app. A native `<select>` holds the value, the label and the keyboard
	 * focus, so forms and screen readers work as they should; its list is drawn here, not by the
	 * browser: a popover under the field on wide windows, a sheet from the bottom on narrower ones.
	 * Put `<option>` and `<optgroup>` elements inside, as in a select. `class` sizes and places the
	 * field; the field's look is the same everywhere.
	 */
	let {
		value = $bindable(),
		children,
		class: className = '',
		title,
		onkeydown,
		...rest
	}: {
		children: Snippet;
		class?: string;
		/** The sheet's heading (already translated). The field's label when not given. */
		title?: string;
	} & HTMLSelectAttributes = $props();

	type Choice = { index: number; label: string; group: string; disabled: boolean };

	let select = $state<HTMLSelectElement>();
	let list = $state<HTMLElement>();
	let open = $state(false);
	let choices = $state<Choice[]>([]);
	let picked = $state(-1);
	let heading = $state('');
	let place = $state('');
	const popover = $derived(wide.current);
	const id = $props.id();

	const rows = () =>
		Array.from(list?.querySelectorAll<HTMLElement>('[role="option"]:not([disabled])') ?? []);

	function labelText(el: HTMLSelectElement): string {
		const label = el.labels?.[0];
		if (!label) return el.getAttribute('aria-label') ?? '';
		// A label may wrap its field: only its own words are the name.
		const words = label.cloneNode(true) as HTMLElement;
		for (const inner of words.querySelectorAll('select, [data-select-field]')) inner.remove();
		return words.textContent?.trim() || (el.getAttribute('aria-label') ?? '');
	}

	async function show() {
		const el = select;
		if (!el || el.disabled) return;
		choices = Array.from(el.options, (option, index) => ({
			index,
			label: option.label,
			group: option.parentElement instanceof HTMLOptGroupElement ? option.parentElement.label : '',
			disabled: option.disabled,
		}));
		picked = el.selectedIndex;
		heading = title ?? labelText(el);
		place = 'visibility:hidden';
		el.focus();
		open = true;
		await tick();
		if (popover) position();
		await tick();
		const current = list?.querySelector<HTMLElement>('[aria-selected="true"]:not([disabled])');
		(current ?? rows()[0])?.focus({ preventScroll: true });
		current?.scrollIntoView({ block: 'nearest' });
	}

	function position() {
		if (!select || !list) return;
		place = selectPlace({
			anchor: select.getBoundingClientRect(),
			width: list.scrollWidth,
			height: list.scrollHeight,
			viewport: {
				width: document.documentElement.clientWidth,
				height: document.documentElement.clientHeight,
			},
			rtl: getComputedStyle(select).direction === 'rtl',
		});
	}

	function close(restore = true) {
		if (!open) return;
		open = false;
		if (restore) select?.focus({ preventScroll: true });
	}

	async function choose(choice: Choice) {
		if (choice.disabled || !select) return;
		const changed = select.selectedIndex !== choice.index;
		select.selectedIndex = choice.index;
		close();
		if (!changed) return;
		select.dispatchEvent(new Event('input', { bubbles: true }));
		select.dispatchEvent(new Event('change', { bubbles: true }));
	}

	// The keys that would open the browser's own list open this one.
	function opening(e: KeyboardEvent & { currentTarget: EventTarget & HTMLSelectElement }) {
		onkeydown?.(e);
		if (e.defaultPrevented) return;
		if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
			if (e.metaKey || e.ctrlKey) return;
			e.preventDefault();
			void show();
		}
	}

	let typed = '';
	let typedAt = 0;
	function onlistkeydown(e: KeyboardEvent) {
		const all = rows();
		const at = all.indexOf(document.activeElement as HTMLElement);
		const move = (to: number) => {
			e.preventDefault();
			all[(to + all.length) % all.length]?.focus();
		};
		if (e.key === 'ArrowDown') move(at + 1);
		else if (e.key === 'ArrowUp') move(at < 0 ? -1 : at - 1);
		else if (e.key === 'Home') move(0);
		else if (e.key === 'End') move(-1);
		else if (e.key === 'Escape') {
			// The form or panel around the field stays open.
			e.preventDefault();
			e.stopPropagation();
			close();
		} else if (e.key === 'Tab') {
			e.preventDefault();
			close();
		} else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey) {
			typed = e.timeStamp - typedAt > 600 ? e.key : typed + e.key;
			typedAt = e.timeStamp;
			const wanted = typed.toLowerCase();
			const from = typed.length > 1 ? Math.max(at, 0) : at + 1;
			const match = [...all.slice(from), ...all.slice(0, from)].find((row) =>
				row.textContent?.trim().toLowerCase().startsWith(wanted),
			);
			match?.focus();
		}
	}

	$effect(() => {
		if (!open) return;
		if (!popover) return lockPageScroll();
		// A popover does not follow its field: it closes when what is under it moves.
		const moved = (e: Event) => {
			if (!list?.contains(e.target as Node)) close(false);
		};
		window.addEventListener('scroll', moved, true);
		window.addEventListener('resize', moved);
		return () => {
			window.removeEventListener('scroll', moved, true);
			window.removeEventListener('resize', moved);
		};
	});
</script>

<span class={cn('field relative block w-full min-w-0', className)} data-select-field>
	<select
		bind:this={select}
		bind:value
		class="bg-surface in-data-[surface=card]:bg-wall text-ink border-line focus-visible:border-info focus-visible:ring-info/25 aria-invalid:border-attention h-[var(--ctl)] w-full appearance-none truncate rounded-[var(--r-ctl)] border ps-3 pe-9 text-[0.9375rem] outline-none focus-visible:ring-3 disabled:opacity-50 aria-invalid:border-[1.5px]"
		onkeydown={opening}
		{...rest}
	>
		{@render children()}
	</select>
	<svg
		class="text-ink-soft pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg
	>
	<!-- Takes the pointer, so the browser's own list never opens under a mouse or a finger. -->
	{#if !rest.disabled}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<span
			class="hit absolute inset-0 cursor-pointer"
			aria-hidden="true"
			data-select-open
			onclick={(e) => {
				e.preventDefault();
				void show();
			}}
		></span>
	{/if}
</span>

{#if open}
	<div class="layer" use:portal>
		<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
		<div class="scrim" class:dim={!popover} onclick={() => close()}></div>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class={popover ? 'pop' : 'sheet'}
			style={popover ? place : undefined}
			bind:this={list}
			onkeydown={onlistkeydown}
		>
			{#if !popover && heading}<p class="ttl" id="{id}-t">{heading}</p>{/if}
			<div role="listbox" aria-label={heading || undefined} class="options">
				{#each choices as choice, i (choice.index)}
					{#if choice.group && choice.group !== choices[i - 1]?.group}
						<p class="group" role="presentation">{choice.group}</p>
					{/if}
					<button
						type="button"
						role="option"
						tabindex="-1"
						aria-selected={choice.index === picked}
						disabled={choice.disabled}
						onclick={() => choose(choice)}
					>
						<span class="lbl">{choice.label}</span>
						<svg
							class="tick"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2.5"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg
						>
					</button>
				{/each}
			</div>
		</div>
	</div>
{/if}

<style>
	.hit {
		border-radius: var(--r-ctl);
	}
	.field:has(.hit:hover) select {
		border-color: color-mix(in srgb, var(--ink-soft) 55%, var(--line));
	}
	.layer {
		display: contents;
	}
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 70;
	}
	.dim {
		background: var(--sheet-scrim);
		animation: fade 200ms ease-out;
	}
	.pop,
	.sheet {
		position: fixed;
		z-index: 71;
		overflow-y: auto;
		overscroll-behavior: contain;
		background: var(--surface);
		color: var(--ink);
		outline: none;
	}
	.pop {
		padding: 6px;
		border-radius: var(--r-card);
		box-shadow:
			var(--shadow-pop),
			inset 0 0 0 1px var(--line);
		animation: pop 120ms ease-out;
	}
	.sheet {
		inset-inline: 0;
		bottom: 0;
		max-height: 75vh;
		max-height: 75dvh;
		padding: 8px 8px calc(20px + env(safe-area-inset-bottom));
		border-radius: 18px 18px 0 0;
		box-shadow: var(--shadow-sheet);
		animation: rise 240ms ease-out;
	}
	@media (min-width: 640px) {
		.sheet {
			inset-inline: auto;
			inset-inline-start: 50%;
			width: 420px;
			translate: -50% 0;
		}
		:global([dir='rtl']) .sheet {
			translate: 50% 0;
		}
	}
	.options {
		display: grid;
		gap: 2px;
	}
	.ttl,
	.group {
		margin: 0;
		padding: 8px 12px 4px;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--ink-soft);
	}
	button {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
		min-height: 40px;
		padding: 6px 10px;
		border: 0;
		border-radius: 10px;
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: 0.9375rem;
		text-align: start;
		cursor: pointer;
	}
	.sheet button {
		min-height: 48px;
		padding: 8px 12px;
		border-radius: 12px;
		font-size: 1rem;
	}
	button:hover:not(:disabled),
	button:focus-visible {
		background: var(--idle);
		outline: none;
	}
	button[aria-selected='true'] {
		font-weight: 700;
	}
	button:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.lbl {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.tick {
		flex: none;
		width: 16px;
		height: 16px;
		visibility: hidden;
	}
	[aria-selected='true'] .tick {
		visibility: visible;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.97);
		}
	}
	@keyframes rise {
		from {
			transform: translateY(100%);
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pop,
		.sheet,
		.dim {
			animation: none;
		}
	}
</style>
