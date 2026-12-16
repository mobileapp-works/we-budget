/**
 * アプリ内課金ライブラリ（expo-iap）の遅延読み込み。
 *
 * ⚠️ expo-iap はネイティブモジュール。Expo Go や expo-iap を含まない古い dev build では
 *    ネイティブが無いため、トップレベルで import せず、使う直前に require する（src/lib/ads.ts と同じ方針）。
 *    読み込めない環境では null を返し、画面側は「この環境では使えません」を表示する。
 */
import { iapEnvironmentSupported } from './tip';

export type ExpoIapModule = typeof import('expo-iap');

let cached: ExpoIapModule | null | undefined;

/** expo-iap を返す。使えない環境では null。 */
export function loadIap(): ExpoIapModule | null {
  if (cached !== undefined) return cached;
  if (!iapEnvironmentSupported) {
    cached = null;
    return cached;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('expo-iap') as ExpoIapModule;
  } catch {
    cached = null;
  }
  return cached;
}
