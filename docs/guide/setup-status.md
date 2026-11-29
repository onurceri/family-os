# Setup status

**Settings → System → Setup status** (admins) lists what must be set up for FamilyOS to work fully. Each row says whether it is **Done** or **Missing** and, while missing, what stops working. A missing row has a button to the page where you put it right. The page only reads; nothing changes by itself. Today's first steps card links to it for a new family.

What is checked:

- **Secure address:** `FAMOS_BASE_URL` starts with `https://` and you opened this page through a secure connection. Without it phones cannot install FamilyOS or get its notifications, sharing and voice notes do not work, and AI apps cannot sign in from outside ([HTTPS and phones](https.md)).
- **AI provider:** a provider with a model is chosen under **Settings → AI** ([AI and privacy](ai.md)). Without it Quick add cannot read, the assistant cannot answer and search by meaning is off.
- **Off-site backup:** at least one backup copy is switched on ([Backups](backups.md)). Without it, if this device is lost, so is everything on it.
- **A trusted device for PINs:** at least one family device is trusted. Shown only when someone has a PIN. Without it no one can sign in with a PIN.
- **Notifications on phones:** at least one person has a phone or a [Telegram](telegram.md) account linked. Shown only with a secure address. Without it reminders reach no one's phone.

### Good to know

- Extensions add their own rows, the same ones Today's first steps show (for example choosing a place for the weather).
- A row's button appears only if your role may open the page it goes to.
