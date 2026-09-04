import { getMonthKey, getMonthRange, getYearRange, isSameMonth, shiftMonthKey, isFutureMonth } from './date';

describe('getMonthKey', () => {
  it('YYYY-MM 形式を返す', () => {
    expect(getMonthKey('2026-06-15')).toBe('2026-06');
    expect(getMonthKey('2026-12-31')).toBe('2026-12');
  });
});

describe('getMonthRange', () => {
  it('当月の開始日・終了日を返す', () => {
    expect(getMonthRange('2026-06-15')).toEqual({ start: '2026-06-01', end: '2026-06-30' });
  });
  it('2月（うるう年でない）は28日まで', () => {
    expect(getMonthRange('2026-02-10')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });
});

describe('isSameMonth', () => {
  it('同じ月は true', () => {
    expect(isSameMonth('2026-06-01', '2026-06-30')).toBe(true);
  });
  it('違う月は false', () => {
    expect(isSameMonth('2026-06-30', '2026-07-01')).toBe(false);
    expect(isSameMonth('2025-06-15', '2026-06-15')).toBe(false);
  });
});

describe('shiftMonthKey', () => {
  it('年をまたいで前後の月キーを返す', () => {
    expect(shiftMonthKey('2026-09', -1)).toBe('2026-08');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-09', 0)).toBe('2026-09');
  });
});

describe('isFutureMonth', () => {
  it('今月と過去月は false、翌月以降は true', () => {
    const now = new Date('2026-09-04');
    expect(isFutureMonth('2026-09', now)).toBe(false);
    expect(isFutureMonth('2026-08', now)).toBe(false);
    expect(isFutureMonth('2026-10', now)).toBe(true);
    expect(isFutureMonth('2027-01', now)).toBe(true);
  });
});

describe('getYearRange', () => {
  it('月キーが属する年の 1/1〜12/31 を返す', () => {
    expect(getYearRange('2026-09')).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(getYearRange('2025-01')).toEqual({ start: '2025-01-01', end: '2025-12-31' });
  });
});
