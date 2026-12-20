/**
 * 課金の審査用スクリーンショットを撮るためだけのビルド設定（ブランチ chore/iap-review-shots 専用・mainには入れない）。
 * EXPO_PUBLIC_REVIEW_SHOTS=1 のとき: モックのデモユーザーでログイン済みにし、起動後に「運営を応援する」へ移り、
 * App Store Connect に登録した価格（¥160 / ¥480 / ¥1,000）で3つのチップを表示する。広告は出さない。
 */
export const REVIEW_SHOTS = process.env.EXPO_PUBLIC_REVIEW_SHOTS === '1';

export const REVIEW_TIPS = [
  { productId: 'com.mobileappworks.webudget.tip.small', displayPrice: '¥160', price: 160, title: 'ちょっと応援' },
  { productId: 'com.mobileappworks.webudget.tip.medium', displayPrice: '¥480', price: 480, title: 'しっかり応援' },
  { productId: 'com.mobileappworks.webudget.tip.large', displayPrice: '¥1,000', price: 1000, title: 'たっぷり応援' },
] as const;
