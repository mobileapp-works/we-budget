-- =========================================================
-- 0022: 固定費のリマインド改善と、深夜の予算通知の見直し
--
-- ※ このマイグレーションはアプリの版に関係なく動きます（v1.0.1 でもそのまま使えます）。
--    アプリの公開より前でも後でも反映できます。テーブル・RLS は変えません。
--
-- (6) 金額が毎月変わる固定費のリマインド
--     今: リマインド日の 0:15 に 1 回だけ。
--     後: リマインド日・その 3 日後・7 日後（同じ月の中だけ）に、未入力なら通知。
--         送る時刻を 9:00（日本時間）に移す。
--
-- (7) 0 時の固定費の自動記録の直後に、予算の通知が夜中に届く件
--     今: 0:00 の自動記録のたびに予算チェックが走り、80%・100% の通知が深夜に届く。
--     後: 自動記録（recorded_by が null の固定費）では予算チェックをしない。
--         代わりに 8:00（日本時間）に、今日自動記録があったペアだけまとめてチェックする。
--         人が入力・編集した支出は、これまでどおりその場でチェックする。
--
-- 元に戻すとき: 0011 の on_expense_change、0018 の send_variable_reminders を
--   もう一度実行し、cron を 0005 の時刻（'15 15 * * *'）に戻して、
--   webudget_morning_budget_alerts を unschedule してください。
-- =========================================================

-- ---------------------------------------------------------
-- (7) 自動記録では予算チェックしない（他は 0011 と同じ）
-- ---------------------------------------------------------
create or replace function public.on_expense_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_month date := date_trunc('month', (now() at time zone 'Asia/Tokyo'))::date;
begin
  if (tg_op = 'INSERT') then
    if not new.is_fixed_cost then
      perform notify_partner(new.pair_id, new.recorded_by, 'expense_added', 'パートナーが支出を記録', '新しい支出が記録されました');
    end if;
    -- 0 時の自動記録（recorded_by が null）は、朝 8 時の check_budget_alerts_after_fixed_postings でまとめてチェックする
    if new.is_fixed_cost and new.recorded_by is null then
      return new;
    end if;
    if date_trunc('month', new.expense_date)::date = v_month then
      perform check_budget_alerts(new.pair_id);
    end if;
  elsif (tg_op = 'UPDATE' and old.deleted_at is null and new.deleted_at is not null) then
    -- 削除は使用率が下がる方向なので予算チェック不要
    perform notify_partner(new.pair_id, auth.uid(), 'expense_deleted', '支出が削除されました', '支出が削除されました');
  elsif (tg_op = 'UPDATE') then
    -- 精算スタンプ（settlement_id の変更）はユーザーによる編集ではないため通知しない。
    if new.settlement_id is distinct from old.settlement_id then return new; end if;
    perform notify_partner(new.pair_id, auth.uid(), 'expense_edited', '支出が編集されました', '支出が編集されました');
    if date_trunc('month', new.expense_date)::date = v_month then
      perform check_budget_alerts(new.pair_id);
    end if;
  end if;
  return new;
end; $$;

-- 朝 8 時: 今日自動記録があったペアだけ予算チェック（通知の重複は budget_alerts で防がれる）
create or replace function public.check_budget_alerts_after_fixed_postings()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Asia/Tokyo')::date;
  r record;
  v_count int := 0;
begin
  for r in
    select distinct e.pair_id
    from expenses e
    join pairs p on p.id = e.pair_id and p.deleted_at is null
    where e.is_fixed_cost = true
      and e.recorded_by is null
      and e.deleted_at is null
      and e.expense_date = v_today
  loop
    perform check_budget_alerts(r.pair_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end; $$;
revoke all on function public.check_budget_alerts_after_fixed_postings() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule('webudget_morning_budget_alerts');
exception when others then null;
end $$;
-- 23:00 UTC = 8:00 日本時間
select cron.schedule('webudget_morning_budget_alerts', '0 23 * * *', $$select public.check_budget_alerts_after_fixed_postings();$$);

-- ---------------------------------------------------------
-- (6) 変動する固定費: リマインド日・3 日後・7 日後に未入力なら通知
-- ---------------------------------------------------------
create or replace function public.send_variable_reminders()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Asia/Tokyo')::date;
  v_last  int  := extract(day from (date_trunc('month', v_today::timestamp) + interval '1 month' - interval '1 day'))::int;
  v_dom   int  := extract(day from v_today)::int;
  r record;
  v_count int := 0;
begin
  for r in
    select fc.id, fc.name, fc.pair_id, p.user1_id, p.user2_id
    from fixed_costs fc
    join pairs p on p.id = fc.pair_id and p.deleted_at is null
    where fc.deleted_at is null
      and fc.is_active = true
      and fc.type = 'variable'
      and fc.reminder_day is not null
      and v_dom in (
        least(fc.reminder_day, v_last),
        least(fc.reminder_day, v_last) + 3,
        least(fc.reminder_day, v_last) + 7
      )
      and not exists (
        select 1 from expenses e
        where e.fixed_cost_id = fc.id
          and e.deleted_at is null
          and date_trunc('month', e.expense_date) = date_trunc('month', v_today)
      )
  loop
    perform notify_i18n(r.user1_id, r.pair_id, 'reminder_variable',
      '変動固定費の入力期限', '「' || r.name || '」の今月分が未入力です。金額を入力してください。',
      jsonb_build_object('name', r.name));
    perform notify_i18n(r.user2_id, r.pair_id, 'reminder_variable',
      '変動固定費の入力期限', '「' || r.name || '」の今月分が未入力です。金額を入力してください。',
      jsonb_build_object('name', r.name));
    v_count := v_count + 1;
  end loop;
  return v_count;
end; $$;
revoke all on function public.send_variable_reminders() from public, anon, authenticated;

-- 送る時刻を 0:15 → 9:00（日本時間）に移す。0:15 のままにしたい場合は、この 2 文を外して実行してください。
do $$
begin
  perform cron.unschedule('webudget_variable_reminders');
exception when others then null;
end $$;
-- 0:00 UTC = 9:00 日本時間
select cron.schedule('webudget_variable_reminders', '0 0 * * *', $$select public.send_variable_reminders();$$);
