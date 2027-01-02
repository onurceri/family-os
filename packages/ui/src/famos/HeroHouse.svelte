<script lang="ts">
	/** The small house with its windows lit and a few trees, on the next-up card's land. */
</script>

<svg class="house" viewBox="-12 -6 112 62" aria-hidden="true">
	<path class="shade" opacity="0.7" d="M-4 24L24 0l28 24v30H-4z" />
	<path class="shade" d="M-10 26L24-4l34 30-4 5L24 5-6 31zM38 0h7v12l-7-6z" />
	<path class="glow" d="M8 28h12v12H8zM29 28h10v26H29z" />
	<g class="shade" opacity="0.55">
		<path d="M66 54l9-34 9 34zM82 55l7-25 7 25z" />
	</g>
</svg>

<style>
	.house {
		display: block;
		flex: none;
		width: 7.5rem;
		height: 4.25rem;
		margin-inline-start: auto;
		margin-block-end: 0.75rem;
		pointer-events: none;
	}
	.glow {
		fill: var(--accent-glow);
	}
	.shade {
		fill: var(--accent-shade);
	}
	@container (max-width: 30rem) {
		.house {
			width: 5rem;
			height: 2.75rem;
			margin-block-end: 0.5rem;
		}
	}
</style>
