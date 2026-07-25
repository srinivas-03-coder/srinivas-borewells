# Srinivas Borewells — Website + Backend

A complete landing page and lead-management backend for a borewell drilling company. Zero external dependencies — runs with just Node.js installed, no `npm install` required.

## What's included

- **Landing page** (`/`) — hero, services, drilling process, fleet, testimonials, quote request form, FAQ.
- **Lead capture API** — every quote request from the homepage is saved with validation and basic spam rate-limiting.
- **Admin dashboard** (`/admin`) — password-protected staff login to view, filter, update status on, and delete incoming leads.
- **Notification stub** — every new lead is logged server-side (`[notify] ...`). Swap in real email/SMS in one place (see below).

## Running it

Requires Node.js 18+ (built-in modules only, no install step):

```bash
node server.js
```

Then visit:
- Website: `http://localhost:3000`
- Admin dashboard: `http://localhost:3000/admin`

**Default admin login:** `admin` / `borewell2026`
Change this before going live — see Configuration below.

## Configuration

Set these environment variables before deploying (e.g. in a `.env` file loaded by your host, or your platform's secrets manager):

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | Server port | `3000` |
| `ADMIN_USERNAME` | Staff login username | `admin` |
| `ADMIN_PASSWORD` | Staff login password | `borewell2026` |
| `SESSION_SECRET` | Signs admin session cookies — set a long random string | dev placeholder |

The admin account is created automatically on first run using these values. If you change `ADMIN_USERNAME`/`ADMIN_PASSWORD` after the account already exists, delete `data/users.json` and restart to regenerate it.

## Data storage

Leads and the admin account are stored as JSON files in `data/` (created automatically):
- `data/leads.json`
- `data/users.json`

This is intentionally simple so the whole project runs anywhere with zero setup. For production at scale, swap `api/db.js` for a real database (Postgres, MySQL, MongoDB) — it's the only file that touches storage, so routes in `server.js` don't need to change.

**Back up `data/leads.json` regularly** if you deploy this as-is — it's your customer pipeline.

## Wiring up real notifications

Right now, new leads are only logged to the server console. To get a real SMS/WhatsApp/email alert when a lead comes in, open `server.js` and find this block inside the `/api/leads` POST handler:

```js
// Email/SMS notification stub — wire up a provider (SMTP, Twilio, etc.) here.
console.log(`[notify] New lead ${lead.id}: ...`);
```

Replace it with a call to your provider of choice — common options:
- **Email:** Nodemailer + your SMTP provider (Gmail, SendGrid, etc.)
- **SMS/WhatsApp:** Twilio or a local Indian SMS gateway (e.g. MSG91, Fast2SMS)

## Customizing content

- **Company details, phone number, address:** search `public/index.html` and `public/admin.html` for `+91 98765 43210` and the footer address block — replace with real details.
- **Colors/fonts:** all design tokens are defined at the top of `public/styles.css` under `:root`.
- **Services, FAQ, testimonials:** plain HTML in `public/index.html` — edit directly.

## Deploying

This is a single Node process serving both the API and static files, so it deploys anywhere that runs Node: Railway, Render, a VPS, etc.

```bash
PORT=3000 ADMIN_USERNAME=youradmin ADMIN_PASSWORD=your-strong-password SESSION_SECRET=$(openssl rand -hex 32) node server.js
```

Put a reverse proxy (Nginx, Caddy, or your platform's built-in one) in front for HTTPS — the admin login cookie is `HttpOnly` but not marked `Secure` by default since local dev runs over plain HTTP. For production over HTTPS, edit the `Set-Cookie` line in `server.js` to add `; Secure`.

## Project structure

```
server.js              → main server (routing, all API endpoints)
api/db.js               → JSON-file datastore (leads, admin users)
api/auth.js              → password hashing + session token signing
public/index.html        → landing page
public/styles.css        → landing page styles
public/main.js           → landing page behavior (form submit, scroll progress, mobile nav)
public/admin.html        → staff login + dashboard
public/admin.css         → admin styles
public/admin.js          → admin behavior (auth, leads table, filters)
public/404.html          → not-found page
data/                    → auto-created JSON storage (gitignore this in production)
```
