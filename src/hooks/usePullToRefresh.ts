/**
 * 引っ張って更新（RefreshControl）用のフック。
 * 渡したクエリの refetch をまとめて実行し、終わるまで refreshing を true にする。
 * クエリ自身の isFetching ではなく「ユーザーが引っ張った更新」だけでインジケータを出す
 * （復帰時の自動再取得でぐるぐるが出ないように）。
 */
import { useCallback, useState } from 'react';

type Refetchable = { refetch: () => Promise<unknown> };

export function usePullToRefresh(queries: readonly Refetchable[]): { refreshing: boolean; onRefresh: () => void } {
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void Promise.allSettled(queries.map((q) => q.refetch())).finally(() => setRefreshing(false));
  }, [queries]);

  return { refreshing, onRefresh };
}
