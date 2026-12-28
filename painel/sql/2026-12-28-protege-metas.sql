-- 28/12/2026 · metas_dias:AAAA-MM pode ser gravado por mais de uma rotina. Se a gravação vier no formato antigo
-- (nenhum dia com pax), mantém pax, evento e valor_evento que já estavam no banco. Gravação completa passa como veio.
-- Desfazer: drop trigger metas_mantem_extras on public.lola_config; drop function public.metas_mantem_extras();
create or replace function public.metas_mantem_extras() returns trigger language plpgsql set search_path = public, pg_temp as $fn$
declare n jsonb; o jsonb;
begin
  begin n := new.value::jsonb; o := old.value::jsonb; exception when others then return new; end;
  if jsonb_typeof(n->'dias') = 'object' and jsonb_typeof(o->'dias') = 'object'
     and not exists (select 1 from jsonb_each(n->'dias') e(k,v) where e.v ? 'pax') then
    new.value := jsonb_set(n,'{dias}',(select coalesce(jsonb_object_agg(e.k, jsonb_strip_nulls(jsonb_build_object('pax',o->'dias'->e.k->'pax','evento',o->'dias'->e.k->'evento','valor_evento',o->'dias'->e.k->'valor_evento')) || e.v),'{}') from jsonb_each(n->'dias') e(k,v)))::text;
  end if;
  return new;
end $fn$;
drop trigger if exists metas_mantem_extras on public.lola_config;
create trigger metas_mantem_extras before update on public.lola_config for each row when (new.key like 'metas\_dias:%') execute function public.metas_mantem_extras();
