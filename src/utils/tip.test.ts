import { DEFAULT_TIP_PRODUCT_IDS, isTipProductId, parseTipProductIds, sortTipProducts, toTipProduct, type TipProduct } from './tip';

describe('parseTipProductIds', () => {
  it('未設定・空なら既定の商品IDを返す', () => {
    expect(parseTipProductIds(undefined)).toEqual([...DEFAULT_TIP_PRODUCT_IDS]);
    expect(parseTipProductIds('')).toEqual([...DEFAULT_TIP_PRODUCT_IDS]);
    expect(parseTipProductIds(' , ,')).toEqual([...DEFAULT_TIP_PRODUCT_IDS]);
  });

  it('カンマ区切りを前後の空白を除いて読み、重複を除く', () => {
    expect(parseTipProductIds(' a.tip1 , a.tip2,a.tip1 ')).toEqual(['a.tip1', 'a.tip2']);
  });
});

describe('isTipProductId', () => {
  it('一覧にあるIDだけ true', () => {
    expect(isTipProductId('a', ['a', 'b'])).toBe(true);
    expect(isTipProductId('c', ['a', 'b'])).toBe(false);
    expect(isTipProductId(null, ['a'])).toBe(false);
    expect(isTipProductId('', ['a'])).toBe(false);
  });
});

describe('toTipProduct', () => {
  it('表示名を優先し、価格を数値で持つ', () => {
    expect(
      toTipProduct({ id: 'a', displayPrice: '¥160', price: 160, title: 'Small (WeBudget)', displayName: ' ちょっと応援 ' })
    ).toEqual({ id: 'a', displayPrice: '¥160', price: 160, title: 'ちょっと応援' });
  });

  it('表示名が無ければ title、価格が数値でなければ null', () => {
    expect(toTipProduct({ id: 'a', displayPrice: '$0.99', price: null, title: 'Tip' })).toEqual({
      id: 'a',
      displayPrice: '$0.99',
      price: null,
      title: 'Tip',
    });
    expect(toTipProduct({ id: 'a', price: Number.NaN })?.price).toBeNull();
  });

  it('IDが無ければ null', () => {
    expect(toTipProduct({ displayPrice: '¥160' })).toBeNull();
  });
});

describe('sortTipProducts', () => {
  const ids = ['s', 'm', 'l'];
  const p = (id: string, price: number | null): TipProduct => ({ id, displayPrice: '', price, title: '' });

  it('安い順に並べる', () => {
    expect(sortTipProducts([p('l', 1000), p('s', 160), p('m', 480)], ids).map((x) => x.id)).toEqual(['s', 'm', 'l']);
  });

  it('価格が無いものは後ろ、同士は設定順', () => {
    expect(sortTipProducts([p('l', null), p('m', 480), p('s', null)], ids).map((x) => x.id)).toEqual(['m', 's', 'l']);
  });

  it('元の配列を変えない', () => {
    const list = [p('l', 1000), p('s', 160)];
    sortTipProducts(list, ids);
    expect(list.map((x) => x.id)).toEqual(['l', 's']);
  });
});
