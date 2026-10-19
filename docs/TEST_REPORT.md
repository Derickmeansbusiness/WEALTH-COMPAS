# Test report — 19 October 2026

All commands run from a clean checkout on Node 22.22 / pnpm 10.28 in the build container.

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (strict, project references) | `pnpm typecheck` | 0 errors |
| Production build + service worker | `pnpm build` | success, 43+ precached entries, every module lazy-loaded |
| Unit and integration tests | `pnpm test` | 23 files, **183 tests passed**, 0 failed |
| End-to-end journeys | `pnpm test:e2e` | **8 passed** (4 journeys × mobile Pixel 7 and desktop 1366×900) |
| Route crawl in demo mode | `node scripts/qa/crawl.mjs <url> <dir>` | 15 routes + investment detail on both viewports, no page or console errors |

## What the unit tests cover

Mapped to the required list in the brief:

1. Adding, editing and deleting transactions — `src/db/__tests__/repo.test.ts` (validation errors, dedupe hash, edit keeps id, delete cascades to goal contributions and receipt attachments).
2. Account balance calculation — `ledger.test.ts` (every transaction type, signed adjustments, as-of dates, expected income excluded).
3. Transfers between owned accounts — `ledger.test.ts`, `repo.test.ts` (same-currency and cross-currency; never counted as income or spending; net worth unchanged).
4. Budget utilisation — `budgets.test.ts`, `budget-utilization.test.ts` (periods, statuses, rollover both directions, projection rule, method validation, suggestions).
5. Savings goal contributions — `goals.test.ts`, `goals-progress.test.ts`, `repo.test.ts`.
6. Investment purchase and sale accounting — `investments.test.ts`, `investments-position.test.ts` (average cost, fees, partial sales, valuation fallback, XIRR including a known 10 % case).
7. Debt principal vs interest — `debts.test.ts`, `debts-payoff.test.ts`, `ledger.test.ts` (principal reduces the liability, interest and fees flow to spending; snowball vs avalanche; infeasible plans).
8. Net worth — `networth.test.ts` (credit balances as liabilities, excluded accounts, liquid vs illiquid, historical as-of, no double counting of earmarked goals).
9. Currency conversion — `money.test.ts`, `fx.test.ts` (exact BigInt conversion across 0/2/3-decimal currencies, no fabricated rates, unconverted amounts listed).
10. Offline persistence after reopening — `repo.test.ts` (write, close, reopen the same IndexedDB name, read back).
11. Import and duplicate handling — `importer.test.ts`, `transactions-importer.test.ts`.
12. Data export — `backup.test.ts` (round trip, format validation, wipe).
13. Guest data isolation — `repo.test.ts` (two databases never see each other's rows; demo mode uses a separate database by design).
14. Authentication and database access policies — the sync engine is tested against an in-memory remote store (`src/sync/__tests__/engine.test.ts`: push, pull, conflicts, tombstones, retries). Supabase row-level-security policies are defined in `supabase/migrations/0001_init.sql`; they are enforced server-side and were **not** executed against a live project in this environment (see limitations).
15. Responsive core journeys — Playwright: onboarding → income → expense → budget → dashboard; persistence after reload and recording while offline; demo isolation and exit; JSON backup download.

Also covered: health score boundaries, rule-based insights and assistant routing, all seven calculators against closed-form results, recurring generation and detection, project maths, calculator scenario serialisation.

## Bugs found and fixed during testing

- `deleteTransaction` did not include the attachments table in its Dexie transaction, so deleting a transaction with a receipt failed. Fixed; the regression test now passes.
- A category spent exactly to its limit was flagged "over"; it is now "near limit", and "over" means strictly above.
- Budget projection multiplied one-off bills (rent, remittance) across the month. It now extrapolates only categories with spending on three or more distinct days.
- Playwright 1.64 expected a newer Chromium than the container ships; the config now uses a bundled executable when present.
- The 30-Day Challenge page stayed on its skeleton when no start date existed (missing row indistinguishable from loading). Fixed.
- The demo dataset placed the current month's salary and an investment valuation on future dates; it now keeps every record on or before today.

## Known limitations

- No live Supabase project was available, so cloud sign-in, RLS behaviour and multi-device sync were validated by code review and the mocked engine tests only. Treat cloud sync as "implemented, needs configuration and a live verification pass".
- PDF export was exercised manually through the build (jsPDF + autotable in a lazy chunk); it has no automated assertion on PDF contents.
- Lighthouse/axe audits were not run in this environment. Accessibility was addressed by construction (labels, roles, focus management, reduced motion, contrast tokens) and spot-checked in the DOM, not measured.
- Browser push notifications, receipt OCR and live market prices are intentionally not implemented; the UI says so.
