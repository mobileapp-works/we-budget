/** 共同口座の取得・入金記録フック。 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { backend } from '@/data';
import type { SharedEntryInput } from '@/data';
import { queryKeys } from '@/lib/queryClient';
import { useRequireSession } from './useSession';
import type { Expense, SharedAccountEntry } from '@/types/models';
import { isSharedAccountInUse } from '@/utils/fixedCost';

export function useSharedEntries() {
  const session = useRequireSession();
  return useQuery<SharedAccountEntry[]>({
    queryKey: queryKeys.shared(session.pair.id),
    queryFn: () => backend.listSharedEntries(),
    staleTime: 60 * 1000,
  });
}

/**
 * 共同口座払いの支出（全期間）。共同口座残高の計算に使う。
 * 残高は「Σ入金 − Σ出金 − Σ共同口座払い支出（全期間）」のため、当月分だけでは足りない。
 * キーを ['expenses', pairId, ...] 配下に置き、支出変更時の invalidate（プレフィックス）を共有する。
 */
export function useSharedExpenses() {
  const session = useRequireSession();
  return useQuery<Expense[]>({
    queryKey: queryKeys.expenses(session.pair.id, 'shared-all'),
    queryFn: () => backend.listSharedExpenses(),
    staleTime: 60 * 1000,
  });
}

export function useSharedAccountActions() {
  const session = useRequireSession();
  const qc = useQueryClient();

  const addEntry = useMutation({
    mutationFn: (input: SharedEntryInput) => backend.addSharedEntry(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.shared(session.pair.id) }),
  });

  return { addEntry };
}

/**
 * このペアに共同口座を出すか。
 * 共同口座の記録（共同口座払いの支出 / 入出金）が1件でもあるペアには今までどおり全部出し、
 * 記録のないペアには出さない（共同口座は新しく使い始める機能としては見せない）。
 * 判定には精算画面・支出詳細でもともと読み込んでいる2つのデータを使う（新しい問い合わせは増やさない）。
 *
 * - inUse: 出すなら true。読み込み中は undefined。
 *   読み込みに失敗したときは、使っているペアから消えてしまわないよう true（出す側）に倒す。
 * - available: 画面で出すかどうか（読み込み中は false）。
 */
export function useSharedAccountAvailability(): { inUse: boolean | undefined; available: boolean } {
  const entries = useSharedEntries();
  const expenses = useSharedExpenses();
  let inUse = isSharedAccountInUse(entries.data, expenses.data);
  if (inUse === undefined && (entries.isError || expenses.isError)) inUse = true;
  return { inUse, available: inUse === true };
}
