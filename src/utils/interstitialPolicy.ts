/**
 * 全画面（インタースティシャル）広告を出すかどうかの判定。副作用なしの純粋関数。
 *
 * 方針（v1.1.0〜）:
 *   - 新しい支出を保存した直後だけ出す（入力中・編集時は出さない）
 *   - 保存 4 回ごとに 1 回。回数はアプリを閉じても数え続ける
 *     （v1.0.1 はアプリを開くたびに 0 に戻り、1 回の起動で 5 件保存しないと出なかった）
 *   - 前回表示から 3 分以上あける（続けて何件も入力しているときに連続で出さない）
 *   - 1 日（端末の日付）2 回まで
 */

export const INTERSTITIAL_POLICY = {
  showEveryNSaves: 4,
  minIntervalMs: 3 * 60 * 1000,
  maxPerDay: 2,
} as const;

export interface InterstitialState {
  /** これまでの新規保存回数（表示のたびには戻さない） */
  saveCount: number;
  /** 前回表示した時刻（ms）。未表示なら 0 */
  lastShownAt: number;
  /** dayShownCount を数えている日（YYYY-MM-DD、端末の日付） */
  dayKey: string;
  /** dayKey の日に表示した回数 */
  dayShownCount: number;
}

export const INITIAL_INTERSTITIAL_STATE: InterstitialState = {
  saveCount: 0,
  lastShownAt: 0,
  dayKey: '',
  dayShownCount: 0,
};

/** 端末の日付を YYYY-MM-DD で返す。 */
export function localDayKey(now: number): string {
  const d = new Date(now);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * 新規保存を 1 回数え、表示してよいかを返す。
 * shouldShow が true でも、広告の在庫が無ければ呼び出し側は出さない。
 * その場合は markShown を呼ばない（次の条件を満たす保存まで待つ）。
 */
export function recordSave(
  state: InterstitialState,
  now: number
): { next: InterstitialState; shouldShow: boolean } {
  const today = localDayKey(now);
  const sameDay = state.dayKey === today;
  const next: InterstitialState = {
    ...state,
    saveCount: state.saveCount + 1,
    dayKey: today,
    dayShownCount: sameDay ? state.dayShownCount : 0,
  };
  const shouldShow =
    next.saveCount % INTERSTITIAL_POLICY.showEveryNSaves === 0 &&
    now - next.lastShownAt >= INTERSTITIAL_POLICY.minIntervalMs &&
    next.dayShownCount < INTERSTITIAL_POLICY.maxPerDay;
  return { next, shouldShow };
}

/** 実際に表示したときに呼ぶ。 */
export function markShown(state: InterstitialState, now: number): InterstitialState {
  const today = localDayKey(now);
  return {
    ...state,
    lastShownAt: now,
    dayKey: today,
    dayShownCount: (state.dayKey === today ? state.dayShownCount : 0) + 1,
  };
}

/** 保存データを読み戻す。形が崩れていれば初期値に戻す。 */
export function parseInterstitialState(raw: string | null): InterstitialState {
  if (!raw) return INITIAL_INTERSTITIAL_STATE;
  try {
    const v = JSON.parse(raw) as Partial<InterstitialState>;
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
    return {
      saveCount: num(v.saveCount),
      lastShownAt: num(v.lastShownAt),
      dayKey: typeof v.dayKey === 'string' ? v.dayKey : '',
      dayShownCount: num(v.dayShownCount),
    };
  } catch {
    return INITIAL_INTERSTITIAL_STATE;
  }
}
