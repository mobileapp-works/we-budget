/**
 * 月切替（‹ 2026年8月 ›）。履歴・レポートで表示対象の月を前後に動かす。
 * unit='year' なら年単位（‹ 2026年 ›）で動く（monthKey はそのまま 'YYYY-MM' で持ち、12ヶ月ずつずらす）。
 * - 「次の月」は今月より先へ進めない（未来月の支出は存在しないため）
 * - 過去月を見ているときは中央をタップで今月に戻れる
 * - 矢印は 44pt 以上のタップ領域・accessibilityLabel 付き
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/hooks/useTheme';
import { spacing, typography, layout } from '@/constants';
import { formatMonth, formatYear, getMonthKey, isFutureMonth, shiftMonthKey } from '@/utils';

interface MonthSwitcherProps {
  /** 'YYYY-MM' */
  monthKey: string;
  onChange: (monthKey: string) => void;
  /** 切替単位（既定: 月） */
  unit?: 'month' | 'year';
}

export function MonthSwitcher({ monthKey, onChange, unit = 'month' }: MonthSwitcherProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();

  const isYear = unit === 'year';
  const step = isYear ? 12 : 1;
  const thisMonth = getMonthKey();
  // 年モードでは「同じ年なら今」とみなす
  const isThisMonth = isYear ? monthKey.slice(0, 4) === thisMonth.slice(0, 4) : monthKey === thisMonth;
  // 年モードの「次」は翌年の1月が未来なら止める（年内の月から+12した月ではなく年で判定）
  const nextDisabled = isFutureMonth(isYear ? `${Number(monthKey.slice(0, 4)) + 1}-01` : shiftMonthKey(monthKey, 1));
  const label = isYear ? formatYear(`${monthKey}-01`, i18n.language) : formatMonth(`${monthKey}-01`, i18n.language);
  const prevLabel = t(isYear ? 'common.prevYear' : 'common.prevMonth');
  const nextLabel = t(isYear ? 'common.nextYear' : 'common.nextMonth');
  const backLabel = t(isYear ? 'common.backToThisYear' : 'common.backToThisMonth');
  // 移動先が未来月なら今月に丸める（年モードで 12ヶ月進めると年内の未来月に着地しうる）
  const move = (delta: number) => {
    const next = shiftMonthKey(monthKey, delta);
    onChange(isFutureMonth(next) ? thisMonth : next);
  };

  return (
    <View style={styles.container}>
      <Pressable
        onPress={() => move(-step)}
        accessibilityRole="button"
        accessibilityLabel={prevLabel}
        hitSlop={8}
        style={styles.arrow}
      >
        <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
      </Pressable>

      <Pressable
        onPress={() => onChange(thisMonth)}
        disabled={isThisMonth}
        accessibilityRole="button"
        accessibilityLabel={isThisMonth ? label : `${label}. ${backLabel}`}
        style={styles.center}
      >
        <Text style={[typography.title3, { color: colors.textPrimary }]}>{label}</Text>
        {!isThisMonth ? (
          <Text style={[typography.caption, { color: colors.primary }]}>{backLabel}</Text>
        ) : null}
      </Pressable>

      <Pressable
        onPress={() => move(step)}
        disabled={nextDisabled}
        accessibilityRole="button"
        accessibilityLabel={nextLabel}
        accessibilityState={{ disabled: nextDisabled }}
        hitSlop={8}
        style={[styles.arrow, styles.arrowRight]}
      >
        <Ionicons name="chevron-forward" size={26} color={nextDisabled ? colors.textPlaceholder : colors.textPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.xs,
  },
  arrow: {
    minWidth: layout.minTapSize,
    minHeight: layout.minTapSize,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  arrowRight: { alignItems: 'flex-end' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: layout.minTapSize },
});
