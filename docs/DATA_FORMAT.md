# Backup and export formats

## JSON backup (`wealth-compass-backup-YYYY-MM-DD.json`)

```json
{
  "format": "wealth-compass-backup",
  "version": 1,
  "exportedAt": "2026-10-19T18:00:00.000Z",
  "app": "Wealth Compass 1.0.0",
  "tables": {
    "profile": [ { "id": "me", "name": "…", "currency": "AED", "locale": "en", "…": "…" } ],
    "accounts": [ … ], "categories": [ … ], "transactions": [ … ], "budgets": [ … ],
    "goals": [ … ], "goalContributions": [ … ], "investments": [ … ], "investmentValuations": [ … ],
    "assets": [ … ], "liabilities": [ … ], "projects": [ … ], "recurringRules": [ … ],
    "reminders": [ … ], "currencyRates": [ … ], "learningProgress": [ … ], "challengeProgress": [ … ],
    "snapshots": [ … ], "scenarios": [ … ], "importBatches": [ … ]
  },
  "attachments": [ { "id": "…", "name": "receipt.jpg", "mime": "image/jpeg", "size": 12345, "createdAt": "…", "data": "<base64>" } ]
}
```

Every record carries `id` (UUID v4), `createdAt`, `updatedAt` (ISO 8601) and `syncStatus`. Amounts are integers in minor units under keys ending in `Minor` (`amountMinor: 650000` means AED 6,500.00 for a two-decimal currency). Dates are `YYYY-MM-DD`.

Key transaction fields: `type` (`income`, `expense`, `transfer`, `investment_buy`, `investment_sell`, `investment_income`, `debt_payment`, `adjustment`), `amountMinor`, `currency`, `accountId`, `toAccountId`/`toAmountMinor` for transfers, `categoryId`, `splits[]`, `remittance{}`, `principalMinor`/`interestMinor`/`feeMinor`/`liabilityId` for debt payments, `investmentId`/`quantity` for investments, `fx{}` with the original rate used, `status` (`cleared` or `expected`).

Restoring a backup replaces the current data on the device after an explicit confirmation. The TypeScript definitions in `src/db/types.ts` are the authoritative schema.

## CSV exports

Transaction CSV columns: `date,type,amount,currency,account,category,merchant,description,tags,project,status`. Amounts are decimal in major units. Report CSVs contain the report's main table with a header row and the period in the file name.

## CSV import

Accepts a header row with a date column, either an amount column (negative = outflow, or a type column containing credit/debit) or separate debit/credit columns, plus optional description, merchant and category columns. Dates may be `YYYY-MM-DD`, `DD/MM/YYYY` or any format the browser can parse. Each row is hashed on account, date, amount, direction and description; rows that match an existing record are shown as duplicates and skipped unless you include them.
