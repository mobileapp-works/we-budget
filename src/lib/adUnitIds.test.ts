import {
  ADMOB_AD_UNIT_ID_PATTERN,
  ADMOB_APP_ID_PATTERN,
  ADMOB_CONFIG,
  GOOGLE_TEST_PUBLISHER_ID,
  TEST_AD_UNIT_IDS,
  publisherOf,
  resolveAdUnitId,
  type AdmobConfig,
} from './adUnitIds';

describe('admob.config.json の形式チェック', () => {
  const ios = ADMOB_CONFIG.ios;

  it('iOS のアプリIDは ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX 形式', () => {
    expect(ios.appId).toMatch(ADMOB_APP_ID_PATTERN);
  });

  it('iOS の広告ユニットIDは ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX 形式（~ ではなく /）', () => {
    expect(ios.bannerUnitId).toMatch(ADMOB_AD_UNIT_ID_PATTERN);
    expect(ios.interstitialUnitId).toMatch(ADMOB_AD_UNIT_ID_PATTERN);
  });

  it('iOS はテスト用IDではなく本番ID（Google のテスト publisher ではない）', () => {
    expect(publisherOf(ios.appId)).not.toBe(GOOGLE_TEST_PUBLISHER_ID);
    expect(publisherOf(ios.bannerUnitId)).not.toBe(GOOGLE_TEST_PUBLISHER_ID);
    expect(publisherOf(ios.interstitialUnitId)).not.toBe(GOOGLE_TEST_PUBLISHER_ID);
  });

  it('iOS のアプリIDと広告ユニットIDは同じ AdMob アカウント（publisher）', () => {
    const pub = publisherOf(ios.appId);
    expect(publisherOf(ios.bannerUnitId)).toBe(pub);
    expect(publisherOf(ios.interstitialUnitId)).toBe(pub);
  });

  it('バナーと全画面は別の広告ユニット', () => {
    expect(ios.bannerUnitId).not.toBe(ios.interstitialUnitId);
  });

  it('Android のアプリIDは形式が正しく、広告ユニットは空か正しい形式', () => {
    const android = ADMOB_CONFIG.android;
    expect(android.appId).toMatch(ADMOB_APP_ID_PATTERN);
    for (const id of [android.bannerUnitId, android.interstitialUnitId]) {
      if (id) expect(id).toMatch(ADMOB_AD_UNIT_ID_PATTERN);
    }
  });
});

describe('resolveAdUnitId', () => {
  const config: AdmobConfig = {
    ios: {
      appId: 'ca-app-pub-1111111111111111~1111111111',
      bannerUnitId: 'ca-app-pub-1111111111111111/2222222222',
      interstitialUnitId: 'ca-app-pub-1111111111111111/3333333333',
    },
    android: {
      appId: 'ca-app-pub-3940256099942544~3347511713',
      bannerUnitId: '',
      interstitialUnitId: '',
    },
  };

  it('開発・モック時は本番IDがあってもテストID', () => {
    expect(resolveAdUnitId('banner', 'ios', true, config)).toBe(TEST_AD_UNIT_IDS.ios.banner);
    expect(resolveAdUnitId('interstitial', 'ios', true, config)).toBe(TEST_AD_UNIT_IDS.ios.interstitial);
  });

  it('本番は設定ファイルのID', () => {
    expect(resolveAdUnitId('banner', 'ios', false, config)).toBe(config.ios.bannerUnitId);
    expect(resolveAdUnitId('interstitial', 'ios', false, config)).toBe(config.ios.interstitialUnitId);
  });

  it('本番でもIDが空ならテストIDにフォールバック', () => {
    expect(resolveAdUnitId('banner', 'android', false, config)).toBe(TEST_AD_UNIT_IDS.android.banner);
    expect(resolveAdUnitId('interstitial', 'android', false, config)).toBe(
      TEST_AD_UNIT_IDS.android.interstitial,
    );
  });
});

describe('publisherOf', () => {
  it('アプリID・広告ユニットIDから publisher を取り出し、形式違いは null', () => {
    expect(publisherOf('ca-app-pub-1234567890123456~0000000001')).toBe('1234567890123456');
    expect(publisherOf('ca-app-pub-1234567890123456/0000000001')).toBe('1234567890123456');
    expect(publisherOf('pub-1234567890123456')).toBeNull();
    expect(publisherOf('')).toBeNull();
  });
});
