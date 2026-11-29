# Configuration

Most settings live in the app. The rest are environment variables the server reads at start.

**With Docker Compose**, `docker-compose.yml` passes only `FAMOS_BASE_URL`, `TZ` and `FAMOS_VERSION` through from a `.env` file next to it. Any other variable (`FAMOS_SETUP_CODE`, `FAMOS_TRUSTED_ORIGINS`, `FAMOS_TRUSTED_PROXIES`, `FAMOS_SECRET`, `FAMOS_AI_*` and the rest) needs a line under `environment:` in `docker-compose.yml`, for example:

```yaml
    environment:
      FAMOS_TRUSTED_ORIGINS: http://192.168.1.20:3000
```

Then run `docker compose up -d`.

| Variable | Default | Purpose |
|---|---|---|
| `FAMOS_BASE_URL` | `http://localhost:<PORT>` | The public address of this instance (cookies, origin checks, links). Must be HTTPS for phones |
| `FAMOS_VERSION` | `latest` | Compose only: the image version to run, for example `0.15` ([Update](install.md#update)) |
| `FAMOS_SECRET` | generated into `/data/secret` | At least 32 characters. Signs sessions and encrypts saved keys and passwords. It is never inside a backup; keep a copy ([Backups](backups.md#the-servers-key-file)) |
| `FAMOS_SETUP_CODE` | generated into `/data/setup-code` | The one-time code first-run setup asks for (8 to 100 characters) |
| `FAMOS_TRUSTED_ORIGINS` | – | Extra allowed origins, comma-separated |
| `FAMOS_TRUSTED_PROXIES` | – | Reverse proxies (IPs or CIDRs, comma-separated) whose `X-Forwarded-For` is believed, for sign-in rate limits. Set it behind Caddy, Traefik or nginx |
| `FAMOS_ROLES` | `api,worker` | Run the API (`api`), the background worker (`worker`), or both. A worker-only container listens on nothing |
| `FAMOS_DATA_DIR` | `./data` (`/data` in Docker) | Where the database, files, backups, packs and the generated secret live |
| `FAMOS_BACKUP_HOUR` / `FAMOS_BACKUP_KEEP` | `3` / `7` | Hour of the nightly backup and how many to keep ([Backups](backups.md)) |
| `FAMOS_BACKUP_PASSPHRASE` | – | Only for `restore` of an encrypted `.age` backup (otherwise it asks, or use `--identity <file>`) |
| `FAMOS_AI_PROVIDER` | – | `openrouter`, `ollama` or `openai-compatible`: one AI provider kept in line with these variables on every start (shown read-only in the app). Providers added in the app are separate |
| `FAMOS_AI_BASE_URL` / `FAMOS_AI_API_KEY` | the kind's default / – | That provider's address and key (stored encrypted) |
| `FAMOS_AI_MODEL` (and `_FAST`, `_VISION`, `_SMART`) | – | Its model for every role, or per role. Speech-to-text and search models are chosen in the app |
| `FAMOS_TELEGRAM_API_ROOT` | `https://api.telegram.org` | Address of the Telegram Bot API, for a family that runs its own Bot API server ([Telegram](telegram.md)) |
| `FAMOS_EXTENSION_INDEX_URL` | the official index | HTTPS address of a mirror of the official extension index, for a home without direct access to GitHub Pages. The index signature is still checked against FamilyOS's own keys, so a mirror cannot add a source of code |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Where the server listens |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. `trace` and `fatal` are accepted but act as `info`; any other value stops the server from starting |
| `TZ` | `UTC` (compose) | Time zone of the container; Node reads it, FamilyOS does not. The family's own time zone is set in the app |

## Good to know

- Providers set with `FAMOS_AI_*` apply on every start and cannot be changed in the app ([AI and privacy](ai.md)).
- `FAMOS_WEB_DIR`, `FAMOS_LANGUAGES_DIR` and `FAMOS_THEMES_DIR` tell the server where the app and the bundled language and theme packs are. The Docker image sets them; you rarely change them.
- `FAMOS_EMAIL_FAKE_DIR`, `FAMOS_NOTIFY_DELAY_MS` and `FAMOS_DEV_EXTENSIONS` exist for tests and development; the server refuses to start with any of them when `NODE_ENV=production` (the image sets it).
- Backups from a terminal: [Backups](backups.md).
- Everything else lives in the `famos-data` volume ([Install](install.md)).
