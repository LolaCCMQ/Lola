-- Nova Escala (portal Lola) — rodar UMA vez no Supabase: SQL Editor do projeto "Reunião de Liderança".
-- Cria só a tabela nova e a função de gravação. Não altera nenhuma tabela existente.

create table if not exists public.lola_escala_nova (
  colecao       text not null,          -- equipe | turnos | excecoes | status | config
  id            text not null,
  dados         jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  atualizado_por text,
  primary key (colecao, id)
);

alter table public.lola_escala_nova enable row level security;

-- O portal usa a chave anônima + login próprio (mesmo padrão das outras tabelas lola_*).
drop policy if exists escala_nova_ler on public.lola_escala_nova;
drop policy if exists escala_nova_inserir on public.lola_escala_nova;
drop policy if exists escala_nova_alterar on public.lola_escala_nova;
drop policy if exists escala_nova_apagar on public.lola_escala_nova;
create policy escala_nova_ler    on public.lola_escala_nova for select to anon, authenticated using (true);
create policy escala_nova_inserir on public.lola_escala_nova for insert to anon, authenticated with check (true);
create policy escala_nova_alterar on public.lola_escala_nova for update to anon, authenticated using (true) with check (true);
create policy escala_nova_apagar  on public.lola_escala_nova for delete to anon, authenticated using (true);

-- Grava só as células alteradas de um turno (várias líderes editando a mesma semana não se sobrescrevem).
create or replace function public.escala_nova_merge(p_col text, p_id text, p_patch jsonb, p_por text default null)
returns void language plpgsql as $$
begin
  insert into public.lola_escala_nova as t (colecao, id, dados, atualizado_por)
  values (p_col, p_id, p_patch, p_por)
  on conflict (colecao, id) do update set
    dados = t.dados
            || (p_patch - 'd')
            || case when p_patch ? 'd'
                    then jsonb_build_object('d', coalesce(t.dados->'d','{}'::jsonb) || (p_patch->'d'))
                    else '{}'::jsonb end,
    atualizado_em = now(),
    atualizado_por = p_por;
end $$;

grant execute on function public.escala_nova_merge(text, text, jsonb, text) to anon, authenticated;
