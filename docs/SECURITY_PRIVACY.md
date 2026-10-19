# Security and privacy notes

**Threat model.** Attendees enter sensitive personal finances on shared or low-end phones. The design minimises what exists outside the device and never creates a privileged view of anyone's records.

**Implemented**
- Guest mode by default; no account, no bank linking, no banking passwords requested, no payment.
- All records in IndexedDB on the device. Demo data in a separate database.
- Optional Supabase accounts: email/password auth with session persistence, HTTPS only, anon key limited by row-level security so each user reads and writes only `user_id = auth.uid()`. A trigger pins `user_id` on insert and blocks changing it. No service-role key exists in the client; no admin route in the app.
- Sync never claims success until the server acknowledges. Conflicts keep the newer local record and are listed to the user.
- Attachments limited to images/PDF under 5 MB, stored as blobs, never auto-uploaded in this version.
- Input validation on every write (Zod in forms, domain validation in the repository layer). Multi-record changes run in Dexie transactions.
- Privacy mode hides amounts on screen. Export and delete-all are one tap away.
- No third-party scripts, analytics or fonts loaded from a CDN; fonts are self-hosted.

**Honest limitations**
- Browser storage is not encrypted at rest by the app. A device passcode is the user's first line of defence. An optional local passcode with real encryption (Web Crypto, key derived from the passcode) is a planned enhancement, not shipped, so no cosmetic lock screen is shown.
- Browser push notifications are not enabled; reminders are in-app.
- OCR for receipts is not included; manual entry is always available.

**Regulatory review needed before a public launch in the UAE** (not claimed as compliant): UAE Federal Decree-Law No. 45 of 2021 on Personal Data Protection (PDPL) for notice, consent and data-subject rights; data residency expectations if a Supabase region outside the UAE is used; consumer-protection wording around financial education versus advice. An expert review is recommended.
