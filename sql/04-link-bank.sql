-- Подключение к JokerBank: сервис с правом выплат, владелец казны, расписание обновления цен.
do $$
declare k text := public.admin_create_merchant('Trump Slots', true); def text;
begin
  insert into trump.config values ('merchant_key', k), ('merchant_id', (select id::text from public.merchants where name = 'Trump Slots')),
    ('owner', '616252479813976064'), ('sync_token', encode(extensions.gen_random_bytes(24), 'hex'));

  -- без этого карта Platinum получала бы 4% кешбека за каждый круг «пополнил и вывел», то есть бесконечные деньги
  def := pg_get_functiondef('public.accrue_cashback'::regproc);
  if position('new.type <> ''payment'' or ' in def) = 0 then raise exception 'accrue_cashback изменилась, проверьте вручную'; end if;
  execute replace(def, 'new.type <> ''payment'' or ', 'new.type <> ''payment'' or new.recipient = ''Trump Slots'' or ');
end $$;

select cron.schedule('trump-slots-prices', '20 0 * * *', $$ select net.http_post(url := 'https://hssyfdeuzjmpaivmftkn.supabase.co/functions/v1/trump-sync?mode=prices',
  headers := jsonb_build_object('x-sync-token', (select v from trump.config where k = 'sync_token')), timeout_milliseconds := 60000) $$);
select cron.schedule('trump-slots-skins', '10 0 * * 1', $$ select net.http_post(url := 'https://hssyfdeuzjmpaivmftkn.supabase.co/functions/v1/trump-sync?mode=skins',
  headers := jsonb_build_object('x-sync-token', (select v from trump.config where k = 'sync_token')), timeout_milliseconds := 60000) $$);
