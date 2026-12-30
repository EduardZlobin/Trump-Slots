-- Trump Slots: деньги и игры. Все исходы решает база, браузер только показывает результат.

-- ===== деньги =====
create function public.ts_me() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me text := public.me();
begin
  if v_me is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object('balance', coalesce((select balance from trump.wallets where discord_id = v_me), 0),
    'items', (select count(*) from trump.inventory where discord_id = v_me and status = 'owned'),
    'items_value', (select coalesce(sum(value), 0) from trump.inventory where discord_id = v_me and status = 'owned'),
    'owner', v_me = (select v from trump.config where k = 'owner'));
end $$;

-- пополнение идёт через обычный платёж JokerBank: PIN вводится только на странице банка
create function public.ts_deposit(p_amount numeric) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); a numeric := round(p_amount, 2);
begin
  if v_me is null then raise exception 'not_authenticated'; end if;
  if (a between 1 and 100000) is not true then raise exception 'bad_amount'; end if;
  perform pg_advisory_xact_lock(hashtext('ts_deposit' || v_me));
  if (select count(*) from public.payment_requests where discord_id = v_me and status = 'pending' and expires_at > now()
        and merchant_id = (select v::uuid from trump.config where k = 'merchant_id')) >= 5 then raise exception 'too_many_requests'; end if;
  return public.merchant_create_request((select v from trump.config where k = 'merchant_key'), v_me, a, 'USD', 'Пополнение баланса Trump Slots', gen_random_uuid()::text);
end $$;

-- зачисление в той же транзакции, что и оплата в банке: либо прошло и там и там, либо нигде
create function trump.on_paid() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.merchant_id::text = (select v from trump.config where k = 'merchant_id') then
    perform trump.lock_wallet(new.discord_id);
    insert into trump.cash(discord_id, kind, amount, ref, receipt_id) values (new.discord_id, 'deposit', new.amount, new.id::text, new.receipt_id);
    update trump.wallets set balance = balance + new.amount where discord_id = new.discord_id;
  end if;
  return new;
end $$;
create trigger trump_slots_paid after update on public.payment_requests for each row
  when (new.status = 'paid' and old.status is distinct from 'paid') execute function trump.on_paid();

-- вывод на карту в другой валюте стоит 4%, как любой обмен в JokerBank
create function public.ts_withdraw(p_amount numeric, p_card uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); a numeric := round(p_amount, 2); b numeric; cur text; net numeric; v_id uuid := gen_random_uuid(); r jsonb;
begin
  b := trump.lock_wallet(v_me);
  if (a between 1 and 100000000) is not true then raise exception 'bad_amount'; end if;
  if b < a then raise exception 'insufficient_funds'; end if;
  select currency into cur from public.cards where id = p_card and owner_discord_id = v_me;
  if not found then raise exception 'card_not_found'; end if;
  net := case when cur = 'USD' then a else round(a * 0.96, 2) end;
  update trump.wallets set balance = balance - a where discord_id = v_me;
  r := public.merchant_payout((select v from trump.config where k = 'merchant_key'), v_me, p_card, net, 'USD',
    'Вывод из Trump Slots' || case when cur <> 'USD' then ' (комиссия за обмен 4%)' else '' end, v_id::text);
  if (r->>'ok')::boolean is not true then raise exception 'payout_failed'; end if;
  insert into trump.cash(id, discord_id, kind, amount, ref, receipt_id) values (v_id, v_me, 'withdraw', a, v_id::text, r->>'receipt_id');
  return jsonb_build_object('ok', true, 'balance', b - a, 'receipt_id', r->>'receipt_id');
end $$;

-- ===== кейсы =====
create function public.ts_cases() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('prices_at', (select v from trump.config where k = 'prices_at'), 'cases', coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'grp', grp, 'image', image, 'price', price, 'rtp', round(ev / price, 4), 'win', profit_chance) order by grp, sort, name), '[]'))
  from trump.cases where active $$;

create function public.ts_case(p_id text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'grp', c.grp, 'image', c.image, 'price', c.price, 'rtp', round(c.ev / c.price, 4), 'win', c.profit_chance,
    'drops', (select jsonb_agg(d order by (d->>'max')::numeric desc) from (
      select jsonb_build_object('name', s.name, 'phase', s.phase, 'image', s.image, 'color', s.color, 'rarity', s.rarity, 'p', sum(d.p), 'min', min(d.price), 'max', max(d.price),
        'v', jsonb_agg(jsonb_build_array(v.wear, v.kind, d.price, d.p) order by v.kind, v.wear)) d
      from trump.case_drops d join trump.variants v on v.id = d.variant_id join trump.skins s on s.id = v.skin_id where d.case_id = c.id group by s.id) q))
  from trump.cases c where c.id = p_id and c.active $$;

create function public.ts_open(p_case text, p_count int, p_price numeric) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); b numeric; c trump.cases%rowtype; d record; roll float8; iid uuid; res jsonb := '[]'; total numeric := 0;
begin
  b := trump.lock_wallet(v_me);
  if (p_count between 1 and 5) is not true then raise exception 'bad_amount'; end if;
  select * into c from trump.cases where id = p_case and active for share;
  if not found then raise exception 'case_not_found'; end if;
  if c.price is distinct from p_price then raise exception 'price_changed'; end if;
  if b < c.price * p_count then raise exception 'insufficient_funds'; end if;
  for i in 1..p_count loop
    roll := trump.rnd();
    select * into strict d from trump.case_drops where case_id = c.id and cum > roll order by cum limit 1;
    iid := trump.give(v_me, d.variant_id, d.price, 'case:' || c.id);
    insert into trump.games(discord_id, kind, ref, bet, payout, detail) values (v_me, 'case', c.id, c.price, d.price, jsonb_build_object('item', iid, 'roll', roll, 'p', d.p));
    res := res || jsonb_build_array(trump.item_json(iid));
    total := total + d.price;
  end loop;
  update trump.wallets set balance = balance - c.price * p_count where discord_id = v_me returning balance into b;
  return jsonb_build_object('balance', b, 'items', res, 'cost', c.price * p_count, 'value', total);
end $$;

-- ===== инвентарь =====
create function public.ts_inventory() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(trump.item_json(id) order by value desc, created_at desc), '[]') from (
    select id, value, created_at from trump.inventory where discord_id = public.me() and status = 'owned' order by value desc, created_at desc limit 500) t $$;

-- скин продаётся ровно за ту цену, по которой выпал. p_ids = null продаёт всё
create function public.ts_sell(p_ids uuid[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); b numeric; s numeric; n int;
begin
  perform trump.lock_wallet(v_me);
  with x as (update trump.inventory set status = 'sold', closed_at = now() where discord_id = v_me and status = 'owned' and (p_ids is null or id = any(p_ids)) returning value)
    select coalesce(sum(value), 0), count(*) into s, n from x;
  if n = 0 then raise exception 'item_not_found'; end if;
  update trump.wallets set balance = balance + s where discord_id = v_me returning balance into b;
  return jsonb_build_object('balance', b, 'sold', n, 'sum', s);
end $$;

-- ===== апгрейд =====
create function public.ts_targets(p_min numeric, p_max numeric, p_q text default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('variant', id, 'name', name, 'phase', phase, 'wear', wear, 'kind', kind, 'color', color, 'image', image, 'value', price) order by price, id), '[]') from (
    select v.id, s.name, s.phase, v.wear, v.kind, s.color, s.image, v.price from trump.variants v join trump.skins s on s.id = v.skin_id and s.active
    where v.price between p_min and p_max and (coalesce(p_q, '') = '' or position(lower(left(p_q, 60)) in lower(v.mhn || ' ' || coalesce(s.phase, ''))) > 0)
    order by v.price, v.id limit 60) t $$;

-- шанс = 90% × (сумма своих скинов / цена цели). Его же показывает колесо
create function public.ts_upgrade(p_items uuid[], p_variant int, p_price numeric) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); s numeric; n int; t numeric; chance numeric; roll float8; iid uuid;
begin
  perform trump.lock_wallet(v_me);
  select price into t from trump.variants where id = p_variant and price is not null;
  if not found then raise exception 'item_not_found'; end if;
  if t is distinct from p_price then raise exception 'price_changed'; end if;
  with x as (update trump.inventory set status = 'upgraded', closed_at = now() where discord_id = v_me and status = 'owned' and id = any(p_items) returning value)
    select coalesce(sum(value), 0), count(*) into s, n from x;
  if n = 0 or n > 10 or n is distinct from cardinality(p_items) then raise exception 'item_not_found'; end if;
  chance := floor(s / t * 0.9 * 10000) / 10000;
  if chance < 0.001 or chance > 0.8 then raise exception 'bad_chance'; end if;
  roll := trump.rnd();
  if roll < chance then iid := trump.give(v_me, p_variant, t, 'upgrade'); end if;
  insert into trump.games(discord_id, kind, ref, bet, payout, detail) values (v_me, 'upgrade', p_variant::text, s, case when iid is null then 0 else t end,
    jsonb_build_object('items', to_jsonb(p_items), 'chance', chance, 'roll', roll, 'item', iid));
  return jsonb_build_object('win', iid is not null, 'chance', chance, 'roll', roll, 'item', trump.item_json(iid));
end $$;

-- ===== слоты =====
create function public.ts_slots() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'note', note, 'cfg', cfg, 'rtp', rtp, 'hit', hit, 'win', profit_chance) order by sort) from trump.slots $$;

-- поле 5×3, клетки независимы, 10 линий слева направо, W заменяет любой символ
create function trump.spin(p_cfg jsonb, out cells text[], out mult numeric, out wins jsonb) language plpgsql as $$
declare syms text[]; ws int[]; tot int; x float8; k int; ln jsonb; li int := 0; sym text; c text; n int; pay int;
begin
  select array_agg(s->>'id' order by o), array_agg((s->>'w')::int order by o), sum((s->>'w')::int) into syms, ws, tot from jsonb_array_elements(p_cfg->'symbols') with ordinality t(s, o);
  cells := '{}'; mult := 0; wins := '[]';
  for i in 1..15 loop  -- клетка (барабан r, ряд y) лежит в cells[r*3 + y + 1]
    x := trump.rnd() * tot; k := 1;
    while x >= ws[k] loop x := x - ws[k]; k := k + 1; end loop;
    cells := cells || syms[k];
  end loop;
  for ln in select * from jsonb_array_elements(p_cfg->'lines') loop
    sym := 'W'; n := 0;
    for r in 0..4 loop
      c := cells[r * 3 + (ln->>r)::int + 1];
      if c <> 'W' then
        if sym = 'W' then sym := c; elsif c <> sym then exit; end if;
      end if;
      n := n + 1;
    end loop;
    if n >= 3 then
      pay := (p_cfg->'pays'->sym->>(n - 3))::int;
      if pay > 0 then mult := mult + pay; wins := wins || jsonb_build_object('line', li, 'sym', sym, 'n', n, 'pay', pay); end if;
    end if;
    li := li + 1;
  end loop;
  mult := mult / jsonb_array_length(p_cfg->'lines');
end $$;

create function public.ts_spin(p_slot text, p_bet numeric) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); b numeric; c jsonb; s record; v_win numeric;
begin
  b := trump.lock_wallet(v_me);
  if (p_bet in (0.1, 0.5, 1, 2, 5, 10, 25, 50, 100, 500)) is not true then raise exception 'bad_amount'; end if;
  if b < p_bet then raise exception 'insufficient_funds'; end if;
  select cfg into c from trump.slots where id = p_slot;
  if not found then raise exception 'case_not_found'; end if;
  select * into s from trump.spin(c);
  v_win := round(p_bet * s.mult, 2);
  update trump.wallets set balance = balance - p_bet + v_win where discord_id = v_me returning balance into b;
  insert into trump.games(discord_id, kind, ref, bet, payout, detail) values (v_me, 'slot', p_slot, p_bet, v_win, jsonb_build_object('cells', to_jsonb(s.cells), 'wins', s.wins));
  return jsonb_build_object('balance', b, 'cells', to_jsonb(s.cells), 'wins', s.wins, 'win', v_win);
end $$;

-- ===== история и казна =====
create function public.ts_history() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(h order by at desc), '[]') from (
    (select g.created_at at, jsonb_build_object('at', g.created_at, 'kind', g.kind, 'bet', g.bet, 'payout', g.payout, 'chance', g.detail->'chance',
        'name', case g.kind when 'case' then (select name from trump.cases where id = g.ref) when 'slot' then (select name from trump.slots where id = g.ref)
          else (select mhn from trump.variants where id = g.ref::int) end,
        'item', (select v.mhn || coalesce(' ' || s.phase, '') from trump.inventory i join trump.variants v on v.id = i.variant_id join trump.skins s on s.id = v.skin_id where i.id = (g.detail->>'item')::uuid)) h
      from trump.games g where g.discord_id = public.me() order by g.id desc limit 60)
    union all
    (select c.created_at, jsonb_build_object('at', c.created_at, 'kind', c.kind, 'bet', c.amount, 'payout', c.amount, 'item', c.receipt_id)
      from trump.cash c where c.discord_id = public.me() order by c.created_at desc limit 20)) t $$;

-- только владелец: проверка в базе, а не в интерфейсе
create function public.ts_treasury() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if (public.me() = (select v from trump.config where k = 'owner')) is not true then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'total', (select coalesce(sum(profit), 0) from trump.games),
    'today', (select coalesce(sum(profit), 0) from trump.games where created_at >= date_trunc('day', now(), 'Europe/Kyiv')),
    'week', (select coalesce(sum(profit), 0) from trump.games where created_at >= now() - interval '7 days'),
    'deposits', (select coalesce(sum(amount), 0) from trump.cash where kind = 'deposit'),
    'withdrawals', (select coalesce(sum(amount), 0) from trump.cash where kind = 'withdraw'),
    'wallets', (select coalesce(sum(balance), 0) from trump.wallets),
    'inventory', (select coalesce(sum(value), 0) from trump.inventory where status = 'owned'),
    'kinds', (select coalesce(jsonb_agg(k), '[]') from (select kind, count(*) games, sum(bet) bets, sum(payout) payouts, sum(profit) profit from trump.games group by kind order by kind) k),
    'days', (select jsonb_agg(d) from (select g::date as day, (select coalesce(sum(profit), 0) from trump.games where (created_at at time zone 'Europe/Kyiv')::date = g::date) profit
       from generate_series((now() at time zone 'Europe/Kyiv')::date - 13, (now() at time zone 'Europe/Kyiv')::date, interval '1 day') g order by g) d));
end $$;

-- ===== права =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'ts\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('ts_cases', 'ts_case', 'ts_slots', 'ts_targets') then execute format('grant execute on function %s to anon, authenticated', f.sig);
    elsif f.proname like 'ts\_sync%' then execute format('grant execute on function %s to service_role', f.sig);
    else execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
  revoke all on all functions in schema trump from public;
end $$;
