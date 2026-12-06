import { pairDisplay } from '../support/display.ts';
import { api, expect, signInWithPassword, test } from '../support/fixtures.ts';
import { createMember, PHONE } from '../support/members.ts';
import { day } from '../support/today.ts';

test('a chore ticked by someone who collects points waits for approval, then shows on the display', async ({
	page,
	browser,
	family,
}) => {
	await page.goto('/');
	const noah = await createMember(page, {
		name: 'Noah',
		role: 'supervised',
		email: 'noah@example.com',
		password: 'noah horse battery',
	});
	const made = await api<{ output: { id: string } }>(
		page,
		'POST',
		'/api/v1/actions/chores.createChore',
		{
			title: 'Feed Pamuk',
			startDate: day(0),
			assigneeIds: [noah],
			recurrence: { freq: 'daily', interval: 1 },
		},
	);
	await api(page, 'POST', '/api/v1/actions/chores.setRewardsOn', { on: true });
	await api(page, 'POST', '/api/v1/actions/chores.setCollectors', { memberIds: [noah] });
	await api(page, 'POST', '/api/v1/actions/chores.setPoints', { id: made.output.id, points: 5 });

	// Noah ticks the chore: the points wait.
	const context = await browser.newContext({ ...PHONE, baseURL: family.url });
	const kid = await context.newPage();
	await signInWithPassword(kid, 'noah@example.com', 'noah horse battery');
	await kid.goto('/chores');
	await kid.getByRole('button', { name: /Mark “Feed Pamuk” done/ }).click();
	await expect(kid.getByTestId('my-points').getByText('waiting')).toBeVisible({ timeout: 20_000 });

	// Someone else gives them.
	await page.goto('/chores');
	await page.getByTestId('points-tile').filter({ hasText: 'Noah' }).click();
	await page.getByRole('button', { name: 'Give 5 points' }).click();
	await expect(page.getByTestId('side-panel').getByText('Approved by')).toBeVisible();
	await context.close();

	// The balance is on a display that shows names.
	const wall = await pairDisplay(page, browser, family, {
		capabilities: ['chores.view'],
		showNames: true,
	});
	await wall.display.goto('/display');
	await expect(wall.display.getByText('Noah').first()).toBeVisible();
	await expect(wall.display.getByText('5', { exact: true }).first()).toBeVisible();
	await wall.context.close();
});
