import {
  billingDateThisMonth,
  effectiveDay,
  hasRecordThisMonth,
  isOnOrAfterBillingDay,
  isSharedAccountInUse,
  jstMonthKey,
  shouldOfferThisMonthRecord,
  toJstDate,
  variableCostsAwaitingInput,
} from './fixedCost';
import { makeExpense, makeSharedEntry } from '@/test-utils/factories';
import type { FixedCost } from '@/types/models';

/** 日本時間の指定日時を Date にする（UTC-9h）。 */
const jst = (iso: string) => new Date(`${iso}+09:00`);

const makeFixedCost = (overrides: Partial<FixedCost> = {}): FixedCost => ({
  id: 'fc-1',
  pairId: 'pair-1',
  categoryId: 'rent',
  name: '家賃',
  type: 'fixed',
  amount: 80000,
  currency: 'JPY',
  payerUserId: 'user-1',
  isSharedPayment: false,
  billingDay: 1,
  reminderDay: null,
  isActive: true,
  ...overrides,
});

describe('日本時間の日付', () => {
  it('UTCでは前日でも日本時間の日付を返す', () => {
    // 2026-12-15 00:30 JST = 2026-12-14 15:30 UTC
    expect(toJstDate(jst('2026-12-15T00:30:00'))).toEqual({ year: 2026, month: 12, day: 15 });
    expect(jstMonthKey(jst('2027-01-01T00:05:00'))).toBe('2027-01');
  });
  it('計上日は月末に丸める', () => {
    expect(effectiveDay(31, 2026, 11)).toBe(30);
    expect(effectiveDay(31, 2027, 2)).toBe(28);
    expect(effectiveDay(29, 2028, 2)).toBe(29);
    expect(billingDateThisMonth(31, jst('2026-11-10T12:00:00'))).toBe('2026-11-30');
  });
});

describe('isOnOrAfterBillingDay', () => {
  it('計上日の前日まではまだ自動計上される', () => {
    expect(isOnOrAfterBillingDay(15, jst('2026-12-14T23:59:00'))).toBe(false);
  });
  it('計上日の当日はもう自動計上されない（0時に走り終わっている）', () => {
    expect(isOnOrAfterBillingDay(15, jst('2026-12-15T00:01:00'))).toBe(true);
  });
  it('31日指定は30日の月の30日に当日扱い', () => {
    expect(isOnOrAfterBillingDay(31, jst('2026-11-30T09:00:00'))).toBe(true);
    expect(isOnOrAfterBillingDay(31, jst('2026-11-29T09:00:00'))).toBe(false);
  });
});

describe('shouldOfferThisMonthRecord', () => {
  const now = jst('2026-12-15T10:00:00');
  it('計上日を過ぎて登録したら聞く', () => {
    expect(shouldOfferThisMonthRecord(makeFixedCost({ billingDay: 1 }), [], now)).toBe(true);
  });
  it('計上日の当日に登録しても聞く', () => {
    expect(shouldOfferThisMonthRecord(makeFixedCost({ billingDay: 15 }), [], now)).toBe(true);
  });
  it('計上日がまだ先なら聞かない', () => {
    expect(shouldOfferThisMonthRecord(makeFixedCost({ billingDay: 25 }), [], now)).toBe(false);
  });
  it('今月分がもうあれば聞かない', () => {
    const rec = makeExpense({ fixedCostId: 'fc-1', expenseDate: '2026-12-01' });
    expect(shouldOfferThisMonthRecord(makeFixedCost(), [rec], now)).toBe(false);
  });
  it('先月分の記録は今月分に数えない', () => {
    const rec = makeExpense({ fixedCostId: 'fc-1', expenseDate: '2026-11-01' });
    expect(hasRecordThisMonth('fc-1', [rec], now)).toBe(false);
    expect(shouldOfferThisMonthRecord(makeFixedCost(), [rec], now)).toBe(true);
  });
  it('変動・停止中・金額なしは聞かない', () => {
    expect(shouldOfferThisMonthRecord(makeFixedCost({ type: 'variable', amount: null }), [], now)).toBe(false);
    expect(shouldOfferThisMonthRecord(makeFixedCost({ isActive: false }), [], now)).toBe(false);
    expect(shouldOfferThisMonthRecord(makeFixedCost({ amount: null }), [], now)).toBe(false);
  });
});

describe('variableCostsAwaitingInput', () => {
  const now = jst('2026-12-15T10:00:00');
  const electric = makeFixedCost({ id: 'v-1', type: 'variable', amount: null, billingDay: 10, reminderDay: 10 });
  const water = makeFixedCost({ id: 'v-2', type: 'variable', amount: null, billingDay: 20, reminderDay: 20 });
  const rent = makeFixedCost({ id: 'f-1' });

  it('リマインド日を過ぎて未入力の変動だけ返す', () => {
    expect(variableCostsAwaitingInput([electric, water, rent], [], now).map((f) => f.id)).toEqual(['v-1']);
  });
  it('今月分が入っていれば返さない', () => {
    const rec = makeExpense({ fixedCostId: 'v-1', expenseDate: '2026-12-12' });
    expect(variableCostsAwaitingInput([electric], [rec], now)).toEqual([]);
  });
  it('停止中は返さない', () => {
    expect(variableCostsAwaitingInput([{ ...electric, isActive: false }], [], now)).toEqual([]);
  });
});

describe('isSharedAccountInUse', () => {
  it('どちらかに1件でもあれば使っている', () => {
    expect(isSharedAccountInUse([makeSharedEntry()], [])).toBe(true);
    expect(isSharedAccountInUse([], [makeExpense({ isSharedPayment: true, payerUserId: null })])).toBe(true);
  });
  it('片方が読み込み中でも、もう片方に記録があれば使っている', () => {
    expect(isSharedAccountInUse(undefined, [makeExpense({ isSharedPayment: true, payerUserId: null })])).toBe(true);
  });
  it('両方0件なら使っていない', () => {
    expect(isSharedAccountInUse([], [])).toBe(false);
  });
  it('記録が見つからず、まだ読み込み中なら判定しない', () => {
    expect(isSharedAccountInUse(undefined, [])).toBeUndefined();
    expect(isSharedAccountInUse([], undefined)).toBeUndefined();
  });
});
