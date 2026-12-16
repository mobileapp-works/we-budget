export * from './colors';
export * from './spacing';
export * from './typography';
export * from './motion';
export * from './categories';

/** アプリ全体で使う定数 */
export const APP_CONFIG = {
  /** 招待コードの桁数 */
  inviteCodeLength: 8,
  /** レシート画像の最大幅（アップロード前に圧縮） */
  maxReceiptWidth: 1200,
  /** 予算アラートの閾値（％） */
  budgetWarningPercent: 80,
  budgetExceededPercent: 100,
  /**
   * プライバシーポリシー公開URL（mobileappworks.app、日英で別ページ）。
   * 日本語表示なら ja、それ以外は en を開く。旧 GitHub Pages 版は古いアプリのためにしばらく残す。
   */
  privacyPolicyUrl: {
    ja: 'https://mobileappworks.app/webudget/privacy/',
    en: 'https://mobileappworks.app/webudget/en/privacy/',
  },
} as const;

/** 対応通貨（MVP）。表示と入力候補に使う。 */
export const SUPPORTED_CURRENCIES = ['JPY', 'USD', 'EUR', 'GBP', 'KRW', 'TWD', 'AUD', 'CAD'] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];
