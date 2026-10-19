import { test, expect, type Page } from '@playwright/test';

/** First-time user: onboarding → record income → record expense → create a budget → review the dashboard. */
async function onboard(page: Page) {
  await page.goto('/welcome');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Journey|Clarity/);
  await page.getByRole('button', { name: /Start My Financial Journey/i }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: /^Next/ }).click(); // language
  await page.getByRole('button', { name: /^AED/ }).click();
  await page.getByRole('button', { name: /^Next/ }).click(); // currency
  await page.getByRole('button', { name: /Salaried employee/ }).click();
  await page.getByRole('button', { name: /^Next/ }).click(); // profile
  await page.getByRole('button', { name: /Save regularly/ }).click();
  await page.getByRole('button', { name: /Build an emergency fund/ }).click();
  await page.getByRole('button', { name: /^Next/ }).click(); // priorities
  await page.getByLabel(/Monthly income/).fill('6500');
  await page.getByRole('button', { name: /^Next/ }).click(); // income
  await page.getByLabel(/Your name/).fill('Test User');
  await page.getByRole('button', { name: /Open my dashboard/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Test User/);
}

test('onboarding, income, expense, budget and dashboard', async ({ page }) => {
  await onboard(page);

  // Record income via the quick-add
  await page.getByRole('button', { name: /^Add$/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Income' }).click();
  await dialog.getByLabel(/^Amount/).fill('6500');
  await dialog.getByRole('radio', { name: /Salary/ }).click();
  await dialog.getByLabel(/Source/).fill('Employer');
  await dialog.getByRole('button', { name: /^Save$/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Income recorded/)).toBeVisible();

  // Record an expense
  await page.getByRole('button', { name: /^Add$/ }).first().click();
  await dialog.getByRole('radio', { name: 'Expense' }).click();
  await dialog.getByLabel(/^Amount/).fill('245.50');
  await dialog.getByRole('radio', { name: /Food & Groceries/ }).click();
  await dialog.getByLabel(/Merchant/).fill('Carrefour');
  await dialog.getByRole('button', { name: /^Save$/ }).click();
  await expect(dialog).toBeHidden();

  // Dashboard numbers reflect the ledger
  await expect(page.getByText('AED 6,254.50').first()).toBeVisible();
  await expect(page.getByText('Carrefour')).toBeVisible();

  // Create a budget through the wizard
  await page.goto('/budget');
  await page.getByRole('button', { name: /Create my budget|Create Budget/i }).first().click();
  const wiz = page.getByRole('dialog');
  await expect(wiz).toContainText(/Step 1 of 5/);
  await wiz.getByRole('button', { name: /^Next/ }).click(); // method (default)
  await wiz.getByRole('button', { name: /^Next/ }).click(); // period (monthly)
  await expect(wiz.getByLabel(/Income per period/)).toHaveValue(/6/);
  await wiz.getByRole('button', { name: /^Next/ }).click(); // income
  await expect(wiz).toContainText(/Step 4 of 5/);
  await wiz.getByRole('button', { name: /^Next/ }).click(); // allocate (suggestion)
  await wiz.getByRole('button', { name: /Save budget/ }).click();
  await expect(wiz).toBeHidden();
  await expect(page.getByText(/Food & Groceries/).first()).toBeVisible();

  // Dashboard shows budget utilisation
  await page.goto('/');
  await expect(page.getByText(/Budget utilisation/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Manage', exact: true })).toBeVisible();
});

test('data persists after reload and works with the network offline', async ({ page, context }) => {
  await onboard(page);
  await page.getByRole('button', { name: /^Add$/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Amount/).fill('120');
  await dialog.getByRole('radio', { name: /Transportation/ }).click();
  await dialog.getByLabel(/Merchant/).fill('Careem ride');
  await dialog.getByRole('button', { name: /^Save$/ }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByText('Careem ride')).toBeVisible();

  // offline: UI keeps working from IndexedDB, new records still save
  await context.setOffline(true);
  await page.getByRole('button', { name: /^Add$/ }).first().click();
  await dialog.getByLabel(/^Amount/).fill('35');
  await dialog.getByRole('radio', { name: /Food & Groceries/ }).click();
  await dialog.getByLabel(/Merchant/).fill('Offline lunch');
  await dialog.getByRole('button', { name: /^Save$/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Offline lunch')).toBeVisible();
  await expect(page.getByText(/You are offline/)).toBeVisible();
  await context.setOffline(false);
});

test('demo mode is isolated from live data and can be exited', async ({ page }) => {
  await page.goto('/welcome');
  await page.getByRole('button', { name: /Explore Demo/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText(/Demo mode/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Amina/);
  await page.getByRole('button', { name: /Exit demo/ }).click();
  await expect(page).toHaveURL(/\/welcome/);
});

test('settings exports a JSON backup', async ({ page }) => {
  await onboard(page);
  await page.goto('/settings?tab=data');
  await page.getByRole('tab', { name: /Data & privacy/ }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Export full backup/i }).first().click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/wealth-compass-backup-.*\.json/);
});
