/**
 * AdMob の ID 解決（純粋関数。ネイティブモジュールや react-native を import しない）。
 *
 * 本番の ID はリポジトリ直下の admob.config.json だけで管理する。
 * - アプリID（ca-app-pub-XXXX~XXXX）: app.config.ts がネイティブ設定（Info.plist）へ渡す
 * - 広告ユニットID（ca-app-pub-XXXX/XXXX）: ここで解決して広告コンポーネントへ渡す
 */
import admobConfig from '../../admob.config.json';

export type AdPlatform = 'ios' | 'android';
export type AdKind = 'banner' | 'interstitial';

export type AdmobPlatformConfig = {
  appId: string;
  bannerUnitId: string;
  interstitialUnitId: string;
};

export type AdmobConfig = Record<AdPlatform, AdmobPlatformConfig>;

export const ADMOB_CONFIG: AdmobConfig = {
  ios: admobConfig.ios,
  android: admobConfig.android,
};

/** Google 公式のテスト用 publisher（これの ID は本番では収益にならない） */
export const GOOGLE_TEST_PUBLISHER_ID = '3940256099942544';

/**
 * Google 公式のテスト用広告ユニットID。
 * https://developers.google.com/admob/ios/test-ads
 */
export const TEST_AD_UNIT_IDS: Record<AdPlatform, Record<AdKind, string>> = {
  ios: {
    banner: 'ca-app-pub-3940256099942544/2934735716',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
  },
  android: {
    banner: 'ca-app-pub-3940256099942544/6300978111',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
  },
};

export const ADMOB_APP_ID_PATTERN = /^ca-app-pub-(\d{16})~\d{10}$/;
export const ADMOB_AD_UNIT_ID_PATTERN = /^ca-app-pub-(\d{16})\/\d{10}$/;

/** ID から publisher 番号（16桁）を取り出す。形式が違えば null。 */
export function publisherOf(id: string): string | null {
  const m = ADMOB_APP_ID_PATTERN.exec(id) ?? ADMOB_AD_UNIT_ID_PATTERN.exec(id);
  return m?.[1] ?? null;
}

/**
 * 表示する広告ユニットIDを返す。
 * - useTestIds（開発ビルド・モック時）は常にテストID（本番IDでの自己表示はアカウント停止のリスク）
 * - 本番は admob.config.json の値。未設定ならテストIDにフォールバック（クラッシュ回避）
 */
export function resolveAdUnitId(
  kind: AdKind,
  platform: AdPlatform,
  useTestIds: boolean,
  config: AdmobConfig = ADMOB_CONFIG,
): string {
  const test = TEST_AD_UNIT_IDS[platform][kind];
  if (useTestIds) return test;
  const p = config[platform];
  const prod = kind === 'banner' ? p.bannerUnitId : p.interstitialUnitId;
  return prod || test;
}
