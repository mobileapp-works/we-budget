/**
 * 「運営を応援する」画面。
 * アプリ内課金（消耗型）でチップを払える。チップはアプリの機能・表示を何も変えない（広告も消えない）。
 * 状態: Loading / Error / Empty（商品未登録）/ 非対応環境（Expo Go 等）/ Success。
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Screen, ScreenHeader, Card, Button, StateView, EmptyState } from '@/components';
import { useTipJar } from '@/hooks/useTipJar';
import { useTheme } from '@/hooks/useTheme';
import { spacing, typography } from '@/constants';

/** ストアに表示名が無いときの既定名（安い順に割り当てる） */
const FALLBACK_NAME_KEYS = ['support.tierSmall', 'support.tierMedium', 'support.tierLarge'] as const;
const TIER_ICONS: (keyof typeof Ionicons.glyphMap)[] = ['cafe-outline', 'fast-food-outline', 'gift-outline'];

export default function SupportScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const tip = useTipJar();

  const busy = tip.purchasingId !== null;

  return (
    <Screen padded={false}>
      <ScreenHeader title={t('support.title')} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card>
          <View style={styles.introHead}>
            <Ionicons name="heart" size={22} color={colors.primary} />
            <Text style={[typography.title3, styles.introTitle, { color: colors.textPrimary }]}>{t('support.headline')}</Text>
          </View>
          <Text style={[typography.body, { color: colors.textPrimary }]}>{t('support.body')}</Text>
          <Text style={[typography.footnote, styles.note, { color: colors.textSecondary }]}>{t('support.note')}</Text>
        </Card>

        {tip.thanked ? (
          <Card>
            <View style={styles.resultRow} accessibilityLiveRegion="polite">
              <Ionicons name="checkmark-circle" size={22} color={colors.success} />
              <Text style={[typography.body, styles.resultText, { color: colors.textPrimary }]}>{t('support.thanks')}</Text>
            </View>
          </Card>
        ) : null}
        {tip.pending ? (
          <Card>
            <View style={styles.resultRow} accessibilityLiveRegion="polite">
              <Ionicons name="time-outline" size={22} color={colors.warning} />
              <Text style={[typography.body, styles.resultText, { color: colors.textPrimary }]}>{t('support.pending')}</Text>
            </View>
          </Card>
        ) : null}
        {tip.purchaseFailed ? (
          <Card>
            <View style={styles.resultRow} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle-outline" size={22} color={colors.error} />
              <Text style={[typography.body, styles.resultText, { color: colors.textPrimary }]}>{t('support.failed')}</Text>
            </View>
          </Card>
        ) : null}

        {tip.status === 'unsupported' ? (
          <EmptyState icon="phone-portrait-outline" title={t('support.unsupportedTitle')} body={t('support.unsupportedBody')} />
        ) : (
          <View style={styles.stateWrap}>
            <StateView
              isLoading={tip.status === 'loading'}
              isError={tip.status === 'error'}
              isEmpty={tip.status === 'ready' && tip.products.length === 0}
              onRetry={tip.reload}
              emptyComponent={
                <EmptyState icon="hourglass-outline" title={t('support.emptyTitle')} body={t('support.emptyBody')} />
              }
            >
              <Card style={styles.listCard}>
                {tip.products.map((p, i) => {
                  const name = p.title || t(FALLBACK_NAME_KEYS[i] ?? 'support.tierLarge');
                  const last = i === tip.products.length - 1;
                  return (
                    <View
                      key={p.id}
                      style={[
                        styles.tierRow,
                        !last && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
                      ]}
                    >
                      <Ionicons name={TIER_ICONS[i] ?? 'gift-outline'} size={22} color={colors.primary} />
                      <Text style={[typography.body, styles.tierName, { color: colors.textPrimary }]} numberOfLines={2}>
                        {name}
                      </Text>
                      <Button
                        title={p.displayPrice || t('support.buy')}
                        fullWidth={false}
                        loading={tip.purchasingId === p.id}
                        disabled={busy && tip.purchasingId !== p.id}
                        accessibilityLabel={t('support.buyA11y', { name, price: p.displayPrice })}
                        onPress={() => void tip.purchase(p.id)}
                      />
                    </View>
                  );
                })}
              </Card>
            </StateView>
          </View>
        )}

        <Text style={[typography.caption, styles.legal, { color: colors.textSecondary }]}>{t('support.legal')}</Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, gap: spacing.sm, flexGrow: 1 },
  introHead: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  introTitle: { marginLeft: spacing.sm, flex: 1 },
  note: { marginTop: spacing.sm },
  resultRow: { flexDirection: 'row', alignItems: 'center' },
  resultText: { marginLeft: spacing.sm, flex: 1 },
  stateWrap: { minHeight: 160 },
  listCard: { padding: 0, overflow: 'hidden' },
  tierRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  tierName: { flex: 1 },
  legal: { marginTop: spacing.sm, textAlign: 'center' },
});
