# FORGE Athletics

A local fitness studio and membership application for a fictional training space in Bengaluru. Members reserve classes, trainers record attendance and administrators manage the schedule. All prices are in INR. The checkout is simulated and never requests card information.

![Desktop homepage](docs/home.png)

## Run locally

This Windows checkout has a project-specific PostgreSQL instance, an ignored .env and installed dependencies. Run **start-local.cmd** from the repository, then open [the site](http://127.0.0.1:5175/) or [the demo selector](http://127.0.0.1:5175/demo). The [health endpoint](http://127.0.0.1:8789/api/health) checks PostgreSQL. Use **stop-local.cmd** to stop services tracked by this launcher. Logs and process IDs live in .local. Existing listeners are checked before startup. A conflicting port must be freed or reconfigured. Never point the launcher at a production database.

For a clean checkout, install Node 22.12 or newer, pnpm and PostgreSQL. Create a dedicated empty development database. Copy .env.example to .env and set DATABASE_URL to the connection string. The embedded Windows binaries and database are local only. With an external database, start it before running these commands.

    pnpm install
    pnpm db:migrate
    pnpm db:seed
    pnpm local

Both database commands run the same repeatable schema and seed setup. Startup also runs setup. The normal launcher builds and serves a compressed, cached preview on port 5175. Run stop-local.cmd before switching modes. Use pnpm dev to run Vite with live refresh instead. Restart the API after changing server code. The working tree includes the existing local PostgreSQL 19 beta binaries and data under ignored .local. On a new machine use your own PostgreSQL instance. The start script waits for PostgreSQL to accept a query, then checks the API and site.

### Staff access

For local staff access, create a dedicated account, verify it via the URL in .local/api.log, then use the local terminal command below. The utility only accepts a local PostgreSQL URL and revokes sessions for the changed account. Use an existing studio coach ID for the final argument of the trainer command.

    pnpm staff staff@example.com admin
    pnpm staff coach@example.com trainer 0
    pnpm staff staff@example.com member

Demo dashboards require no credentials. Each demo is isolated, so requests cannot be transferred between separate demo accounts. Use regular accounts for multi-user workflows. Private training can be requested within the opening hours set under Settings. It reserves credits for pending bookings and consumes them for approved visits. Cancellation releases the credit. No payments are transmitted.

## Explore

Open /demo and choose a role. The demo signs you into a fresh, isolated space for two hours. Reset demo creates another sample space. Demo members have an Elite plan with attendance history and reward points. Choose an open session under Schedule and confirm it. A confirmation follows, and the check-in pass can be opened when it is needed. Open the booking again to download a calendar file, move it or cancel it. Trainers can view their assigned classes and check in participants. Administrators can schedule a class, cancel a session, review attendance and freeze or resume memberships. Sign out before returning to regular accounts.

Regular signup starts a seven-day trial unless coming from paid checkout. Verification and password-reset links go to .local/api.log when using the launcher. Treat the log as private. The test discount is FORGE10. Activity summaries use the selected space. Badge colour and the light or dark theme are device preferences stored in local storage.

![Phone layout](docs/mobile.png) ![Date picker](docs/calendar.png)

## Code and architecture

- apps/web/src contains React, React Router, TanStack Query, Motion, React Hook Form and the custom controls. Vite runs Tailwind through PostCSS.
- apps/api contains Hono routes, cookie authentication, Zod validation, the booking service, query layer and SQL migration. Drizzle runs the migration and postgres.js runs parameterized queries and transactions.
- apps/api/app.ts is the API without a server. index.ts runs it on Node, adds compression and applies migrations. worker.ts runs it on Cloudflare, with socket.ts reading from the database in large pieces. runtime.ts holds the database client, site address and mail sender for both. migrate.ts holds the schema setup.
- scripts/local.mjs starts the local services. tests contains Vitest, Chrome and API checks.

```mermaid
flowchart TD
  Browser --> Vite
  Vite -->|/api| Hono
  Hono --> Auth
  Hono --> Bookings
  Auth --> PostgreSQL
  Bookings --> PostgreSQL
```

```mermaid
erDiagram
  ACCOUNTS ||--o{ TOKENS : owns
  ACCOUNTS ||--o{ MEMBERSHIPS : buys
  PLANS ||--o{ MEMBERSHIPS : defines
  COACHES ||--o{ SESSIONS : leads
  PROGRAMMES ||--o{ SESSIONS : schedules
  ACCOUNTS ||--o{ BOOKINGS : reserves
  SESSIONS ||--o{ BOOKINGS : holds
  BOOKINGS ||--o{ LEDGER : records
  MEMBERSHIPS ||--o{ LEDGER : funds
  ACCOUNTS ||--o{ CHALLENGES : joins
  ACCOUNTS ||--o{ EVENTS : receives
```

Passwords use bcrypt, hashed by PostgreSQL through pgcrypto from a SHA-256 digest, so the database never receives the password. Older scrypt hashes are replaced at the next sign-in. Sessions use opaque HttpOnly cookies with server-side token hashes. On requests the API resolves the role and space from the cookie. Regular accounts and each demo use separate namespaces. Programme and coach definitions are shared.

All schedule timestamps are timezone-aware and displayed in Asia/Kolkata. A daily task extends the studio schedule through 42 days ahead. A transaction-scoped advisory lock serializes changes within a space. Booking checks time, membership, the applicable 30-day credit period, duplicates, schedule overlap and capacity. Full sessions queue members without debiting them. Cancellation at least two hours in advance restores credit. The first eligible waiting member is promoted automatically. Class cancellation refunds everyone. Ending a plan or deactivating a member cancels their upcoming bookings and offers the seats to the waitlist. Moving to another time is atomic. Check-in QR links require staff authorization and point to the local site.

## HTTP interface

GET /api/state returns the role-filtered application data. GET /api/roster returns bookings to staff, as arrays of id, account, session, status, rating and hidden. GET /api/pass/:booking returns the current member's confirmed SVG pass. GET /api/checkin/:pass returns the booking behind a pass to staff. POST requests use JSON and the X-Forge header set to 1. Validation failures return an error message.

| POST route | Input |
| --- | --- |
| /api/auth/signup, /api/auth/login | email, password, name for signup, optional remember |
| /api/auth/forgot, /api/auth/reset, /api/auth/verify | email for forgot, code for verification or reset, password for reset |
| /api/auth/demo, /api/auth/logout | role for demo, empty object for logout |
| /api/plan | plan, months, optional coupon |
| /api/freeze, /api/resume, /api/end | optional account for administrators |
| /api/book, /api/cancel | session id as id, optional from for moving a reservation |
| /api/create, /api/close | programme, room, starts and capacity for creation, id for cancellation |
| /api/attend, /api/checkin | id, booking and status for attendance, pass for QR check-in |
| /api/profile, /api/rate, /api/challenge | name and goal, session id and rating, or challenge goal |
| /api/auth/resend | empty object, sends the verification link again |
| /api/contact | message, plus email for guests |

## Verification

    pnpm check
    pnpm build
    pnpm test
    pnpm e2e
    node tests/smoke.mjs
    node --env-file=.env tests/race.mjs
    node tests/visual.mjs

Browser checks use installed Chrome. Start the stack first for integration and visual tests. The race test creates a disposable space, competes for the last seat and verifies promotion order. The visual script refreshes screenshots in docs. Additional checks are available below.

    node --env-file=.env tests/account.mjs
    node --env-file=.env tests/operations.mjs
    node --env-file=.env tests/rules.mjs
    node --env-file=.env --import tsx tests/cpu.mjs
    node tests/layout.mjs
    node tests/speed.mjs

The account script expects local verification and reset links in .local/api.log. The operations script checks scheduling conflicts, atomic recurrence, credit adjustments, discounts, staff access, private bookings, QR rejection and demo isolation. The rules script checks plan changes, freezes, refunds, rewards, invitations and replies. Set API_PORT and WEB_PORT to run the scripts against another copy of the app. Layout checks visit eight widths from 320 to 1920. The speed script measures a fresh Chrome context on loopback. Results vary with hardware and load.

## Local limitations

The API runs on Node locally and on Cloudflare Workers when hosted. The hosted copy is at https://forge.gautamgoklani.com. Bot protection such as Turnstile is not included. The built frontend lives in apps/web/dist. No external accounts or deployment are required locally.

## Operations guide

Use the dashboard sidebar for staff tasks. On mobile swipe the horizontal navigation. Schedule supports day and week views. Add class or block creates single classes or atomic daily or weekly series of up to 12 occurrences. Select an individual class to edit it, review the roster or process attendance. Capacity increases promote eligible waiting members. The overview lists past classes that still need attendance. Use Bookings to move, cancel or export reservations and Members to add people, assign plans or record manual credit changes. Adding a member or inviting staff creates a one-time link to send them, valid for seven days. Staff changes access for trainers and administrators. Inbox stores replies to enquiries. Members see them in their notifications, and replies to guests open in an email app. Trainer availability is submitted for review. Explicit time blocks enforce unavailability. Programmes, coaches, prices, offers, achievements, announcements and studio details use space-specific settings.

| Additional API paths under /api | Purpose |
| --- | --- |
| configure | Change space settings, programmes, coach profiles, offers, badges and plans |
| edit, block, unblock | Schedule changes and unavailability |
| request, respond | Private appointments, availability and change requests |
| access, credit | Member account status and adjustment ledger |
| notify, resolve, moderate | In-app announcements, enquiry resolution and review visibility |
| preferences, seen, revoke, auth/password | Profile preferences, notifications and device security |
| note, referral | Personal training journal and referral points |
| redeem | Swap reward points for a class credit (200) or private session (400) |
| invite, staff, reply | Invitations, staff access and enquiry replies |

These POST endpoints require the same session and JSON header as the core API. See packages/shared/rules.ts for the validated form payloads. The second migration adds studio_config, requests, blocks, audit, referrals and schedule_seed. The third adds rewards, the paused time and billing cycles of memberships, and enquiry replies. Data files and local mail logs must remain outside version control.

## Hosting

Vercel serves the site, Cloudflare runs the API and Neon holds the database. vercel.json forwards /api to the Worker, so the browser sees one address and sign-in cookies need no cross-site settings. Vercel builds each push to main. The API is published separately with pnpm worker:deploy.

Vercel adds a shared PROXY_KEY to forwarded requests. The Worker trusts the visitor address from Vercel only when that key matches, so throttling counts each visitor separately. Store the same random value in both places and redeploy the site after changing it:

```powershell
npx wrangler@4.172.1 secret put PROXY_KEY
npx vercel env add PROXY_KEY production --sensitive
```

Deploy the site through GitHub. A direct vercel deploy from this folder tried to upload the ignored .local folder.

## Cloudflare Workers

The Workers free plan allows 10 ms of CPU per request. Waiting for the database does not count. To stay inside it, PostgreSQL builds the JSON and hashes passwords, staff bookings have a separate request, and compression is left to Cloudflare. tests/cpu.mjs measures each kind of request and fails above 10 ms. Admins and trainers see bookings from the last 90 and 30 days.

worker.ts passes every /api request to one Durable Object, which keeps its database connections open between requests. A plain Worker would have to reconnect each time, and that alone used about 12 ms here. One object serves the whole studio, so throttling is exact. Connections close after a minute without requests. An hourly job extends the schedule and removes demos older than three hours. Cookies are marked secure whenever the site address starts with https.

Try it locally with the Forge database running. The first run downloads Wrangler.

```powershell
pnpm worker
```

This serves the API on port 8787. To use the site with it, start Vite with API_PORT set to 8787.

### First deployment

You need a Cloudflare account and a hosted PostgreSQL database with the pgcrypto extension. In wrangler.jsonc, set DB_REGION to the area nearest the database (apac, weur, eeur, enam, wnam, sam, oc, afr or me). It only takes effect the first time.

1. Create the tables from your computer, using the direct connection string of the database rather than a pooled one. This also sets the database clock to India time and fills the first weeks of classes.

```powershell
$env:DATABASE_URL='your connection string'; node --import tsx apps/api/setup.ts
```

2. Sign in to Cloudflare and register the database. Caching must be off, or members would see old bookings. Put the id it prints into wrangler.jsonc.

```powershell
npx wrangler@4.172.1 login
npx wrangler@4.172.1 hyperdrive create forge --caching-disabled --connection-string="your connection string"
```

3. Set WEB_ORIGIN in wrangler.jsonc and the addresses in apps/web/public/sitemap.xml to the address of the site, and publish the API. Put the Worker address it prints into vercel.json.

```powershell
pnpm worker:deploy
```

4. Set up email with Resend, after verifying your sending domain there. Until then nobody can verify an account or reset a password, and the log only says that email is not set up.

```powershell
npx wrangler@4.172.1 secret put RESEND_API_KEY
npx wrangler@4.172.1 secret put MAIL_FROM
```

5. Sign up on the site, open the link in the email, then make that account the first administrator by running this on the database. Sign in again afterwards.

```sql
update accounts set role='admin' where space='studio' and email='you@example.com' and verified;
```

Email links and check-in codes use WEB_ORIGIN. After deploying, check CPU time in the Cloudflare dashboard. The first request after a quiet period uses more.

## Deployment preparation

No deployment command runs from the launcher.

Billing uses fixed 30-day periods. Annual plans last 365 days with 12 credit periods. Switching replaces the current plan immediately. Plan changes take effect immediately. Recurrence generates dated occurrences, and subsequent edits are per occurrence. The gallery uses curated photos. Avatar selection uses local images. Notifications are in-app. Financial summaries and exports are for portfolio use only. Locally, QR links only open on the same computer. Visual checks cover desktop and mobile Chrome. Other browsers, real devices and the complete accessibility audit remain outstanding.

## Performance checks

Normal startup serves the existing built frontend when its inputs have not changed. The preview server compresses text assets, caches fingerprinted bundles and serves local WebP images. The homepage preloads only the hero variant for the current viewport. The above-the-fold content can render before schedule and account data arrive. Dashboard code loads on demand.
