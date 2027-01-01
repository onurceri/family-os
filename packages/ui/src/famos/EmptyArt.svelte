<script lang="ts">
	import type { EmptyArtName } from './empty-art.js';

	/**
	 * The drawing of an empty page: one window, lit in the accent, with an object of the area on
	 * its sill. Only tokens, so every theme pack and night mode draw it right. With `off` the
	 * panes are dark: for a page that cannot be shown.
	 */
	let { name, off = false }: { name: EmptyArtName; off?: boolean } = $props();
</script>

<svg
	class="art"
	class:off
	viewBox="0 0 200 140"
	width="200"
	height="140"
	aria-hidden="true"
	focusable="false"
	data-art={name}
>
	<rect class="frame" x="36" y="2" width="128" height="122" rx="16" />
	<g class="panes">
		<rect x="47" y="13" width="49" height="46" rx="5" />
		<rect x="104" y="13" width="49" height="46" rx="5" />
		<rect x="47" y="67" width="49" height="50" rx="5" />
		<rect x="104" y="67" width="49" height="50" rx="5" />
	</g>
	{#if name === 'calendar'}
		<rect x="68" y="58" width="64" height="58" rx="7" class="f" /><path
			d="M68 76h64"
			class="n"
		/><path d="M84 51v12M116 51v12" class="n" /><circle cx="84" cy="88" r="3" class="k" /><circle
			cx="100"
			cy="88"
			r="3"
			class="k"
		/><circle cx="116" cy="88" r="3" class="k" /><circle cx="84" cy="102" r="3" class="k" />
	{:else if name === 'tasks'}
		<rect x="72" y="50" width="56" height="66" rx="7" class="f" /><rect
			x="88"
			y="44"
			width="24"
			height="12"
			rx="4"
			class="p"
		/><path d="M82 72l4 4 7-8M100 72h18M82 92l4 4 7-8M100 92h18" class="n" />
	{:else if name === 'shopping'}
		<path d="M64 76h72l-7 40H71z" class="f" /><path d="M80 76c0-32 40-32 40 0" class="n" /><path
			d="M88 88v16M100 88v16M112 88v16"
			class="n"
		/>
	{:else if name === 'board'}
		<rect x="62" y="62" width="42" height="42" rx="4" transform="rotate(-6 83 83)" class="f" /><rect
			x="96"
			y="70"
			width="44"
			height="46"
			rx="4"
			class="p"
		/><path d="M106 84h24M106 95h16" class="n" />
	{:else if name === 'chores'}
		<path d="M72 74h52l-6 42H78z" class="f" /><path d="M74 74c4-26 44-26 48 0" class="n" /><path
			d="M138 42l-10 74"
			class="n"
		/><path d="M122 100h14l2 16h-20z" class="p" />
	{:else if name === 'vehicles'}
		<path d="M54 108V92l12-4 10-20h46l14 20 12 4v16z" class="f" /><path
			d="M68 88h66M98 68v20"
			class="n"
		/><circle cx="74" cy="108" r="9" class="p" /><circle cx="127" cy="108" r="9" class="p" />
	{:else if name === 'home'}
		<path d="M62 80l38-32 38 32v36H62z" class="f" /><path d="M90 116V92h20v24" class="p" />
	{:else if name === 'pets'}
		<path d="M74 116c-6-26 4-38 10-44l-2-20 14 10h10l14-10-2 20c8 8 14 20 8 44z" class="f" /><circle
			cx="92"
			cy="78"
			r="3"
			class="k"
		/><circle cx="110" cy="78" r="3" class="k" /><path
			d="M97 88l4 3 4-3M126 112c20 0 20-22 12-28"
			class="n"
		/>
	{:else if name === 'kitchen'}
		<path d="M66 78h68v26a12 12 0 01-12 12H78a12 12 0 01-12-12z" class="f" /><path
			d="M60 78h80M66 88h-9M134 88h9M100 78v-7"
			class="n"
		/><path d="M86 62c-5-6 5-9 0-16M113 62c-5-6 5-9 0-16" class="n" />
	{:else if name === 'assistant'}
		<path
			d="M62 56h76a8 8 0 018 8v30a8 8 0 01-8 8H96l-16 14v-14H62a8 8 0 01-8-8V64a8 8 0 018-8z"
			class="f"
		/><circle cx="82" cy="79" r="4" class="k" /><circle cx="100" cy="79" r="4" class="k" /><circle
			cx="118"
			cy="79"
			r="4"
			class="k"
		/>
	{:else if name === 'quick-add'}
		<path d="M66 84l12-28h44l12 28v32H66z" class="f" /><path
			d="M66 88h20c2 12 26 12 28 0h20"
			class="n"
		/>
	{:else if name === 'devices'}
		<rect x="58" y="56" width="66" height="46" rx="6" class="f" /><path
			d="M91 102v14M76 116h30"
			class="n"
		/><rect x="114" y="76" width="26" height="40" rx="5" class="p" />
	{:else if name === 'plan'}
		<circle cx="100" cy="84" r="31" class="f" /><circle cx="100" cy="84" r="17" class="p" /><path
			d="M54 52v64M47 52v14a7 7 0 0014 0V52M146 116V52c-9 5-10 24-8 34h8"
			class="n"
		/>
	{:else if name === 'bell'}
		<path d="M72 106c8-8 6-20 8-32a20 20 0 0140 0c2 12 0 24 8 32z" class="f" /><path
			d="M92 106a8 8 0 0016 0M100 54v-7"
			class="n"
		/>
	{:else if name === 'memory'}
		<path d="M76 48h48v68l-24-16-24 16z" class="f" /><path d="M88 66h24M88 79h16" class="n" />
	{:else if name === 'plug'}
		<path d="M80 74h40v12a20 20 0 01-40 0z" class="f" /><path
			d="M90 74V56M110 74V56M100 106v10"
			class="n"
		/>
	{:else if name === 'photo'}
		<rect x="60" y="54" width="80" height="62" rx="6" class="f" /><path
			d="M66 110l20-26 14 16 10-10 24 20"
			class="n"
		/><circle cx="118" cy="72" r="6" class="p" />
	{:else if name === 'lock'}
		<rect x="70" y="76" width="60" height="40" rx="7" class="f" /><path
			d="M82 76V64a18 18 0 0136 0v12M100 90v12"
			class="n"
		/>
	{:else if name === 'cloud'}
		<path d="M72 112a17 17 0 01-2-34 26 26 0 0150-6 20 20 0 015 40z" class="f" /><path
			d="M76 56l50 62"
			class="n"
		/>
	{:else}
		<path d="M84 116l-6-34h44l-6 34z" class="f" /><path
			d="M100 82V60M100 70c-22 2-22-18-22-18 18-2 22 8 22 18zM100 62c0-16 20-18 22-16 2 16-10 20-22 20"
			class="p"
		/>
	{/if}
	<rect class="frame" x="20" y="116" width="160" height="15" rx="6" />
</svg>

<style>
	.art {
		display: block;
		width: 200px;
		height: 140px;
		max-width: 100%;
	}
	.frame {
		fill: var(--shell-2);
		stroke: var(--ink);
		stroke-width: 3;
	}
	.panes {
		fill: var(--accent);
	}
	.off .panes {
		fill: var(--idle);
	}
	.art :global(.f),
	.art :global(.n),
	.art :global(.p) {
		stroke: var(--ink);
		stroke-width: 3;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.art :global(.f) {
		fill: var(--surface);
	}
	.art :global(.n) {
		fill: none;
	}
	.art :global(.p) {
		fill: var(--tint);
	}
	.art :global(.k) {
		fill: var(--ink);
	}
</style>
