-- Reuniões & Tarefas · Planejamento (27/12/2026)
-- Rodar UMA vez no SQL Editor do projeto "Reunião de Liderança". Cria 7 tabelas e acrescenta 3 colunas vazias em lola_assuntos. Nada é apagado.
-- Desfazer: drop table lola_reunioes, lola_assunto_historico, lola_assunto_etapas, lola_apoio_registros, lola_apoiadores, lola_pautas, lola_datas;
begin;

create table if not exists public.lola_datas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) between 1 and 200),
  tipo text not null default 'comemorativa' check (tipo in ('comemorativa','prazo','reuniao')),
  data date not null,
  data_fim date check (data_fim is null or data_fim >= data),
  hora text check (char_length(hora) <= 5),
  unidade text,
  responsaveis jsonb not null default '[]',
  assunto_id bigint,                          -- quando os preparos viraram etapas de um assunto
  preparos jsonb not null default '[]',      -- [{t, dias, resp, feito}] · dias = quantos dias antes
  obs text check (char_length(obs) <= 4000),
  criado_por text,
  arquivado boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lola_pautas (
  id uuid primary key default gen_random_uuid(),
  reuniao text not null check (char_length(reuniao) <= 60),
  texto text not null check (char_length(texto) between 1 and 400),
  autor text,
  status text not null default 'aberta' check (status in ('aberta','tratada','arquivada')),
  assunto_id bigint,                          -- a ata (lola_assuntos) em que foi tratada
  tratada_em timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.lola_apoiadores (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  ativo boolean not null default true,
  inicio_periodo date not null,
  meses_periodo int not null default 6 check (meses_periodo between 1 and 24),
  prazo_relatorio_dias int not null default 15,
  metas jsonb not null default '[]',          -- [{tipo, min, texto}] por mês
  obs text,
  created_at timestamptz not null default now()
);

create table if not exists public.lola_apoio_registros (
  id uuid primary key default gen_random_uuid(),
  apoiador_id uuid not null references public.lola_apoiadores(id),
  mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  tipo text not null check (tipo in ('post','acao','vendas','midia','feedback','relatorio')),
  titulo text not null check (char_length(titulo) between 1 and 200),
  data date not null,
  qtd numeric,
  link text, foto_url text,
  obs text check (char_length(obs) <= 4000),
  autor text,
  arquivado boolean not null default false,
  created_at timestamptz not null default now()
);
-- Assunto = registro de lola_assuntos (o mesmo que a Central já lê e grava). Aqui entram o responsável principal e a origem.
alter table public.lola_assuntos add column if not exists dono text;
alter table public.lola_assuntos add column if not exists origem text;
alter table public.lola_assuntos add column if not exists origem_url text;

create table if not exists public.lola_assunto_etapas (
  id uuid primary key default gen_random_uuid(),
  assunto_id bigint not null references public.lola_assuntos(id) on delete cascade,
  ordem int not null default 0,
  setor text not null,
  titulo text not null check (char_length(titulo) between 1 and 300),
  resp text,
  prazo date,
  aguarda uuid references public.lola_assunto_etapas(id) on delete set null, -- só começa quando esta terminar
  feita boolean not null default false,
  feita_em timestamptz, feita_por text,
  adiada int not null default 0,
  reuniao text,                               -- reunião em que foi combinada
  arquivada boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.lola_assunto_historico (
  id uuid primary key default gen_random_uuid(),
  assunto_id bigint not null references public.lola_assuntos(id) on delete cascade,
  tipo text not null default 'comentou',
  texto text check (char_length(texto) <= 4000),
  foto_url text, autor text,
  created_at timestamptz not null default now()
);
create table if not exists public.lola_reunioes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null, data date not null default current_date,
  status text not null default 'aberta' check (status in ('aberta','encerrada','descartada')),
  conteudo jsonb not null default '{}',       -- presentes, conferidos, decisões, combinados
  ata_id bigint, criado_por text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists lola_reunioes_uma_aberta on public.lola_reunioes(tipo) where status = 'aberta';
create index if not exists lola_etapas_assunto on public.lola_assunto_etapas(assunto_id);
create index if not exists lola_hist_assunto on public.lola_assunto_historico(assunto_id);
create index if not exists lola_datas_data on public.lola_datas(data);
create index if not exists lola_apoio_mes on public.lola_apoio_registros(apoiador_id, mes);

-- Acesso: igual ao resto do portal, que usa a chave pública. RLS ligada, SEM permissão de apagar
-- (excluir na tela só arquiva). Não é sigilo: quem tem a chave lê. Por isso nada de valores do contrato aqui.
do $$ declare t text; begin
  foreach t in array array['lola_datas','lola_pautas','lola_apoiadores','lola_apoio_registros','lola_assunto_etapas','lola_assunto_historico','lola_reunioes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists "portal le" on public.%I', t);
    execute format('create policy "portal le" on public.%I for select to anon, authenticated using (true)', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    if t <> 'lola_apoiadores' then
      execute format('drop policy if exists "portal cria" on public.%I', t);
      execute format('create policy "portal cria" on public.%I for insert to anon, authenticated with check (true)', t);
      execute format('drop policy if exists "portal altera" on public.%I', t);
      execute format('create policy "portal altera" on public.%I for update to anon, authenticated using (true) with check (true)', t);
      execute format('grant insert, update on public.%I to anon, authenticated', t);
    end if;
  end loop;
end $$;

insert into public.lola_apoiadores (nome, inicio_periodo, meses_periodo, prazo_relatorio_dias, metas, obs) values (
  'Heineken', '2025-06-01', 6, 15,
  '[{"tipo":"post","min":1,"texto":"1 post nas redes do Lola"},{"tipo":"acao","min":1,"texto":"1 ação com uma marca do portfólio"},{"tipo":"vendas","min":1,"texto":"quantidade vendida por produto"}]',
  E'Por mês: pelo menos 1 post nas páginas do Lola e 1 ação com uma marca do portfólio.\nPor semestre: relatório de ações comerciais em até 15 dias após o fim do período e espaço para 1 reunião.\nEm eventos: 2 ingressos ou cortesias.\nNo cardápio, sempre: Heineken, Heineken Zero, Praya Lager, Amstel Ultra, Chope Heineken, Blue Moon, Lagunitas e Baden Cristal.'
) on conflict (nome) do nothing;
commit;
