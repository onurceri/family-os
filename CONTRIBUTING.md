# Contributing to FamilyOS

Thank you for helping. FamilyOS is a family organizer that people run at home, so the bar is:
it keeps working, it keeps the family's data safe, and it stays small enough to maintain.

## Before you start

- **Bugs**: open an issue with the bug report form. Security problems are different: report them
  privately (see [SECURITY.md](SECURITY.md)).
- **Features**: open an issue with the feature request form and describe the family situation it
  helps with before writing code. A short discussion first saves a rewrite later.
- **Small fixes** (typos, docs, an obvious bug) can go straight to a pull request.

## Set up

Requirements: Node.js 26.15 or later (below 27, see `engines` in `package.json`) and pnpm 12. The pnpm version is pinned in `package.json`;
run `npm install --global corepack && corepack enable` (Node.js 26 no longer ships corepack), or use `npx pnpm@12.30.1` in place of `pnpm`.

```bash
pnpm install
pnpm dev          # API on :3000 and web on :5173 (proxies /api)
```

The web dev server proxies `/api` to `http://localhost:3000`; if you run the server on another port,
start the web app with `FAMOS_API=http://localhost:<port>`.

Open http://localhost:5173 and follow the setup link printed by the server.
`pnpm build` builds the web app, the bundled server and the extension packages.

FamilyOS is TypeScript end to end: Hono, Kysely on SQLite and better-auth on Node.js; a SvelteKit
SPA with Tailwind and shadcn-svelte; i18next; the Vercel AI SDK.

## Check your change

Run these before you open a pull request; CI runs the same:

```bash
pnpm lint         # Biome, Prettier (.svelte), dependency-cruiser
pnpm typecheck
pnpm test         # unit and integration tests on in-memory SQLite
```

- Every action and route has tests (`createTestKernel` from `@famos/testing`). Tests never call a
  real AI provider; use the scripted fake model.
- After changing routes, run `pnpm gen` and commit what it writes: `openapi.json`, `packages/api-client`, and each extension's `openapi.json` and `src/web/api.gen.d.ts`.
  Never edit generated files by hand.
- `pnpm e2e` runs the small set of end-to-end flows in Playwright (run
  `pnpm --filter @famos/e2e exec playwright install --only-shell chromium` once). Add an e2e test
  only for a new essential flow or security boundary.
- For UI changes, look at the page at phone width (~400 px) and on a wide screen, by day and by
  night. `pnpm sweep` takes screenshots of every page.

## The rules, in brief

[AGENTS.md](AGENTS.md) is the checklist (for people and for AI coding agents), and
[docs/architecture.md](docs/architecture.md) explains each rule and why it exists. The most
important ones:

- **Extensions never import each other's internals.** They talk through actions, events and
  typed ids; tables are prefixed with the extension id. dependency-cruiser enforces the
  boundaries.
- **Every state change is an action** (`defineAction`); permissions and approval are enforced by
  the action runner, not in route handlers.
- **Access is capabilities, never role names.** Never assume a household shape.
- **AI does not change data directly.** What the AI proposes becomes a draft a person approves.
  Model calls run only in background jobs.
- **Migrations are hand-written, forward-only and expand-only.** Never edit a released migration.
- **Region-neutral and language-neutral.** No country-specific presets or defaults; English only
  in code, other languages as packs; dates and numbers use the family's region format.
- **Style only through tokens**, and follow the [design system](docs/design/design-system.md).
- **Comments explain themselves** and never cite documents, plans or decision records.

A change to a rule is welcome when it is deliberate: open an issue first, and update
architecture.md and AGENTS.md in the same pull request.

## Pull requests

- **Keep them small** and about one thing. Do not refactor unrelated code in the same change.
- **Commits follow [Conventional Commits](https://www.conventionalcommits.org/)**:
  `feat(calendar): …`, `fix(core): …`, `docs: …`. Release notes are generated from `feat` and
  `fix` messages, so write them for the people who use FamilyOS, and mark breaking changes with
  `feat!:` or a `BREAKING CHANGE:` footer.
- Dependencies are pinned to exact versions. Explain why a new dependency is needed and check its
  maintenance; small, low-churn packages are preferred.
- Describe what you tested in the pull request.

By contributing you agree that your contribution is licensed under the project's license,
[AGPL-3.0-or-later](LICENSE).

## Good first contributions

- **A language pack.** Translate FamilyOS into your language without touching code:
  `pnpm lang:template <code>` writes a pack from the English catalogs, `pnpm lang:check <dir>`
  reports what is missing. See [Languages](docs/guide/languages.md). A bundled language must be
  complete: the app's strings in `languages/<code>/app.json`, each extension's in its own
  `src/messages/<code>.json`.
- **A theme pack.** A palette is a `tokens.json` of colour values (and optional fonts), checked
  for contrast with `pnpm theme:check <dir>`. See [Appearance](docs/guide/appearance.md).
- **The user guide.** If something in [docs/guide](docs/guide/README.md) was unclear when you set
  FamilyOS up, a pull request that makes it clearer helps the next family.

## Writing a guide page

A page is read by someone in the middle of setting something up. Help them find the step, the setting or the limit
they need, and stop.

- **Start with what it is for**, in one or two sentences. Send readers looking for something else to the right page in
  a short quote.
- **Steps are numbered** and name the exact place and words on screen (**Settings → Family → Extensions**). One action
  per step.
- **Use a table** when several things are compared on the same points: switches and their defaults, which apps work
  how, symptoms and fixes.
- **Collect the rest in "Good to know"**: one short line per fact (a limit, who may do it, when something stops).
- **Keep every concrete fact**: names of settings and buttons, numbers and limits, who may do what, what is kept or
  sent where, commands, and every warning about data or privacy. Shorten the sentence, not the fact.
- **Leave out** reasons why the software is built a certain way (they belong in
  [architecture.md](docs/architecture.md)), repeats of a warning that has its own page (link to it), and introductions
  or summaries of what the page is about to say or just said.
- **Say it once.** If two pages need the same explanation, one page explains it and the other links there.
- Write plain English for someone who is not a developer. Developer details go last, under **For developers**.
- Keep the headings that other pages link to (`page.md#heading`), or update those links in the same change.
- Add a new page to the list in [docs/guide/README.md](docs/guide/README.md), under the heading it fits.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). Be kind; families of every
shape use this.
