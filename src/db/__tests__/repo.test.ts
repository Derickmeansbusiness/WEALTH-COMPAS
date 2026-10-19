import { describe, it, expect } from 'vitest';
import { createTestDb, WealthCompassDB } from '@/db/schema';
import { ensureSeeded, createAccount, saveTransaction, deleteTransaction, addGoalContribution, recordSnapshotIfDue, upsert, remove, ValidationError, updateProfile, createCategory, stamp } from '@/db/repo';
import { SEED_CATEGORIES } from '@/db/categories';
import { balancesByAccount } from '@/domain/ledger';
import { computeNetWorth } from '@/domain/networth';
import type { SavingsGoal } from '@/db/types';

const mkGoal = (p: Partial<SavingsGoal>): SavingsGoal => stamp({ name: 'Fund', type: 'emergency', targetMinor: 100000, currency: 'AED', frequency: 'monthly', accountId: null, icon: 'Umbrella', color: '#000', priority: 1, ...p }) as SavingsGoal;

describe('ensureSeeded', () => {
  it('creates default categories and a profile once', async () => {
    const db = createTestDb();
    await ensureSeeded(db);
    expect(await db.categories.count()).toBe(SEED_CATEGORIES.length);
    const p = await db.profile.get('me');
    expect(p).toMatchObject({ id: 'me', onboardingComplete: false, currency: 'AED' });
    await ensureSeeded(db);
    expect(await db.categories.count()).toBe(SEED_CATEGORIES.length);
    expect(await db.categories.filter((c) => c.key === 'debt_interest').count()).toBe(1);
  });
  it('updateProfile and createCategory', async () => {
    const db = createTestDb();
    await ensureSeeded(db);
    const p = await updateProfile({ name: 'Amina', onboardingComplete: true }, db);
    expect(p.name).toBe('Amina');
    expect((await db.profile.get('me'))?.onboardingComplete).toBe(true);
    const c = await createCategory({ name: 'Pets', kind: 'expense', icon: 'Star', color: '#000', essential: false }, db);
    expect(c.custom).toBe(true);
    expect(c.key).toMatch(/^custom_/);
    expect(await db.categories.get(c.id)).toBeDefined();
  });
});

describe('accounts & transactions', () => {
  it('createAccount assigns ids, stamps and sort order', async () => {
    const db = createTestDb();
    const a = await createAccount({ name: 'Main', type: 'bank', currency: 'AED', openingBalanceMinor: 1000, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, db);
    const b = await createAccount({ name: 'Cash', type: 'cash', currency: 'AED', openingBalanceMinor: 0, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, db);
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/);
    expect([a.sortOrder, b.sortOrder]).toEqual([0, 1]);
    expect((await db.accounts.get(a.id))?.archived).toBe(false);
  });
  it('saveTransaction validates and persists with a dedupe hash', async () => {
    const db = createTestDb();
    const a = await createAccount({ name: 'Main', type: 'bank', currency: 'AED', openingBalanceMinor: 1000, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, db);
    await expect(saveTransaction({ type: 'expense', amountMinor: 0, currency: 'AED', accountId: a.id, date: '2026-01-02' }, db)).rejects.toBeInstanceOf(ValidationError);
    await expect(saveTransaction({ type: 'expense', amountMinor: 100, currency: 'USD', accountId: a.id, date: '2026-01-02' }, db)).rejects.toThrow(/currency/);
    await expect(saveTransaction({ type: 'expense', amountMinor: 100, currency: 'AED', accountId: 'nope', date: '2026-01-02' }, db)).rejects.toThrow(/account/);
    expect(await db.transactions.count()).toBe(0);
    const tx = await saveTransaction({ type: 'expense', amountMinor: 100, currency: 'AED', accountId: a.id, date: '2026-01-02', merchant: 'Shop' }, db);
    expect(tx.dedupeHash).toMatch(/^[0-9a-f]{8}$/);
    expect(tx).toMatchObject({ status: 'cleared', tags: [], attachmentIds: [], syncStatus: 'local' });
    const stored = await db.transactions.get(tx.id);
    expect(stored?.amountMinor).toBe(100);
    // editing keeps id & createdAt
    const edited = await saveTransaction({ ...tx, amountMinor: 150 }, db);
    expect(edited.id).toBe(tx.id);
    expect(edited.createdAt).toBe(tx.createdAt);
    expect(await db.transactions.count()).toBe(1);
  });
  it('deleteTransaction removes linked goal contributions', async () => {
    const db = createTestDb();
    const a = await createAccount({ name: 'Main', type: 'bank', currency: 'AED', openingBalanceMinor: 1000, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, db);
    const tx = await saveTransaction({ type: 'expense', amountMinor: 100, currency: 'AED', accountId: a.id, date: '2026-01-02' }, db);
    await db.goalContributions.put(stamp({ goalId: 'g', amountMinor: 100, date: '2026-01-02', transactionId: tx.id }));
    await db.goalContributions.put(stamp({ goalId: 'g', amountMinor: 50, date: '2026-01-02', transactionId: null }));
    await deleteTransaction(tx.id, db);
    expect(await db.transactions.count()).toBe(0);
    expect(await db.goalContributions.count()).toBe(1);
  });
  // BUG: src/db/repo.ts deleteTransaction() calls db.attachments.bulkDelete inside a Dexie rw transaction whose table
  // list is [transactions, goalContributions, syncQueue, syncMeta] — attachments is missing, so Dexie throws NotFoundError
  // and the transaction is rolled back whenever the record has receipts. Expected: transaction + its attachments removed.
  // Fix: add db.attachments to the transaction's table list.
  it('deleteTransaction also removes the receipt attachments', async () => {
    const db = createTestDb();
    const a = await createAccount({ name: 'Main', type: 'bank', currency: 'AED', openingBalanceMinor: 1000, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, db);
    await db.attachments.put({ id: 'att', name: 'x', mime: 'image/png', size: 1, blob: new Blob(['x']), createdAt: 'x' });
    const tx = await saveTransaction({ type: 'expense', amountMinor: 100, currency: 'AED', accountId: a.id, date: '2026-01-02', attachmentIds: ['att'] }, db);
    await deleteTransaction(tx.id, db);
    expect(await db.transactions.count()).toBe(0);
    expect(await db.attachments.get('att')).toBeUndefined();
  });
});

describe('goal contributions', () => {
  it('with fromAccountId records a transfer that moves balances but leaves net worth unchanged', async () => {
    const db = createTestDb();
    const main = await createAccount({ name: 'Main', type: 'bank', currency: 'AED', openingBalanceMinor: 100000, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, db);
    const sav = await createAccount({ name: 'Savings', type: 'savings', currency: 'AED', openingBalanceMinor: 0, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, db);
    const g = mkGoal({ accountId: sav.id });
    await db.goals.put(g);
    const before = computeNetWorth({ reporting: 'AED', accounts: [main, sav], transactions: [], investments: [], valuations: [], assets: [], liabilities: [], rates: [] }).netWorthMinor;
    const c = await addGoalContribution({ goal: g, amountMinor: 30000, date: '2026-02-01', fromAccountId: main.id }, db);
    const txs = await db.transactions.toArray();
    expect(txs).toHaveLength(1);
    expect(txs[0]).toMatchObject({ type: 'transfer', accountId: main.id, toAccountId: sav.id, amountMinor: 30000, goalId: g.id });
    expect(c.transactionId).toBe(txs[0]!.id);
    const bal = balancesByAccount([main, sav], txs);
    expect(bal.get(main.id)).toBe(70000);
    expect(bal.get(sav.id)).toBe(30000);
    const after = computeNetWorth({ reporting: 'AED', accounts: [main, sav], transactions: txs, investments: [], valuations: [], assets: [], liabilities: [], rates: [] }).netWorthMinor;
    expect(after).toBe(before);
    expect((await db.goalContributions.get(c.id))?.amountMinor).toBe(30000);
  });
  it('without an account only earmarks', async () => {
    const db = createTestDb();
    const g = mkGoal({});
    await db.goals.put(g);
    const c = await addGoalContribution({ goal: g, amountMinor: 500, date: '2026-02-01' }, db);
    expect(c.transactionId).toBeNull();
    expect(await db.transactions.count()).toBe(0);
  });
});

describe('snapshots and sync queue', () => {
  const snap = { currency: 'AED', cashMinor: 1, investmentsMinor: 2, otherAssetsMinor: 3, liabilitiesMinor: 4, netWorthMinor: 2, unconvertedCount: 0 };
  it('recordSnapshotIfDue is idempotent per day and updates on change', async () => {
    const db = createTestDb();
    await recordSnapshotIfDue(snap, db);
    await recordSnapshotIfDue(snap, db);
    expect(await db.snapshots.count()).toBe(1);
    await recordSnapshotIfDue({ ...snap, netWorthMinor: 99 }, db);
    const all = await db.snapshots.toArray();
    expect(all).toHaveLength(1);
    expect(all[0]!.netWorthMinor).toBe(99);
  });
  it('enqueues sync ops only when cloud is enabled', async () => {
    const db = createTestDb();
    const a = await createAccount({ name: 'Main', type: 'bank', currency: 'AED', openingBalanceMinor: 0, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, db);
    expect(await db.syncQueue.count()).toBe(0);
    await db.syncMeta.put({ key: 'cloudEnabled', value: '1' });
    await upsert('accounts', { ...a, name: 'Renamed' }, db);
    await remove('accounts', a.id, db);
    const q = await db.syncQueue.toArray();
    expect(q.map((i) => i.op)).toEqual(['upsert', 'delete']);
    expect(q[0]).toMatchObject({ table: 'accounts', recordId: a.id, attempts: 0 });
    expect(await db.accounts.get(a.id)).toBeUndefined();
  });
});

describe('isolation and persistence', () => {
  it('two databases never see each other\'s data', async () => {
    const a = createTestDb(), b = createTestDb();
    await createAccount({ name: 'A only', type: 'bank', currency: 'AED', openingBalanceMinor: 0, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, a);
    expect(await a.accounts.count()).toBe(1);
    expect(await b.accounts.count()).toBe(0);
  });
  it('data survives closing and reopening the database', async () => {
    const name = `persist-${Math.random().toString(36).slice(2)}`;
    const first = new WealthCompassDB(name);
    const acc = await createAccount({ name: 'Persisted', type: 'bank', currency: 'AED', openingBalanceMinor: 4200, openingDate: '2026-01-01', includeInNetWorth: true, isLiquid: true }, first);
    await saveTransaction({ type: 'income', amountMinor: 100, currency: 'AED', accountId: acc.id, date: '2026-01-02' }, first);
    first.close();
    const second = new WealthCompassDB(name);
    expect((await second.accounts.get(acc.id))?.name).toBe('Persisted');
    expect(await second.transactions.count()).toBe(1);
    second.close();
  });
});
