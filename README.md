# YHAP LMS

The Young Health Ambassador Programme site, rebuilt from the two static pages (`index.html`, `dashboard.html`) into a
database-driven LMS.

| Layer | Technology |
|---|---|
| API | NestJS 11, Prisma 7, PostgreSQL |
| Web | Next.js 16 (App Router), React 19, Chart.js |
| Auth | Phone + password with SMS OTP, httpOnly cookie sessions (web) or Bearer tokens (mobile) |
| Access control | Roles → permissions, optionally limited to a division / district |

What exists today: registration with OTP, the 24 modules and 130 lessons imported from your old `dashboard.html`
(editable in the admin panel, with draft → review → publish and version history), progress tracking, quizzes and the
final assessment, automatic certificates with QR verification and PDF, the oath step, role-based admin panel, and
dashboards by division, sex and age (plus a live public dashboard on the home page).

---

## 1. Run it on your computer (Windows, macOS or Linux)

You need **Node.js 22 LTS** (20.19 or newer works) and **PostgreSQL 16+**. Docker is optional.

```powershell
# 1. Create the database (or run:  docker compose up -d )
psql -U postgres -c "CREATE DATABASE yhap_lms;"

# 2. Install everything (root + api + web)
npm run setup

# 3. Configure
copy apps\api\.env.example apps\api\.env        # macOS/Linux: cp
copy apps\web\.env.example apps\web\.env.local
#    Open apps\api\.env and set DATABASE_URL (your postgres password), the two secrets,
#    and SEED_ADMIN_PHONE / SEED_ADMIN_PASSWORD (your first Super Admin).

# 4. Create the tables, then load roles, Bangladesh divisions/districts, your course and the helplines
npm run db:deploy
npm run db:seed          # add  SEED_DEMO=true  in apps\api\.env first if you want 600 fake learners for the dashboards

# 5. Start API (http://localhost:4000) and website (http://localhost:3000)
npm run dev
```

Open <http://localhost:3000>. API documentation (Swagger): <http://localhost:4000/api/docs>.

**Sign-ins**

| Who | Login | Password |
|---|---|---|
| Super Admin | the `SEED_ADMIN_PHONE` you set (default `01700000000`) | `SEED_ADMIN_PASSWORD` (default `ChangeMe123`, **change it**) |
| Demo learners (only with `SEED_DEMO=true`) | `demo1@demo.local`, `demo2@demo.local` … | `Demo12345` |

Remove demo data any time: `npm --prefix apps/api run db:clear-demo`.

**SMS codes in development.** `SMS_DRIVER=console` prints OTP codes in the API terminal and `DEV_EXPOSE_OTP=true`
also shows them on screen. Before going live set `SMS_DRIVER=http` and your gateway URL (see `apps/api/src/auth/sms/sms.provider.ts`).

### Copy your old images

Lessons point at the image files the old site used (118 files, for example `/globe.png`, `/image/nocturnal-emission.jpg`), and the
home page uses 17 more (`/ambassadors.png`, `/images/stages-bn.png`, `/images/hl-16263.png`, `/logos/logo1.jpg`, …).
Copy those files from your old website folder into `apps/web/public/`, **keeping the same sub-folders**, then check:

```powershell
npm --prefix apps/web run assets:check     # lists what is still missing
```

New images are uploaded from the admin panel (lesson editor, *Images*, or the picture picker on the home page) and stored in `apps/api/uploads/`.

---

## 2. Who can do what

| Role | Can | Limited to |
|---|---|---|
| **Super Admin** | everything, including roles and the audit log | – |
| **Admin** | users, content, quizzes, certificates, reports, site content, publishing | – |
| **Editor** | write modules, lessons and quizzes (with their correct answers), upload images, send lessons for review. **Cannot publish** | – |
| **Regional coordinator** | see learners (with contact details) and reports | a division / district |
| **Analyst** | dashboards and CSV reports, aggregated numbers only | everywhere or a division / district |
| **Learner** | own lessons, quizzes, oath, certificates | themselves |

Permissions (e.g. `lesson.publish`, `user.view_pii`, `certificate.revoke`) are what the code checks, never role names.
The matrix is on **Admin → Roles & permissions**; the source is `apps/api/src/rbac/permissions.ts`. Groups smaller than 5
are hidden from anyone without `user.view_pii`, and on the public dashboard.

**The learner journey** (matches the 9 steps on your home page): register → verify phone by SMS code → sign in → lessons
and a **quiz at the end of every module (80% to pass)** → final assessment (pass mark per course, attempts and time limit
per assessment) → completion certificate is issued automatically → take the oath (online, or recorded by staff in person)
→ final certificate (valid for the course's `validityMonths`, default 24). Certificates carry a serial
(`YHAP-2026-000123`) and a QR code to `/verify/<code>`.

### The admin panel

After signing in, staff land on **Overview**: one page with every kind of data the LMS holds (learners and their journey, registrations
by month, content and quizzes, learning activity, certificates, people and roles, the home page, the latest registrations, certificates
and activity, and system health). Each block appears only if the person's role may see it, and a regional coordinator's numbers
cover their region only.

**Website → Home page** edits everything on the public home page (the page you see at `/`), with no code:

- **Sections**: add, reorder (↑ ↓), hide or delete blocks. Types: hero banner, text with picture, cards (pillar / role / definition styles),
  steps, call to action, statistics dashboard, contact cards, logo row, and free text.
- **Items**: every card, step, paragraph, button, logo or number inside a section, each with its own icon (pick an emoji or type any),
  picture, colours, text in Bengali and English, link, and a show/hide switch.
- **Menu**: header links (with drop-down sub-links) and footer links. A link can point to a section (`#about`), a page (`/login`),
  a website (`https://…`), an email (`mailto:`) or a phone (`tel:`).
- **Footer**: logo rows and text blocks, in any number.
- **Header & SEO**: site name, small text, logo, language and dark-mode switches, default language, login button text, page title and description.
- **Dashboard numbers**: each number card, chart or highlight list either shows the numbers you type (as on your original page) or is counted
  live from the LMS (registered, certified, by division, sex, age and month). Very small groups are hidden for privacy.
- **Restore original**: puts the page exactly as it came from your `index.html` into your draft (publish it to make it live).

In titles and texts you can type `**words**` to highlight them and `[link text](https://example.org)` for a link. Nothing else
is treated as markup, so pasted text can never run as code. **Website → Images** is the picture library; **Website → Oath & certificate
text** edits the oath and certificate wording. Only Admins (permission `site.manage`) can edit the home page.

**Drafts and publishing.** Your edits are a draft: visitors keep seeing the last published page until you press **Publish**. A bar at the
top of the Home page screens shows whether you have unpublished changes. **Preview draft** opens the real page with your edits
(`/?preview=1`, for signed-in admins only, with a floating bar that says it is a draft). **Discard changes** puts the working copy back
to what is live, including hidden sections and items. The Overview page shows when the home page was last published and whether
changes are waiting. Every publish and discard is written to the audit log.

### Identity verification (step 2 of your journey)

Besides the SMS code, a learner can send a picture of an identity document (national ID, birth registration, student ID, passport or other)
from **Identity verification** in the learner menu. Reviewers check it in **Admin → Identity review**.

- **Who reviews:** the new permission `identity.review`. Admins have it, and **coordinators have it for their own region only** (a Sylhet
  coordinator never sees a Dhaka learner's document). Nobody can approve their own document.
- **What the reviewer sees:** the picture (with rotate and zoom) next to the learner's name, date of birth, area and institution. They approve,
  or reject with a reason that is shown to the learner (ready-made reasons in Bengali and English, or their own words). The queue shows the
  oldest first.
- **Privacy for young people's documents:** pictures are kept in a private folder with no public address; only reviewers of the right region can
  open them, and **every opening is written to the audit log**. A rejected picture is deleted at once; an approved one after a retention period
  (default 30 days, 0 = at once, set in the Rules card). Only the **last four characters** of the document number are stored. A learner can
  withdraw a waiting picture, which deletes it. The decision itself stays after the picture is gone.
- **The rule (off by default):** in the Rules card an Admin can require an approved identity **before the final assessment**. Learners then see a
  "Verify identity" button instead of "Start" until a reviewer approves.
- **After updating an existing installation** run `npm run db:deploy` (new table) and `npm run db:seed` (gives coordinators the new permission).

### Module quizzes

Every module can have one quiz.

- **Where the admin adds them:** *Admin → Quizzes* lists every module with an *Add quiz* button, and the *Course content*
  page has a *Quiz* button on each module. Editors write the questions (one right answer, several right answers, or
  true/false), tick the correct answers and can add an explanation that learners see after the quiz. An Admin publishes it.
- **When learners see it:** after they finish every lesson of the module (its menu entry and the module page show how far they are).
- **The rule:** a learner needs **80% correct answers** (fixed for every module quiz) and can **retake it as often as they
  like**. Until they pass, the **next module is locked**: its overview, lessons and quiz. The API enforces this, not just the
  menu. The final assessment opens after every module quiz is passed.
- **Good to know:** a module without a published quiz blocks nothing, and unpublishing a quiz opens the way again. Questions
  can be corrected later; learners who already passed stay passed. Optional settings: a time limit, and "questions per
  attempt" to draw a random selection from a larger bank so retakes differ.

---

## 3. Folder map

```
apps/api                  NestJS API
  prisma/schema.prisma    the data model (26 tables)
  prisma/migrations/      SQL that creates it
  prisma/seed*.ts         roles, geography, super admin, demo data, helplines
  src/auth                register, OTP, login, refresh rotation, password reset
  src/rbac, src/users     roles, permissions, staff accounts, learner list/export
  src/content             course/module/lesson CRUD, publish workflow, revisions, media
  src/learning            enrolment, progress, oath
  src/assessments         quiz authoring, attempts, grading
  src/certificates        issue, verify, HTML/PDF, expiry job
  src/analytics           funnel + by division/sex/age, public numbers
  src/site, src/audit     homepage content, audit log
  tools/                  extract-legacy.ts + import-legacy.ts, legacy-content.json (your 131 lessons)
  src/home                the home page: rules, defaults (from your index.html), API
  src/overview            the admin Overview endpoint
  src/identity            identity documents: upload, review, deletion
  test/                   79 tests against a real PostgreSQL
apps/web                  Next.js
  src/app/(site)          home, login, register, verify, admin/*
  src/app/(learn)         learner area, built on your original dashboard.css
  src/widgets             the ported interactive lessons (charts, diagram arrows)
  src/components/home     the public home page, built from the database
  src/components/admin    the pickers and editors used by the home page admin
  src/styles/home.css     your index.html styles, plus a few additions
legacy/                   your original index.html and dashboard.html
deploy/                   Dockerfiles, production compose file, Caddy (HTTPS), backup script, deployment guide
```

The learner area deliberately reuses the CSS from your old `dashboard.html` (`apps/web/src/legacy/`) so lessons look exactly
as before. The home page, sign-in pages and admin panel use a new stylesheet with the same colours.

### Re-importing the home page

The home page content came from your `legacy/index.html`. `npm run home:extract` (in `apps/api`) reads it again and rewrites
`src/home/home-defaults.json`; `npm run home:import -- --force` replaces the live home page with it (the same as *Restore original* in the admin).
The first `npm run db:seed` loads it once and never overwrites what you edited later.

### Re-importing the old content

`apps/api/tools/legacy-content.json` was produced by opening `legacy/dashboard.html` in a headless browser and rendering
every lesson. To redo it: `npm --prefix apps/api run legacy:extract -- ../../legacy/dashboard.html`, then
`npm --prefix apps/api run legacy:import -- --force`. Lessons already edited in the admin panel are never overwritten.
`m2-l3` ("Physical and emotional changes…") had no content in the old file, so it is imported as an empty **draft**.

### Interactive lessons

Three old lessons ran JavaScript from the old page. They are ported as React components in `apps/web/src/widgets/`:

| Lesson | What it is | How it is stored |
|---|---|---|
| Module 1, lesson 2 | Population pyramid (Bengali and English charts) | `<div data-widget="populationPyramid">` and `…EN` in the lesson HTML |
| Module 1, lesson 5 | Child-marriage bar chart | `<div data-widget="cmFigure4Chart">` |
| Module 24, lesson 2 | Communication process diagram arrows | drawn from the `comm-process-shell` markup |

To add another chart: write a component in `apps/web/src/widgets/`, register it in `registry.tsx`, and put
`<div data-widget="your-key" class="widget-slot"></div>` in the lesson HTML. Unknown keys show a "coming soon" note.
These parts do not run inside the editor's preview (it is script-free on purpose) but do for learners.

---

## 4. Going live checklist

1. `NODE_ENV=production` (the API then refuses weak secrets and `DEV_EXPOSE_OTP=true`).
2. Long random `JWT_ACCESS_SECRET` and `APP_SECRET`; change the Super Admin password.
3. Real SMS gateway (`SMS_DRIVER=http`), tested with a few real numbers. OTP requests are rate-limited per number.
4. HTTPS in front of both apps (the cookies become `Secure`). Put the website on one domain and keep `/api/v1` proxied
   through it (as `next.config.ts` does) so cookies stay first-party. Set `WEB_ORIGINS` to that domain,
   `PUBLIC_WEB_URL` for certificate QR codes, `TRUST_PROXY=1` behind Nginx.
5. Certificate PDFs need Google Chrome or Microsoft Edge on the server (`CHROME_PATH` in `.env`). The print view works without it.
6. Back up PostgreSQL daily and the `uploads/` folder.
7. Decide data-hosting and consent rules with MoHFW / UNICEF: learners are 10–24 and the content is health-related.

Docker files, a production compose stack, HTTPS with Caddy and a backup script are in `deploy/` (see `deploy/README.md`).
Without Docker: `npm run build`, then `npm --prefix apps/api start` and `npm --prefix apps/web start`.

## 5. Tests

Web app: `npm --prefix apps/web test` (37 tests: the diagram arrows, the sidebar and its lesson lists, the quiz screens, every kind of home page section, the mobile menu, and that both the learner area and the home page use only classes that exist in your stylesheets).

API: `npm test` runs the API tests (auth, content workflow, quizzes and the 80% module gate, certificates, role scoping,
analytics, CSV export, the home page admin, identity verification and the overview) against a real PostgreSQL. Create
an empty database ending in `_test` first (`CREATE DATABASE yhap_lms_test;`). Set `DATABASE_URL_TEST` in
`apps/api/.env` or your shell to its connection URL if its credentials or location differ from
`postgresql://postgres:postgres@localhost:5432/yhap_lms_test`. The test runner loads `apps/api/.env`; the ordinary
`DATABASE_URL` remains reserved for the application database. **The tests wipe the test database**, and refuse to run
against one whose name does not end in `_test`.

## 6. Not done yet (honest list)

- **Not run in a real browser here.** The web app compiles, builds, serves every page and talks to the API correctly
  (checked with HTTP requests), but I could not open it in a browser, so check the layout on a phone and a laptop.
- **PDF download** is implemented with headless Chrome but could not be run in the build environment (no Chrome). Try it once.
- **SMS gateway driver** (`SMS_DRIVER=http`) is a generic template; confirm it against your provider.
- **Upazilas** are not loaded (divisions and 64 districts are). The tables support them.
- **Identity documents are checked by people, not software.** A reviewer compares the picture with the name and date of birth. There is no automatic
  document reading, and learners are not sent an SMS when a decision is made (they see it on the *Identity verification* page). Pictures sit in
  `apps/api/uploads/identity/` with owner-only file permissions but are not encrypted by the application, so put that folder on an encrypted disk.
- **"Youth reached" (4.1 M) numbers**: the home page dashboard starts with the numbers typed on your original page. Switching a card or chart to *live* shows registered learners counted in the LMS; "youth reached" would need an outreach-reporting feature.
- **Publishing is all or nothing.** Publish puts the whole home page live at once; there is no per-section publishing and no history to roll back to (Discard changes returns to the last published version).
- **Home page content slips from the original** (now easy to fix in the admin): the English text of *Empowerment* and the Bengali text of *Leadership* repeat the *Advocacy* paragraph, one Bengali word starts with a stray letter ("অএকজন"), and a few English words run together ("skillsabout", "helpingyoung").
- **Oath wording** is placeholder text: replace it in Admin → Website → Oath & certificate text.
- The Docker files are untested (see `deploy/README.md`).
- Email is stored but nothing is sent by email; phone is the verified channel.
- Account lockout after repeated failed sign-ins is in memory (per server), not shared between servers.
