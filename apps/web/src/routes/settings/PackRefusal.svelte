<script lang="ts">
	import { tDynamic } from '#lib/i18n.svelte.js';
	import { packReason } from '#lib/pack-problem.js';

	/**
	 * Why a pack was refused: the reason in the reader's language, and the server's own English
	 * words under it for whoever made the pack.
	 */
	let {
		message,
		detail,
	}: {
		/** The catalog key of the sentence, which takes `{{reason}}`. */
		message: 'appearance_install_failed' | 'languages_install_failed';
		detail: string;
	} = $props();
</script>

<div class="grid gap-1" role="alert">
	<p class="text-attention text-sm font-semibold">
		{tDynamic(`app:${message}`, { reason: tDynamic(`app:pack_reason_${packReason(detail)}`) })}
	</p>
	<p class="text-ink-soft text-[0.8125rem] [overflow-wrap:anywhere]" lang="en">{detail}</p>
</div>
