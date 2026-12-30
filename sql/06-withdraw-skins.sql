-- Вывод только скинами: игрок выбирает скины, база списывает их и платит их стоимость на карту JokerBank. Ставится поверх 05.
alter table trump.inventory drop constraint inventory_status_check;
alter table trump.inventory add constraint inventory_status_check check (status in ('owned', 'sold', 'upgraded', 'withdrawn'));
alter table trump.inventory add column cash_id uuid references trump.cash(id);  -- каким выводом ушёл скин

-- скин выводится за ту же цену, по которой выпал. На карту в другой валюте удерживается 4%, как за любой обмен в JokerBank
create function public.ts_withdraw_items(p_items uuid[], p_card uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); s numeric; n int; cur text; net numeric; v_id uuid := gen_random_uuid(); r jsonb;
begin
  perform trump.lock_wallet(v_me);
  if (cardinality(p_items) between 1 and 500) is not true then raise exception 'item_not_found'; end if;
  select currency into cur from public.cards where id = p_card and owner_discord_id = v_me;
  if not found then raise exception 'card_not_found'; end if;
  with x as (update trump.inventory set status = 'withdrawn', closed_at = now() where discord_id = v_me and status = 'owned' and id = any(p_items) returning value)
    select coalesce(sum(value), 0), count(*) into s, n from x;
  if n is distinct from cardinality(p_items) then raise exception 'item_not_found'; end if;
  if s < 1 then raise exception 'small_withdraw'; end if;
  net := case when cur = 'USD' then s else round(s * 0.96, 2) end;
  r := public.merchant_payout((select v from trump.config where k = 'merchant_key'), v_me, p_card, net, 'USD',
    'Вывод скинов из Trump Slots: ' || n || ' шт.' || case when cur <> 'USD' then ' (комиссия за обмен 4%)' else '' end, v_id::text);
  if (r->>'ok')::boolean is not true then raise exception 'payout_failed'; end if;
  insert into trump.cash(id, discord_id, kind, amount, ref, receipt_id) values (v_id, v_me, 'withdraw', s, v_id::text, r->>'receipt_id');
  update trump.inventory set cash_id = v_id where discord_id = v_me and id = any(p_items);
  return jsonb_build_object('ok', true, 'sum', s, 'net', net, 'count', n, 'receipt_id', r->>'receipt_id');
end $$;

revoke all on function public.ts_withdraw_items(uuid[], uuid) from public, anon, authenticated;
grant execute on function public.ts_withdraw_items(uuid[], uuid) to authenticated;
-- прямой вывод баланса закрыт в самой базе, а не только на сайте
revoke all on function public.ts_withdraw(numeric, uuid) from public, anon, authenticated;
