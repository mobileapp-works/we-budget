/**
 * 固定費まわりの判定（純粋関数）。
 *
 * サーバーの自動計上（post_fixed_expenses）と変動固定費リマインド（send_variable_reminders）は
 * 日本時間（Asia/Tokyo）の日付で動くため、アプリ側の判定も日本時間にそろえる。
 * 端末のタイムゾーンに関係なく、UTC+9 の暦日で計算する（日本は夏時間なし）。
 */
import type { Expense, FixedCost, ISODate, SharedAccountEntry } from '@/types/models';

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export interface JstDate {
  year: number;
  /** 1-12 */
  month: number;
  /** 1-31 */
  day: number;
}

/** 日本時間の暦日を返す。 */
export function toJstDate(now: Date = new Date()): JstDate {
  const d = new Date(now.getTime() + JST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** その月の日数（month は 1-12）。 */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 計上日（1-31）をその月の実在日に丸める（29〜31日がない月は月末）。サーバーの least(billing_day, 月末) と同じ。 */
export function effectiveDay(day: number, year: number, month: number): number {
  return Math.min(day, daysInMonth(year, month));
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 日本時間の今月の月キー（'YYYY-MM'）。 */
export function jstMonthKey(now: Date = new Date()): string {
  const { year, month } = toJstDate(now);
  return `${year}-${pad2(month)}`;
}

/** 今月（日本時間）の計上日を 'YYYY-MM-DD' で返す。 */
export function billingDateThisMonth(billingDay: number, now: Date = new Date()): ISODate {
  const { year, month } = toJstDate(now);
  return `${year}-${pad2(month)}-${pad2(effectiveDay(billingDay, year, month))}`;
}

/**
 * 今月の自動計上がもう走らないか（= 今日が今月の計上日の当日以降か）。
 * 自動計上は計上日の0時(日本時間)に1回だけ動くので、当日に登録した分もその月は計上されない。
 */
export function isOnOrAfterBillingDay(billingDay: number, now: Date = new Date()): boolean {
  const { year, month, day } = toJstDate(now);
  return day >= effectiveDay(billingDay, year, month);
}

/** 今月（日本時間）の支出のうち、指定の固定費に紐づくものがあるか。 */
export function hasRecordThisMonth(fixedCostId: string, expenses: readonly Expense[], now: Date = new Date()): boolean {
  const key = jstMonthKey(now);
  return expenses.some((e) => e.fixedCostId === fixedCostId && e.expenseDate.startsWith(key));
}

/**
 * 固定費を保存したときに「今月分も記録する？」と聞くべきか。
 * 金額の決まっている有効な固定費で、今月の計上日がもう来ていて（当日を含む）、今月分がまだ無いとき。
 */
export function shouldOfferThisMonthRecord(
  fc: Pick<FixedCost, 'id' | 'type' | 'amount' | 'billingDay' | 'isActive'>,
  expensesThisMonth: readonly Expense[],
  now: Date = new Date()
): boolean {
  if (fc.type !== 'fixed' || !fc.isActive) return false;
  if (fc.amount === null || fc.amount <= 0) return false;
  if (!isOnOrAfterBillingDay(fc.billingDay, now)) return false;
  return !hasRecordThisMonth(fc.id, expensesThisMonth, now);
}

/**
 * 金額が毎月変わる固定費のうち、今月分の入力を促すべきもの。
 * リマインド日（なければ計上日）の当日以降で、今月分がまだ入っていない有効なもの。
 * ホームと固定費画面の「今月分が未入力」表示に使う。
 */
export function variableCostsAwaitingInput(
  fixedCosts: readonly FixedCost[],
  expensesThisMonth: readonly Expense[],
  now: Date = new Date()
): FixedCost[] {
  return fixedCosts.filter(
    (fc) =>
      fc.type === 'variable' &&
      fc.isActive &&
      isOnOrAfterBillingDay(fc.reminderDay ?? fc.billingDay, now) &&
      !hasRecordThisMonth(fc.id, expensesThisMonth, now)
  );
}

/**
 * このペアに共同口座を出すか。
 * 共同口座払いの支出か共同口座の入出金が1件でもあれば（削除済みは含まない）出す。
 * どちらかが未取得なら undefined（判定できない）。
 */
export function isSharedAccountInUse(
  entries: readonly SharedAccountEntry[] | undefined,
  sharedExpenses: readonly Expense[] | undefined
): boolean | undefined {
  if ((entries && entries.length > 0) || (sharedExpenses && sharedExpenses.length > 0)) return true;
  if (entries === undefined || sharedExpenses === undefined) return undefined;
  return false;
}
