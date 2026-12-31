import type { DisplayScreen } from '@famos/ui/slots';
import type { BatterySettings } from '../contract/index.js';

/** Whether the battery level is drawn on what the screen shows now. */
export function shownOn(screen: DisplayScreen, settings: BatterySettings): boolean {
	if (screen === 'page') return settings.pages;
	if (screen === 'slideshow') return settings.slideshow;
	if (screen === 'asleep') return settings.asleep;
	return true;
}
