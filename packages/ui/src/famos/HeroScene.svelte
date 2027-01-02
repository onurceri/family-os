<script lang="ts">
	/**
	 * The picture behind the next thing: a sun the countdown stands in and two hills (the card
	 * places the house itself, where no words are). One colour: the accent, mixed with its glow for the
	 * light and its shade for the land, by laying one over the other so old browsers show it too.
	 */
</script>

<div class="scene" aria-hidden="true">
	<svg class="sun" viewBox="0 0 200 200">
		<circle cx="100" cy="100" r="100" class="glow" opacity="0.14" />
		<circle cx="100" cy="100" r="80" class="glow" opacity="0.22" />
		<circle cx="100" cy="100" r="62" class="glow" opacity="0.4" />
	</svg>
	<svg class="hills" viewBox="0 0 600 120" preserveAspectRatio="none">
		<path class="shade" opacity="0.14" d="M0 68C96 24 180 36 276 70S468 32 600 54V120H0z" />
		<path class="shade" opacity="0.26" d="M0 98C120 70 252 76 360 98S528 80 600 90V120H0z" />
	</svg>
</div>

<style>
	.scene {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
		z-index: -1;
	}
	svg {
		position: absolute;
		display: block;
	}
	.glow {
		fill: var(--accent-glow);
	}
	.shade {
		fill: var(--accent-shade);
	}
	.sun {
		width: 19rem;
		height: 19rem;
		right: -4rem;
		bottom: -3.25rem;
	}
	.hills {
		width: 100%;
		height: 6.25rem;
		left: 0;
		bottom: 0;
	}
	@container (max-width: 30rem) {
		.sun {
			width: 14rem;
			height: 14rem;
			right: -3.5rem;
			bottom: -2.25rem;
		}
		.hills {
			height: 4.5rem;
		}
	}
</style>
