/**
 * 「運営を応援する」チップ（アプリ内課金・消耗型）の状態管理。
 *
 * - 画面を開いている間だけストアに接続する（アプリ起動時には何もしない＝既存機能への影響なし）。
 * - 購入完了は purchaseUpdatedListener で受け取り、消耗型として finishTransaction する。
 *   チップはアプリの機能を何も解放しないため、サーバー検証・DB保存は行わない。
 * - 前回アプリが落ちて未完了のまま残ったチップ取引は、接続時にまとめて完了させる。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadIap } from '@/lib/iap';
import { REVIEW_SHOTS, REVIEW_TIPS } from '@/lib/reviewShots';
import { TIP_PRODUCT_IDS, isTipProductId, sortTipProducts, toTipProduct, type TipProduct } from '@/lib/tip';

export type TipJarStatus = 'unsupported' | 'loading' | 'ready' | 'error';

export interface UseTipJarResult {
  status: TipJarStatus;
  products: TipProduct[];
  /** 購入処理中の商品ID（ストアの確認画面を表示中など） */
  purchasingId: string | null;
  /** 直近の購入が完了したか（お礼表示用） */
  thanked: boolean;
  /** 直近の購入がキャンセル以外の理由で失敗したか */
  purchaseFailed: boolean;
  /** 支払いが保留中（承認待ち等）になったか */
  pending: boolean;
  purchase: (productId: string) => Promise<void>;
  reload: () => void;
  dismissResult: () => void;
}

export function useTipJar(): UseTipJarResult {
  const [status, setStatus] = useState<TipJarStatus>('loading');
  const [products, setProducts] = useState<TipProduct[]>([]);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [thanked, setThanked] = useState(false);
  const [purchaseFailed, setPurchaseFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    if (REVIEW_SHOTS) {
      setProducts(
        REVIEW_TIPS.map((p) => toTipProduct({ id: p.productId, displayPrice: p.displayPrice, price: p.price, displayName: p.title })).filter(
          (p): p is TipProduct => p !== null
        )
      );
      setStatus('ready');
      return;
    }
    const iap = loadIap();
    if (!iap) {
      setStatus('unsupported');
      return;
    }

    let cancelled = false;
    const subs: { remove: () => void }[] = [];
    setStatus('loading');

    const finishTip = async (purchase: Parameters<typeof iap.finishTransaction>[0]['purchase']) => {
      try {
        await iap.finishTransaction({ purchase, isConsumable: true });
      } catch {
        // 完了に失敗しても、次回接続時に未完了取引として再度完了を試みる。
      }
    };

    const run = async () => {
      try {
        await iap.initConnection();
        if (cancelled) return;

        subs.push(
          iap.purchaseUpdatedListener((purchase) => {
            if (!isTipProductId(purchase.productId)) return;
            if (purchase.purchaseState === 'pending') {
              if (mounted.current) {
                setPending(true);
                setPurchasingId(null);
              }
              return;
            }
            void finishTip(purchase).then(() => {
              if (!mounted.current) return;
              setPurchasingId(null);
              setPending(false);
              setPurchaseFailed(false);
              setThanked(true);
            });
          })
        );
        subs.push(
          iap.purchaseErrorListener((error) => {
            if (!mounted.current) return;
            setPurchasingId(null);
            if (iap.isUserCancelledError(error)) return;
            setPurchaseFailed(true);
          })
        );

        // 前回の未完了チップ取引を完了させる（消耗型は完了しないと同じ商品を再購入できない）。
        try {
          const leftovers = await iap.getAvailablePurchases();
          for (const p of leftovers) {
            if (isTipProductId(p.productId) && p.purchaseState === 'purchased') await finishTip(p);
          }
        } catch {
          // 取得できなくても表示は続ける
        }

        const raw = await iap.fetchProducts({ skus: [...TIP_PRODUCT_IDS], type: 'in-app' });
        if (cancelled) return;
        const list = (raw ?? [])
          .map((p) => toTipProduct(p as Parameters<typeof toTipProduct>[0]))
          .filter((p): p is TipProduct => p !== null && isTipProductId(p.id));
        setProducts(sortTipProducts(list));
        setStatus('ready');
      } catch {
        if (cancelled) return;
        setStatus('error');
      }
    };

    void run();

    return () => {
      cancelled = true;
      mounted.current = false;
      subs.forEach((s) => s.remove());
      void iap.endConnection().catch(() => undefined);
    };
  }, [reloadKey]);

  const purchase = useCallback(async (productId: string) => {
    const iap = loadIap();
    if (!iap || !isTipProductId(productId)) return;
    setThanked(false);
    setPurchaseFailed(false);
    setPending(false);
    setPurchasingId(productId);
    try {
      // 結果は purchaseUpdatedListener / purchaseErrorListener に届く
      await iap.requestPurchase({
        request: { apple: { sku: productId }, google: { skus: [productId] } },
        type: 'in-app',
      });
    } catch (e) {
      if (!mounted.current) return;
      setPurchasingId(null);
      if (!iap.isUserCancelledError(e)) setPurchaseFailed(true);
    }
  }, []);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const dismissResult = useCallback(() => {
    setThanked(false);
    setPurchaseFailed(false);
    setPending(false);
  }, []);

  return { status, products, purchasingId, thanked, purchaseFailed, pending, purchase, reload, dismissResult };
}
