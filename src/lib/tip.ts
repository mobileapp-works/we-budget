/**
 * 「運営を応援する」チップ（アプリ内課金・消耗型）の設定。
 *
 * ⚠️ このファイルはネイティブモジュール（expo-iap）を import しない。
 *    Expo Go や expo-iap 未同梱の古い dev build でも安全に読み込めるようにするため。
 *    実際の課金 API は src/lib/iap.ts から動的に require する。
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import {
  isTipProductId as isTipProductIdIn,
  parseTipProductIds,
  sortTipProducts as sortTipProductsIn,
  type TipProduct,
} from '@/utils/tip';

export { DEFAULT_TIP_PRODUCT_IDS, toTipProduct, type TipProduct } from '@/utils/tip';

/** アプリで使うチップ商品ID（EXPO_PUBLIC_TIP_PRODUCT_IDS で差し替え可能）。 */
export const TIP_PRODUCT_IDS: readonly string[] = parseTipProductIds(process.env.EXPO_PUBLIC_TIP_PRODUCT_IDS);

/** 指定の商品IDがこのアプリのチップ商品か。 */
export function isTipProductId(productId: string | null | undefined): boolean {
  return isTipProductIdIn(productId, TIP_PRODUCT_IDS);
}

/** 安い順に並べる（価格が無いものは設定順で後ろ）。 */
export function sortTipProducts(products: readonly TipProduct[]): TipProduct[] {
  return sortTipProductsIn(products, TIP_PRODUCT_IDS);
}

/**
 * アプリ内課金が使える実行環境か。
 * Expo Go（storeClient）にはネイティブモジュールが無いため false。
 */
export const iapEnvironmentSupported =
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
