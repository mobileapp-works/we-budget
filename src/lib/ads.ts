/**
 * AdMob（広告）の環境判定と広告ユニットIDの解決。
 *
 * ⚠️ このファイルは常にロードされる（アプリ起動時）ため、
 *    ネイティブモジュール（react-native-google-mobile-ads）を **import しない**。
 *    ライブラリは TurboModuleRegistry.getEnforcing を使うため、
 *    ネイティブが無い Expo Go で import すると即クラッシュする。
 *    実際の広告 API は adsSupported が true のときだけ動的 require する。
 */
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { IS_MOCK } from './env';
import { resolveAdUnitId, type AdPlatform } from './adUnitIds';

/**
 * 広告（ネイティブSDK）が使える実行環境か。
 * Expo Go（storeClient）ではネイティブモジュールが未リンクのため false。
 * development / production ビルドでは true。
 */
export const adsSupported =
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** iOS / Android 以外（web 等）は広告非対応だが、ID 解決は iOS 扱いにしておく */
const adPlatform: AdPlatform = Platform.OS === 'android' ? 'android' : 'ios';

/**
 * 表示するバナー広告ユニットIDを返す。
 * - 開発ビルド（__DEV__）またはモック時は常にテストID
 * - 本番ビルドでは admob.config.json の本番ID。未設定ならテストIDにフォールバック（誤課金・クラッシュ回避）
 */
export function getBannerAdUnitId(): string {
  return resolveAdUnitId('banner', adPlatform, __DEV__ || IS_MOCK);
}

/**
 * インタースティシャル（全画面）広告ユニットIDを返す。方針はバナーと同じ。
 */
export function getInterstitialAdUnitId(): string {
  return resolveAdUnitId('interstitial', adPlatform, __DEV__ || IS_MOCK);
}

/**
 * インタースティシャル（全画面）広告を「出さない」ユーザーのメールアドレス除外リスト。
 * ここにメールアドレスを追加すると、そのユーザーには全画面広告を表示しない。
 * ※バナー広告には影響しない（バナーは全ユーザーに表示）。
 * 用途例: 自分/家族のアカウント、ベータ協力者など。
 * 比較は大文字小文字を無視（小文字で保持）。
 */
export const INTERSTITIAL_AD_EXCLUDED_EMAILS: readonly string[] = [
  'taishirou16@gmail.com',
  'kanaho-s.twins_213@docomo.ne.jp',
];

/** 指定メールアドレスのユーザーがインタースティシャル除外対象かを返す。 */
export function isInterstitialSuppressedFor(email: string | null | undefined): boolean {
  if (!email) return false;
  return INTERSTITIAL_AD_EXCLUDED_EMAILS.includes(email.trim().toLowerCase());
}
