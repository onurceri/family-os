import { appearance } from '../appearance.svelte.js';
import { t } from '../i18n.svelte.js';
import { toasts } from '../toast.svelte.js';
import { withBlock } from './blocks.js';
import type { TodayLayout } from './layout.js';

interface Snapshot {
	layout: TodayLayout | null;
	hidden: string[] | null;
}

/**
 * A person arranging their own Today: whether they are at it, what each change saves (at once)
 * and the way back through the changes of this sitting.
 */
export class TodayEditor {
	editing = $state(false);
	#history = $state<Snapshot[]>([]);
	readonly canUndo = $derived(this.#history.length > 0);

	start = (): void => {
		this.#history = [];
		this.editing = true;
		window.scrollTo({ top: 0 });
	};

	done = (): void => {
		this.editing = false;
	};

	#remember() {
		this.#history.push({
			layout: $state.snapshot(appearance.myLayout),
			hidden: $state.snapshot(appearance.myHidden),
		});
	}

	#save = (saving: Promise<void>): Promise<void> =>
		saving.catch(() => {
			toasts.show(t('error_generic'));
		});

	/** Keeps a new arrangement of the wide screen's columns, or of the phone's one column. */
	arrange = (part: TodayLayout): Promise<void> => {
		this.#remember();
		return this.#save(appearance.setMyLayout({ ...appearance.layout, ...part }));
	};

	hide = (blocks: readonly string[]): Promise<void> => {
		this.#remember();
		const hidden = blocks.reduce<string[]>(
			(list, block) => withBlock(list, block, false),
			[...appearance.hidden],
		);
		return this.#save(appearance.setMyHidden(hidden));
	};

	show = (block: string): Promise<void> => {
		this.#remember();
		return this.#save(appearance.setMyHidden(withBlock(appearance.hidden, block, true)));
	};

	/** Drops this person's own arrangement: the family's shows again. */
	reset = (): Promise<void> => {
		this.#remember();
		return this.#save(appearance.setMyLayout(null));
	};

	undo = async (): Promise<void> => {
		const before = this.#history.pop();
		if (!before) return;
		await this.#save(appearance.setMyLayout(before.layout));
		await this.#save(appearance.setMyHidden(before.hidden));
	};
}
