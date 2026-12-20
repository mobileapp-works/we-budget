import {
  INITIAL_INTERSTITIAL_STATE,
  INTERSTITIAL_POLICY,
  markShown,
  parseInterstitialState,
  recordSave,
  type InterstitialState,
} from './interstitialPolicy';

const MIN = 60 * 1000;
// 端末のタイムゾーンに依らないよう、日付は new Date(年, 月, 日, 時) で作る
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();

/** 保存を n 回くり返し、表示した回数を返す（在庫は常にある前提）。 */
function simulate(times: number[], start: InterstitialState = INITIAL_INTERSTITIAL_STATE) {
  let state = start;
  let shown = 0;
  for (const t of times) {
    const r = recordSave(state, t);
    state = r.next;
    if (r.shouldShow) {
      state = markShown(state, t);
      shown += 1;
    }
  }
  return { state, shown };
}

describe('interstitialPolicy', () => {
  it('4回保存ごとに1回出す', () => {
    const times = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => at(10, 9) + i * 10 * MIN);
    expect(simulate(times).shown).toBe(2);
    expect(INTERSTITIAL_POLICY.showEveryNSaves).toBe(4);
  });

  it('アプリを閉じても回数を数え続ける（保存した状態から再開できる）', () => {
    const day1 = simulate([at(10, 9), at(10, 9, 5)]);
    const restored = parseInterstitialState(JSON.stringify(day1.state));
    const day2 = simulate([at(11, 20), at(11, 20, 10)], restored);
    expect(day1.shown).toBe(0);
    expect(day2.shown).toBe(1);
  });

  it('前回表示から3分以内なら出さない', () => {
    const start = markShown(
      { ...INITIAL_INTERSTITIAL_STATE, saveCount: 3, dayKey: '', dayShownCount: 0 },
      at(10, 9)
    );
    const r = recordSave(start, at(10, 9, 2));
    expect(r.next.saveCount).toBe(4);
    expect(r.shouldShow).toBe(false);
  });

  it('1日2回まで、日付が変われば数え直す', () => {
    // 同じ日に 4件ずつ 3 回（間は10分）→ 2回まで
    const sameDay = Array.from({ length: 12 }, (_, i) => at(10, 9) + i * 10 * MIN);
    const r1 = simulate(sameDay);
    expect(r1.shown).toBe(2);
    // 翌日も 4 件 → 1 回出る
    const r2 = simulate([0, 1, 2, 3].map((i) => at(11, 9) + i * 10 * MIN), r1.state);
    expect(r2.shown).toBe(1);
  });

  it('続けて入力（30秒おき）しているときは連続で出さない', () => {
    const times = Array.from({ length: 8 }, (_, i) => at(10, 9) + i * 30 * 1000);
    expect(simulate(times).shown).toBe(1);
  });

  it('壊れた保存データは初期値に戻す', () => {
    expect(parseInterstitialState(null)).toEqual(INITIAL_INTERSTITIAL_STATE);
    expect(parseInterstitialState('{')).toEqual(INITIAL_INTERSTITIAL_STATE);
    expect(parseInterstitialState('{"saveCount":-1,"lastShownAt":"x"}')).toEqual(INITIAL_INTERSTITIAL_STATE);
  });
});
