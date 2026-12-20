/**
 * 日付ユーティリティ（純粋関数）。dayjs をラップして用途を限定する。
 */
import dayjs from 'dayjs';
import type { ISODate } from '@/types/models';

/** 'YYYY-MM' 形式の月キーを返す。 */
export function getMonthKey(date: ISODate | Date = new Date()): string {
  return dayjs(date).format('YYYY-MM');
}

/** 月キー（'YYYY-MM'）を delta ヶ月ずらす（負値で過去へ）。 */
export function shiftMonthKey(monthKey: string, delta: number): string {
  return dayjs(`${monthKey}-01`).add(delta, 'month').format('YYYY-MM');
}

/** 月キーが「今月より後（未来）」か判定する。月切替の「次へ」を止める用途。 */
export function isFutureMonth(monthKey: string, now: ISODate | Date = new Date()): boolean {
  return dayjs(`${monthKey}-01`).isAfter(dayjs(now), 'month');
}

/** 月キーが属する年の開始日・終了日（'YYYY-MM-DD'）を返す。年間レポートの取得範囲。 */
export function getYearRange(monthKey: string): { start: ISODate; end: ISODate } {
  const d = dayjs(`${monthKey}-01`);
  return { start: d.startOf('year').format('YYYY-MM-DD'), end: d.endOf('year').format('YYYY-MM-DD') };
}

/** 当月の開始日・終了日（'YYYY-MM-DD'）を返す。 */
export function getMonthRange(date: ISODate | Date = new Date()): { start: ISODate; end: ISODate } {
  const d = dayjs(date);
  return {
    start: d.startOf('month').format('YYYY-MM-DD'),
    end: d.endOf('month').format('YYYY-MM-DD'),
  };
}

/** 2つの日付が同じ月か判定する。 */
export function isSameMonth(a: ISODate | Date, b: ISODate | Date): boolean {
  return dayjs(a).isSame(dayjs(b), 'month');
}

/** 今日の 'YYYY-MM-DD'。 */
export function today(): ISODate {
  return dayjs().format('YYYY-MM-DD');
}

/** 表示用に日付を整形する（ロケール依存の簡易版）。 */
export function formatDate(date: ISODate | Date, locale = 'ja'): string {
  const d = dayjs(date);
  return locale === 'ja' ? d.format('M月D日') : d.format('MMM D');
}

/** 表示用に「年」を整形する（例: 2026年 / 2026）。 */
export function formatYear(date: ISODate | Date = new Date(), locale = 'ja'): string {
  const d = dayjs(date);
  return locale.startsWith('ja') ? d.format('YYYY年') : d.format('YYYY');
}

/** 表示用に「年月」を整形する（例: 2026年7月 / July 2026）。 */
export function formatMonth(date: ISODate | Date = new Date(), locale = 'ja'): string {
  const d = dayjs(date);
  return locale.startsWith('ja') ? d.format('YYYY年M月') : d.format('MMMM YYYY');
}

const JA_WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** 履歴の日付見出し（例: 12月15日（火） / Tue, Dec 15）。 */
export function formatDayHeader(date: ISODate | Date, locale = 'ja'): string {
  const d = dayjs(date);
  if (locale.startsWith('ja')) return `${d.format('M月D日')}（${JA_WEEKDAYS[d.day()]}）`;
  return `${EN_WEEKDAYS[d.day()]}, ${d.format('MMM D')}`;
}
