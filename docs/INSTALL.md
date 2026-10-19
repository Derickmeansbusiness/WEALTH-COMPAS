# Installation and deployment guide

## 1. Local development

Requirements: Node.js 22 or newer and pnpm 10 (`corepack enable` installs it).

```bash
git clone https://github.com/Derickmeansbusiness/WEALTH-COMPAS.git
cd WEALTH-COMPAS
pnpm install
pnpm dev
```

The app runs at http://localhost:5173. It works fully in guest mode with no configuration: all data is stored in the browser's IndexedDB.

Useful commands:

| Command | Purpose |
| --- | --- |
| `pnpm typecheck` | TypeScript across the project |
| `pnpm test` | Vitest unit tests |
| `pnpm build` | Production build into `dist/` (includes the service worker and web manifest) |
| `pnpm preview` | Serve `dist/` on http://localhost:4173 |
| `pnpm test:e2e` | Playwright journeys against the preview server |
| `pnpm qr https://your-url` | Generate the attendee QR code (PNG + SVG) |

## 2. Configuration

Copy `.env.example` to `.env`. Everything is optional.

| Variable | Effect |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Enables "Create account" and multi-device sync. Without them the cloud section in Settings explains that sync is not configured for this deployment. |
| `VITE_PUBLIC_APP_URL` | Default URL for the QR script. |

Branding, conference details, presenter attribution, external links and feature switches live in `src/config/app.config.ts`. This file is public configuration only. There is no admin path to attendee data anywhere in the app.

## 3. Optional cloud sync (Supabase)

1. Create a Supabase project.
2. Run `supabase/migrations/0001_init.sql` in the SQL editor (or `supabase db push`). It creates one table per synced entity with row-level security so each user can only read and write rows where `user_id = auth.uid()`.
3. Enable email/password auth in the Supabase dashboard.
4. Set the two `VITE_SUPABASE_*` variables at build time.

Details and a security checklist are in `supabase/README.md`. The sync engine is last-writer-wins by `updated_at` with tombstones; when the local copy is newer it is kept and the conflict is listed in Settings rather than silently overwritten.

## 4. Production deployment

The build output is static. Any HTTPS static host works (Vercel, Netlify, Cloudflare Pages, Firebase Hosting, an Nginx server).

Requirements for the PWA to install and work offline:

- Serve over **HTTPS** (service workers do not register on plain HTTP except localhost).
- Serve `index.html` for unknown paths (single-page app fallback). Examples: Vercel does this automatically for Vite projects; for Netlify add `/* /index.html 200` to `_redirects`; for Nginx use `try_files $uri /index.html;`.
- Do not cache `sw.js` or `index.html` aggressively at the CDN (short max-age), or users will not receive updates. Hashed assets in `/assets/` can be cached forever.

Build and deploy:

```bash
pnpm build
# upload the dist/ folder
```

Recommended security headers: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a Content-Security-Policy that allows `'self'` plus your Supabase URL for `connect-src` if sync is enabled. No third-party scripts are loaded.

## 5. Verifying a deployment

1. Open the URL on a phone. The landing page should show the conference edition banner.
2. Tap "Explore Demo", then confirm the dashboard shows the sample profile with the demo banner at the top.
3. Install: Android Chrome shows "Add to Home Screen"; on iOS Safari use Share → Add to Home Screen.
4. Enable airplane mode and reopen the installed app. The dashboard and recorded data must still load, and new expenses must save with the "Saved on this device" status.
5. Only after these checks pass, generate the QR code: `pnpm qr https://your-verified-url`.

## 6. Updating

Each deploy produces a new service worker. Open sessions show "A new version of Wealth Compass is ready" with an Update button. Local data is never touched by an update; the Dexie schema is versioned and migrations run automatically.
