/**
 * ホーム画面。今月の支出サマリー・立替残高・予算進捗・直近の支出を表示する。
 * 立替残高/予算バーはタップで各画面へ遷移。ソロモードでは立替を招待CTAに切替。
 * 今月の支出が0件でも立替残高・予算は表示し、「最近の支出」の欄だけ空の案内にする。
 * 下に引っ張ると支出・立替残高・予算を読み直す。
 * 金額が毎月変わる固定費で、リマインド日を過ぎても今月分が未入力のものは「今月分を入力」を出す。
 */
import React, { useMemo } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Screen, Card, ProgressBar, EmptyState, StateView, ExpenseRow } from '@/components';
import {
  useRequireSession,
  useExpenses,
  useBudgets,
  useSettlementBalance,
  useUnreadCount,
  useExpenseHelpers,
  useLocale,
  usePullToRefresh,
  useFixedCosts,
} from '@/hooks';
import { useTheme } from '@/hooks/useTheme';
import { spacing, typography, layout, radius } from '@/constants';
import { calculateBudgetUsage, formatCurrency, getMonthKey, jstMonthKey, variableCostsAwaitingInput } from '@/utils';
import type { Expense } from '@/types/models';

export default function HomeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useLocale();
  const session = useRequireSession();
  const baseCurrency = session.pair.baseCurrency;

  const monthKey = getMonthKey();
  const expensesQuery = useExpenses(monthKey);
  const budgetsQuery = useBudgets();
  const budgets = budgetsQuery.data;
  const balanceQuery = useSettlementBalance();
  const fixedCostsQuery = useFixedCosts();
  // 変動固定費の未入力判定はサーバーのリマインドと同じ日本時間の月で見る（日本では monthKey と同じクエリ）。
  const jstExpensesQuery = useExpenses(jstMonthKey());
  const { refreshing, onRefresh } = usePullToRefresh([expensesQuery, balanceQuery, budgetsQuery, fixedCostsQuery]);
  const unread = useUnreadCount();
  const { getCategory, getCategoryName, getPayerLabel } = useExpenseHelpers();

  const expenses = expensesQuery.data ?? [];
  const overallBudget = budgets?.find((b) => b.categoryId === null);

  // 今月の支出合計（予算ユーティリティを流用して baseAmount で集計）
  const usage = useMemo(
    () => calculateBudgetUsage(expenses, overallBudget?.amount ?? 0, baseCurrency),
    [expenses, overallBudget, baseCurrency]
  );

  const recent = expenses.slice(0, 5);
  const awaitingInput = useMemo(
    () =>
      fixedCostsQuery.data && jstExpensesQuery.data
        ? variableCostsAwaitingInput(fixedCostsQuery.data, jstExpensesQuery.data)
        : [],
    [fixedCostsQuery.data, jstExpensesQuery.data]
  );
  const isPaired = session.pair.user2Id !== null;

  return (
    <Screen padded={false}>
      {/* ヘッダー: タイトル + 通知ベル */}
      <View style={styles.header}>
        <Text style={[typography.title1, { color: colors.textPrimary }]}>{t('home.title')}</Text>
        <Pressable
          onPress={() => router.push('/notifications')}
          accessibilityRole="button"
          accessibilityLabel={t('notifications.title') + (unread > 0 ? ` (${unread})` : '')}
          hitSlop={8}
          style={styles.bell}
        >
          <Ionicons name="notifications-outline" size={26} color={colors.textPrimary} />
          {unread > 0 ? <View style={[styles.badge, { backgroundColor: colors.error }]} /> : null}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* 支出0件でもホームは丸ごと空にしない（月初に立替残高・予算が見えなくなるのを防ぐ）。 */}
        <StateView
          isLoading={expensesQuery.isLoading}
          isError={expensesQuery.isError}
          onRetry={() => expensesQuery.refetch()}
        >
          {/* 今月の支出 */}
          <Card backgroundColor={colors.coralSoft} style={styles.summaryCard}>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>{t('home.totalSpending')}</Text>
            <Text style={[typography.display, { color: colors.textPrimary }]}>
              {formatCurrency(usage.used, baseCurrency, locale)}
            </Text>
          </Card>

          {/* 立替残高 / ソロなら招待CTA（取得前に「精算済み」と誤表示しないよう data がある時のみ描画） */}
          {isPaired ? (
            balanceQuery.data ? (
              <BalanceCard
                onPress={() => router.push('/settlement')}
                amount={balanceQuery.data.settlementAmount}
                currency={balanceQuery.data.currency}
                meReceives={balanceQuery.data.toUserId === session.userId}
                partnerName={session.partner?.displayName ?? t('expense.payerPartner')}
              />
            ) : null
          ) : (
              <InvitePartnerCard onPress={() => router.push('/pairing')} />
          )}

          {/* 予算進捗 */}
          {overallBudget ? (
            <Card onPress={() => router.push('/budget')} accessibilityLabel={t('home.budgetProgress')}>
              <Text style={[typography.subhead, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
                {t('home.budgetProgress')}
              </Text>
              <ProgressBar percent={usage.percent} status={usage.status} />
              <Text style={[typography.footnote, { color: colors.textSecondary, marginTop: spacing.xs }]}>
                {formatCurrency(usage.used, baseCurrency, locale)} / {formatCurrency(usage.limit, baseCurrency, locale)}（
                {Math.round(usage.percent)}%）
              </Text>
            </Card>
          ) : null}

          {/* 金額が毎月変わる固定費の今月分が未入力（リマインド日以降、入力されるまで出し続ける） */}
          {awaitingInput.length > 0 ? (
            <Card>
              <Text style={[typography.subhead, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
                {t('home.variableAwaitingTitle')}
              </Text>
              {awaitingInput.map((fc) => (
                <View key={fc.id} style={[styles.row, styles.awaitingRow]}>
                  <Text style={[typography.body, styles.awaitingName, { color: colors.textPrimary }]} numberOfLines={1}>
                    {fc.name}
                  </Text>
                  <Pressable
                    onPress={() =>
                      router.push(
                        `/expense-input?fixedCostId=${fc.id}&categoryId=${fc.categoryId}&presetName=${encodeURIComponent(fc.name)}`
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`${fc.name}: ${t('fixedCosts.enterThisMonth')}`}
                    hitSlop={8}
                    style={[styles.enterBtn, { backgroundColor: colors.warning }]}
                  >
                    <Ionicons name="add" size={14} color="#FFF" />
                    <Text style={[typography.caption, { color: '#FFF' }]}>{t('fixedCosts.enterThisMonth')}</Text>
                  </Pressable>
                </View>
              ))}
            </Card>
          ) : null}

          {/* 直近の支出 */}
          <View style={styles.sectionHeader}>
            <Text style={[typography.title3, { color: colors.textPrimary }]}>{t('home.recentExpenses')}</Text>
          </View>
          {recent.length === 0 ? (
            <Card>
              <EmptyState
                icon="receipt-outline"
                title={t('home.emptyTitle')}
                body={t('home.emptyBody')}
                actionLabel={t('home.record')}
                onAction={() => router.push('/expense-input')}
              />
            </Card>
          ) : (
            <Card style={styles.listCard}>
              {recent.map((e: Expense) => (
                <ExpenseRow
                  key={e.id}
                  expense={e}
                  category={getCategory(e.categoryId)}
                  categoryName={getCategoryName(e.categoryId)}
                  payerLabel={getPayerLabel(e)}
                  amountText={formatCurrency(e.amount, e.currency, locale)}
                  onPress={(id) => router.push(`/expense/${id}`)}
                />
              ))}
            </Card>
          )}
        </StateView>
      </ScrollView>
    </Screen>
  );
}

/** パートナー招待への導線カード（ソロモードで表示）。 */
function InvitePartnerCard({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={t('pairing.invitePartner')}>
      <View style={styles.row}>
        <Ionicons name="person-add-outline" size={22} color={colors.primary} />
        <Text style={[typography.body, { color: colors.textPrimary, marginLeft: spacing.sm }]}>
          {t('home.invitePartnerCta')}
        </Text>
      </View>
    </Card>
  );
}

/** 立替残高カード。受け取り＝success色＋記号で色だけに頼らない。 */
function BalanceCard({
  amount,
  currency,
  meReceives,
  partnerName,
  onPress,
}: {
  amount: number;
  currency: string;
  meReceives: boolean;
  partnerName: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useLocale();

  const settled = amount <= 0;
  const label = settled
    ? t('home.allSettled')
    : meReceives
      ? t('home.owesYou', { name: partnerName })
      : t('home.youOwe', { name: partnerName });
  const color = settled ? colors.textSecondary : meReceives ? colors.success : colors.textPrimary;
  const sign = settled ? '' : meReceives ? '＋' : '−';

  return (
    <Card onPress={onPress} accessibilityLabel={`${label} ${formatCurrency(amount, currency, locale)}`}>
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>{t('home.balanceTitle')}</Text>
      <View style={[styles.row, { marginTop: spacing.xxs, justifyContent: 'space-between' }]}>
        <Text style={[typography.body, { color: colors.textSecondary }]}>{label}</Text>
        {!settled ? (
          <Text style={[typography.title2, { color }]}>
            {sign}
            {formatCurrency(amount, currency, locale)}
          </Text>
        ) : (
          <Ionicons name="checkmark-circle" size={24} color={colors.success} />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  bell: { width: layout.minTapSize, height: layout.minTapSize, alignItems: 'flex-end', justifyContent: 'center' },
  badge: { position: 'absolute', top: 8, right: 2, width: 10, height: 10, borderRadius: 5 },
  scroll: { padding: spacing.md, gap: spacing.md },
  summaryCard: { alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center' },
  sectionHeader: { marginTop: spacing.xs },
  listCard: { padding: 0, overflow: 'hidden' },
  awaitingRow: { justifyContent: 'space-between', minHeight: layout.minTapSize },
  awaitingName: { flex: 1, marginRight: spacing.sm },
  enterBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: spacing.sm, paddingVertical: 6, borderRadius: radius.full },
});
