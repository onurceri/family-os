# Battery level

A wall tablet running full screen or in a kiosk app hides the system's status bar, so a charger that came loose goes unnoticed until the screen goes dark. This extension shows the tablet's battery in the top right corner of its family display ([Family displays](displays.md)). It is an extension an admin installs ([Extensions](extensions.md)).

It needs **https** and **Chrome or Android WebView** on the screen ([Limits](#limits)).

## Turn it on

1. **Settings → Family → Extensions**: tap **Battery level** under **Available**, press **Install**, then restart ([Restart](extensions.md#restart)).
2. **Settings → Family → Devices and displays**: tap the screen, tick **Show the battery level** under **What it may show**, then **Save**. For a new screen, tick it while you add it.

It is not ticked at first, on any screen. Tick it only on the screens that need it.

## What you see

| Mark | Meaning |
|---|---|
| A battery filled to its level, with the percentage | How full the tablet is |
| A lightning bolt beside it | It is charging |
| The whole battery in the warning color | 20% or less and not charging: plug it in |

It sits in the top right corner, which cannot be changed.

## Where it shows

A screen that shows the battery level always shows it on Today. The rest is chosen for the whole family under **Settings → Family → Battery level**, and open screens follow at once.

| Setting | At first | What it does |
|---|---|---|
| **On the pages the screen turns through** | On | Also on the screen's other pages, such as the next 7 days or the shopping list. |
| **Over the photo slideshow** | On | Also on the photos a screen shows when nobody touches it. |
| **While the screen is dark at night** | Off | Also during [sleep hours](displays.md#sleep-hours), dimmed on the black screen. It puts a little light in a dark room. A touch wakes the screen as usual. |

## Limits

- **https only.** At an address such as `http://192.168.…` the browser does not tell the level, so nothing is shown. See [HTTPS and phones](https.md).
- **Chrome and Android WebView only.** Safari (iPad, iPhone) and Firefox do not offer it.
- **A device without a battery** (a TV box, a mini PC) usually reports full and charging. Leave the tick off there.
- **The level stays on the screen.** It is not sent to the server, so there is no notification when it runs low, and Settings cannot show it.

Without the extension: a screen opened from the tablet's home screen usually keeps the system's status bar, with its battery, in view.

## I see nothing

1. Is **Battery level** installed, and has FamilyOS restarted since?
2. Is **Show the battery level** ticked for this screen?
3. Does the screen's address start with **https**?
4. Is its browser Chrome or Android WebView?
5. Is it missing only on the other pages, the slideshow or at night? See [Where it shows](#where-it-shows).
