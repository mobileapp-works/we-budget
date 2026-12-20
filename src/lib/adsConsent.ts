/**
 * 広告の同意（UMP）を後から見直す入口。
 * 欧州など同意が必要な地域では、設定画面からいつでも同意を変えられるようにする
 * （Google のプライバシーとメッセージの要件。起動時の同意フローは useAdsInit）。
 *
 * ⚠️ ads.ts と同様、native ライブラリを静的 import しない（Expo Go クラッシュ回避）。
 */
import { adsSupported } from './ads';

type Ads = typeof import('react-native-google-mobile-ads');

/** 設定画面に「広告のプライバシー設定」を出す必要があるか。 */
export async function isAdPrivacyOptionsRequired(): Promise<boolean> {
  if (!adsSupported) return false;
  try {
    const { AdsConsent, AdsConsentPrivacyOptionsRequirementStatus } =
      require('react-native-google-mobile-ads') as Ads;
    const info = await AdsConsent.getConsentInfo();
    return info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  } catch (e) {
    if (__DEV__) console.warn('[ads] getConsentInfo failed', e);
    return false;
  }
}

/** 同意の見直しフォームを出す。閉じたら終わる。 */
export async function showAdPrivacyOptions(): Promise<void> {
  if (!adsSupported) return;
  const { AdsConsent } = require('react-native-google-mobile-ads') as Ads;
  await AdsConsent.showPrivacyOptionsForm();
}
