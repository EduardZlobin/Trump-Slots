-- Trump Slots: таблицы и вспомогательные функции. База общая с JokerBank, всё игровое лежит в закрытой схеме trump.
create schema trump;
revoke all on schema trump from public;

create table trump.config(k text primary key, v text not null);

create table trump.skins(
  id text primary key, name text not null, phase text, weapon text not null, category text not null,
  rarity text not null, rank smallint not null, color text not null,
  fmin float8, fmax float8, st boolean not null, sv boolean not null, image text not null, active boolean not null default true);

-- один скин = много вариантов: износ × обычный / StatTrak / сувенир
create table trump.variants(
  id int generated always as identity primary key,
  skin_id text not null references trump.skins(id),
  wear smallint, kind text not null check (kind in ('n','st','sv')),
  mhn text not null, price numeric(12,2),
  unique nulls not distinct (skin_id, wear, kind));
create index on trump.variants(price) where price is not null;

create table trump.cases(
  id text primary key, name text not null, grp text not null, kind text not null check (kind in ('crate','weapon','filter','range')),
  params jsonb not null default '{}', image text, sort int not null default 0,
  rtp numeric not null default 0.85, price numeric(12,2), ev numeric, profit_chance float8, active boolean not null default false);
create table trump.crate_skins(case_id text not null references trump.cases(id), skin_id text not null references trump.skins(id), primary key(case_id, skin_id));
-- отсюда и показываются шансы, и берётся выпадение
create table trump.case_drops(
  case_id text not null references trump.cases(id), variant_id int not null references trump.variants(id),
  p float8 not null, cum float8 not null, price numeric(12,2) not null, primary key(case_id, variant_id));
create index on trump.case_drops(case_id, cum);

create table trump.slots(id text primary key, name text not null, note text not null, cfg jsonb not null,
  rtp numeric not null, hit numeric not null, profit_chance numeric not null, sort int not null);

create table trump.wallets(discord_id text primary key references public.profiles(discord_id), balance numeric(14,2) not null default 0 check (balance >= 0));
create table trump.inventory(
  id uuid primary key default gen_random_uuid(), discord_id text not null references public.profiles(discord_id),
  variant_id int not null references trump.variants(id), float_value numeric(9,8), seed int not null,
  value numeric(12,2) not null, status text not null default 'owned' check (status in ('owned','sold','upgraded')),
  source text not null, created_at timestamptz not null default now(), closed_at timestamptz);
create index on trump.inventory(discord_id, created_at desc) where status = 'owned';
-- журнал игр. Прибыль казино за игру = bet - payout, сумма прибыли и есть казна
create table trump.games(
  id bigint generated always as identity primary key, discord_id text not null references public.profiles(discord_id),
  kind text not null check (kind in ('case','slot','upgrade')), ref text not null,
  bet numeric(14,2) not null, payout numeric(14,2) not null, profit numeric(14,2) generated always as (bet - payout) stored,
  detail jsonb not null, created_at timestamptz not null default now());
create index on trump.games(discord_id, id desc);
create table trump.cash(
  id uuid primary key default gen_random_uuid(), discord_id text not null references public.profiles(discord_id),
  kind text not null check (kind in ('deposit','withdraw')), amount numeric(14,2) not null check (amount > 0),
  ref text not null unique, receipt_id text, created_at timestamptz not null default now());

-- криптостойкое случайное число [0, 1)
create function trump.rnd() returns float8 language sql volatile as $$
  select ((('x' || encode(extensions.gen_random_bytes(7), 'hex'))::bit(56)::bigint) & 4503599627370495)::float8 / 4503599627370496 $$;

create function trump.wear_from(w int) returns float8 language sql immutable as $$ select (array[0, .07, .15, .38, .45, 1])[w + 1]::float8 $$;
-- износ как в CS: 3 / 24 / 33 / 24 / 16 %, потом число сжимается в диапазон скина
create function trump.wear_cdf(x float8) returns float8 language sql immutable as $$
  select case when x <= 0 then 0 when x <= .07 then .03 * x / .07 when x <= .15 then .03 + .24 * (x - .07) / .08
    when x <= .38 then .27 + .33 * (x - .15) / .23 when x <= .45 then .60 + .24 * (x - .38) / .07
    when x < 1 then .84 + .16 * (x - .45) / .55 else 1 end::float8 $$;
create function trump.wear_p(w int, lo float8, hi float8) returns float8 language sql immutable as $$
  select case when w is null then 1 else
    trump.wear_cdf((trump.wear_from(w + 1) - lo) / (hi - lo)) - trump.wear_cdf((trump.wear_from(w) - lo) / (hi - lo)) end $$;

create function trump.lock_wallet(p_me text) returns numeric language plpgsql as $$
declare b numeric;
begin
  if p_me is null then raise exception 'not_authenticated'; end if;
  insert into trump.wallets(discord_id) values (p_me) on conflict do nothing;
  select balance into b from trump.wallets where discord_id = p_me for update;
  return b;
end $$;

create function trump.give(p_me text, p_variant int, p_value numeric, p_source text) returns uuid language plpgsql as $$
declare v record; f numeric; r uuid;
begin
  select x.wear, s.fmin, s.fmax into v from trump.variants x join trump.skins s on s.id = x.skin_id where x.id = p_variant;
  if v.wear is not null then
    f := greatest(v.fmin, trump.wear_from(v.wear)) + trump.rnd() * (least(v.fmax, trump.wear_from(v.wear + 1)) - greatest(v.fmin, trump.wear_from(v.wear)));
  end if;
  insert into trump.inventory(discord_id, variant_id, float_value, seed, value, source)
  values (p_me, p_variant, f, floor(trump.rnd() * 1001)::int, p_value, p_source) returning id into r;
  return r;
end $$;

create function trump.item_json(p_id uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('id', i.id, 'variant', v.id, 'name', s.name, 'phase', s.phase, 'wear', v.wear, 'kind', v.kind, 'color', s.color,
    'rarity', s.rarity, 'image', s.image, 'float', i.float_value, 'seed', i.seed, 'value', i.value, 'at', i.created_at)
  from trump.inventory i join trump.variants v on v.id = i.variant_id join trump.skins s on s.id = v.skin_id where i.id = p_id $$;

-- ===== каталог =====
-- приходит из ByMykel/CSGO-API: скины и состав настоящих кейсов
create function public.ts_sync_skins(p_skins jsonb, p_crates jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update trump.skins set active = false where active;
  insert into trump.skins(id, name, phase, weapon, category, rarity, rank, color, fmin, fmax, st, sv, image)
  select x.id, x.name, x.phase, x.weapon, x.category, x.rarity, x.rank, x.color, x.fmin, x.fmax, x.st, x.sv, x.image
    from jsonb_to_recordset(p_skins) as x(id text, name text, phase text, weapon text, category text, rarity text, rank int, color text, fmin float8, fmax float8, st boolean, sv boolean, image text)
  on conflict (id) do update set name = excluded.name, phase = excluded.phase, weapon = excluded.weapon, category = excluded.category, rarity = excluded.rarity,
    rank = excluded.rank, color = excluded.color, fmin = excluded.fmin, fmax = excluded.fmax, st = excluded.st, sv = excluded.sv, image = excluded.image, active = true;

  insert into trump.variants(skin_id, wear, kind, mhn)
  select s.id, w.w, k.k,
    case when s.name like '★ %' then '★ ' || k.pre || substr(s.name, 3) else k.pre || s.name end
      || case w.w when 0 then ' (Factory New)' when 1 then ' (Minimal Wear)' when 2 then ' (Field-Tested)' when 3 then ' (Well-Worn)' when 4 then ' (Battle-Scarred)' else '' end
  from trump.skins s
  cross join lateral (
    select null::int w where s.fmin is null
    union all select g from generate_series(0, 4) g where s.fmin is not null and s.fmin < trump.wear_from(g + 1) and s.fmax > trump.wear_from(g)) w
  cross join (values ('n', ''), ('st', 'StatTrak™ '), ('sv', 'Souvenir ')) k(k, pre)
  where s.active and (k.k = 'n' or (k.k = 'st' and s.st) or (k.k = 'sv' and s.sv))
  on conflict (skin_id, wear, kind) do update set mhn = excluded.mhn where trump.variants.mhn <> excluded.mhn;

  insert into trump.cases(id, name, grp, kind, image, sort)
  select x.id, x.name, 'Кейсы CS', 'crate', x.image, x.sort from jsonb_to_recordset(p_crates) as x(id text, name text, image text, sort int)
  on conflict (id) do update set name = excluded.name, image = excluded.image, sort = excluded.sort;
  delete from trump.crate_skins where true;
  insert into trump.crate_skins select x.id, y.v from jsonb_to_recordset(p_crates) as x(id text, skins jsonb), jsonb_array_elements_text(x.skins) y(v)
    where exists(select 1 from trump.skins s where s.id = y.v) on conflict do nothing;

  insert into trump.cases(id, name, grp, kind, params, sort)
  select 'w-' || trim(both '-' from regexp_replace(lower(weapon), '[^a-z0-9]+', '-', 'g')), weapon,
    case when category = 'Knives' then 'Ножи' when category = 'Gloves' then 'Перчатки' else 'По оружию' end, 'weapon', jsonb_build_object('weapon', weapon), row_number() over (order by category, weapon)
  from (select distinct weapon, category from trump.skins where active) t on conflict (id) do nothing;
  return jsonb_build_object('skins', (select count(*) from trump.skins where active), 'variants', (select count(*) from trump.variants), 'cases', (select count(*) from trump.cases));
end $$;

-- цены: [[название, версия, цена], ...]. Нет в списке = цены нет, такой вариант не выпадает
create function public.ts_sync_prices(p_prices jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  create temp table _p on commit drop as
    select x->>0 mhn, coalesce(x->>1, '') ver, max((x->>2)::numeric) price from jsonb_array_elements(p_prices) x where (x->>2)::numeric between 0.02 and 1000000 group by 1, 2;
  if (select count(*) from _p) < 5000 then raise exception 'too_few_prices'; end if;
  create index on _p(mhn); analyze _p;
  update trump.variants v set price = q.price
    from (select v2.id, p.price from trump.variants v2 join trump.skins s on s.id = v2.skin_id
            left join _p p on p.mhn = v2.mhn and p.ver = coalesce(s.phase, '')) q
   where q.id = v.id and v.price is distinct from q.price;
  perform trump.rebuild_cases();
  insert into trump.config values ('prices_at', now()::text) on conflict (k) do update set v = excluded.v;
  select count(*) into n from trump.variants where price is not null;
  return jsonb_build_object('priced', n, 'unpriced', (select count(*) from trump.variants where price is null), 'cases', (select count(*) from trump.cases where active));
end $$;

-- шансы и цены кейсов. Цена = средняя стоимость выпадения / rtp, поэтому в среднем казино всегда в плюсе
create function trump.rebuild_cases() returns void language plpgsql as $$
begin
  perform 1 from trump.cases order by id for update;
  delete from trump.case_drops where true;
  insert into trump.case_drops(case_id, variant_id, p, cum, price)
  with src as (  -- состав кейсов по скинам; tier задаёт редкость, каждая следующая впятеро реже, ножи и перчатки ещё реже (как в CS)
    select c.id case_id, s.id skin_id, c.params->>'only' only_kind,
      case when s.category in ('Knives','Gloves') then 7 when s.rank >= 6 then 6 else s.rank end tier,
      case when s.phase is null then 1 when s.phase like 'Phase%' then .22 else .04 end pw
    from trump.cases c join trump.skins s on s.active and (
         (c.kind = 'crate' and exists(select 1 from trump.crate_skins x where x.case_id = c.id and x.skin_id = s.id))
      or (c.kind = 'weapon' and s.weapon = c.params->>'weapon')
      or (c.kind = 'filter' and (c.params->>'re' is null or s.name ~ (c.params->>'re')) and (c.params->>'category' is null or s.category = c.params->>'category')))
  ), tiers as (
    select *, case tier when 7 then .4 * power(5::float8, -5) when 6 then .4 * power(5::float8, -5) else power(5::float8, -tier) end * pw / sum(pw) over (partition by case_id, tier) w from src
  ), raw as (
    select t.case_id, v.id variant_id, v.price,
      t.w * trump.wear_p(v.wear, s.fmin, s.fmax) * case when t.only_kind is not null then 1 when v.kind = 'st' then .1 when s.st then .9 else 1 end w
    from tiers t join trump.skins s on s.id = t.skin_id join trump.variants v on v.skin_id = s.id and v.price is not null
     and v.kind = any(case when t.only_kind is not null then array[t.only_kind] else array['n','st'] end)
    union all  -- кейсы по бюджету: 45 случайных скинов из диапазона цен, чем дороже, тем реже
    select case_id, id, price, power(price::float8, -pw) from (
      select c.id case_id, v.id, v.price, (c.params->>'pow')::float8 pw,
        row_number() over (partition by c.id, width_bucket(ln(v.price), ln((c.params->>'min')::numeric), ln((c.params->>'max')::numeric) + .0001, 9) order by md5(c.id || v.id)) rn
      from trump.cases c join trump.variants v on v.price between (c.params->>'min')::numeric and (c.params->>'max')::numeric and v.kind <> 'sv'
      join trump.skins s on s.id = v.skin_id and s.active
      where c.kind = 'range') z where rn <= 5
  ), norm as (select case_id, variant_id, price, w / sum(w) over (partition by case_id) p from raw where w > 0)
  select case_id, variant_id, p, sum(p) over (partition by case_id order by price, variant_id rows unbounded preceding), price from norm;
  -- последняя граница чуть больше единицы, чтобы ошибка округления не оставила пустоту
  update trump.case_drops d set cum = 2 from (select case_id, max(cum) m from trump.case_drops group by 1) x where d.case_id = x.case_id and d.cum = x.m;
  update trump.cases c set ev = x.ev, active = x.n >= 5,
      price = ceil(x.ev / c.rtp * 100) / 100
    from (select c2.id, coalesce(sum(d.p * d.price::float8), 0)::numeric ev, count(d.variant_id) n from trump.cases c2 left join trump.case_drops d on d.case_id = c2.id group by 1) x where x.id = c.id;
  update trump.cases c set profit_chance = (select coalesce(sum(p), 0) from trump.case_drops d where d.case_id = c.id and d.price > c.price) where true;
  update trump.cases c set image = (select s.image from trump.case_drops d join trump.variants v on v.id = d.variant_id join trump.skins s on s.id = v.skin_id where d.case_id = c.id order by d.price desc limit 1)
    where c.kind <> 'crate' and c.active;
end $$;

insert into trump.cases(id, name, grp, kind, params, sort) values
  ('r-1', 'Копейка', 'По бюджету', 'range', '{"min":0.03,"max":15,"pow":1.15}', 1),
  ('r-2', 'Шестёрка', 'По бюджету', 'range', '{"min":0.2,"max":60,"pow":1.15}', 2),
  ('r-3', 'Валет', 'По бюджету', 'range', '{"min":1,"max":250,"pow":1.15}', 3),
  ('r-4', 'Дама', 'По бюджету', 'range', '{"min":4,"max":900,"pow":1.15}', 4),
  ('r-5', 'Король', 'По бюджету', 'range', '{"min":15,"max":3000,"pow":1.15}', 5),
  ('r-6', 'Козырной туз', 'По бюджету', 'range', '{"min":60,"max":15000,"pow":1.15}', 6),
  ('f-knives', 'Все ножи', 'Ножи', 'filter', '{"category":"Knives"}', 0),
  ('f-gloves', 'Все перчатки', 'Перчатки', 'filter', '{"category":"Gloves"}', 0),
  ('f-doppler', 'Допплер', 'Тематические', 'filter', '{"re":"\\| (Gamma )?Doppler"}', 1),
  ('f-fade', 'Градиент', 'Тематические', 'filter', '{"re":"\\| (.* )?Fade"}', 2),
  ('f-hardened', 'Поверхностная закалка', 'Тематические', 'filter', '{"re":"Case Hardened|Heat Treated"}', 3),
  ('f-slaughter', 'Кровавая паутина и убийство', 'Тематические', 'filter', '{"re":"Slaughter|Crimson Web"}', 4),
  ('f-dragon', 'Драконы и звери', 'Тематические', 'filter', '{"re":"Dragon|Howl|Medusa|Tiger|Wolf|Lion|Snake|Cobra|Serpent|Hydra"}', 5),
  ('f-asiimov', 'Азимов и неон', 'Тематические', 'filter', '{"re":"Asiimov|Neon|Neo-Noir|Hyper Beast|Vulcan|Cyrex"}', 6),
  ('f-souvenir', 'Сувениры с турниров', 'Тематические', 'filter', '{"only":"sv"}', 7);

-- обновление запускает только тот, у кого есть ключ из trump.config
create function public.ts_sync_auth(p_token text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_token = (select v from trump.config where k = 'sync_token'), false) $$;

revoke all on function public.ts_sync_skins(jsonb, jsonb), public.ts_sync_prices(jsonb), public.ts_sync_auth(text) from public, anon, authenticated;
