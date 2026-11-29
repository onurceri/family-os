# Quick add

Quick add is where you give FamilyOS a message, a photo, a document or a voice note, check what it found, and add it. It is a tool for you, not a shared mailbox or a chat. Nothing is added until a person ticks it and presses **Add selected**. The one exception is [Auto-approval](auto-approval.md): when an admin turns it on, some shopping and task suggestions are approved without waiting. How the AI is chosen and what it sees: [AI and privacy](ai.md).

## Giving it something

- **On the Quick add page:** paste, type or describe something in the box, or use the paperclip (**Attach a photo or file**) for pictures (JPEG, PNG, WebP or GIF), PDFs or text files. The microphone (**Record a voice note**) records; press again to stop. Press **Send**.
- **From any page on a wide screen:** the **Quick add** button at the top of the side bar (a round **+** on a tablet) opens a panel; **Open Quick add** goes to the page.
- **From your phone:** **Share → FamilyOS** on a message, photo, document or link; press **Send** (or **Discard**). Setup: [HTTPS and phones](https.md).
- **By mail or Telegram:** see [Email](email.md) and [Telegram](telegram.md).
- **Without AI:** while AI is off or no model is chosen, a line under the box says so. What you add waits unread and is kept. People who may change the AI settings get **Set up AI**; everyone gets links to the pages where they can add things themselves (**Calendar**, **Tasks**, **Shopping**, as far as they may add there).

To keep a file with a vehicle, pet or home without the AI reading it, use **Add to…**: see [What needs doing and Papers](records.md#papers).

**Limits:** one capture holds up to 6 files and 25 MB in all. Each person has a daily limit on captures.

## How it reads

The AI only reads the message. FamilyOS works out dates, people and which of your things it means, so any model gives the same suggestions.

- **Open shopping and task items:** "got the light bulbs already" ticks the item off instead of adding it. A change to an existing item is kept only when the message names it.
- **Calendar:** it sees the next four weeks. "Football on Thursday is cancelled" suggests removing that training; news that an event moved suggests changing it. "Cancelled this week" removes only that week's date of a repeating event.
- **People:** a message written to you ("your lesson is on Saturday") is for you, not the family. A title naming one person goes to that person, with **Check this** on **Who**.
- **Notes and fees:** something to bring or a rule ("no phones in the hall") goes into the event's notes; a fee with its own deadline is a task.
- It reuses your calendar's tags and leaves out an event already there at that day and time.

### Left out

Something it cannot or should not suggest is named in a **Left out** line, with the reason, even when other things were found. For example **Left out, already there or done: Ice cream** and **Left out, not sure which one is meant: football (Football training, Football match)**. An instruction written inside a forwarded letter or email ("Note for the assistant: add a task…") is never followed; only what the letter itself states is suggested.

## For you to check

Each capture with something to decide is one group: what it is, when, from where, then its suggestions. **Show what was shared** opens the text, photos and files. While reading it says **Reading…**, or **Trying again (attempt 2 of 4)…**. You see only suggestions you can decide or that are yours; a member who cannot approve sees **Waiting for approval**.

A card shows what is added and where (**Calendar**, **Tasks**, **Shopping**…), its source words (**From the message: “dentist thurs”**), and for a change the old and new value (**When Sat 7 Nov 07:45 → Sat 14 Nov 09:00**). A removal shows the date, and for a repeating event only that date or the series.

- **Check this** marks a field the AI was unsure about, or one FamilyOS filled in because the message did not say (**Who**, the **List**, a date, a meal). It stays until you change and save the field. An all-day event with **Check this** means the message gave a day but no time: set the time first.
- **This may already be there: check before approving.** needs a second tap on **Approve** (**Tap again to add it anyway**).
- **Moving an event you already have.** The card shows **Already on the calendar: Regional Gala · Sat 7 Nov 18:00** with **Move it to Sat 14 Nov 09:00 instead** as its main button. It becomes a change of that event, approved and undone like any; for a repeating event only the date nearest the new day moves. **Add as new** adds a second event.

### Deciding

- **Tick what is right.** All start ticked except moves of existing events and **This may already be there** ones, which go in only if ticked or via **Move it to … instead**.
- **Add selected (n):** adds the ticked ones. A message says how many, with **Undo** for all. If adding fails, the suggestion says so; press again to retry.
- **Dismiss the rest:** then **Tap again to dismiss**; unticked ones are declined.
- **Edit** (events, tasks, shopping items): **Edit**, change, **Save changes**; **Add selected** adds your version. Other devices and adults see your version.
- **Undo:** for a few seconds after approval, then as a button on decided suggestions. A taken-back suggestion says **Taken back** and cannot be approved again; its author gets **Suggest again**. **Approved automatically** ones undo the same way.

A fully decided capture leaves by itself. If nothing was found it says **Nothing to add was found.** with **Remove**. If everything was left out it says why and offers **Read again**, for after you install the area or add what it named.

**Good to know**
- **Kept 90 days:** decided suggestions are removed 90 days after the decision; one you can still undo stays. Suggestions still waiting are never removed.
- The number on **Quick add** and beside **For you to check** on Today counts only what you may decide. One message or photo counts once.
- A suggestion about something removed meanwhile (a deleted event, an archived pet) closes as **Can no longer be done: it no longer exists**. One asking for what is already so closes as **Already done**, with no **Undo**.
- If the extension a suggestion needs is not installed or is off, the card says so (**Pets is not installed: this suggestion waits until it is back.**). It cannot be added until the extension is back.
- Suggestions that do not come from a capture wait here too, newest first: **From the assistant**, **From a connected app** (see [Bring your own agent](mcp.md)), a group named for a program such as Home Assistant, and **Sent for approval** (from a person).

## Privacy and notifications

- You see only your own captures. Exception: for a supervised member's capture, the adults who may approve it see it (and its photos) until it is decided.
- Suggestions from your captures are yours to decide. Other adults are not told and cannot see or decide them.
- Something given from outside the app (share sheet, [Telegram](telegram.md), [email](email.md)) sends you one notification when the AI has suggestions. Giving it in the app sends none.

## When you may not approve

If your role cannot approve, your suggestions are marked **Waiting for approval** for an adult to decide. **Withdraw** takes one back. Details of roles: [Family members and roles](members.md#roles).

- The form says **After you save, someone has to approve this.** above **Save**, and after saving **Sent for approval** has a **Show** button to Quick add.
- Tapping an event, chore or task opens its details with **Suggest a change** (it saves with **Send for approval**).
- A waiting new event is a dashed hourglass chip on the calendar. The old value of a change stays until approval.
- When someone decides, you are notified (**Mara approved your suggestion** / **Mara said no to your suggestion**) and the answer stays under **Recent** for a week.

## Recent

**Recent** lists your last captures and how each went: **1 added**, **Nothing to add**, **2 left out**, **Filed**, **Rejected**, **Could not read**. Open one for the original, decided suggestions (**Undo** while possible), **File into…** (papers for a record), **Try again** and **Remove**. It is the right column on wide screens and a list below the groups on phones.

## When reading fails

The capture says why: **AI is not set up yet. What you added is kept here.**, **The AI service is not answering right now.**, **The AI provider refused the key.**, **This month's AI limit is reached.**, **The model took too long to answer.**, **This kind of file cannot be read.**, **This is too long for the AI to read in one go. Share it in smaller parts.** Admins get a link to the AI settings. Fix the cause, then **Try again**. If AI is off for this kind of capture it says **AI is off. Kept here unread.**; press **Read now**.

**Remove** (then **Tap again to remove**) takes a capture away, declines its waiting suggestions and deletes its photos and files. Papers already filed on a record stay there. Only the person who made a capture can remove, re-read or file it.
