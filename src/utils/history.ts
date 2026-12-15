/**
 * 支出履歴の絞り込み・日付ごとのまとめ・合計（純粋関数）。
 * 多通貨: 合計は基準通貨換算済みの baseAmount を足す（予算・レポートと同じ基準）。
 */
import type { Expense, ISODate, UUID } from '@/types/models';
import { roundMoney } from './money';

/** 支払い者での絞り込み。'partner' は相手（退会したユーザーを含む）。 */
export type PayerFilter = 'all' | 'self' | 'partner' | 'shared';

export interface ExpenseFilter {
  categoryId: UUID | 'all';
  payer: PayerFilter;
}

export const DEFAULT_EXPENSE_FILTER: ExpenseFilter = { categoryId: 'all', payer: 'all' };

/** 支出が支払い者フィルタに当てはまるか。selfUserId はログイン中のユーザー。 */
export function matchesPayer(expense: Expense, payer: PayerFilter, selfUserId: UUID): boolean {
  switch (payer) {
    case 'all':
      return true;
    case 'shared':
      return expense.isSharedPayment;
    case 'self':
      return !expense.isSharedPayment && expense.payerUserId === selfUserId;
    case 'partner':
      return !expense.isSharedPayment && expense.payerUserId !== selfUserId;
  }
}

/** カテゴリと支払い者で絞り込む（元の並び順は保つ）。 */
export function filterExpenses(
  expenses: readonly Expense[],
  filter: ExpenseFilter,
  selfUserId: UUID
): Expense[] {
  return expenses.filter(
    (e) =>
      (filter.categoryId === 'all' || e.categoryId === filter.categoryId) &&
      matchesPayer(e, filter.payer, selfUserId)
  );
}

/** 基準通貨換算の合計。 */
export function sumBaseAmount(expenses: readonly Expense[], baseCurrency: string): number {
  let total = 0;
  for (const e of expenses) total += e.baseAmount;
  return roundMoney(total, baseCurrency);
}

export interface ExpenseDayGroup {
  /** 'YYYY-MM-DD' */
  date: ISODate;
  /** その日の合計（基準通貨） */
  total: number;
  data: Expense[];
}

/**
 * 日付ごとにまとめる。日付は新しい順、同じ日の中は記録が新しい順。
 * 入力の並び順には依存しない。
 */
export function groupExpensesByDate(expenses: readonly Expense[], baseCurrency: string): ExpenseDayGroup[] {
  const byDate = new Map<ISODate, Expense[]>();
  for (const e of expenses) {
    const list = byDate.get(e.expenseDate);
    if (list) list.push(e);
    else byDate.set(e.expenseDate, [e]);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([date, data]) => {
      const sorted = [...data].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
      return { date, total: sumBaseAmount(sorted, baseCurrency), data: sorted };
    });
}
