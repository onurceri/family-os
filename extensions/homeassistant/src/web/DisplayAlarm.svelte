<script lang="ts">
	import { DisplayPill } from '@famos/ui/famos';
	import { Shield, ShieldAlert, ShieldOff } from '@lucide/svelte';
	import type { Values } from '../contract/index.js';
	import { alarmOf, isUrgentAlarm } from './alarm.js';
	import { loadValues } from './data.js';
	import { useHomeAssistant } from './i18n.js';
	import { sayValue } from './say.js';

	/**
	 * Family display status pill: the alarm's name and state ("Alarm · Armed, away"), in the
	 * attention colour while it sounds or is about to. Only on a screen an admin ticked
	 * "See whether the alarm is on" for; nothing when no alarm is shown or Home Assistant is away.
	 */
	const { app, t } = useHomeAssistant();

	let values = $state<Values | null>(null);
	async function load() {
		try {
			values = await loadValues();
		} catch {
			// Keep what is on screen; the next refresh tries again.
		}
	}
	const alarm = $derived(values?.status === 'ok' ? alarmOf(values.items) : null);
	const urgent = $derived(alarm ? isUrgentAlarm(alarm.value) : false);
	const off = $derived(alarm?.value.kind === 'state' && alarm.value.state === 'disarmed');

	$effect(() => {
		void load();
		const refresh = setInterval(() => void load(), 60_000);
		const stop = app.onEvent('homeassistant.', () => void load());
		return () => {
			clearInterval(refresh);
			stop();
		};
	});
</script>

{#if alarm}
	<DisplayPill alert={urgent}>
		{#snippet icon()}
			{#if urgent}<ShieldAlert />{:else if off}<ShieldOff />{:else}<Shield />{/if}
		{/snippet}
		{alarm.label} · {sayValue(app, t, alarm.value).text}
	</DisplayPill>
{/if}
