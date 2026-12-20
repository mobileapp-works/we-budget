/**
 * 支出履歴画面。月切替 + 月の合計 + カテゴリ・支払った人の絞り込み + 日付ごとのリスト。
 * - 合計は基準通貨換算（baseAmount）で、絞り込み中は絞り込んだ支出だけを合計する
 * - 絞り込みは月を切り替えても保つ（同じ条件で月ごとに比べられるように）
 * - 下に引っ張ると読み直す
 * SectionList で仮想化。
 */
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Screen, Card, EmptyState, StateView, ExpenseRow, MonthSwitcher, useCategoryName } from '@/components';
import {
  useExpenses,
  useCategories,
  useExpenseHelpers,
  useLocale,
  useRequireSession,
  usePullToRefresh,
  useSharedAccountAvailability,
} from '@/hooks';
import { useTheme } from '@/hooks/useTheme';
import { spacing, typography, radius } from '@/constants';
import {
  DEFAULT_EXPENSE_FILTER,
  filterExpenses,
  formatCurrency,
  formatDayHeader,
  getMonthKey,
  groupExpensesByDate,
  sumBaseAmount,
  type ExpenseDayGroup,
  type ExpenseFilter,
  type PayerFilter,
} from '@/utils';
import type { Expense, UUID } from '@/types/models';

export default function HistoryScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useLocale();
  const session = useRequireSession();
  const baseCurrency = session.pair.baseCurrency;
  const isPaired = session.pair.user2Id !== null;

  // 表示対象の月。既定は今月。過去月のデータは DB に残っており、月を切り替えれば見られる。
  const [monthKey, setMonthKey] = useState(getMonthKey());
  const expensesQuery = useExpenses(monthKey);
  const { data: categories } = useCategories();
  const { getCategory, getCategoryName, getPayerLabel } = useExpenseHelpers();
  const resolveName = useCategoryName();
  const { refreshing, onRefresh } = usePullToRefresh([expensesQuery]);

  const [filter, setFilter] = useState<ExpenseFilter>(DEFAULT_EXPENSE_FILTER);
  const isFiltered = filter.categoryId !== 'all' || filter.payer !== 'all';

  const expenses = useMemo(() => expensesQuery.data ?? [], [expensesQuery.data]);
  const filtered = useMemo(
    () => filterExpenses(expenses, filter, session.userId),
    [expenses, filter, session.userId]
  );
  const sections = useMemo(() => groupExpensesByDate(filtered, baseCurrency), [filtered, baseCurrency]);
  const monthTotal = useMemo(() => sumBaseAmount(expenses, baseCurrency), [expenses, baseCurrency]);
  const filteredTotal = useMemo(() => sumBaseAmount(filtered, baseCurrency), [filtered, baseCurrency]);

  // 「共同口座」の絞り込みは共同口座の記録があるペアにだけ出す。
  const { available: sharedAccountAvailable } = useSharedAccountAvailability();
  const payerOptions = useMemo(
    () => [
      { key: 'all', label: t('expense.allPayers') },
      { key: 'self', label: t('expense.payerSelf') },
      { key: 'partner', label: session.partner?.displayName ?? t('expense.payerPartner') },
      ...(sharedAccountAvailable || filter.payer === 'shared'
        ? [{ key: 'shared', label: t('expense.payerShared') }]
        : []),
    ],
    [session.partner, t, sharedAccountAvailable, filter.payer]
  );

  const renderItem = useCallback(
    ({ item }: { item: Expense }) => (
      <ExpenseRow
        expense={item}
        category={getCategory(item.categoryId)}
        categoryName={getCategoryName(item.categoryId)}
        payerLabel={getPayerLabel(item)}
        amountText={formatCurrency(item.amount, item.currency, locale)}
        onPress={(id) => router.push(`/expense/${id}`)}
      />
    ),
    [getCategory, getCategoryName, getPayerLabel, locale, router]
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: ExpenseDayGroup }) => {
      const dateLabel = formatDayHeader(section.date, i18n.language);
      const totalText = formatCurrency(section.total, baseCurrency, locale);
      return (
        <View style={styles.dayHeader} accessibilityRole="header" accessibilityLabel={`${dateLabel} ${totalText}`}>
          <Text style={[typography.subhead, styles.dayHeaderText, { color: colors.textSecondary }]}>{dateLabel}</Text>
          <Text style={[typography.subhead, styles.dayHeaderText, { color: colors.textSecondary }]}>{totalText}</Text>
        </View>
      );
    },
    [baseCurrency, colors.textSecondary, i18n.language, locale]
  );

  const summary = (
    <Card backgroundColor={colors.coralSoft} style={styles.summaryCard}>
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>
        {isFiltered ? t('expense.filteredTotal') : t('expense.monthTotal')}
      </Text>
      <Text style={[typography.title1, { color: colors.textPrimary }]}>
        {formatCurrency(isFiltered ? filteredTotal : monthTotal, baseCurrency, locale)}
      </Text>
      <Text style={[typography.footnote, { color: colors.textSecondary }]}>
        {t('expense.expenseCount', { count: filtered.length })}
        {isFiltered
          ? ` ・ ${t('expense.monthTotalOf', { amount: formatCurrency(monthTotal, baseCurrency, locale) })}`
          : ''}
      </Text>
    </Card>
  );

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Text style={[typography.title1, { color: colors.textPrimary }]}>{t('expense.historyTitle')}</Text>
      </View>
      <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} />

      {/* カテゴリで絞り込み（横スクロールのチップ） */}
      <FilterChips
        accessibilityLabel={t('expense.filterByCategory')}
        items={[
          { key: 'all', label: t('expense.allCategories') },
          ...(categories ?? []).map((c) => ({ key: c.id, label: resolveName(c) })),
        ]}
        selectedKey={filter.categoryId}
        onSelect={(key) => setFilter((f) => ({ ...f, categoryId: key as UUID | 'all' }))}
      />

      {/* 支払った人で絞り込み（ペア成立中のみ。ソロは自分の支出だけなので出さない） */}
      {isPaired ? (
        <FilterChips
          accessibilityLabel={t('expense.filterByPayer')}
          items={payerOptions}
          selectedKey={filter.payer}
          onSelect={(key) => setFilter((f) => ({ ...f, payer: key as PayerFilter }))}
        />
      ) : null}

      <StateView
        isLoading={expensesQuery.isLoading}
        isError={expensesQuery.isError}
        onRetry={() => expensesQuery.refetch()}
      >
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={summary}
          ListEmptyComponent={
            isFiltered ? (
              <EmptyState
                icon="funnel-outline"
                title={t('expense.filteredEmptyTitle')}
                body={t('expense.filteredEmptyBody')}
                actionLabel={t('expense.clearFilter')}
                onAction={() => setFilter(DEFAULT_EXPENSE_FILTER)}
              />
            ) : (
              <EmptyState
                icon="receipt-outline"
                title={t('expense.emptyTitle')}
                body={t('expense.emptyBody')}
                actionLabel={t('home.record')}
                onAction={() => router.push('/expense-input')}
              />
            )
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          contentContainerStyle={styles.listContent}
        />
      </StateView>
    </Screen>
  );
}

/** 横スクロールの絞り込みチップ。 */
function FilterChips({
  items,
  selectedKey,
  onSelect,
  accessibilityLabel,
}: {
  items: { key: string; label: string }[];
  selectedKey: string;
  onSelect: (key: string) => void;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <FlatList
      horizontal
      showsHorizontalScrollIndicator={false}
      data={items}
      keyExtractor={(item) => item.key}
      contentContainerStyle={styles.filterRow}
      accessibilityLabel={accessibilityLabel}
      renderItem={({ item }) => {
        const selected = selectedKey === item.key;
        return (
          <Pressable
            onPress={() => onSelect(item.key)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            hitSlop={4}
            style={[
              styles.chip,
              { borderColor: colors.border, backgroundColor: selected ? colors.primary : colors.surface },
            ]}
          >
            <Text style={[typography.subhead, { color: selected ? colors.primaryText : colors.textSecondary }]}>
              {item.label}
            </Text>
          </Pressable>
        );
      }}
      style={styles.filterList}
    />
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  filterList: { flexGrow: 0 },
  filterRow: { paddingHorizontal: spacing.md, gap: spacing.xs, paddingBottom: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    height: 36,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: { alignItems: 'flex-start', marginBottom: spacing.xs },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
    paddingBottom: spacing.xxs,
  },
  dayHeaderText: { fontWeight: '600' },
  listContent: { paddingHorizontal: spacing.md, paddingBottom: spacing.lg, flexGrow: 1 },
});
