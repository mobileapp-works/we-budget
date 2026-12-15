/**
 * アプリのフォアグラウンド復帰時にサーバー状態を同期するフック。
 *
 * セッション（ペア成立/解除・負担割合など相手側の操作で変わる情報）は
 * staleTime: Infinity のため、放置するとパートナーの変更が反映されない。
 * 復帰のたびにセッション・通知・ペア申請を invalidate して追従させる。
 * パートナーが記録した支出・立替残高・予算・共同口座も同じく復帰時に読み直す
 * （invalidate は表示中のクエリだけ再取得し、それ以外は次に開いたときに取り直す）。
 *
 * あわせて Supabase のトークン自動更新を AppState に連動させる
 * （バックグラウンド中はタイマーを止め、復帰時に再開＝RN 推奨構成）。
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';

export function useAppStateSync(): void {
  const qc = useQueryClient();

  useEffect(() => {
    // 起動時にも自動更新を開始しておく（AppState は起動直後 'active' イベントを発火しないため）。
    supabase?.auth.startAutoRefresh();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        supabase?.auth.startAutoRefresh();
        qc.invalidateQueries({ queryKey: queryKeys.session });
        qc.invalidateQueries({ queryKey: ['notifications'] });
        qc.invalidateQueries({ queryKey: ['pair-requests'] });
        // 相手の記録・編集・精算を反映する（キーはプレフィックス一致で全ペア・全月に効く）
        qc.invalidateQueries({ queryKey: ['expenses'] });
        qc.invalidateQueries({ queryKey: ['expense'] });
        qc.invalidateQueries({ queryKey: ['settlement-balance'] });
        qc.invalidateQueries({ queryKey: ['settlements'] });
        qc.invalidateQueries({ queryKey: ['budgets'] });
        qc.invalidateQueries({ queryKey: ['shared-account'] });
      } else {
        supabase?.auth.stopAutoRefresh();
      }
    });

    return () => {
      sub.remove();
      supabase?.auth.stopAutoRefresh();
    };
  }, [qc]);
}
