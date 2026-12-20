/**
 * インタースティシャル（全画面）広告の頻度制御つきコントローラ。
 *
 * トリガー: 新しい支出の保存後（`recordSaveAndMaybeShowInterstitial`）。入力画面を閉じたあとに出す。
 * 頻度ルールは src/utils/interstitialPolicy.ts（4回保存ごと・3分以上あける・1日2回まで）。
 * 回数は端末に保存し、アプリを閉じても数え続ける。
 *
 * ⚠️ ads.ts と同様、native ライブラリを **静的 import しない**（Expo Go クラッシュ回避）。
 *    adsSupported が true のときだけ動的 require する。広告は事前ロードしておき、
 *    条件を満たした瞬間に即表示（読み込み待ちで固まらせない）。
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { adsSupported, getInterstitialAdUnitId, isInterstitialSuppressedFor } from './ads';
import {
  INITIAL_INTERSTITIAL_STATE,
  markShown,
  parseInterstitialState,
  recordSave,
  type InterstitialState,
} from '@/utils/interstitialPolicy';

const STORAGE_KEY = 'ads.interstitial.v1';

let state: InterstitialState = INITIAL_INTERSTITIAL_STATE;
let stateLoaded: Promise<void> | null = null;

/** 端末に保存した回数を一度だけ読み込む（失敗しても初期値で続ける）。 */
function loadState(): Promise<void> {
  if (!stateLoaded) {
    stateLoaded = AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        state = parseInterstitialState(raw);
      })
      .catch(() => undefined);
  }
  return stateLoaded;
}

function saveState(): void {
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => undefined);
}

type Ads = typeof import('react-native-google-mobile-ads');
type InterstitialInstance = ReturnType<Ads['InterstitialAd']['createForAdRequest']>;

let ad: InterstitialInstance | null = null;
let loaded = false;
let loading = false;

/** 広告インスタンスを用意し、次の在庫を先読みする（多重ロードはガード）。 */
function createAndLoad(): void {
  if (!adsSupported || loading || loaded) return;
  try {
    const { InterstitialAd, AdEventType } = require('react-native-google-mobile-ads') as Ads;
    if (!ad) {
      ad = InterstitialAd.createForAdRequest(getInterstitialAdUnitId());
      ad.addAdEventListener(AdEventType.LOADED, () => {
        loaded = true;
        loading = false;
      });
      ad.addAdEventListener(AdEventType.CLOSED, () => {
        // 表示が閉じたら在庫が尽きるので次を先読み
        loaded = false;
        createAndLoad();
      });
      ad.addAdEventListener(AdEventType.ERROR, () => {
        loaded = false;
        loading = false;
      });
    }
    loading = true;
    ad.load();
  } catch (e) {
    loading = false;
    if (__DEV__) console.warn('[ads] interstitial load failed', e);
  }
}

/** 起動時に一度呼び、最初の在庫を先読みする。 */
export function preloadInterstitial(): void {
  void loadState();
  createAndLoad();
}

/**
 * 新しい支出を保存したときに呼ぶ。頻度条件を満たし在庫があれば全画面広告を表示する。
 * 条件を満たさない／在庫が無いときは表示せず、次の機会に備えて先読みだけ行う。
 *
 * @param email 現在のユーザーのメールアドレス。除外リスト（ads.ts）に含まれる場合は表示しない。
 */
export function recordSaveAndMaybeShowInterstitial(email?: string | null): void {
  if (!adsSupported) return;
  // 特定ユーザー（メールアドレス）は全画面広告の対象外（カウンタも進めない）。
  if (isInterstitialSuppressedFor(email)) return;

  void loadState().then(() => {
    const now = Date.now();
    const { next, shouldShow } = recordSave(state, now);
    state = next;

    if (shouldShow && loaded && ad) {
      state = markShown(state, now);
      loaded = false;
      try {
        ad.show();
      } catch (e) {
        if (__DEV__) console.warn('[ads] interstitial show failed', e);
      }
      // 表示後は CLOSED リスナーが次を先読みする
    } else {
      createAndLoad();
    }
    saveState();
  });
}
