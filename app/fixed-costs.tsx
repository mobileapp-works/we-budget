/**
 * 固定費・変動固定費の一覧・追加・編集。変動で当月未入力なら「今月分を入力」を表示。
 * - 行をタップで編集、長押しで削除（従来どおり）。
 * - 支払い者（自分・相手・共同口座）とカテゴリを固定費ごとに選べる。
 *   共同口座は記録があるペアにだけ選択肢として出す。
 * - 編集は次の計上から効く（計上済みの支出は変えない）。
 * - 計上日の当日以降に登録・計上日を変更したときは「今月分も記録する？」と聞く
 *   （自動計上は計上日の0時に1回だけ動くため、そのままだと今月分が入らない）。
 */
import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  Screen,
  ScreenHeader,
  Card,
  Button,
  TextField,
  DayPickerField,
  EmptyState,
  StateView,
  SegmentedControl,
  CategoryIcon,
  useCategoryName,
} from '@/components';
import {
  useFixedCosts,
  useFixedCostActions,
  useExpenses,
  useExpenseActions,
  useCategories,
  useRequireSession,
  useLocale,
  useSharedAccountAvailability,
} from '@/hooks';
import { useTheme } from '@/hooks/useTheme';
import { useToast } from '@/providers/ToastProvider';
import { spacing, typography, radius } from '@/constants';
import {
  billingDateThisMonth,
  formatCurrency,
  formatDate,
  hasRecordThisMonth,
  jstMonthKey,
  parseAmount,
  shouldOfferThisMonthRecord,
} from '@/utils';
import type { FixedCost, FixedCostType, UUID } from '@/types/models';
import type { FixedCostInput } from '@/data';

type PayerChoice = 'self' | 'partner' | 'shared';

/** 一意制約違反（同じ固定費の同じ月の2件目）か。 */
const isDuplicateMonthError = (e: unknown) =>
  typeof e === 'object' && e !== null && (e as { code?: string }).code === '23505';

export default function FixedCostsScreen() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const locale = useLocale();
  const toast = useToast();
  const router = useRouter();
  const session = useRequireSession();
  const baseCurrency = session.pair.baseCurrency;
  const resolveName = useCategoryName();
  const isPaired = session.pair.user2Id !== null;

  const fixedCostsQuery = useFixedCosts();
  const { addFixedCost, updateFixedCost, deleteFixedCost } = useFixedCostActions();
  const { addExpense } = useExpenseActions();
  const { data: categories } = useCategories();
  // 自動計上・リマインドは日本時間の月で動くので、今月分の判定も日本時間の月で読む。
  const { data: expenses } = useExpenses(jstMonthKey());
  const { inUse: sharedAccountInUse } = useSharedAccountAvailability();

  const [open, setOpen] = useState(false);
  /** 編集中の固定費（新規追加なら null）。 */
  const [editing, setEditing] = useState<FixedCost | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<FixedCostType>('fixed');
  const [amount, setAmount] = useState('');
  const [billingDay, setBillingDay] = useState(1);
  const [categoryId, setCategoryId] = useState<UUID | null>(null);
  const [payer, setPayer] = useState<PayerChoice>('self');
  const [saving, setSaving] = useState(false);

  const thisMonthExpenses = useMemo(() => expenses ?? [], [expenses]);

  const payerOptions = useMemo(() => {
    const base: { value: PayerChoice; label: string }[] = [{ value: 'self', label: t('expense.payerSelf') }];
    if (isPaired || payer === 'partner') {
      base.push({ value: 'partner', label: session.partner?.displayName ?? t('expense.payerPartner') });
    }
    // 共同口座は記録があるペアだけ。共同口座払いで登録済みのものを編集するときは選択中として残す。
    if ((isPaired && sharedAccountInUse === true) || payer === 'shared') {
      base.push({ value: 'shared', label: t('expense.payerShared') });
    }
    return base;
  }, [isPaired, payer, session.partner, sharedAccountInUse, t]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setType('fixed');
    setAmount('');
    setBillingDay(1);
    setCategoryId(categories?.[0]?.id ?? null);
    setPayer('self');
    setOpen(true);
  };

  const openEdit = (fc: FixedCost) => {
    setEditing(fc);
    setName(fc.name);
    setType(fc.type);
    setAmount(fc.amount !== null ? String(fc.amount) : '');
    setBillingDay(fc.type === 'fixed' ? fc.billingDay : fc.reminderDay ?? fc.billingDay);
    setCategoryId(fc.categoryId);
    setPayer(fc.isSharedPayment ? 'shared' : fc.payerUserId === session.userId ? 'self' : 'partner');
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setEditing(null);
  };

  /** 支払い者の選択をユーザーIDへ解決する。 */
  const resolvePayerUserId = (): UUID | null => {
    if (payer === 'shared') return null;
    if (payer === 'self') return session.userId;
    // 相手払い: ペア解除後などで partner が取れない場合は、登録済みの支払い者を保つ。
    return session.partner?.id ?? editing?.payerUserId ?? null;
  };

  /** 今月分の支出を1件記録する（自動計上と同じ中身で、日付は今月の計上日）。 */
  const recordThisMonth = async (fc: FixedCost) => {
    if (fc.amount === null) return;
    try {
      await addExpense.mutateAsync({
        categoryId: fc.categoryId,
        amount: fc.amount,
        currency: fc.currency,
        exchangeRate: 1,
        baseAmount: fc.amount,
        payerUserId: fc.isSharedPayment ? null : fc.payerUserId,
        isSharedPayment: fc.isSharedPayment,
        expenseDate: billingDateThisMonth(fc.billingDay),
        description: fc.name,
        storeName: null,
        receiptImageUrl: null,
        fixedCostId: fc.id,
      });
      toast.show(t('fixedCosts.recordedThisMonth'), 'success');
    } catch (e) {
      // 同じ月の分がすでにある（同じタイミングで自動計上された等）ならエラー扱いにしない。
      if (isDuplicateMonthError(e)) toast.show(t('fixedCosts.alreadyRecorded'), 'info');
      else toast.show(t('error.generic'), 'error');
    }
  };

  /** 保存後、今月の計上日がもう来ていて今月分が無ければ「今月分も記録する？」と聞く。 */
  const maybeOfferThisMonth = (saved: FixedCost) => {
    if (!shouldOfferThisMonthRecord(saved, thisMonthExpenses)) return;
    const date = billingDateThisMonth(saved.billingDay);
    Alert.alert(
      t('fixedCosts.offerThisMonthTitle'),
      t('fixedCosts.offerThisMonthBody', {
        date: formatDate(date, i18n.language),
        amount: formatCurrency(saved.amount ?? 0, saved.currency, locale),
      }),
      [
        { text: t('fixedCosts.offerThisMonthNo'), style: 'cancel' },
        { text: t('fixedCosts.offerThisMonthYes'), onPress: () => void recordThisMonth(saved) },
      ]
    );
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.show(t('error.required'), 'error');
      return;
    }
    if (type === 'fixed' && parseAmount(amount) === null) {
      toast.show(t('error.amountPositive'), 'error');
      return;
    }
    if (!categoryId) {
      toast.show(t('error.categoryRequired'), 'error');
      return;
    }
    const input: FixedCostInput = {
      categoryId,
      name: name.trim(),
      type,
      amount: type === 'fixed' ? parseAmount(amount) : null,
      currency: baseCurrency,
      payerUserId: resolvePayerUserId(),
      isSharedPayment: payer === 'shared',
      billingDay,
      reminderDay: type === 'variable' ? billingDay : null,
      // 編集では有効/無効を変えない（停止中のものは停止中のまま）。
      isActive: editing ? editing.isActive : true,
    };
    setSaving(true);
    try {
      const before = editing;
      const saved = before
        ? await updateFixedCost.mutateAsync({ id: before.id, input })
        : await addFixedCost.mutateAsync(input);
      toast.show(t('common.saved'), 'success');
      close();
      // 新規、または計上日・種別を変えた編集のときだけ聞く（金額・名前などの編集は次の計上から効くだけ）。
      const scheduleChanged = !before || before.billingDay !== saved.billingDay || before.type !== saved.type;
      if (scheduleChanged) maybeOfferThisMonth(saved);
    } catch {
      toast.show(t('error.generic'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (id: string, label: string, onDone?: () => void) => {
    Alert.alert(label, t('fixedCosts.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          deleteFixedCost.mutate(id, {
            onSuccess: () => onDone?.(),
            onError: () => toast.show(t('error.generic'), 'error'),
          }),
      },
    ]);
  };

  const items = fixedCostsQuery.data ?? [];

  return (
    <Screen padded={false}>
      <ScreenHeader title={t('fixedCosts.title')} />
      <StateView
        isLoading={fixedCostsQuery.isLoading}
        isError={fixedCostsQuery.isError}
        isEmpty={items.length === 0}
        onRetry={() => fixedCostsQuery.refetch()}
        emptyComponent={
          <EmptyState
            icon="repeat-outline"
            title={t('fixedCosts.emptyTitle')}
            body={t('fixedCosts.emptyBody')}
            actionLabel={t('fixedCosts.add')}
            onAction={openAdd}
          />
        }
      >
        <ScrollView contentContainerStyle={styles.scroll}>
          <Button
            title={t('fixedCosts.add')}
            left={<Ionicons name="add" size={18} color={colors.primaryText} />}
            onPress={openAdd}
          />
          <Card style={styles.listCard}>
            {items.map((fc, idx) => {
              const needsInput = fc.type === 'variable' && !hasRecordThisMonth(fc.id, thisMonthExpenses);
              const category = categories?.find((c) => c.id === fc.categoryId);
              const dayLabel = fc.type === 'fixed' ? t('fixedCosts.billingDay') : t('fixedCosts.reminderDay');
              const day = fc.type === 'fixed' ? fc.billingDay : fc.reminderDay ?? fc.billingDay;
              return (
                <Pressable
                  key={fc.id}
                  onPress={() => openEdit(fc)}
                  onLongPress={() => confirmDelete(fc.id, fc.name)}
                  accessibilityRole="button"
                  accessibilityLabel={fc.name}
                  accessibilityHint={t('fixedCosts.editHint')}
                  style={[styles.row, idx < items.length - 1 && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}
                >
                  <View style={styles.rowMain}>
                    <Text style={[typography.body, { color: colors.textPrimary }]}>{fc.name}</Text>
                    <Text style={[typography.footnote, { color: colors.textSecondary }]}>
                      {category ? resolveName(category) : ''} ・ {dayLabel} {t('common.dayOfMonth', { day })}
                      {fc.type === 'fixed' && fc.amount ? ` ・ ${formatCurrency(fc.amount, fc.currency, locale)}` : ''}
                    </Text>
                  </View>
                  {needsInput ? (
                    <Pressable
                      onPress={() =>
                        router.push(
                          `/expense-input?fixedCostId=${fc.id}&categoryId=${fc.categoryId}&presetName=${encodeURIComponent(fc.name)}`
                        )
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`${fc.name}: ${t('fixedCosts.enterThisMonth')}`}
                      style={[styles.enterBtn, { backgroundColor: colors.warning }]}
                    >
                      <Ionicons name="add" size={14} color="#FFF" />
                      <Text style={[typography.caption, { color: '#FFF' }]}>{t('fixedCosts.enterThisMonth')}</Text>
                    </Pressable>
                  ) : (
                    <View style={[styles.typeTag, { backgroundColor: colors.coralSoft }]}>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        {fc.type === 'fixed' ? t('fixedCosts.shortFixed') : t('fixedCosts.shortVariable')}
                      </Text>
                    </View>
                  )}
                  <Ionicons name="chevron-forward" size={18} color={colors.textPlaceholder} style={styles.chevron} />
                </Pressable>
              );
            })}
          </Card>
        </ScrollView>
      </StateView>

      {/* 追加・編集モーダル */}
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={styles.backdrop} onPress={close}>
          <Pressable style={[styles.sheet, { backgroundColor: colors.surfaceElevated }]} onPress={() => {}}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={[typography.title3, { color: colors.textPrimary, marginBottom: spacing.md }]}>
                {editing ? t('fixedCosts.edit') : t('fixedCosts.add')}
              </Text>
              <TextField label={t('fixedCosts.name')} value={name} onChangeText={setName} />
              <Text style={[typography.subhead, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
                {t('fixedCosts.type')}
              </Text>
              <View style={{ marginBottom: spacing.md }}>
                <SegmentedControl<FixedCostType>
                  options={[
                    { value: 'fixed', label: t('fixedCosts.shortFixed') },
                    { value: 'variable', label: t('fixedCosts.shortVariable') },
                  ]}
                  value={type}
                  onChange={setType}
                />
                <Text style={[typography.footnote, { color: colors.textSecondary, marginTop: spacing.xs }]}>
                  {type === 'fixed' ? t('fixedCosts.typeFixedDesc') : t('fixedCosts.typeVariableDesc')}
                </Text>
              </View>
              {type === 'fixed' ? (
                <TextField label={t('fixedCosts.amount')} value={amount} onChangeText={setAmount} keyboardType="numeric" prefix={baseCurrency === 'JPY' ? '￥' : baseCurrency} />
              ) : null}
              <DayPickerField
                label={type === 'fixed' ? t('fixedCosts.billingDay') : t('fixedCosts.reminderDay')}
                value={billingDay}
                onChange={setBillingDay}
                helperText={type === 'fixed' ? t('fixedCosts.monthEndNote') : t('fixedCosts.reminderDayNote')}
              />

              {/* カテゴリ（以前は先頭のカテゴリで固定だった） */}
              <Text style={[typography.subhead, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
                {t('expense.category')}
              </Text>
              <View style={styles.categoryGrid}>
                {categories?.map((c) => {
                  const selected = c.id === categoryId;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setCategoryId(c.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={resolveName(c)}
                      style={[styles.categoryItem, selected && { backgroundColor: colors.coralSoft, borderColor: colors.primary }]}
                    >
                      <CategoryIcon icon={c.icon} color={c.color} size={32} />
                      <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
                        {resolveName(c)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* 支払い者（金額が決まっている固定費だけ。変動は毎月の入力時に選ぶ） */}
              {type === 'fixed' && payerOptions.length > 1 ? (
                <>
                  <Text style={[typography.subhead, { color: colors.textSecondary, marginBottom: spacing.xs }]}>
                    {t('expense.payer')}
                  </Text>
                  <View style={styles.chipRow}>
                    {payerOptions.map((o) => {
                      const selected = o.value === payer;
                      return (
                        <Pressable
                          key={o.value}
                          onPress={() => setPayer(o.value)}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          hitSlop={4}
                          style={[styles.chip, { borderColor: colors.border, backgroundColor: selected ? colors.primary : colors.surface }]}
                        >
                          <Text style={[typography.subhead, { color: selected ? colors.primaryText : colors.textSecondary }]}>
                            {o.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {editing ? (
                <Text style={[typography.footnote, { color: colors.textSecondary, marginBottom: spacing.md }]}>
                  {t('fixedCosts.editNote')}
                </Text>
              ) : null}

              <Button title={t('common.save')} onPress={() => void handleSave()} loading={saving} />
              {editing ? (
                <Button
                  title={t('common.delete')}
                  variant="text"
                  onPress={() => confirmDelete(editing.id, editing.name, close)}
                />
              ) : null}
              <Button title={t('common.cancel')} variant="text" onPress={close} />
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, gap: spacing.md },
  listCard: { padding: 0, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', padding: spacing.md },
  rowMain: { flex: 1 },
  chevron: { marginLeft: spacing.xs },
  enterBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: spacing.sm, paddingVertical: 6, borderRadius: radius.full },
  typeTag: { paddingHorizontal: spacing.xs, paddingVertical: 2, borderRadius: radius.full },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: spacing.lg },
  sheet: { borderRadius: radius.lg, padding: spacing.lg, maxHeight: '85%' },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md },
  categoryItem: {
    width: 64,
    alignItems: 'center',
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md },
  chip: {
    paddingHorizontal: spacing.md,
    height: 38,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
