# Release readiness checklist

Status legend: ✅ functional and tested · ⚙️ functional, needs third-party configuration · 🔭 future enhancement (not shipped, not faked)

## Modules

| Module | Status | Notes |
| --- | --- | --- |
| Conference landing, onboarding, guest mode | ✅ | EN/FR, 7 currencies featured + full ISO list, profile and priorities |
| Dashboard | ✅ | All metrics derived live from the ledger |
| Accounts and quick-add transactions | ✅ | Income, expense, transfer, remittance; splits, receipts, tags, recurring |
| Income module | ✅ | Expected vs received, targets, timeline, sources, recurring income |
| Expenses module | ✅ | Filters, analytics, recurring/subscriptions, remittances, CSV import with duplicate review, CSV export |
| Budget Planner | ✅ | 50/30/20 (configurable), zero-based, envelope, custom; monthly/weekly/payday; rollover; history |
| Savings & Goals + Emergency Fund Planner | ✅ | Milestone celebrations, streaks, reminders (in-app) |
| Investments | ✅ | Manual valuations only; average cost; XIRR; journal; documents |
| Assets, Liabilities & Net Worth | ✅ | Snapshots accumulate on visits; manual exchange rates |
| Debt Manager | ✅ | Principal/interest split, snowball vs avalanche simulator |
| Projects | ✅ | Linked transactions (no double counting), milestones, feasibility calculator |
| Calculators A–G | ✅ | Save and compare scenarios |
| Reports (11) with PDF/CSV/print | ✅ | PDF generated client-side |
| Financial Health Score | ✅ | Documented rules; "Not enough information yet" state |
| Assistant | ✅ | Rule-based only; no AI service; nothing leaves the device |
| Wealth Academy (12 modules, glossary) | ✅ | Progress stored locally |
| 30-Day Challenge | ✅ | Private; auto-detects some actions from records |
| Settings, backup export/import, delete-all | ✅ | Documented JSON format |
| PWA install + offline | ✅ | Workbox precache, update prompt, offline banner |
| Demo mode | ✅ | Separate database; reset and exit |
| Cloud accounts & sync (Supabase) | ⚙️ | Needs `VITE_SUPABASE_URL/ANON_KEY`, migration applied, email auth enabled, redirect URL for magic links; verify RLS on a live project before announcing |
| Public URL + QR code | ⚙️ | Deploy `dist/` to an HTTPS static host, verify per docs/INSTALL.md §5, then `pnpm qr <url>` |
| Browser push notifications | 🔭 | No push infrastructure; reminders are in-app |
| Receipt OCR | 🔭 | Manual entry always available |
| Live market prices / FX feeds | 🔭 | Manual valuations and rates only, by design |
| Local passcode with real encryption | 🔭 | Not shipped; no cosmetic lock screen shown |
| Arabic and further languages | 🔭 | i18n structure in place (`src/i18n`) |
| Attachment sync to cloud | 🔭 | Attachments stay on the device in v1 |

## Before the conference

- [ ] Deploy and complete the verification steps in docs/INSTALL.md §5 on an Android phone and an iPhone.
- [ ] Replace the presenter placeholder in `src/config/app.config.ts` and confirm the conference wording with the organisers.
- [ ] Decide whether cloud accounts are offered; if yes, apply the migration and run a two-device sync test.
- [ ] Generate the QR code from the verified URL and test it from a printed slide.
- [ ] Rehearse docs/DEMO.md once with "Reset demo data" between runs.
- [ ] Legal review of the disclaimer and privacy wording for UAE deployment (see docs/SECURITY_PRIVACY.md).
