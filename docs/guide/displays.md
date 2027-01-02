# Family displays

A display (a **screen** in the app) is a wall tablet or TV that shows today's plans without anyone signing in. It can only look: it cannot change anything or sign anyone in. Screens and shared family devices are listed under **Settings → Family → Devices and displays** (admins).

## Add a screen

1. Open **Settings → Family → Devices and displays**, press **Add a device** and choose **A screen for the wall or a TV**.
2. Open `<your FamilyOS address>/display` in the screen's browser (the panel shows the address and a QR code). Press **Next**.
3. The screen shows **Connect this screen** and a code like `ABCD-EFGH`. Type it under **Code on the screen** and press **Next**.
4. Give it a **Name of the screen** ("Hallway"), untick what it should not show ([below](#what-it-shows)), optionally turn on **Dark screen at night** ([Sleep hours](#sleep-hours)) and press **Connect the screen**.

The panel says **Hallway is connected** after a few seconds; closing it does not stop the connection. Instead of steps 2–3 you can scan the screen's QR code with your phone: it opens step 4 with the code filled in.

| What it says | What to do |
|---|---|
| **Not connected** (code ran out) | The screen shows a new code by itself; press **Type the new code**. |
| Wrong code, or no screen asking with it | The panel returns to the code step. A done step can be tapped to reopen it. |
| The screen cannot get a code | Wait 10 minutes. |

**Good to know**
- Codes last 10 minutes, with a countdown on the screen.
- One network may have 3 codes waiting and ask for 5 in 10 minutes. Screens on the home network have their own codes.

## Tablets and phones the family shares

A **family device** (the kitchen tablet) lets people pick their name and sign in with a PIN. Press **Add a device** and choose **A tablet or phone the family shares**. The steps are in [Family members, roles and devices](members.md#family-devices-and-pins). When nobody uses it, it can show the family's photos ([The slideshow](photos.md#the-slideshow)).

## The list of devices

**The family's devices** has a row per device: **Screen** or **Family device**, name, last used. Tap a row to rename it or (screens) change what it may show, its look and its pages, then **Save**. A family device's panel has **Dark screen at night** and the **Photos when nobody is using it** switch ([The slideshow](photos.md#the-slideshow)), which apply at once. A screen's panel has **Dark screen at night** under its name, saved with **Save**.

**Remove**, then **Tap again to remove**: the device stops working at once (a screen shows a new code). Do this when a device is lost or sold.

## What it shows

A display shows **Today** in **family mode**: no "For you to check", nothing to press, no links, bell or menu. Type is one step larger from tablet width, two on a TV.

- **Look.** **Settings → Family → Family look → Displays**: each display has a **Style** (Broadsheet, Lanes or Wall, see [Appearance](appearance.md)) and a **Theme**, or **Same as the family**, and a **Text size** (Small, Normal, Large, Larger) for a screen read from across the room. With larger text, a display that runs out of room leaves out blocks before it makes the text smaller again. A person's own choice or trial never changes a display.
- **Names and colors.** Off by default: one column (or lane, row) for everyone, chores as one total, the next thing without "for whom". **Show names and colors of family members** gives a column per person with name, color and chores. Anyone passing can read the screen.

What appears depends on **What it may show**. Each tick is a permission to look; only usable ones are listed. All are ticked at first except **See how many suggestions are waiting**, which tells passers-by about the family's waiting work, and **Show the battery level**, which is about the screen's own device.

| Permission | What the screen shows |
|---|---|
| **See the calendar** | The next thing with its countdown, and the day (a column, lane or row per person). Events marked **Count down to it** show their days left under **Counting down**: up to three, nearest first, and "+N" for the rest. Without it, no day. |
| **See the chores and whose turn it is** | Today's chores as rings (in Lanes, a ring at the start of each lane). With [points and rewards](chores.md#points-and-rewards) on and **Show names and colors** on, also each collector's points and what they save for (read only). |
| **See tasks and shopping lists** | Shopping as a number with the first few things named, tasks due today in the day, open tasks in the bottom band. |
| **See the recipes and the meal plan** | Today's meals in the day and under **Kitchen**. |
| **Show the weather (Today and displays)** | Temperature, next hours and a sentence linking the weather to the day. |
| **Show family photos on a display** | A photo of the day, and the slideshow ([Photos and weather](photos.md)). |
| **See how many suggestions are waiting** | A pill by the clock with the number of Quick add suggestions waiting. |
| **Show the battery level** | The tablet's battery in the top right corner. Needs the [Battery level](battery.md) extension, https and Chrome or Android WebView. |
| **See the notes on the board** and **See what needs doing and the papers of records** | The board's notes and **Coming up** (duties due soon) in the bottom band. |

**Fitting the screen.** A display never scrolls. When something you allowed does not fit, the device's panel under **Settings → Family → Devices and displays** says what ("Its screen has no room for Home Assistant and the chores"). Use a larger screen, another style, or untick things.

## Pages

Tap the screen in the list, then under **Pages** press **Add a page**. The screen shows the pages in turn between Today's turns. Today comes first and always returns; with no pages, only Today. A page is one thing full screen, with its name and the time on top (**Photos** has the whole screen, without its name); it never scrolls and says how many more there are.

| Page | Needs | Shows |
|---|---|---|
| **The next 7 days** | *See the calendar* | Today and six days on an hour grid, today marked. A crowded stretch says how many more events it holds. |
| **Shopping** | *See tasks and shopping lists* | What is still to buy (ticked items hidden). One list: 1–3 columns by width. Several lists: a column each with its name, up to 3, and a line for the rest. |
| **Board** | *See the notes on the board* | Pinned notes first, then the newest, as papers. |
| **Photos** | *Show family photos on a display* | The family's photos on the whole screen, like a photo frame, with the time in the top corner and the date at the bottom; without photos, a calm clock. See [Photos and weather](photos.md). |
| **Around the house** | *See what the family chose to show from Home Assistant* | The values you chose to show, see [Home Assistant](home-assistant.md). |

Arrows move a page, the cross removes it. Once a page is added:

| Choice | Range | At first |
|---|---|---|
| **Today stays for** | 30 seconds to 30 minutes | 2 minutes |
| **Each page stays for** | 10 seconds to 5 minutes | 30 seconds |
| **After a touch, back to Today in** | 30 seconds to 10 minutes | 2 minutes |

**Good to know**
- A page is offered only when the screen may show what it needs. Unticking that permission removes the page from the list and is not saved.
- Dots at the bottom show where the screen is (Today, then one per page).
- A touch holds the screen where it is; after the time you set it returns to Today. Swipe sideways to move, or tap a dot. Nothing on a page can be pressed.
- A screen with pages never shows the slideshow: photos come as the **Photos** page.

## Sleep hours

A screen or a family device can go fully black at night, so a screen in a bedroom does not light the room. It is off at first.

1. Turn on **Dark screen at night**: in the step where you add the device, or later in the device's panel under **Settings → Family → Devices and displays**.
2. Choose **From** and **Until** (22:00 to 07:00 at first). The times are in the family's time zone and may cross midnight. Two equal times are refused.

**Good to know**
- During the hours the device shows plain black over everything, even a dialog; no photos load.
- A touch (or a key) wakes it for **1 minute** and presses nothing. The app is back as it was and whoever was signed in stays signed in.
- A family device with nobody signed in sleeps too. Personal phones and computers never sleep, and neither does a screen still waiting to be connected.
- A browser cannot switch the screen's backlight off. On most LCD screens black still glows a little, so for a completely dark room also lower the brightness or use the device's own screen-off schedule.

## Tips for a wall tablet

- Open `/display`, then full screen (Android Chrome: **Add to Home screen**; iPad: Share, **Add to Home Screen**).
- Keep it awake and plugged in: turn off auto-lock or sleep, or use guided access or kiosk mode.
- Full screen hides the battery: the [Battery level](battery.md) extension shows it on the display.
- For a screen that lights a bedroom, turn on **Dark screen at night** ([Sleep hours](#sleep-hours)).
- An old tablet, Android photo frame or fridge browser works if its browser is Chrome (or Android WebView) 106 or newer, Safari 16.4 or newer, or Firefox 114 or newer. If it says FamilyOS could not open, update the browser or the system, then tap **Try again**.
- If it shows an old state, reload; it retries by itself when the network returns.
- A screen that starts while FamilyOS cannot be reached shows a large clock and the date, with a small note at the bottom, until the connection is back.
