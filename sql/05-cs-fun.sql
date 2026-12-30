-- Приколы с кейс-сайтов: бесплатный кейс дня, баттлы с ботами, контракты, лента дропов. Ставится поверх 01–04, старые игры не меняет.
alter table trump.games drop constraint games_kind_check;
alter table trump.games add constraint games_kind_check check (kind in ('case', 'slot', 'upgrade', 'free', 'battle', 'contract'));
create index on trump.inventory(created_at desc);

update trump.slots set name = 'Эко-раунд', note = 'Каждая выплата больше ставки, но джекпот скромнее' where id = 'calm';
update trump.slots set name = 'Форс-бай', note = 'Платит чаще остальных, но иногда меньше ставки' where id = 'tower';
update trump.slots set name = 'Эйс', note = 'Высокий риск: чаще пусто, редко очень много' where id = 'joker';

-- одно выпадение по тем же шансам, что показаны на странице кейса
create function trump.draw(p_case text, out variant_id int, out price numeric, out p float8, out roll float8) language plpgsql as $$
begin
  roll := trump.rnd();
  select d.variant_id, d.price, d.p into strict variant_id, price, p from trump.case_drops d where d.case_id = p_case and d.cum > draw.roll order by d.cum limit 1;
end $$;

create function trump.variant_json(p_id int, p_value numeric) returns jsonb language sql stable as $$
  select jsonb_build_object('variant', v.id, 'name', s.name, 'phase', s.phase, 'wear', v.wear, 'kind', v.kind, 'color', s.color, 'image', s.image, 'value', p_value)
  from trump.variants v join trump.skins s on s.id = v.skin_id where v.id = p_id $$;

-- ===== бесплатный кейс дня: «Копейка» раз в сутки, день считается по Киеву =====
create function trump.free_ready(p_me text) returns boolean language sql stable as $$
  select not exists(select 1 from trump.games where discord_id = p_me and kind = 'free' and created_at >= date_trunc('day', now(), 'Europe/Kyiv')) $$;

create function public.ts_free_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me text := public.me();
begin
  if v_me is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object('ready', trump.free_ready(v_me), 'next', date_trunc('day', now(), 'Europe/Kyiv') + interval '1 day');
end $$;

create function public.ts_free() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); d record; iid uuid;
begin
  perform trump.lock_wallet(v_me);
  if not trump.free_ready(v_me) then raise exception 'free_used'; end if;
  perform 1 from trump.cases where id = 'r-1' and active for share;
  if not found then raise exception 'case_not_found'; end if;
  select * into d from trump.draw('r-1');
  iid := trump.give(v_me, d.variant_id, d.price, 'free:r-1');
  insert into trump.games(discord_id, kind, ref, bet, payout, detail) values (v_me, 'free', 'r-1', 0, d.price, jsonb_build_object('item', iid, 'roll', d.roll, 'p', d.p));
  return jsonb_build_object('item', trump.item_json(iid));
end $$;

-- ===== баттл =====
-- Все места за столом равны: игрок платит за свои кейсы, боты открывают такие же, победитель забирает всё.
-- Шанс на победу 1/N, приз в N раз больше, поэтому возврат в среднем такой же, как у самих кейсов.
create function public.ts_battle(p_cases text[], p_bots int, p_mode text, p_price numeric) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); b numeric; cost numeric := 0; pr numeric; cid text; d record; seat int; seats int := p_bots + 1; best numeric; win int;
  sums numeric[]; vars int[] := '{}'; vals numeric[] := '{}'; srcs text[] := '{}'; rounds jsonb := '[]'; rnd jsonb; tied int[]; pot numeric; iid uuid; top uuid; topv numeric := -1; items jsonb := '[]';
begin
  b := trump.lock_wallet(v_me);
  if (p_bots between 1 and 3 and cardinality(p_cases) between 1 and 5 and p_mode in ('max', 'min')) is not true then raise exception 'bad_amount'; end if;
  perform 1 from trump.cases where id = any(p_cases) order by id for share;
  foreach cid in array p_cases loop
    select price into pr from trump.cases where id = cid and active;
    if not found then raise exception 'case_not_found'; end if;
    cost := cost + pr;
  end loop;
  if cost is distinct from p_price then raise exception 'price_changed'; end if;
  if b < cost then raise exception 'insufficient_funds'; end if;

  sums := array_fill(0::numeric, array[seats]);
  foreach cid in array p_cases loop
    rnd := '[]';
    for seat in 1..seats loop
      select * into d from trump.draw(cid);
      sums[seat] := sums[seat] + d.price;
      vars := vars || d.variant_id; vals := vals || d.price; srcs := srcs || cid;
      rnd := rnd || jsonb_build_array(trump.variant_json(d.variant_id, d.price));
    end loop;
    rounds := rounds || jsonb_build_array(rnd);
  end loop;

  select case p_mode when 'max' then max(x) else min(x) end, sum(x) into best, pot from unnest(sums) x;
  select array_agg(o::int) into tied from unnest(sums) with ordinality t(x, o) where x = best;
  win := tied[1 + floor(trump.rnd() * cardinality(tied))::int];  -- ничью решает жребий
  if win = 1 then
    for i in 1..cardinality(vars) loop
      iid := trump.give(v_me, vars[i], vals[i], 'battle:' || srcs[i]);
      items := items || jsonb_build_array(trump.item_json(iid));
      if vals[i] > topv then topv := vals[i]; top := iid; end if;
    end loop;
  end if;
  update trump.wallets set balance = balance - cost where discord_id = v_me returning balance into b;
  insert into trump.games(discord_id, kind, ref, bet, payout, detail) values (v_me, 'battle', p_mode, cost, case when win = 1 then pot else 0 end,
    jsonb_build_object('cases', to_jsonb(p_cases), 'seats', seats, 'sums', to_jsonb(sums), 'winner', win, 'variants', to_jsonb(vars), 'item', top));
  return jsonb_build_object('balance', b, 'cost', cost, 'rounds', rounds, 'sums', to_jsonb(sums), 'winner', win, 'tie', cardinality(tied) > 1, 'pot', pot, 'items', items);
end $$;

-- ===== контракт =====
-- Множитель от 0,25 до 4: m = 0,25 × 16^(u^2.0691), среднее 0,9. Выпадает случайный скин из 7% прямо под суммой × m, дороже неё не бывает.
create function public.ts_contract(p_items uuid[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me text := public.me(); s numeric; n int; m float8; roll float8; v record; iid uuid;
begin
  perform trump.lock_wallet(v_me);
  if (cardinality(p_items) between 3 and 10) is not true then raise exception 'bad_count'; end if;
  with x as (update trump.inventory set status = 'upgraded', closed_at = now() where discord_id = v_me and status = 'owned' and id = any(p_items) returning value)
    select coalesce(sum(value), 0), count(*) into s, n from x;
  if n is distinct from cardinality(p_items) then raise exception 'item_not_found'; end if;
  if s not between 1 and 5000 then raise exception 'bad_sum'; end if;
  roll := trump.rnd();
  m := 0.25 * power(16::float8, power(roll, 2.0691::float8));
  with c as (select x.id, x.price from trump.variants x join trump.skins k on k.id = x.skin_id and k.active where x.price <= s * m::numeric and x.price > s * m::numeric * 0.93)
    select id, price into v from c offset floor(trump.rnd() * (select count(*) from c))::int limit 1;
  if not found then
    select x.id, x.price into strict v from trump.variants x join trump.skins k on k.id = x.skin_id and k.active where x.price <= s * m::numeric order by x.price desc, x.id limit 1;
  end if;
  iid := trump.give(v_me, v.id, v.price, 'contract');
  insert into trump.games(discord_id, kind, ref, bet, payout, detail) values (v_me, 'contract', v.id::text, s, v.price, jsonb_build_object('items', to_jsonb(p_items), 'roll', roll, 'item', iid));
  return jsonb_build_object('item', trump.item_json(iid), 'sum', s);
end $$;

-- ===== лента =====
-- видна всем, поэтому без имён и без ссылок на игроков: только скин и откуда он
create function public.ts_feed() returns jsonb language sql stable security definer set search_path = '' as $$
  with ids as (  -- сначала выбираем строки по индексу, потом собираем картинки и названия
    (select id, false top from trump.inventory order by created_at desc limit 25)
    union all (select id, true from trump.inventory where created_at >= date_trunc('day', now(), 'Europe/Kyiv') order by value desc limit 1)),
  j as (select ids.top, i.created_at, jsonb_build_object('id', md5(i.id::text), 'name', s.name, 'phase', s.phase, 'wear', v.wear, 'kind', v.kind, 'color', s.color, 'image', s.image, 'value', i.value,
      'from', split_part(i.source, ':', 1), 'case', c.id, 'case_name', c.name) o
    from ids join trump.inventory i using (id) join trump.variants v on v.id = i.variant_id join trump.skins s on s.id = v.skin_id left join trump.cases c on c.id = nullif(split_part(i.source, ':', 2), ''))
  select jsonb_build_object('last', coalesce((select jsonb_agg(o order by created_at desc) from j where not top), '[]'), 'top', (select o from j where top)) $$;

-- ===== история: новые виды игр =====
create or replace function public.ts_history() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(h order by at desc), '[]') from (
    (select g.created_at at, jsonb_build_object('at', g.created_at, 'kind', g.kind, 'bet', g.bet, 'payout', g.payout, 'chance', g.detail->'chance',
        'name', case g.kind when 'case' then (select name from trump.cases where id = g.ref) when 'free' then (select name from trump.cases where id = g.ref)
          when 'slot' then (select name from trump.slots where id = g.ref) when 'upgrade' then (select mhn from trump.variants where id = g.ref::int)
          when 'battle' then 'на ' || (g.detail->>'seats') || case g.ref when 'min' then ', наоборот' else '' end
          when 'contract' then jsonb_array_length(g.detail->'items') || ' шт.' end,
        'item', (select v.mhn || coalesce(' ' || s.phase, '') from trump.inventory i join trump.variants v on v.id = i.variant_id join trump.skins s on s.id = v.skin_id where i.id = (g.detail->>'item')::uuid)) h
      from trump.games g where g.discord_id = public.me() order by g.id desc limit 60)
    union all
    (select c.created_at, jsonb_build_object('at', c.created_at, 'kind', c.kind, 'bet', c.amount, 'payout', c.amount, 'item', c.receipt_id)
      from trump.cash c where c.discord_id = public.me() order by c.created_at desc limit 20)) t $$;

-- ===== права =====
revoke all on function trump.draw(text), trump.variant_json(int, numeric), trump.free_ready(text) from public;
revoke all on function public.ts_free_state(), public.ts_free(), public.ts_battle(text[], int, text, numeric), public.ts_contract(uuid[]), public.ts_feed() from public, anon, authenticated;
grant execute on function public.ts_free_state(), public.ts_free(), public.ts_battle(text[], int, text, numeric), public.ts_contract(uuid[]) to authenticated;
grant execute on function public.ts_feed() to anon, authenticated;
