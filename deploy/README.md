# Deploying YHAP LMS

## With Docker (recommended)

You need a Linux server (2 CPU / 4 GB RAM is enough to start), Docker with the Compose plugin, a domain name whose
DNS points at the server, and ports 80 and 443 open. Only Caddy is exposed; the website, API and database stay on
Docker's private network.

```sh
cp deploy/.env.prod.example deploy/.env.prod        # fill in every value (openssl rand -hex 48 makes good secrets)
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.prod up -d --build
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.prod ps
```

The first build takes several minutes (it downloads Chromium for certificate PDFs). On every deploy the `migrate`
job applies new database migrations and seeds roles, geography, the course and the first Super Admin; it never
overwrites passwords or lessons your editors changed. Open `https://<DOMAIN>` and sign in with `SEED_ADMIN_PHONE`.

**Change the first password** straight away: open **My account** (left menu → *My account*, or `/learn/profile`) and use *Change password*.

| Task | Command |
|---|---|
| Logs | `docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.prod logs -f api` |
| Update to a new version | replace the files, then run the same `up -d --build` command |
| Back up | `./deploy/backup.sh` (database + uploaded images; schedule it with cron, see the script) |
| Restore | `gunzip -c backups/db-STAMP.sql.gz \| docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.prod exec -T db psql -U yhap -d yhap_lms` into an empty database, and untar the uploads file into the `uploads` volume |

Notes

- **Copy backups off the server.** A backup on the same disk is lost with the server.
- **Identity pictures** live in the `uploads` volume under `identity/` (private, deleted after review). Keep that volume on an encrypted disk. `backup.sh` leaves that folder out on purpose, so a backup never keeps a picture that was meant to be deleted.
- **`TRUST_PROXY=2`** matches this layout (visitor → Caddy → website → API). It makes rate limits and audit logs see the
  real visitor address. Put another proxy (for example Cloudflare) in front and raise it to 3.
- **Certificate PDFs** use the Chromium installed in the API image. Build with `--build-arg WITH_CHROMIUM=false` to leave
  it out; the print view keeps working.
- **Data location.** The database and uploads live in Docker volumes on this server. Confirm hosting and consent rules
  with MoHFW / UNICEF before choosing where the server sits.
- Your own HTTPS certificate instead of Let's Encrypt: see the comment at the top of `deploy/Caddyfile`.

## Without Docker

```sh
npm run setup                                        # on the server
cp apps/api/.env.example apps/api/.env               # NODE_ENV=production, real secrets, SMS_DRIVER=http, WEB_ORIGINS, PUBLIC_WEB_URL, TRUST_PROXY=2
cp apps/web/.env.example apps/web/.env.local         # API_URL=http://localhost:4000
npm run db:deploy && npm run db:seed
npm run build
pm2 start "npm --prefix apps/api start" --name yhap-api      # PM2 on Linux; NSSM or a service wrapper on Windows
pm2 start "npm --prefix apps/web start" --name yhap-web
```

Put a reverse proxy (Caddy, Nginx or IIS) in front that serves HTTPS and forwards **everything** to the website on
port 3000. Do not expose port 4000: the website forwards `/api/v1` to it, which keeps the login cookies first-party.
Install Google Chrome or Microsoft Edge on the server and set `CHROME_PATH` if you want certificate PDFs.

## Heroku

The root `npm start` command runs both the API and Next.js web app in the web dyno. The API listens internally on port
4000; the web app listens on Heroku's assigned `PORT` and proxies `/api/v1` to `API_URL=http://localhost:4000`. Do not
set a fixed `PORT` config var; Heroku supplies it. Configure `DATABASE_URL` and the API secrets, set
`DEV_EXPOSE_OTP=false`, and use an HTTP SMS provider for production. This single-dyno setup shares resources between
both apps; for more capacity, deploy the API separately and change `API_URL` to its public base URL.

Add `DATABASE_URL` in the Heroku Dashboard under **Settings → Config Vars** using the database provider's current
connection string; do not commit it to the repository. After setting it, apply the schema with
`heroku run npm --prefix apps/api run db:deploy -a <app-name>`.
For this single-dyno setup, set `API_URL` to `http://localhost:4000`, set `DEV_EXPOSE_OTP` to `false`, and remove any
manually configured `PORT` variable. The Next.js rewrite destination is generated during `next build`, so trigger a
fresh deploy after changing `API_URL`; restarting the existing slug alone will not update it.

The Heroku launcher runs the API from `apps/api`, so the default `UPLOAD_DIR=./uploads` resolves to
`apps/api/uploads`. Heroku dyno filesystems are ephemeral: images added at runtime can disappear on dyno replacement or
restart. Use durable external file storage for ongoing uploads. Legacy static lesson/home images must also be present
under `apps/web/public` at their original paths; run `npm --prefix apps/web run assets:check` to find missing files.

## What has and has not been tested

The Docker files were written but could not be built in the environment they were prepared in (no Docker there).
What was checked without Docker, following the same steps the images use:

- production-only dependencies (`npm ci --omit=dev --ignore-scripts`) plus the compiled `dist/` start the API in
  production mode, sign in (argon2), render certificates with embedded Bengali fonts, hide Swagger, and never return the OTP code;
- the web app built with `NEXT_OUTPUT=standalone` runs from a bare folder, serves its pages and static files, and
  proxies `/api/v1` (including the login cookies) to the API.

Expect to fix small things the first time you run `docker compose up --build`.
