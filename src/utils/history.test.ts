import { filterExpenses, groupExpensesByDate, matchesPayer, sumBaseAmount, DEFAULT_EXPENSE_FILTER } from './history';
import { formatDayHeader } from './date';
import { makeExpense } from '@/test-utils/factories';

const SELF = 'user-1';
const PARTNER = 'user-2';

describe('matchesPayer', () => {
  const mine = makeExpense({ payerUserId: SELF });
  const partners = makeExpense({ payerUserId: PARTNER });
  const shared = makeExpense({ payerUserId: null, isSharedPayment: true });
  const retired = makeExpense({ payerUserId: null, isSharedPayment: false });

  it('all はすべて当てはまる', () => {
    expect([mine, partners, shared, retired].every((e) => matchesPayer(e, 'all', SELF))).toBe(true);
  });
  it('self は自分払いだけ', () => {
    expect([mine, partners, shared, retired].map((e) => matchesPayer(e, 'self', SELF))).toEqual([true, false, false, false]);
  });
  it('partner は相手払い（退会したユーザーを含む）', () => {
    expect([mine, partners, shared, retired].map((e) => matchesPayer(e, 'partner', SELF))).toEqual([false, true, false, true]);
  });
  it('shared は共同口座払いだけ', () => {
    expect([mine, partners, shared, retired].map((e) => matchesPayer(e, 'shared', SELF))).toEqual([false, false, true, false]);
  });
});

describe('filterExpenses', () => {
  const a = makeExpense({ categoryId: 'food', payerUserId: SELF });
  const b = makeExpense({ categoryId: 'food', payerUserId: PARTNER });
  const c = makeExpense({ categoryId: 'rent', payerUserId: SELF });

  it('既定（すべて）なら全件・順序そのまま', () => {
    expect(filterExpenses([a, b, c], DEFAULT_EXPENSE_FILTER, SELF)).toEqual([a, b, c]);
  });
  it('カテゴリと支払い者の両方で絞り込む', () => {
    expect(filterExpenses([a, b, c], { categoryId: 'food', payer: 'self' }, SELF)).toEqual([a]);
  });
});

describe('sumBaseAmount', () => {
  it('baseAmount（基準通貨換算）を合計する', () => {
    const usd = makeExpense({ amount: 10, currency: 'USD', exchangeRate: 150, baseAmount: 1500 });
    expect(sumBaseAmount([makeExpense({ amount: 1000 }), usd], 'JPY')).toBe(2500);
  });
  it('0件なら 0', () => expect(sumBaseAmount([], 'JPY')).toBe(0));
});

describe('groupExpensesByDate', () => {
  it('日付の新しい順にまとめ、日ごとの合計を出す', () => {
    const d1a = makeExpense({ expenseDate: '2026-12-01', amount: 500, createdAt: '2026-12-01T01:00:00Z' });
    const d2 = makeExpense({ expenseDate: '2026-12-03', amount: 800 });
    const d1b = makeExpense({ expenseDate: '2026-12-01', amount: 300, createdAt: '2026-12-01T05:00:00Z' });
    const groups = groupExpensesByDate([d1a, d2, d1b], 'JPY');
    expect(groups.map((g) => g.date)).toEqual(['2026-12-03', '2026-12-01']);
    expect(groups[1]!.total).toBe(800);
    // 同じ日の中は記録が新しい順
    expect(groups[1]!.data).toEqual([d1b, d1a]);
  });
  it('0件なら空配列', () => expect(groupExpensesByDate([], 'JPY')).toEqual([]));
});

describe('formatDayHeader', () => {
  it('日本語は「M月D日（曜）」', () => expect(formatDayHeader('2026-12-15', 'ja')).toBe('12月15日（火）'));
  it('ja-JP でも日本語', () => expect(formatDayHeader('2026-12-15', 'ja-JP')).toBe('12月15日（火）'));
  it('英語は「Tue, Dec 15」', () => expect(formatDayHeader('2026-12-15', 'en-US')).toBe('Tue, Dec 15'));
});
