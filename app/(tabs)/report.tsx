/**
 * レポート画面。カテゴリ別の支出を集計し、割合バーで可視化する。
 * 期間は「週 / 月 / 年」を切替。月・週は月切替、年は年切替で対象期間を前後に動かす（週は今月のときのみ直近7日）。
 */
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { Screen, Card, EmptyState, StateView, SegmentedControl, CategoryIcon, MonthSwitcher, useCategoryName } from '@/components';
import { useExpenses, useExpensesInRange, useCategories, useLocale, useRequireSession } from '@/hooks';
import { useTheme } from '@/hooks/useTheme';
import { spacing, typography, radius } from '@/constants';
import { formatCurrency, getMonthKey, getYearRange, roundMoney } from '@/utils';
import type { Category } from '@/types/models';

type Period = 'week' | 'month' | 'year';

export default function ReportScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useLocale();
  const resolveName = useCategoryName();
  const session = useRequireSession();
  const baseCurrency = session.pair.baseCurrency;

  const [rawPeriod, setPeriod] = useState<Period>('month');
  const [monthKey, setMonthKey] = useState(getMonthKey());
  const isThisMonth = monthKey === getMonthKey();
  // 「週」は今月のときだけ有効。過去月に移動したら月集計として扱う（state は保持し、今月に戻れば週に復帰）
  const period: Period = rawPeriod === 'week' && !isThisMonth ? 'month' : rawPeriod;
  const isYear = period === 'year';

  // 月・週は月単位のクエリ、年は年範囲のクエリを使う（選択中のものだけ発行）
  const yearRange = getYearRange(monthKey);
  const monthQuery = useExpenses(monthKey);
  const yearQuery = useExpensesInRange(yearRange.start, yearRange.end, isYear);
  const expensesQuery = isYear ? yearQuery : monthQuery;
  const { data: categories } = useCategories();

  const expenses = expensesQuery.data ?? [];

  // 期間で絞り込み（週は直近7日。period は過去月で 'week' にならないよう上で正規化済み）
  const scoped = useMemo(() => {
    if (period !== 'week') return expenses;
    const weekAgo = dayjs().subtract(7, 'day');
    return expenses.filter((e) => dayjs(e.expenseDate).isAfter(weekAgo));
  }, [expenses, period]);

  // カテゴリ別合計（基準通貨換算済みの baseAmount を合計）
  const breakdown = useMemo(() => {
    const totals = new Map<string, number>();
    let total = 0;
    for (const e of scoped) {
      totals.set(e.categoryId, (totals.get(e.categoryId) ?? 0) + e.baseAmount);
      total += e.baseAmount;
    }
    const categoryMap = new Map<string, Category>();
    categories?.forEach((c) => categoryMap.set(c.id, c));
    const rows = [...totals.entries()]
      .map(([categoryId, amount]) => ({
        category: categoryMap.get(categoryId),
        amount: roundMoney(amount, baseCurrency),
        percent: total > 0 ? (amount / total) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
    return { rows, total: roundMoney(total, baseCurrency) };
  }, [scoped, categories, baseCurrency]);

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Text style={[typography.title1, { color: colors.textPrimary }]}>{t('report.title')}</Text>
      </View>
      <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} unit={isYear ? 'year' : 'month'} />

      {/* 「週」は今月のときだけ意味があるので、過去月・年表示では選択肢から外す */}
      <View style={styles.segment}>
        <SegmentedControl<Period>
          options={[
            ...(isThisMonth && !isYear ? [{ value: 'week' as const, label: t('report.periodWeek') }] : []),
            { value: 'month', label: t('report.periodMonth') },
            { value: 'year', label: t('report.periodYear') },
          ]}
          value={period}
          onChange={setPeriod}
        />
      </View>

      <StateView
        isLoading={expensesQuery.isLoading}
        isError={expensesQuery.isError}
        isEmpty={breakdown.rows.length === 0}
        onRetry={() => expensesQuery.refetch()}
        emptyComponent={<EmptyState icon="bar-chart-outline" title={t('report.emptyTitle')} body={t('report.emptyBody')} />}
      >
        <ScrollView contentContainerStyle={styles.scroll}>
          <Card backgroundColor={colors.coralSoft} style={styles.totalCard}>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>{t('report.total')}</Text>
            <Text style={[typography.title1, { color: colors.textPrimary }]}>
              {formatCurrency(breakdown.total, baseCurrency, locale)}
            </Text>
          </Card>

          <Card>
            {breakdown.rows.map((row) => (
              <View key={row.category?.id ?? 'unknown'} style={styles.row}>
                <CategoryIcon icon={row.category?.icon ?? 'pricetag'} color={row.category?.color ?? colors.textPlaceholder} size={36} />
                <View style={styles.rowBody}>
                  <View style={styles.rowTop}>
                    <Text style={[typography.body, { color: colors.textPrimary }]}>
                      {row.category ? resolveName(row.category) : '-'}
                    </Text>
                    <Text style={[typography.body, { color: colors.textPrimary }]}>
                      {formatCurrency(row.amount, baseCurrency, locale)}
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: colors.coralSoft }]}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${Math.round(row.percent)}%`, backgroundColor: row.category?.color ?? colors.primary },
                      ]}
                    />
                  </View>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>{Math.round(row.percent)}%</Text>
                </View>
              </View>
            ))}
          </Card>
        </ScrollView>
      </StateView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  segment: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  scroll: { padding: spacing.md, gap: spacing.md },
  totalCard: { alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
  rowBody: { flex: 1, marginLeft: spacing.sm },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xxs },
  barTrack: { height: 8, borderRadius: radius.full, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radius.full },
});
