import { chromium } from '@playwright/test';
const base = process.argv[2] || 'http://localhost:5173';
const shots = process.argv[3] || '.';
const routes = ['/', '/income', '/expenses', '/budget', '/goals', '/investments', '/networth', '/debts', '/projects', '/calculators', '/reports', '/academy', '/challenge', '/assistant', '/settings'];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const errors = [];
for (const [name, vp] of [['mobile', { width: 390, height: 844 }], ['desktop', { width: 1366, height: 900 }]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: name === 'mobile' ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name} ${page.url()}: pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|manifest|sw\.js|workbox/i.test(m.text())) errors.push(`${name} ${page.url()}: console ${m.text().slice(0, 300)}`); });
  await page.goto(base + '/welcome', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Explore Demo/i }).click();
  await page.waitForURL(base + '/', { timeout: 30000 });
  for (const r of routes) {
    await page.goto(base + r, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const text = await page.locator('main').innerText().catch(() => '');
    if (/Coming up|This module is being built|Something went wrong/.test(text)) errors.push(`${name} ${r}: stub or error boundary visible`);
    await page.screenshot({ path: `${shots}/crawl-${name}${r === '/' ? '-home' : r.replace(/\//g, '-')}.png`, fullPage: true });
  }
  // investment detail
  await page.goto(base + '/investments', { waitUntil: 'networkidle' });
  const link = page.locator('a[href^="/investments/"]').first();
  if (await link.count()) { await link.click(); await page.waitForTimeout(1500); await page.screenshot({ path: `${shots}/crawl-${name}-investment-detail.png`, fullPage: true }); }
  await ctx.close();
}
console.log(errors.length ? errors.join('\n') : 'NO ERRORS');
await browser.close();
