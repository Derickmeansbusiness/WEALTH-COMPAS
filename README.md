# Wealth Compass

**Track Today. Build Tomorrow.**
STWM Conference 2026 — Building Wealth edition.

Wealth Compass is an offline-first personal finance, investment and wealth management web app built to be gifted to attendees of the Some Time With Me Conference '26 in Abu Dhabi. It is a Progressive Web App: open it in a browser, add it to your home screen, and it keeps working without a connection.

It was built around five pillars: **Know your money → Control it → Grow it → Protect it → Build wealth.** Every module exists to answer one of seven everyday questions: How much do I have? What am I earning? Where is it going? Am I living within my means? How much am I saving? Am I progressing? What should I do next?

## What is inside

| Module | What it does |
| --- | --- |
| Overview | Live dashboard: available cash, income vs spending, savings rate, net worth, budget use, goals, portfolio, bills, insights, Financial Health Score |
| Income | Record and analyse salary, business, freelance and other income; expected vs received; targets; recurring income |
| Expenses | 5–10 second expense entry, categories, splits, receipts, subscriptions, recurring detection, CSV import with duplicate review, remittance tracking |
| Budget Planner | 50/30/20 (configurable), zero-based, envelope and custom budgets; monthly, weekly or payday periods; rollover; alerts; projections; history |
| Savings & Goals | Goals with progress rings, required contributions, projected completion, streaks, milestone celebrations, Emergency Fund Planner |
| Investments | Manual portfolio record with average-cost accounting, realised/unrealised gains, dividends, money-weighted returns (XIRR), allocation, maturities, journal |
| Assets & Liabilities | Personal balance sheet, net worth trend, accounts, other assets, liquid vs illiquid, manual exchange rates |
| Debt Manager | Debts with principal/interest split, snowball vs avalanche simulator, reminders |
| Projects | Budget vs actual for personal and business projects, milestones, linked transactions, feasibility calculator |
| Calculators | Compound growth, savings goal, emergency fund, debt payoff, financial independence, inflation, ROI; save and compare scenarios |
| Reports & Insights | Eleven reports with PDF, CSV and print output; full Financial Health Score explanation |
| Wealth Academy | Twelve short lessons with interactive examples, knowledge checks and a glossary |
| 30-Day Challenge | Four weeks of small daily actions, progress tracked privately on the device |
| Assistant | Rule-based answers computed from your own records; no AI service, nothing leaves the device |
| Settings | Profile, language (EN/FR), currency, theme, categories, reminders, backup export/import, delete everything, optional cloud account |

## Principles that shaped the code

- **Money is integers.** Every amount is stored in minor units (fils, cents, kobo). Exchange-rate conversion uses BigInt with a fixed 8-decimal scale. There is no floating-point arithmetic in the ledger.
- **Transfers are not spending.** Moving money between your own accounts, buying an investment or repaying loan principal never shows up as an expense. Interest and fees do.
- **Nothing is invented.** No market prices, no exchange rates, no percentage comparisons against a zero baseline, no health score without data. When information is missing the app says so.
- **Your records are yours.** Guest mode needs no account. Export a complete JSON backup or CSV at any time. Demo data lives in a separate database and can never mix with real records.

## Quick start

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # Vitest unit tests (financial logic, storage, sync engine)
pnpm build        # type-check + production build with service worker
pnpm preview      # serve the production build on :4173
pnpm test:e2e     # Playwright end-to-end tests against the preview build
```

See [docs/INSTALL.md](docs/INSTALL.md) for configuration and deployment, [docs/USER_GUIDE.md](docs/USER_GUIDE.md) for attendees, [docs/DEMO.md](docs/DEMO.md) for the five-minute keynote walkthrough, [docs/TEST_REPORT.md](docs/TEST_REPORT.md) and [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) for status.

## Stack

React 19 · TypeScript (strict) · Vite 7 · Tailwind CSS 4 · Motion · Recharts · Dexie (IndexedDB) · Zustand · React Hook Form + Zod · vite-plugin-pwa (Workbox) · jsPDF · optional Supabase (auth + sync with row-level security) · Vitest · Playwright.

## Licence and disclaimer

Private project of the application owner. Wealth Compass provides educational tools and calculations based only on the records you enter. It is not regulated financial, investment, tax or legal advice, and projections are hypothetical.
