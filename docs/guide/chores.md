# Chores

**Household → Chores**: shared, rotating housework: whose turn, what is due, what is late. A one-person to-do with a deadline belongs on Lists as a task.

## Add a chore

**Add chore**, then:

| Field | Meaning |
|---|---|
| **Chore**, **Notes** | Notes optional. |
| **First day it is due** | First date. |
| **Repeats** | *Once*, *Every day*, *Every week* (days you pick), *Every month*; **Every** sets how many days, weeks or months apart (*Every 3 days*); optional **Until**. |
| **Who takes turns** | Tap people; with several, reorder them (first is up first). Empty = anyone. |
| **How the turn moves on** | With several people (starts at *Take turns*; one person is always that person). |

**How the turn moves on**
- *Always the same person*: first in the list.
- *Take turns*: next in the list after each completion.
- *Whoever did it least*: fewest completions in the last 90 days (ties: first listed).

**Good to know**
- New weekly chores pick the first date's weekday and follow date changes; a line under the days names the next date.
- Moving the date or days of a saved repeating chore asks **Only this one** (this turn moves, repeat stays; moved earlier, the day it left does not come up again) or **This one and the ones after** (repeat changes from now; done turns kept). Tasks and events ask the same.
- Groups: **Overdue**, **Today**, **Coming up**, **Done** (finished one-offs). A chore ticked today stays under **Today**, struck through, with who did it and when it comes again. **Mine** shows your turns and anyone-may-do chores; **Everyone** shows all.
- Tap a name to open, edit or **Archive** (tap again).
- Without edit rights you see **Suggest a chore**; the change waits for approval ([Quick add](quick-add.md#when-you-may-not-approve)).
- A chore you ticked today shows "You marked this done today." with **Undo**. Editors see it for a tick they made for somebody else too, naming the person.

## Doing a chore

Tap its circle. The next date is set, the turn passes on, and a notice offers **Undo**.

**Good to know**
- Undo your own tick the same day; editors can undo any.
- Ticking ahead is allowed (a weekly one a day early); the notice names the day, like **Walk the dog done for tomorrow**.
- After a long miss, the next date is after today: chores never pile up behind a holiday.
- A non-repeating chore moves to **Done** with who did it.
- Someone removed from the family is skipped: their turn goes to the next person listed, or to anyone when none is left. Their place in the list is kept in case they return, until someone changes who takes turns.
- You tick your own turns and anyone-may-do chores. Editors tick any chore, counted for the person whose turn it was (fair turns and "least done"); anyone-may-do counts for the tapper.
- **My chores today** on Today lists your due chores to tick in place.

## Points and rewards

Chores can earn points, and points buy rewards the family chooses (a film pick, tablet time, a trip). Off by default: while it is off, every screen is as before.

**Set it up** (those who manage points; **Settings → Family → Points and rewards**):

1. Switch **Use points and rewards** on.
2. Pick **Who collects points**. Nobody is picked at first. Only those people earn and spend; adults who tick chores earn nothing.
3. Add **Rewards**: a title and a price in points, for everyone who collects or only some people.
4. Give chores points: in a chore's own form (**Points**) or in the list **Points per chore** on the settings page. Empty or 0 means the chore earns nothing. A tick keeps the points the chore had at that moment.

**Earning.** A collector ticks the chore as always. It is done at once, and its points **wait for approval**. Someone who may approve says yes or no with one tap, in the person's points panel (tap their tile on Chores), in Quick add's **For you to check**, on Today, or in [Telegram](telegram.md). **Give** credits the points; **Reject** leaves them out and the history keeps the line struck through. Nobody approves their own points. When someone who may approve ticks a chore for a collector, the points count at once. Taking a tick back withdraws waiting points or takes approved points back.

**Spending.** A collector opens **Get a reward** on Chores and asks for one. Its points are set aside while it waits, so the same points never buy two things, and the balance never goes below zero. Someone who may approve gives or rejects it like points. A collector can also pick a reward as their goal; a bar shows how close they are.

**Seeing it.** Chores shows each collector's points, what waits and their goal; their panel lists the history by day, with who approved. A collector sees their own, read only. A [display](displays.md) shows the same as a **Points** block when it shows names and colors and may see chores; it never lets anyone change anything. Turning the feature off hides points everywhere and keeps them, with rewards and history, for when it is switched on again.

Not included: pocket money, streaks, adjusting points by hand, repeating rewards and AI-suggested points.

## Reminders

- At the family's [reminder time](region.md) (09:00 unless changed) on the due day, the person whose turn it is gets a notification. Anyone-may-do chores remind nobody. Turn it off per person in notification preferences.
- To hear how many of yours are still open, switch on **Your chores still open today** in [notification preferences](notifications.md#what-goes-where). It comes at the times the family sets (18:00 unless changed; up to four a day).
- **Daily reminder**, the last row on Chores, shows those times and whether it is on for you, with a link to your notification settings. Those who manage chores change the times there.

## What the AI does here

The assistant answers "whose turn is the dishes?" and "what do I have this week?", and can suggest chores or a fair split in Quick add for you to approve (undoable). It never ticks chores. To exclude chores, set **Chores** to **Off** in **Settings → AI → What the AI may read**.

## Who can do what

By capability, not role name. Defaults:

| | See chores | Tick off | Add, change, assign |
|---|---|---|---|
| Admin | yes | yes | yes |
| Member | yes | yes | yes |
| Supervised | yes | yes | suggestions wait for approval |
| Guest | yes | no | no |

Custom roles: **Settings → Family → Roles**.

Points and rewards have two more capabilities, set per role in **Settings → Family → Roles**:

| Capability | What it allows | Default |
|---|---|---|
| **Manage points and rewards** | Switch the feature on, choose who collects, add and change rewards, set points per chore | Admin |
| **Approve points and rewards** | Say yes or no to points and reward requests | Admin |
