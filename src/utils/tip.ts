/**
 * 「運営を応援する」チップの純粋ロジック（商品IDの解析・並び替え・変換）。
 * React Native / ネイティブに依存しないのでユニットテスト対象。
 */
/**
 * 既定のチップ商品ID（App Store Connect / Play Console で同じIDの「消耗型」商品を登録する）。
 * 並び順は表示順の初期値（ストアから価格が取れたら安い順に並べ替える）。
 */
export const DEFAULT_TIP_PRODUCT_IDS: readonly string[] = [
  'com.mobileappworks.webudget.tip.small',
  'com.mobileappworks.webudget.tip.medium',
  'com.mobileappworks.webudget.tip.large',
];

/**
 * 商品IDの一覧を環境変数（カンマ区切り）から読む。未設定・空なら既定値。
 * 例: EXPO_PUBLIC_TIP_PRODUCT_IDS="com.example.tip1,com.example.tip2"
 */
export function parseTipProductIds(raw: string | null | undefined): string[] {
  const ids = (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const unique = Array.from(new Set(ids));
  return unique.length > 0 ? unique : [...DEFAULT_TIP_PRODUCT_IDS];
}

/** 指定の商品IDがチップ商品か。 */
export function isTipProductId(productId: string | null | undefined, ids: readonly string[]): boolean {
  return !!productId && ids.includes(productId);
}

/** 画面表示用のチップ商品。 */
export interface TipProduct {
  id: string;
  /** ストアが返す表示用の価格（通貨記号つき・端末のストアの国で決まる） */
  displayPrice: string;
  /** 並び替え用の数値価格（取れない場合は null） */
  price: number | null;
  /** ストアに登録した表示名（空なら画面側で既定名を使う） */
  title: string;
}

/**
 * 安い順に並べる。価格が取れない商品は、設定した商品IDの順で後ろへ。
 */
export function sortTipProducts(products: readonly TipProduct[], ids: readonly string[]): TipProduct[] {
  const order = (id: string) => {
    const i = ids.indexOf(id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...products].sort((a, b) => {
    if (a.price !== null && b.price !== null && a.price !== b.price) return a.price - b.price;
    if (a.price === null && b.price !== null) return 1;
    if (a.price !== null && b.price === null) return -1;
    return order(a.id) - order(b.id);
  });
}

/**
 * ストアの商品オブジェクト（expo-iap の Product）から表示用データへ変換する。
 * 型は expo-iap に依存させず、必要なフィールドだけ緩く読む。
 */
export function toTipProduct(raw: {
  id?: string | null;
  displayPrice?: string | null;
  price?: number | null;
  title?: string | null;
  displayName?: string | null;
}): TipProduct | null {
  if (!raw.id) return null;
  const price = typeof raw.price === 'number' && Number.isFinite(raw.price) ? raw.price : null;
  return {
    id: raw.id,
    displayPrice: raw.displayPrice ?? '',
    price,
    title: (raw.displayName ?? raw.title ?? '').trim(),
  };
}
