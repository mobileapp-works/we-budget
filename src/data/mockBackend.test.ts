/**
 * mockBackend の支出取得（月 / 日付範囲）の単体テスト。
 * 重点: 範囲取得は両端を含むこと・削除済みを除くこと・月取得と同じ並び順（日付降順）であること。
 * 年間レポート（listExpensesInRange）が月取得（listExpenses）と食い違わないことを固定する。
 */
import { mockBackend } from './mockBackend';
import type { ExpenseInput } from './backend';

const base: ExpenseInput = {
  categoryId: 'cat-food',
  amount: 100,
  currency: 'JPY',
  exchangeRate: 1,
  baseAmount: 100,
  payerUserId: null,
  isSharedPayment: true,
  expenseDate: '2025-06-15',
  description: null,
  storeName: null,
  receiptImageUrl: null,
};

describe('mockBackend.listExpensesInRange', () => {
  it('両端の日付を含み、範囲外は除外する', async () => {
    const a = await mockBackend.addExpense({ ...base, expenseDate: '2025-01-01', amount: 1 });
    const b = await mockBackend.addExpense({ ...base, expenseDate: '2025-12-31', amount: 2 });
    const out = await mockBackend.addExpense({ ...base, expenseDate: '2026-01-01', amount: 3 });
    const before = await mockBackend.addExpense({ ...base, expenseDate: '2024-12-31', amount: 4 });

    const ids = (await mockBackend.listExpensesInRange('2025-01-01', '2025-12-31')).map((e) => e.id);
    expect(ids).toContain(a.id);
    expect(ids).toContain(b.id);
    expect(ids).not.toContain(out.id);
    expect(ids).not.toContain(before.id);
  });

  it('月範囲の指定は listExpenses(monthKey) と同じ結果になる', async () => {
    await mockBackend.addExpense({ ...base, expenseDate: '2025-06-01' });
    await mockBackend.addExpense({ ...base, expenseDate: '2025-06-30' });
    await mockBackend.addExpense({ ...base, expenseDate: '2025-07-01' });

    const byMonth = (await mockBackend.listExpenses('2025-06')).map((e) => e.id);
    const byRange = (await mockBackend.listExpensesInRange('2025-06-01', '2025-06-30')).map((e) => e.id);
    expect(byRange).toEqual(byMonth);
    expect(byMonth.length).toBeGreaterThanOrEqual(2);
  });

  it('日付降順で返し、削除済みは含めない', async () => {
    const older = await mockBackend.addExpense({ ...base, expenseDate: '2023-03-01' });
    const newer = await mockBackend.addExpense({ ...base, expenseDate: '2023-03-20' });
    const gone = await mockBackend.addExpense({ ...base, expenseDate: '2023-03-10' });
    await mockBackend.deleteExpense(gone.id);

    const list = await mockBackend.listExpensesInRange('2023-03-01', '2023-03-31');
    expect(list.map((e) => e.id)).toEqual([newer.id, older.id]);
  });
});
