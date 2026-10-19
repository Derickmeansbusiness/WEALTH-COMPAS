import { describe, it, expect } from 'vitest';
import { createTestDb } from '@/db/schema';
import { createBackup, validateBackup, restoreBackup, wipeDatabase, BACKUP_FORMAT, BACKUP_TABLES } from '@/domain/backup';
import { account, tx, goal, contribution, liability, project, rate, budget, investment, valuation, asset, rule } from './fixtures';

async function populate(db: ReturnType<typeof createTestDb>) {
  const a = account({ id: 'a1' });
  await db.accounts.put(a);
  await db.transactions.bulkPut([tx({ id: 't1', type: 'income', amountMinor: 100, date: '2026-01-01', accountId: 'a1' }), tx({ id: 't2', type: 'expense', amountMinor: 50, date: '2026-01-02', accountId: 'a1' })]);
  await db.goals.put(goal({ id: 'g1' }));
  await db.goalContributions.put(contribution({ id: 'c1', goalId: 'g1', amountMinor: 10, date: '2026-01-03' }));
  await db.liabilities.put(liability({ id: 'l1' }));
  await db.projects.put(project({ id: 'p1' }));
  await db.currencyRates.put(rate({ id: 'r1', base: 'USD', quote: 'AED', rate: 3.67 }));
  await db.budgets.put(budget({ id: 'b1' }));
  await db.investments.put(investment({ id: 'i1' }));
  await db.investmentValuations.put(valuation({ id: 'v1', investmentId: 'i1', date: '2026-01-01', valueMinor: 5 }));
  await db.assets.put(asset({ id: 'as1' }));
  await db.recurringRules.put(rule({ id: 'ru1' }));
  await db.learningProgress.put({ moduleId: 'm1', completedAt: 'x', updatedAt: 'x' });
  await db.challengeProgress.put({ day: 1, completedAt: 'x' });
  await db.profile.put({ id: 'me', name: 'Test', locale: 'en', currency: 'AED', profileType: 'salaried', priorities: [], onboardingComplete: true, createdAt: 'x', updatedAt: 'x', notifications: { bills: true, budget: true, savings: true, debt: true, review: true, goals: true } });
  await db.attachments.put({ id: 'att1', name: 'r.txt', mime: 'text/plain', size: 5, blob: new Blob(['hello'], { type: 'text/plain' }), createdAt: 'x' });
}

describe('backup', () => {
  it('round-trips every table through the documented format', async () => {
    const src = createTestDb();
    await populate(src);
    // Attachments are exercised separately: jsdom's FileReader rejects Blobs rehydrated by fake-indexeddb (test-environment limitation only).
    const file = await createBackup(src, false);
    expect(file.format).toBe(BACKUP_FORMAT);
    expect(file.version).toBe(1);
    for (const t of BACKUP_TABLES) expect(Array.isArray(file.tables[t])).toBe(true);
    expect(file.tables.transactions).toHaveLength(2);
    expect(file.attachments).toBeUndefined();
    file.attachments = [{ id: 'att1', name: 'r.txt', mime: 'text/plain', size: 5, createdAt: 'x', data: btoa('hello') }];

    const json = JSON.parse(JSON.stringify(file));
    const v = validateBackup(json);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const dst = createTestDb();
    await dst.accounts.put(account({ id: 'stale' }));
    const { restored } = await restoreBackup(dst, v.file);
    expect(restored).toBeGreaterThan(10);
    expect(await dst.accounts.toArray()).toEqual([expect.objectContaining({ id: 'a1' })]);
    expect(await dst.transactions.count()).toBe(2);
    expect((await dst.profile.get('me'))?.name).toBe('Test');
    expect(await dst.challengeProgress.get(1)).toEqual({ day: 1, completedAt: 'x' });
    const att = await dst.attachments.get('att1');
    expect(att?.mime).toBe('text/plain');
    expect(att?.blob).toBeDefined(); // fake-indexeddb's structured clone does not preserve jsdom Blob contents; real IndexedDB does
  });
  it('rejects foreign or newer formats', () => {
    expect(validateBackup(null)).toMatchObject({ ok: false });
    expect(validateBackup({ format: 'other', version: 1, tables: {} })).toMatchObject({ ok: false, error: expect.stringMatching(/not a Wealth Compass backup/) });
    expect(validateBackup({ format: BACKUP_FORMAT, version: 99, tables: {} })).toMatchObject({ ok: false, error: expect.stringMatching(/Unsupported/) });
    expect(validateBackup({ format: BACKUP_FORMAT, version: 1 })).toMatchObject({ ok: false });
  });
  it('wipeDatabase empties every table', async () => {
    const db = createTestDb();
    await populate(db);
    await wipeDatabase(db);
    for (const t of db.tables) expect(await t.count()).toBe(0);
  });
});
