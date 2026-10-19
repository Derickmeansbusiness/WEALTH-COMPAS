# Wealth Compass — optional cloud sync (Supabase)

Cloud accounts are optional. Without the two environment variables below the app runs
entirely on the device (guest mode) and the Settings page says so.

## Setup

1. Create a Supabase project (choose a region close to your users; see the note on data residency).
2. Apply the migration: open the SQL editor and run `supabase/migrations/0001_init.sql`,
   or with the CLI: `supabase link --project-ref <ref>` then `supabase db push`.
3. Authentication → Providers → enable **Email**. Decide whether to require email confirmation
   (recommended for production). Magic-link sign-in is also supported by the app.
4. Project settings → API: copy the project URL and the **anon (publishable)** key into `.env`:

   ```
   VITE_SUPABASE_URL=https://<ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon key>
   ```

   Never put the service-role key in the web app.
5. Deploy over HTTPS only. Add your deployment origin to Authentication → URL configuration
   (site URL and redirect URLs) so magic links return to the app.

## How sync works

* Every record is stored whole as JSON in a per-entity table, owned by `user_id`.
* Row Level Security restricts every read and write to the authenticated owner. The app has no
  administrator view of user data and the anon role has no access to these tables.
* Resolution is last-writer-wins by `updated_at`; deletes are tombstones so all devices converge.
  When the device holds a newer unsent version, the local copy is kept and the conflict is listed in Settings.
* Receipt attachments are not synchronised in v1.
* "Delete my cloud data" in Settings removes every row owned by the user.

## Regulatory review (not a compliance claim)

Storing personal financial records for UAE-based users touches rules that need review by a
qualified adviser before launch: the UAE Federal Personal Data Protection Law (PDPL, Federal
Decree-Law 45/2021) and its cross-border transfer requirements, data residency expectations
(pick a Supabase region accordingly), free-zone regimes (DIFC/ADGM data protection laws) if
applicable, and any obligations arising from the GDPR for European attendees. The app does not
link bank accounts or hold payment credentials, which keeps it outside payment-services licensing,
but that too should be confirmed.
