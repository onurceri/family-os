# Photos and weather

Family photos and a weather forecast for Today and for [family displays](displays.md). This is an extension that is installed for a new family and can be removed ([Extensions](extensions.md)). Admins set it up in **Settings → Family → Photos and weather**.

## Photos

1. Under **Photos**, press **Add photos** and choose JPEG, PNG or WebP pictures.
2. To take one off, press **Remove**, then **Remove for good?**.

**Good to know**
- Pictures are shrunk on your device first (longest side 1920 px), so details such as the location are dropped. The server removes them again, whatever sent the picture.
- They stay on your FamilyOS. A screen shows them only with **Show family photos on a display**.
- A photo fills its place on the screen when that trims only a narrow edge. One of another shape, such as an upright photo on a wide screen, is shown whole.
- 500 photos are kept. A screen cycles up to 200 of them in random order.
- Today shows one photo of the day, the same all day, to people who may see display photos.

## The slideshow

A screen without [pages](displays.md#pages) and without a touch for a while shows the family's photos. The photo takes about two thirds of the screen with nothing written on it. Beside it (below it on a phone or a screen held upright) a plain panel shows the clock, the date and the weather, then **Today**: up to five timed things from now, one line each, the next one marked, and "+N more". A thing stays listed until it ends. All-day things are one quiet line above the times.

- When today is finished, the panel shows the first things of **Tomorrow**. When nothing is planned today or tomorrow, it shrinks to a thin band and the photo takes the room.
- Without weather set, there is no weather line. Without photos, the screen shows a calm clock and the next things.
- The panel changes sides every half hour, so a fixed clock does not mark the screen.
- A touch returns to Today.
- **Start after (minutes)**: 1–240, 5 at first. **Each photo stays (seconds)**: 5–600, 30 at first. Saved when you leave the field.

A [family device](members.md#family-devices-and-pins) shows the same over the app, with photos only:

- It starts after **Start after (minutes)** and only when the family has photos and the signed-in person may see them. It waits while a dialog or side panel is open.
- A touch, click, key, mouse wheel or mouse move counts as use. A touch on the slideshow brings the app back exactly as it was and presses nothing; whoever was signed in stays signed in.
- Nothing shows while nobody is signed in. Personal phones and computers never show it.
- It is on for every family device. Turn it off per device in **Settings → Family → Devices and displays**, in the device's panel (**Photos when nobody is using it**).
- The tablet's own screen timeout must be longer than **Start after**, or the tablet sleeps before the photos show.

## Weather

Turn on **Show the weather on Today and on displays** and choose a **Place** (search, then **Use this place**). Setup offers it once after you create your account.

- Open-Meteo.com is asked for the forecast with only the place's coordinates, rounded to about 1 km. Its credit is shown on the screen.
- The sky behind the weather shows sun, clouds, rain, snow, storm, fog, or a clear night. It fills the weather block, and the whole screen in the slideshow without photos. It stays still when the device asks for less motion.
