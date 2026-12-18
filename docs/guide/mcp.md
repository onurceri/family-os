# Bring your own agent (MCP)

Connect an AI agent you already use (Claude, ChatGPT, Claude Code, Hermes Agent, Home Assistant's AI, any **Model Context Protocol** app) and ask it "what is on the calendar this week?" or "put milk on the shopping list".

> For FamilyOS showing Home Assistant's sensors, see [Home Assistant](home-assistant.md). A script or a program that is not an AI agent is a [connected app](connected-apps.md).

**Good to know**
- It never has more than you: it sees what you may see, in the areas open to the AI, and only what you open for its key. For each kind of thing (events, tasks, shopping, thermostats) you choose whether it may see it, suggest changes you approve, or make them at once (they can be taken back). Deleting and admin settings are opened one by one and only ever wait for a person's yes. It never sends anything outside, changes who may do what, approves suggestions, or sees passwords and keys. It cannot add photos or papers yet (an agent has no way to send a file), and it never chooses what only you choose, such as what the home may switch or what is shown about where you are.
- Its memory stays with the agent. Notes kept by the built-in assistant are never shared.
- Your agent connects to FamilyOS. FamilyOS never calls agents (no agent-to-agent protocol).

## Turn it on

An admin turns on **Settings → You → Connected apps → Allow AI apps to connect** (under **AI apps, for the whole family**). It asks to confirm, and offers **Undo**. The assistant (**Use your own AI agent**) and **Settings → AI → Usage & limits** link here. While it is off, no AI app works; [connected apps](connected-apps.md) are not affected.

There are two ways to connect:
- **[An app key](#connect-with-an-app-key)**: the app gets a key that works like a password. Any app that takes a header.
- **[Sign-in](#connect-by-signing-in)**: the app sends you to a FamilyOS page and you decide there. Claude, ChatGPT, Claude Code, Home Assistant.

## Connect with an app key

1. In **Connected apps**, press **Connect an AI app**. It opens a page of its own. Only admins see it while AI apps are off.
2. Give it a **Name** ("Claude Desktop on my laptop") and **Valid for** (30, 90, 180 or 365 days; 90 by default).
3. Under **What this app may do**, open an area (Calendar, Lists…) and choose for each kind of thing in it: **Off**, **See**, **Suggest** or **At once** ([what each means](#what-the-app-can-do)). Everything starts off. **N actions** beside a thing lists exactly what it opens. On a phone each thing is one row: tap it to choose. **What this key allows** below sums it up. At least one thing must be open. Press **Create app key**.
4. Under **Which app?**, pick the app and press **Copy**. The block holds the address and the key. The key is shown **once**.
   - **Claude Desktop:** Settings → Developer → **Edit config**, add the block, restart Claude. Needs [Node.js](https://nodejs.org) (`npx mcp-remote`).
   - **Claude Code:** run the two lines once in a terminal. The first keeps the key in a variable (`FAMOS_KEY`), so the `claude mcp add` command line itself holds no key.
   - **Other apps:** add the block where the app lists MCP servers, or enter the address and header one by one ([by hand](#for-developers)).
5. Press **I have copied it**. You are back on **Connected apps**.

**Good to know**
- Creating keys needs the **Connect AI apps with their own app key** permission. Admins and members have it, supervised members and guests do not; change it in **Settings → Family → Roles**. A key stops when its owner's role loses it.
- Keys are made after a password sign-in. A PIN sign-in shows a note instead.
- A key stops when it expires, is revoked, or its owner signs out everywhere, changes password or is archived.
- **My AI apps** lists your keys and sign-ins (marked **Signed in**): each row says what it opens ("Calendar: Events (Suggest) · Lists: Shopping (See)"), until when, and when it was last used. Tap a row to see everything it may use; **Revoke → Revoke now** there ends it at once. To change what a key may do, make a new one and revoke the old. Admins revoke others' under **Other people's AI apps**.
- Up to 20 working keys per person. A lost key cannot be shown again: make a new one and revoke the old.
- Keys start with `famos_`. Treat one like a password.

## Connect by signing in

An admin turns these on in **Connected apps**, under **AI apps, for the whole family**:

| Switch | Default | Notes |
|---|---|---|
| **Let AI apps sign in with a FamilyOS account** | off | Needs **Allow AI apps to connect**, and a family address (`FAMOS_BASE_URL`) with no path, like `https://family.example.com`. |
| **Let AI apps register themselves** | off | Only for apps that cannot sign in otherwise. You still decide on every sign-in. |
| **Allow on this home network without https** | off | For a plain `http` family address. Tokens then cross your network unencrypted. Turn it on **before** the sign-in switch. Works for Home Assistant. Claude Code and other apps built on the official MCP kit still need https, except on `localhost`. |

**Which apps work how**

| App | How |
|---|---|
| Claude, ChatGPT | Add `https://<your FamilyOS address>/mcp` as a connector. The address must be https and reachable from the internet. |
| Claude Code | The same address. https, or any address on the same computer (`localhost`). |
| Home Assistant | Set it up first as an app of its own ([below](#home-assistant)). Works over http with the switch above. |
| Apps that can only register themselves | Turn on **Let AI apps register themselves**. |
| Apps that take only a key | Use an [app key](#connect-with-an-app-key). |

### Claude, ChatGPT and Claude Code
- **Claude** (web, desktop, phone): **Settings → Connectors → Add custom connector**, name it, enter the address, **Add**. Sign in in the browser and press **Connect**.
- **ChatGPT**: **Settings → Apps**, turn on developer mode if your plan asks, **Create app**, enter the address, sign in the same way.
- **Claude Code**:
  1. `claude mcp add --transport http --scope user familyos https://<your FamilyOS address>/mcp`. `--scope user` works in every folder; without it, only in this folder; `--scope project` shares it in `.mcp.json`.
  2. Start `claude` (the first run in a folder asks to trust it).
  3. Run `/mcp`, choose **familyos**, authenticate. `claude -p` cannot sign in.

### Home Assistant
This connects Home Assistant's AI (Assist). To use the family calendar and lists in Home Assistant itself, see the integration in [Home Assistant](home-assistant.md#familyos-in-home-assistant).

If your family address is `http`, turn on **Allow on this home network without https** first.

1. In **Connected apps**, press **Connect an AI app → Home Assistant (sign-in)**. Use Home Assistant's IP address (`http://192.168.1.20:8123`), not `homeassistant.local` ([why](home-assistant.md#connect-home-assistant)); leave it empty for its cloud link. Press **Set up**. Copy the **client ID**, the **client secret** (shown once) and the address ending in `/mcp`.
2. In Home Assistant, **Settings → Devices & services**, add **Model Context Protocol** (not "… Server"). Enter the address ending in `/mcp`.
3. Enter a name, the client ID and the secret, and press **Add**. It returns to the address step.
4. Submit the address again, choose **Use existing credentials**, press **Open website**.
5. In FamilyOS, choose **Read only** or **Read and suggest changes**, and press **Connect**.
6. my.home-assistant.io asks once for your Home Assistant address (the IP) and to link the account. This step needs internet.
7. Keep the Home Assistant tab open until it shows **Success**. Closing it earlier makes no entry.

Only the person who set it up can connect it, and it acts as them. When a sign-in ends, Home Assistant shows a card: repeat from step 4. Connecting again ends the earlier connection; delete the older entry in Home Assistant. **AI apps you set up for sign-in** lists these apps; **Remove** also disconnects.

### The sign-in page
**Connect <app> to FamilyOS?** shows:
- who it works for: always you (**Not you? Sign out** switches account);
- where the sign-in returns, in bold;
- who the app is:
  - **Identified by its address** is read from the app's own site;
  - **This app registered itself** is shown in a warning colour, because no one can check it;
  - an app you set up shows the date it was set up;
- **Read only** or **Read and suggest changes**, then the same choice per kind of thing as for an app key. Everyday things start at what the app asked for; warned things, deleting and admin settings start off. You can give less than the app asked for, never more.

**Connect** lets it in; **Cancel** turns it away.

**Good to know**
- Signing in needs a password sign-in. A PIN shows **Sign in with your password to connect an AI app**. Displays and connected apps can never decide.
- Never decide on the name alone: an app names itself. A return address different from the app's own, or `localhost`, gets a warning. FamilyOS never loads an app's logo.
- A connection ends after 90 days unused, on **Revoke**, when its sign-in is used twice, or on a restore from backup. You are told when one connects and when FamilyOS ends one.
- Connecting the same app again replaces the earlier connection once the app finishes signing in; until then the earlier one keeps working.
- Behind a reverse proxy, pass through `/mcp`, `/.well-known/` and `/oauth/`. An address with a path (`example.com/family`) cannot sign in.

## For developers

An app key is a bearer token. The settings for an **MCP server over HTTP with a custom header**:
- **Address:** `https://<your FamilyOS address>/mcp` (the page shows yours)
- **Header:** `Authorization: Bearer famos_…`. A token in the address (`?token=…`) is refused.

The **Which app?** list under **Connect an AI app** writes the block for Claude Desktop, Claude Code and others with your address and key already in it.

### An agent in the cloud
A hosted agent needs a route in. Open only `/mcp`, for example with a [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) (no router port is opened) whose rule sends only the path `^/mcp` to FamilyOS and answers everything else with 404. Tailscale Funnel works too, but it opens the whole port. Once `/mcp` is public, the key is the only lock:
- open only the things it needs, start with **See**, and a short **Valid for**;
- revoke a key as soon as you stop trusting where it is kept;
- check **See what the AI did** for unexpected calls.

An agent outside your home network needs [HTTPS](https.md).

## What the app can do

- **Read**: what the areas you opened hold, and [Search](search.md) when it is set up.
- **Today**: the date, time and weekday in the family's time zone. It also gets this week's first and last day, and the weekday of each day from a week ago to two weeks ahead. The agent is told to ask again, because a connection can stay open past midnight.
What it may do is chosen per kind of thing when the key is made:

| Level | What it means |
|---|---|
| **Off** | The app does not see it at all. |
| **See** | It reads it: events, open tasks, the shopping list, what is due. |
| **Suggest** | It also suggests changes: add events, tasks, shopping items, change a chore and more. Each suggestion waits in Quick add under **For you to check**, grouped by app ("Claude", or "Ada via Claude"). The notice that one waits names the app. |
| **At once** | Only for changes that can be taken back: the change happens right away, is kept in the history and can be undone. |

- A thing marked with a warning (subscribed calendars, points and rewards, papers, Home Assistant's setup) goes at most to **Suggest**, and asks you to confirm when you open it.
- Each area has one **Delete and remove** switch for every delete in it, also the ones that go to the trash. It asks to confirm, and every delete waits for your yes.
- **My own settings** is an area too: your language, look, Today and notification choices.
- **Family administration** lists what only admins change: family settings and look, displays and devices, AI settings, backups and email, extensions. An app may only suggest these, and an admin decides each one.
- **Home Assistant** (when installed) is opened per kind of thing: thermostats, lights, plugs and switches, fans, media players, scenes and scripts, robot vacuums, and arming the alarm (never disarming). Each is off until you choose **Suggest** or **At once**, and you answer for what the app switches. Locks, garage doors and valves are never switched by an app. A key that may arm the alarm lasts at most 30 days.
- Some things no app ever does: change members, roles or apps, approve or edit suggestions, turn auto-approval or AI access on, or see passwords and keys.
- Points for a chore the app ticks wait for a person's approval.
- **Its suggestions**: what became of the ones made through this key (waiting, approved, turned down, taken back) and who decided. Suggestions from anywhere else are not listed.
- Areas set **off** or **local only** for the AI are unavailable ([AI and privacy](ai.md)).
- **People**: only when **Send names and descriptions** is on in **Settings → AI**.
- Records are named by short references (`vehicle:3fa9c1b2d4`), never internal ids. A reference stays the same for one key and differs between keys.

## Limits and records

- 60 requests per minute per key. Repeated wrong keys are slowed down.
- Every call appears in **Settings → AI → Usage & limits → AI activity**, with the key's name and the areas it touched. Only this metadata is kept, never questions or answers.
- Keys, requests and results are never logged.

## If something goes wrong

| What you see | Why |
|---|---|
| 404, or Claude Code's `ENDPOINT_NOT_FOUND … MCP endpoint not found` | AI apps are off, or (under `/.well-known/` or `/oauth/`) sign-in is off |
| 401 | Key wrong, expired, revoked, or sent in the address |
| 403 | Your role may no longer connect AI apps |
| 429 | Too many requests or wrong keys: wait a minute |
