/**
 * app.json を土台に、AdMob のアプリIDだけを admob.config.json から差し込む。
 *
 * AdMob の ID はすべて admob.config.json で管理する（アプリID・広告ユニットID）。
 * ここではアプリIDを react-native-google-mobile-ads プラグインに渡す（ビルド時に Info.plist の
 * GADApplicationIdentifier になる）。アプリIDが無いと起動時にクラッシュするため、
 * 値が欠けていたら設定の読み込みの時点で失敗させる。
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';
import admobConfig from './admob.config.json';

const ADMOB_PLUGIN = 'react-native-google-mobile-ads';
const APP_ID_PATTERN = /^ca-app-pub-\d{16}~\d{10}$/;

function assertAppId(label: string, id: string): string {
  if (!APP_ID_PATTERN.test(id)) {
    throw new Error(`[app.config] admob.config.json の ${label}.appId が不正です: "${id}"`);
  }
  return id;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const iosAppId = assertAppId('ios', admobConfig.ios.appId);
  const androidAppId = assertAppId('android', admobConfig.android.appId);

  let found = false;
  const plugins = (config.plugins ?? []).map((plugin) => {
    const name = Array.isArray(plugin) ? plugin[0] : plugin;
    if (name !== ADMOB_PLUGIN) return plugin;
    found = true;
    const options = Array.isArray(plugin) && plugin[1] && typeof plugin[1] === 'object' ? plugin[1] : {};
    return [ADMOB_PLUGIN, { ...options, iosAppId, androidAppId }] as [string, Record<string, unknown>];
  });

  if (!found) {
    throw new Error(`[app.config] app.json の plugins に ${ADMOB_PLUGIN} がありません`);
  }

  return { ...config, plugins } as ExpoConfig;
};
