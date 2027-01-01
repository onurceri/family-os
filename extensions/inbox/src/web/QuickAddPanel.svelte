<script lang="ts">
	import type { SlotProps } from '@famos/ui/slots';
	import { SidePanel } from '@famos/ui/famos';
	import { Plus } from '@lucide/svelte';
	import type { InboxItem } from '../contract/index.js';
	import CaptureBox from './CaptureBox.svelte';
	import CaptureGroup from './CaptureGroup.svelte';
	import { CaptureFeed } from './feed.svelte.js';
	import { useInbox } from './i18n.js';
	import NoAiNote from './NoAiNote.svelte';

	/**
	 * The "+" icon button of the sidebar head and the tablet rail (slot `nav.action`): opens the
	 * capture box in a side panel from any page. After **Send** the panel follows that
	 * capture: Reading…, its suggestions, Add selected. On the Quick add page itself the button
	 * only moves to the box that is already there.
	 */
	let { variant, count }: SlotProps['nav.action'] = $props();
	const { app, t } = useInbox();

	let open = $state(false);
	let ids = $state<string[]>([]);
	let dirty = $state(false);
	const feed = new CaptureFeed(app);
	$effect(() => (open ? feed.start() : undefined));

	const groups = $derived(ids.flatMap((id) => feed.capture(id) ?? []));
	const id = $derived(`quick-add-text-panel-${variant}`);

	function toggle() {
		if (location.pathname === '/add') {
			const box = document.getElementById('quick-add-text');
			box?.scrollIntoView({ block: 'center' });
			box?.focus();
			return;
		}
		open = true;
	}
	function close() {
		open = false;
		ids = [];
		dirty = false;
	}
	function sent(item: InboxItem) {
		feed.add(item);
		ids = [item.id, ...ids];
	}
</script>

<!-- On the frame: a bright button in the sidebar, an icon button in the rail, and the raised
     button in the middle of the phone's tab bar. -->
{#if variant === 'sidebar'}
	<div class="relative">
		<button
			type="button"
			onclick={toggle}
			title={`${t('button')} · n`}
			aria-keyshortcuts="n"
			data-testid="quick-add-button"
			class="bg-on-shell text-shell focus-visible:ring-ring flex h-11 w-full items-center gap-2.5 rounded-xl px-3 font-semibold outline-none focus-visible:ring-2"
		>
			<Plus class="size-5" aria-hidden="true" />{t('button')}
		</button>
		{#if count}
			<a
				href="/add"
				class="bg-attention text-on-color focus-visible:ring-ring absolute top-1/2 right-2.5 grid h-6 min-w-6 -translate-y-1/2 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums outline-none focus-visible:ring-2"
				>{count}<span class="sr-only"> · {t('title')}</span></a
			>
		{/if}
	</div>
{:else}
	<button
		type="button"
		onclick={toggle}
		aria-label={count ? `${t('button')} (${count})` : t('button')}
		title={t('button')}
		aria-keyshortcuts="n"
		data-testid="quick-add-button"
		class="focus-visible:ring-ring relative grid shrink-0 place-items-center outline-none focus-visible:ring-2 {variant ===
		'rail'
			? 'bg-on-shell text-shell size-11 rounded-xl'
			: 'bg-primary text-on-primary size-13.5 rounded-[18px]'}"
	>
		<Plus class={variant === 'tab' ? 'size-6' : 'size-5'} aria-hidden="true" />
		{#if count}
			<span
				class="bg-attention text-on-color ring-surface absolute -top-1 -right-1 grid h-5.5 min-w-5.5 place-items-center rounded-full px-1 text-xs font-bold ring-2"
				aria-hidden="true">{count}</span
			>
		{/if}
	</button>
{/if}

<SidePanel
	{open}
	title={t('title')}
	onclose={close}
	closeLabel={t('close')}
	{dirty}
	discard={{
		title: app.t('app:discard_title'),
		description: app.t('app:discard_hint'),
		keep: app.t('app:discard_keep'),
		discard: app.t('app:discard_confirm'),
	}}
>
	<div class="grid content-start gap-5">
		<CaptureBox onsent={sent} {id} compact bind:dirty />
		<NoAiNote />
		{#each groups as capture (capture.item.id)}
			<CaptureGroup {capture} onchanged={() => void feed.load()} />
		{/each}
		<!-- Not offered while something is unsent: following it would close the panel and lose it. -->
		{#if !dirty}
			<a
				href="/add"
				onclick={close}
				class="text-ink-soft hover:text-ink justify-self-start text-sm font-semibold underline underline-offset-4"
				>{t('open_quick_add')}</a
			>
		{/if}
	</div>
</SidePanel>
