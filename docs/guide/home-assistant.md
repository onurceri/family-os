# Home Assistant

Two ways to connect FamilyOS and [Home Assistant](https://www.home-assistant.io):

- [FamilyOS in Home Assistant](#familyos-in-home-assistant): the family calendar, lists, chores and board inside Home Assistant.
- [Home Assistant in FamilyOS](#home-assistant-in-familyos): Home Assistant's sensors, switches and who is home inside FamilyOS.

## FamilyOS in Home Assistant

The FamilyOS integration for Home Assistant gives you:
- a calendar where you can add, change and delete events;
- one to-do list per shopping list, and one for tasks;
- sensors for chores due today, chores overdue and suggestions waiting for approval;
- services to post, edit and remove board notes and to complete a chore.

1. In Home Assistant 2026.11 or newer, open **Settings → Marketplace**, search for **FamilyOS** (or use this [My Home Assistant link](https://my.home-assistant.io/redirect/marketplace_repository/?owner=onurceri&repository=familyos-homeassistant&category=integration)) and download it. On 2026.10, search for **FamilyOS** in HACS. Restart Home Assistant if it asks.
2. In FamilyOS, as an admin, open **Settings → You → Connected apps** and add an app ([Connected apps](connected-apps.md)). Choose its role, and **Changes apply** or **Changes wait for approval**. Copy the key; it is shown once.
3. In Home Assistant, open **Settings → Devices & services → Add integration → FamilyOS**. Enter your FamilyOS address and the key. Use an IP address or a real host name; `.local` names often do not work from Home Assistant. If FamilyOS runs as the [Home Assistant app](install.md#on-home-assistant-os), use `http://4a24c910-familyos:3000` if its repository was added with the button or the exact URL; otherwise use Home Assistant's IP address with port 3000 (for example `http://192.168.1.20:3000`).

**Good to know**
- Needs FamilyOS 0.4.1 or newer and Home Assistant 2026.10 or newer.
- The app's role limits what Home Assistant can do. A **Guest** app can only look.
- With **Changes wait for approval**, a change made in Home Assistant is a suggestion that a person approves in FamilyOS first.
- If the key is revoked, Home Assistant offers a **Repair** where you enter a new key. If the app is paused in FamilyOS, its entities show as unavailable and come back after **Resume**.
- The full list of entities, services and options is in the [integration's README](https://github.com/onurceri/familyos-homeassistant#readme).

### Assist and AI

To let Home Assistant's AI (Assist) use FamilyOS, see [Bring your own agent (MCP)](mcp.md#home-assistant).

### Calendar only, nothing to install

To only see the calendar, use Home Assistant's **Remote Calendar**. It is read-only.

1. In FamilyOS, create a calendar address and copy it ([Calendars](calendars.md#the-calendar-on-your-phone)).
2. In Home Assistant: **Settings → Devices & services → Add integration → Remote Calendar**, paste the address.

Home Assistant reads the address about once a day. The address works like a password: anyone with it reads the calendar. To remove it, see [Calendars](calendars.md#the-calendar-on-your-phone).

## Home Assistant in FamilyOS

### Connect Home Assistant

FamilyOS **never switches anything you did not allow**: a light, lock or cover is switched only after you turn that on for it, and only by allowed people. Home Assistant cannot limit a token, so FamilyOS keeps this by what it sends.

1. Install the extension: **Settings → Family → Extensions**, **⋯** → **Look for more**, download **Home Assistant**, install ([Extensions](extensions.md)); it works after a restart. Only admins can connect it, signed in with their password (a PIN cannot test or save the connection).
2. In Home Assistant, create a separate non-administrator user (say "FamilyOS") and sign in as it.
3. Open **Profile → Security → Long-lived access tokens**, press **Create token**, copy it. It is shown once.
4. In FamilyOS open **Settings → Family → Home Assistant**, press **Connect**:
   - **Address**: `http://192.168.1.20:8123` or `https://ha.example.net`. Use the **IP address**, or `http://homeassistant:8123` if FamilyOS runs as the [Home Assistant app](install.md#on-home-assistant-os); `.local` names do not work from FamilyOS. A trailing `/` or `/api` is removed.
   - **Token**: the one you copied.
5. Press **Test connection** (nothing saved). After a good test press **Save**; after a failed one fix it and **Test again**, or **Save anyway** (say, Home Assistant is off). Editing the address or token clears the result.

**Good to know**
- After saving, the page shows the address, Home Assistant's name and version, and the result.
- The token is sealed and never shown again; **Change** asks for it again.
- **Disconnect** (**⋯**) forgets the address and token; Home Assistant is unchanged. Delete an exposed token in Home Assistant too.

| Result | Meaning and fix |
|---|---|
| **Connected** | All is well. |
| **Token refused** | Create a new token, choose **Change**. |
| **Not Home Assistant** | Something else answers. Check address and port (usually 8123). |
| **Address not allowed** | FamilyOS refuses that address (special or link-local). Use Home Assistant's home-network address. |
| **Cannot be reached**, **No answer** | Is it running, is the address right? Use the IP, not `.local`. |
| **Check failed** | **Check again**, or **Change**. |

### Show sensors on Today and on the display

When the page says **Connected**, use **What to show**:

1. Press **Add**, search by name or id (`sensor.kitchen_temperature`) and choose it. If your home has too many things to list, type the id.
2. Give it a short name (up to 40 characters; it starts with Home Assistant's).
3. Press **Save**.

**Good to know**
- Up to 12 things. Tap a row to rename, reorder or remove. Disconnecting keeps the list.
- Sensors, doors, windows, lights, switches, locks, covers, thermostats, alarm panels, scenes and anything with a state. Lights and locks show state only; [switching](#switch-things-from-familyos) needs its own permission.
- **People, phones and places** are not offered: see [Who is home](#who-is-home).
- Everyone who may see Home Assistant values sees them on Today, in a section hideable in **What Today shows**.
- A family display shows them when allowed in **Settings → Family → Devices and displays**. Add the page **Around the house** under **Pages** in the screen's panel ([Family displays](displays.md#pages)) for a whole screen: two columns on a large one, with a count of those that do not fit.
- Values are live, at most about a minute old. When Home Assistant is unreachable nothing is shown (never an old value).
- Numbers keep Home Assistant's unit and your region's format.

| Kind | Reads |
|---|---|
| Doors, windows, covers | **Open** / **Closed** |
| Locks | **Locked** / **Unlocked** |
| Dimmable lights | **On · 60 %** |
| Thermostats | **Heating · 20.5° → 22°** (doing now · room → target), **Idle · 21° · 19–24°** (heat and cool), **Off · 18°**; a preset such as **Eco** is added |
| Alarm panels | **Disarmed**, **Armed, away**, **Armed, night** …, **Arming**, **About to sound**, **Sounding** |
| Anything unknown | **Not available** |

Other things (motion, fans, vacuums, media players, scenes) read as you would expect, for example **Detected** / **Clear**, **Speed 2**, **Docked**, **Playing**, **Last run 22:10**.

Anything else is worded as Home Assistant words it.

**Alarm panels**
- An alarm that is **Sounding** or **About to sound** moves to the top of the list on Today, in the attention colour.
- Its state says whether the home is empty, so it needs the role permission **See whether the alarm is on**: every role but Guest at first (**Settings → Family → Roles**). Without it the alarm is left out.
- A family display shows it only when **See whether the alarm is on** is ticked in the screen's panel (**Settings → Family → Devices and displays**; off for a new screen). It then shows as a small badge under the clock (**Alarm · Armed, away**), red while it sounds, and not in the list.

### Switch things from FamilyOS

Lights (and their brightness), switches, fans (on and off, the speed of a fan with a few, and its presets), humidifiers (on and off, target humidity and mode), on/off helpers (`input_boolean`), covers and water valves (and their position), locks, scenes, scripts, buttons, vacuums and media players (play, pause, power and volume), one by one:

1. In **Settings → Family → Home Assistant**, under **What to show**, tap the thing.
2. Turn on **Can be switched from FamilyOS** (off for everything at first). Until you allow it, a thing that can be switched says **Can be switched** on its row.
3. Optionally turn on **Ask before switching** (off for every item; FamilyOS does not guess). Use it for locks, garage doors and water valves: FamilyOS then asks first, e.g. "Unlock Front door?". Earlier items keep their choice.
4. Press **Save**.

The row on Today and on this page then has a switch (lights, switches, fans, humidifiers), **Open** / **Close** (covers; **Stop** while moving), **Lock** / **Unlock**, **Run** (scenes, scripts), **Press** (buttons), **Open** / **Close** (valves; **Stop** while moving), **Start** / **Pause** / **Send home** (vacuums), or **Play** / **Pause** / **Turn on** / **Turn off** (media players, by what they are doing now). The value says **Switching…** until the new state shows, usually in seconds.

**Good to know**
- Needs the role permission **Switch things through Home Assistant**: admins at first; give it under **Settings → Family → Roles**. Others see values, no switches.
- Family displays and the assistant never switch anything and cannot suggest it. A connected AI app ([MCP](mcp.md)) switches only the kinds of things its key was given (lights, plugs and switches, fans, media players, scenes, robot vacuums), as a suggestion or at once, never a lock, a garage door or a valve.
- The token can do more than FamilyOS allows: Home Assistant has no partial tokens, so it can switch and unlock everything its user can. Keep it safe and the user non-administrator.
- **Switched lately** (same page) lists the last 10: "Tom turned on Living room light", "Mara ran Movie night", "Tom unlocked Front door"; failures read "Could not switch Living room light" with who asked. Entries keep the name the thing had then, survive rename and removal, are kept about 3 months and are visible to everyone who can open the page. A display not allowed names says "Someone". A switchable thing also shows its own last 5.
- On failure the person sees "Could not switch …". **Token refused**: new token, **Change**. Thing gone from Home Assistant: remove or re-pick it. No answer: FamilyOS retries once, then gives up; it never switches later.

### Levels, positions and modes

A thing with more than on and off has a sheet: tap its name on Today. The row shows the state (**On · 60 % ›**) and keeps its own control. What the sheet offers comes from what Home Assistant reports for that thing.

| Thing | Sheet |
|---|---|
| Light that dims | **Power**, **Brightness** (1 to 100 %) |
| Cover, valve with a position | **Position** (0 to 100 %, **Closed** to **Open**) |
| Humidifier | **Power**, **Target humidity** (within its own limits), **Mode** |
| Media player with a volume | **Volume** (0 to 100 %); Play and Pause stay on the row |
| Fan | **Power**, **Speed** (two to six speeds), **Preset** |

Choosing is sent when you let go of a slider or tap a tile; the row says **Switching…** until the thing answers. With **Ask before switching**, the sheet has **Cancel** and **Set**, and nothing changes until **Set**. FamilyOS sends only values Home Assistant says the thing accepts; anything else is refused. **Switched lately** says, for example, "Tom set Kitchen light to 60 %".

### Thermostats

A thermostat is set, not switched, and has its own permission.

1. In **Settings → Family → Home Assistant**, under **What to show**, tap the thermostat.
2. Turn on **Can be set from FamilyOS** (off at first). Optionally turn on **Ask before switching**.
3. Optionally fill in **Allowed temperatures** (**From**, **To**; for example 18 and 24): nobody can set it outside this range from FamilyOS. Empty: the thermostat's own limits.
4. Press **Save**.

On Today the row reads as before (**Heating · 20.5° → 22° ›**); tap it for its sheet:

- **Mode**: the modes the thermostat has (**Off**, **Heat**, **Cool**, **Auto** …).
- **Target temperature**: **−** and **+**, one step a tap (the thermostat's own step, else 0.5°), sent a moment after the last tap. The buttons stop at the thermostat's limits and at the family's range. In a mode that keeps a range (heat and cool), the range is shown and changed in Home Assistant.
- **Preset**: the presets it has (**Eco**, **Away** …).

**Good to know**
- Needs the role permission **Set thermostats through Home Assistant**: admins and members at first, not children or guests; give it under **Settings → Family → Roles**. A child who has it stays within the family's range too.
- Family displays, the assistant and connected apps never set a thermostat. A connected AI app ([MCP](mcp.md)) may, when its key was given thermostats.
- **Switched lately** says, for example, "Tom set Living room to 22°".

### Alarm panels

An alarm panel is armed and disarmed with its own code, typed each time, and has its own permission.

1. In **Settings → Family → Home Assistant**, under **What to show**, tap the alarm.
2. Turn on **Can be armed and disarmed from FamilyOS** (off at first). There is no **Ask before switching**: the code is the check.
3. Press **Save**.

On Today the row reads as before (**Armed, away ›**); tap it for its sheet:

- What it is now, and since when, in the attention colour while it sounds or is about to.
- Disarmed: **Arm** with the modes the alarm offers (**At home**, **Away**, **Night**, **Holiday**, **Custom**). Anything else: disarm.
- The code: a keypad when the alarm's code is digits, a password field when it is any text. An alarm that arms without a code asks for it only to disarm. Typing on a keyboard works too.
- The button in the bar (**Disarm**, **Arm away** …) sends it. The sheet closes once Home Assistant has done it.

**Good to know**
- Needs the role permission **Arm and disarm the alarm**: admins only at first; give it under **Settings → Family → Roles**.
- The code goes straight to Home Assistant, which checks it. FamilyOS never keeps, logs or shows it: it is sealed in the one request that sends it and gone after.
- A wrong code says **Home Assistant did not accept the code** and how many tries are left. After 5 wrong codes in a row FamilyOS sends no code to that alarm for 5 minutes, and says when to try again; the alarm's own keypad still works.
- An order that waited more than a minute (FamilyOS was busy or Home Assistant did not answer) is not sent late.
- Family displays, the assistant and connected apps never arm or disarm an alarm, and FamilyOS never triggers one. A connected AI app ([MCP](mcp.md)) whose key was given **Arming the alarm** may arm it (without a code), never disarm it; such a key lasts at most 30 days.
- **Switched lately** says "Tom disarmed Alarm" or "Tom armed Alarm (Away)", and only to those who may see whether the alarm is on.

### Who is home

Today can show beside each name **Home**, **Away** or **At School**, from Home Assistant (its app or router). Only what each person chooses to share; nobody, admins included, can choose for another.

1. **Admin links people.** **Settings → Family → Home Assistant → People**: tap a member, choose who they are in Home Assistant (its **Settings → People**), **Save**. **Unlink** removes it. Each row shows what they share (**Shares nothing yet** at first).
2. **Each person chooses** under **Settings → You → Where I am**:
   - **Nothing** (start): nobody sees.
   - **Home or away**.
   - **Place**: the Home Assistant zone name (School, Work), else **Away**. Zones: Home Assistant **Settings → Areas, labels & zones**.

   Unlinked people see "Not linked to anyone in Home Assistant yet. Ask whoever set up Home Assistant."
3. **Displays**: **Show on family displays** starts off. When on, a display allowed to see who is home (**Settings → Family → Devices and displays**) shows them; when off, never.

**Good to know**
- Needs the role permission **See who is home** (every role at first; **Settings → Family → Roles**). Shown on Today in every style as the block **Who is home**, hideable under **What Today shows**.
- Live, at most about a minute old; nothing when Home Assistant is unreachable or does not know.
- FamilyOS keeps only who is linked to whom and each choice: no history, no places, no coordinates (discarded before anything else is read). The map stays in Home Assistant.
- The assistant and connected AI apps ([MCP](mcp.md)) are never told where anyone is.

### Notifications on your phone

FamilyOS can send notifications to the Home Assistant app on a member's phone, via your Home Assistant with the same token. The app must be set up on the phone first.

1. **Admin picks the phone.** **Settings → Family → Home Assistant → People**, tap a linked member. Under **Notifications**, choose a phone (the likely one is marked **Suggested**) or **None**, **Save**. Only linked members.
2. **Send a test** (same panel). Results: "Sent: check the phone", "This phone is no longer in Home Assistant" (choose another), "Home Assistant refused the token", "Could not reach Home Assistant".
3. **Each member turns it on** kind by kind under **Settings → Notifications** (off until then). Quiet hours and the other choices apply. Unlinked members see **Home Assistant app** there with a note that an admin can link them.

Texts go only to your Home Assistant, then through its push service to the phone. Its address must be the **IP address** or an `https` address.

### Not possible yet

- The assistant cannot know who is home or switch anything.
- No map, only a place's name.
- A thermostat's heat-and-cool range is shown, not set.
- Fans have no oscillation or direction, only speeds and presets.
- Lights have no colour or colour temperature, only brightness.
- Media players have no source or track, and covers no tilt.
- Setting a number or choosing from a list in Home Assistant beyond the ones above is not possible.
