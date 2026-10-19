import { chromium } from '@playwright/test';
const [base, route, out] = [process.argv[2], process.argv[3], process.argv[4]];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
await page.goto(base + '/welcome', { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /Explore Demo/i }).click();
await page.waitForURL(base + '/', { timeout: 30000 });
await page.goto(base + route, { waitUntil: 'networkidle' });
for (const w of [500, 2000, 5000]) { await page.waitForTimeout(w); console.log(`after +${w}ms:`, (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 200)); }
await page.screenshot({ path: out, fullPage: true });
console.log('errors:', errs.length ? errs : 'none');
await browser.close();
