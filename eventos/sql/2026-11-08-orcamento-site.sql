-- Orçamento de eventos pelo site (08/11/2026)
-- Rodar UMA vez no SQL Editor do Supabase. Só cria/acrescenta: nada é apagado.
-- Inclui as colunas da Vitrine (2026-11-08-vitrine-itens.sql) — se já rodou aquele, não tem problema rodar de novo.

-- 1) Itens do catálogo de eventos: foto, ficha ligada, marcações e "aparece no site"
alter table public.lola_eventos_itens add column if not exists foto_url text;
alter table public.lola_eventos_itens add column if not exists ficha_id uuid;
alter table public.lola_eventos_itens add column if not exists tags text[];
alter table public.lola_eventos_itens add column if not exists publico boolean not null default false;

-- 2) Pedidos de orçamento que chegam pelo site (lolabar.com.br/orcamento-evento.html)
create table if not exists public.lola_eventos_pedidos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nome text not null check (char_length(nome) between 1 and 200),
  telefone text check (char_length(telefone) <= 60),
  email text check (char_length(email) <= 200),
  ocasiao text check (char_length(ocasiao) <= 120),
  data date,
  horario text check (char_length(horario) <= 40),
  pax int check (pax between 1 and 5000),
  local text check (char_length(local) <= 60),
  formato text check (char_length(formato) <= 60),        -- nome do pacote (tipo de evento)
  pacote_id uuid,
  duracao text check (char_length(duracao) <= 40),
  horas numeric,
  preco_pp numeric,                                      -- preço por pessoa do pacote na hora do pedido
  detalhes jsonb not null default '{}'::jsonb,            -- ocasião, espaço exclusivo, nota fiscal, som, decoração…
  itens jsonb not null default '[]'::jsonb check (jsonb_typeof(itens) = 'array' and jsonb_array_length(itens) <= 200),
  subtotal numeric,
  servico numeric,
  estimativa numeric,
  obs text check (char_length(obs) <= 2000),
  origem text not null default 'site',
  status text not null default 'novo',            -- novo | convertido | arquivado
  evento_id uuid,                                  -- evento criado a partir do pedido
  atendido_por text,
  atendido_em timestamptz
);
alter table public.lola_eventos_pedidos enable row level security;

-- O site só consegue CRIAR pedido novo (não altera status nem liga a evento).
drop policy if exists "site cria pedido" on public.lola_eventos_pedidos;
create policy "site cria pedido" on public.lola_eventos_pedidos
  for insert to anon, authenticated
  with check (status = 'novo' and evento_id is null and atendido_por is null);

-- O portal (que usa a mesma chave pública, sem login) lê e atualiza.
-- ATENÇÃO: igual às outras tabelas do portal, quem tiver a chave pública consegue ler estes pedidos
-- (nome/telefone/e-mail de clientes). Isso entra na revisão de segurança (RLS) que já está pendente.
drop policy if exists "portal le pedidos" on public.lola_eventos_pedidos;
create policy "portal le pedidos" on public.lola_eventos_pedidos for select to anon, authenticated using (true);
drop policy if exists "portal atualiza pedidos" on public.lola_eventos_pedidos;
create policy "portal atualiza pedidos" on public.lola_eventos_pedidos for update to anon, authenticated using (true) with check (true);

grant select, insert, update on public.lola_eventos_pedidos to anon, authenticated;

-- 3) Pacotes (tipos de evento) que aparecem no funil do site — editados no app de Eventos (📦 Pacotes do site)
create table if not exists public.lola_eventos_pacotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  nome text not null,
  descricao text,
  inclui text,                                  -- o que já está incluso (texto livre, aparece pro cliente)
  foto_url text,
  ordem int not null default 0,
  ativo boolean not null default true,
  locais text[] not null default array['ccmq','mac','outro'],
  duracoes jsonb not null default '[]'::jsonb,  -- [{"horas":2,"preco_pp":45}]
  grupos jsonb not null default '[]'::jsonb,    -- [{"titulo":"Salgados","secoes":["Comidinhas"],"itens":[],"escolher":3,"qtd_pp_h":1.5}]
  min_pax int not null default 10,
  servico_pct numeric not null default 10,
  estilo_servico text,                          -- vai pro campo "Estilo de serviço" do evento (volante, ilhas, brunch, coquetel, buffet_quente…)
  hora_extra_pp numeric,                        -- preço por pessoa de cada hora além do maior tempo base
  servicos jsonb not null default '[]'::jsonb   -- tipos de serviço do pacote: [{"id":"express","nome":"Express","descricao":"…","estilo":"empratado"}]
);
alter table public.lola_eventos_pacotes add column if not exists hora_extra_pp numeric;
alter table public.lola_eventos_pacotes add column if not exists servicos jsonb not null default '[]'::jsonb;
alter table public.lola_eventos_pacotes enable row level security;
drop policy if exists "todos leem pacotes" on public.lola_eventos_pacotes;
create policy "todos leem pacotes" on public.lola_eventos_pacotes for select to anon, authenticated using (true);
drop policy if exists "portal edita pacotes" on public.lola_eventos_pacotes;
create policy "portal edita pacotes" on public.lola_eventos_pacotes for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.lola_eventos_pacotes to anon, authenticated;

-- Pacotes iniciais (preços em branco: preencher no app). Só insere se a tabela estiver vazia.
insert into public.lola_eventos_pacotes (nome, descricao, inclui, ordem, locais, duracoes, grupos, servicos, min_pax, estilo_servico)
select * from (values
  ('Coffee Break', 'Manhã ou tarde, perfeito para reuniões, workshops e encontros de trabalho.', 'Louça, montagem e reposição durante o serviço.', 1,
    array['ccmq','mac','outro'], '[{"horas": 1, "preco_pp": null}, {"horas": 2, "preco_pp": null}, {"horas": 4, "preco_pp": null}]'::jsonb,
    '[{"titulo": "Já incluso", "secoes": [], "itens": ["bdf79248-1501-4d59-9b11-a38aa3dbb977", "e75bed84-6810-4858-aca1-822eee87847a", "b468f798-64f2-4a28-9ca8-fbe0edbae9cb"], "escolher": 0, "max": 0, "qtd_pp_h": 0.75, "servicos": [], "revisar": [], "notas": {}, "fixo": true}, {"titulo": "Pães e crocantes", "secoes": [], "itens": ["ec7b5b42-a8cf-49cd-a128-0a0f7dcd0f2d", "0a6ad25e-e098-4a5c-bfcc-2eb12079c13a", "a27af8ac-d624-431b-958c-0890794f7ecb", "06c77d0d-dc0b-4910-ab28-795d05628514", "14cf1cff-249e-4701-a0f3-741871ffee0c"], "escolher": 0, "max": 5, "qtd_pp_h": 1.5, "servicos": [], "revisar": ["0a6ad25e-e098-4a5c-bfcc-2eb12079c13a"], "notas": {}, "conjunto": "salgados", "conjunto_min": 6}, {"titulo": "Pra acompanhar", "secoes": [], "itens": ["070f1e17-02be-421b-9702-d50d21dc5a9d", "103a4a41-15ca-495d-bfb2-fd72df66e7f8"], "escolher": 0, "max": 2, "qtd_pp_h": 0.3, "servicos": [], "revisar": [], "notas": {}}, {"titulo": "Pastinhas", "secoes": [], "itens": ["3fbe92de-5be8-4b1d-8bbd-b16c7301682a", "ef7d61bc-e059-4945-be5b-0925b7692413", "590f2923-df1e-45a8-87c5-d4521099949f", "44a4123c-591e-481a-aec3-5ee4477f7ee6", "7f302bcd-674c-44ea-93d9-3c015c1e820a", "bc96493d-7018-4710-b012-1f2f9e6b0e9e", "12daa6ee-d314-411d-bab5-399eca220941"], "escolher": 0, "max": 4, "qtd_pp_h": 0.4, "servicos": [], "revisar": [], "notas": {}}, {"titulo": "Mini sanduíches e toasts", "secoes": [], "itens": ["cb3d79b1-c290-4bbc-aa74-716b1b904485", "0c7c1ef4-3ea9-47d2-b6de-d00a497a553e", "afc1edba-cf20-4123-9221-077f0a12fa08", "2bc44c6d-6880-4c82-a01c-4a56bdb9242e", "6cb8dc28-38a0-42ea-9826-763c330a1353", "a7984af7-5995-422d-b2eb-be979ff700f9", "3be1705e-41cb-4f52-995c-2fbee75dc7ab", "6bf50a55-157a-46ba-b731-6043cd778c38", "321337e8-f5e8-43f2-bc80-274aa4325fcb"], "escolher": 0, "max": 9, "qtd_pp_h": 1, "servicos": [], "revisar": ["cb3d79b1-c290-4bbc-aa74-716b1b904485", "afc1edba-cf20-4123-9221-077f0a12fa08", "2bc44c6d-6880-4c82-a01c-4a56bdb9242e"], "notas": {"2bc44c6d-6880-4c82-a01c-4a56bdb9242e": "é o mini de ciabatta com pastinha de tomate e rúcula?"}, "conjunto": "salgados", "conjunto_min": 6}, {"titulo": "Bolos e waffles", "secoes": [], "itens": ["d52ff341-943b-48ac-b326-ee837c0533cd", "0d6bba8b-28cc-409a-8c68-63e28c89b92f", "bf07ae35-a8fe-47c0-8843-cdfcf297a7fd"], "escolher": 0, "max": 3, "qtd_pp_h": 0.5, "servicos": [], "revisar": [], "notas": {}}, {"titulo": "Frutas e iogurte", "secoes": [], "itens": ["423c0061-49eb-4ea0-840c-de13d73710b9", "8cad03c0-2287-428a-9d12-80270cabf4a8"], "escolher": 0, "max": 2, "qtd_pp_h": 0.5, "servicos": [], "revisar": ["423c0061-49eb-4ea0-840c-de13d73710b9"], "notas": {}}, {"titulo": "Bebida gelada", "secoes": [], "itens": ["397c082f-68d2-49b5-912e-b826caa6acc6", "3df4d666-e1d0-4d88-a592-26b799a6ba04", "90240db5-7fd3-4b95-a6e3-3de93d53c815"], "escolher": 2, "max": 3, "qtd_pp_h": 0.5, "servicos": [], "revisar": ["397c082f-68d2-49b5-912e-b826caa6acc6", "3df4d666-e1d0-4d88-a592-26b799a6ba04"], "notas": {"3df4d666-e1d0-4d88-a592-26b799a6ba04": "é o chá mate gelado? (existe também \"Chá Mate\" R$ 10)"}}]'::jsonb,
    '[{"id": "buffet", "nome": "Buffet", "descricao": "Tudo montado numa mesa bonita, cada um se serve no intervalo.", "estilo": "buffet"}, {"id": "compartilhado", "nome": "Compartilhado", "descricao": "Servido à mesa, os convidados compartilham e se servem.", "estilo": "compartilhar"}, {"id": "volante", "nome": "Volante", "descricao": "Tudo passado nas bandejas pelos atendentes.", "estilo": "volante"}]'::jsonb, 10, 'ilhas'),
  ('Brunch', 'Manhã ou começo de tarde sem pressa, com coisas boas pra beliscar.', 'Louça e serviço.', 2,
    array['ccmq','mac','outro'], '[{"horas": 2, "preco_pp": null}, {"horas": 3, "preco_pp": null}]'::jsonb,
    '[{"titulo": "Já incluso", "secoes": [], "itens": ["bdf79248-1501-4d59-9b11-a38aa3dbb977", "e75bed84-6810-4858-aca1-822eee87847a", "b468f798-64f2-4a28-9ca8-fbe0edbae9cb", "397c082f-68d2-49b5-912e-b826caa6acc6"], "escolher": 0, "max": 0, "qtd_pp_h": 0.75, "servicos": [], "revisar": ["397c082f-68d2-49b5-912e-b826caa6acc6"], "notas": {}, "fixo": true}, {"titulo": "Pães e crocantes", "secoes": [], "itens": ["ec7b5b42-a8cf-49cd-a128-0a0f7dcd0f2d", "0a6ad25e-e098-4a5c-bfcc-2eb12079c13a", "a27af8ac-d624-431b-958c-0890794f7ecb", "06c77d0d-dc0b-4910-ab28-795d05628514", "14cf1cff-249e-4701-a0f3-741871ffee0c"], "escolher": 0, "max": 5, "qtd_pp_h": 1.5, "servicos": [], "revisar": ["0a6ad25e-e098-4a5c-bfcc-2eb12079c13a"], "notas": {}, "conjunto": "salgados", "conjunto_min": 6}, {"titulo": "Pra acompanhar", "secoes": [], "itens": ["070f1e17-02be-421b-9702-d50d21dc5a9d", "103a4a41-15ca-495d-bfb2-fd72df66e7f8"], "escolher": 0, "max": 2, "qtd_pp_h": 0.3, "servicos": [], "revisar": [], "notas": {}}, {"titulo": "Pastinhas", "secoes": [], "itens": ["3fbe92de-5be8-4b1d-8bbd-b16c7301682a", "ef7d61bc-e059-4945-be5b-0925b7692413", "590f2923-df1e-45a8-87c5-d4521099949f", "44a4123c-591e-481a-aec3-5ee4477f7ee6", "7f302bcd-674c-44ea-93d9-3c015c1e820a", "bc96493d-7018-4710-b012-1f2f9e6b0e9e", "12daa6ee-d314-411d-bab5-399eca220941"], "escolher": 0, "max": 4, "qtd_pp_h": 0.4, "servicos": [], "revisar": [], "notas": {}}, {"titulo": "Sanduíches, toasts e tostados", "secoes": [], "itens": ["cb3d79b1-c290-4bbc-aa74-716b1b904485", "0c7c1ef4-3ea9-47d2-b6de-d00a497a553e", "afc1edba-cf20-4123-9221-077f0a12fa08", "2bc44c6d-6880-4c82-a01c-4a56bdb9242e", "6cb8dc28-38a0-42ea-9826-763c330a1353", "a7984af7-5995-422d-b2eb-be979ff700f9", "3be1705e-41cb-4f52-995c-2fbee75dc7ab", "6bf50a55-157a-46ba-b731-6043cd778c38", "321337e8-f5e8-43f2-bc80-274aa4325fcb", "8b653f6b-5407-4670-a993-319be8aa867e", "66911b83-108c-407f-83a0-2f6674b37b3b", "5bed159f-7efb-4602-a93f-4be703862ee2", "5a2bde9d-7af8-4215-88e0-3be5512deec3"], "escolher": 0, "max": 6, "qtd_pp_h": 1, "servicos": [], "revisar": ["cb3d79b1-c290-4bbc-aa74-716b1b904485", "afc1edba-cf20-4123-9221-077f0a12fa08", "2bc44c6d-6880-4c82-a01c-4a56bdb9242e"], "notas": {"2bc44c6d-6880-4c82-a01c-4a56bdb9242e": "é o mini de ciabatta com pastinha de tomate e rúcula?", "5a2bde9d-7af8-4215-88e0-3be5512deec3": "CMV da ficha 51%"}, "conjunto": "salgados", "conjunto_min": 6}, {"titulo": "Pra compartilhar", "secoes": [], "itens": ["22e43995-1319-4946-a733-376cad173dea", "04f5bb6c-3149-47bc-b7d4-d6312eef1e7c", "2644073f-2740-496e-87cd-42bf5cebd2ae", "7ebf3064-55cc-4bcb-b544-3a4418e2f221"], "escolher": 0, "max": 2, "qtd_pp_h": 0.2, "servicos": [], "revisar": [], "notas": {"22e43995-1319-4946-a733-376cad173dea": "CMV da ficha 40%"}}, {"titulo": "Mini porções", "secoes": [], "itens": ["30469a41-5c78-41fa-b036-f8964be9c8f8", "00c41f13-53ef-4c03-9e9d-93ee38e66fad", "17230c35-0952-4efc-ab11-a4e9a0006f37", "fb1e14be-ffe0-40d3-b5f2-5582f2618f28"], "escolher": 0, "max": 2, "qtd_pp_h": 0.4, "servicos": [], "revisar": ["fb1e14be-ffe0-40d3-b5f2-5582f2618f28"], "notas": {}}, {"titulo": "Doces", "secoes": [], "itens": ["bf07ae35-a8fe-47c0-8843-cdfcf297a7fd", "609dcd0c-d295-4964-97a7-1e0d25fbb8f2", "38eec1fe-3206-4a1f-a8e0-0ee672503b33", "d52ff341-943b-48ac-b326-ee837c0533cd", "0d6bba8b-28cc-409a-8c68-63e28c89b92f", "e57df013-b0b0-459f-aaf6-d6f797904bab", "f92d7813-d46b-42a0-8623-6f5763faa0dd"], "escolher": 2, "max": 3, "qtd_pp_h": 0.75, "servicos": [], "revisar": [], "notas": {}}, {"titulo": "Frutas e iogurte", "secoes": [], "itens": ["423c0061-49eb-4ea0-840c-de13d73710b9", "8cad03c0-2287-428a-9d12-80270cabf4a8"], "escolher": 0, "max": 2, "qtd_pp_h": 0.5, "servicos": [], "revisar": ["423c0061-49eb-4ea0-840c-de13d73710b9"], "notas": {}}]'::jsonb,
    '[{"id": "empratado", "nome": "Empratado", "descricao": "Cada convidado recebe o seu prato montado, servido à mesa.", "estilo": "empratado"}, {"id": "buffet", "nome": "Buffet", "descricao": "Mesa farta pra cada um montar o seu prato.", "estilo": "buffet"}, {"id": "compartilhar", "nome": "Servido à mesa pra compartilhar", "descricao": "Tábuas e travessas na mesa, todo mundo junto.", "estilo": "compartilhar"}]'::jsonb, 15, 'brunch'),
  ('Almoço', 'Express para eventos mais corridos ou completo, com entrada, prato principal, sobremesa e cafezinho.', 'Louça e serviço.', 3,
    array['ccmq','mac','outro'], '[{"horas": 1.5, "preco_pp": null}, {"horas": 3, "preco_pp": null}]'::jsonb,
    '[{"titulo": "Já incluso", "secoes": [], "itens": ["b468f798-64f2-4a28-9ca8-fbe0edbae9cb", "bdf79248-1501-4d59-9b11-a38aa3dbb977"], "escolher": 0, "max": 0, "qtd_pp_h": 0.5, "servicos": [], "revisar": [], "notas": {}, "fixo": true}, {"titulo": "Entrada", "secoes": [], "itens": ["c8df9cbe-65cf-4342-9223-52b39e353135", "906bc0b4-f721-4ae3-bef0-25470dd20dd8", "266428c2-b7e4-482d-95d8-290bcc51e439", "4d2f553d-86d1-47fb-b9ee-11a0467cd389", "a67e8f1e-34ec-4974-b2c4-eaa577fe3102", "54473952-61a5-4801-8792-e54dd953909e", "fb1e14be-ffe0-40d3-b5f2-5582f2618f28"], "escolher": 1, "max": 2, "qtd_pp_h": 0.4, "servicos": ["completo", "buffet", "volante"], "revisar": ["fb1e14be-ffe0-40d3-b5f2-5582f2618f28"], "notas": {"a67e8f1e-34ec-4974-b2c4-eaa577fe3102": "ficha (Arraiá) sem preço de venda"}}, {"titulo": "Prato principal", "secoes": [], "itens": ["0e5605bd-4033-40f8-bd87-af01f136a051", "5cd368f0-af7a-437b-b974-f3fcf96f1d51", "42584338-c017-45ca-9f41-d941553a02f4", "065cc7e9-744f-4f23-a3bc-70373dfa0896", "629c9215-04b7-4621-bad3-cfc145b09766", "97c8b633-c200-4029-ba76-e70e1aa20d64", "2373986b-a1cb-4780-b601-db45bb709021", "825b98f1-3efd-426c-a3a9-0420667a53be", "328ace60-240a-4bb2-accf-38db796ec018", "acd5fbd0-08c9-4a6a-81d1-db88336ea887", "3c5f5e85-5dea-4f64-bdc3-637c878d06ca", "60a3e95f-6d8f-48cc-8205-50ce7c5aa6f5", "e739a9e2-0589-4626-9ef9-a0a7047a51f0", "3c5befdc-e212-4c3f-bc8a-29422901b9ee", "00c41f13-53ef-4c03-9e9d-93ee38e66fad", "30469a41-5c78-41fa-b036-f8964be9c8f8", "17230c35-0952-4efc-ab11-a4e9a0006f37", "dbaf871a-4a3b-4738-975f-cbdcd7755fb7"], "escolher": 1, "max": 2, "qtd_pp_h": 0.5, "servicos": [], "revisar": ["dbaf871a-4a3b-4738-975f-cbdcd7755fb7"], "notas": {"acd5fbd0-08c9-4a6a-81d1-db88336ea887": "ficha sem preço de venda", "e739a9e2-0589-4626-9ef9-a0a7047a51f0": "ficha sem preço de venda", "dbaf871a-4a3b-4738-975f-cbdcd7755fb7": "mini porção mais cara (R$ 39) que as outras"}}, {"titulo": "Sobremesa", "secoes": [], "itens": ["73414900-25fd-4792-bad5-82a4ccb21928", "1d12feb8-46be-47c2-a26a-292cf6e0d362", "e57df013-b0b0-459f-aaf6-d6f797904bab", "a1783b39-b2c6-4953-8a77-abbbcd386829", "6de20073-e7f8-45fc-b1bb-32591e2e7c77", "60af9ad0-71c3-48c9-bdfc-9c401ca40b2b", "1dbc9d07-f068-4341-98b7-20d3c5821417"], "escolher": 1, "max": 2, "qtd_pp_h": 0.4, "servicos": ["completo", "buffet", "volante"], "revisar": ["60af9ad0-71c3-48c9-bdfc-9c401ca40b2b"], "notas": {"1d12feb8-46be-47c2-a26a-292cf6e0d362": "CMV da ficha 36%", "a1783b39-b2c6-4953-8a77-abbbcd386829": "CMV da ficha 42%", "6de20073-e7f8-45fc-b1bb-32591e2e7c77": "CMV da ficha 44%"}}]'::jsonb,
    '[{"id": "express", "nome": "Express", "descricao": "Prato principal servido à mesa, rapidinho, pra eventos mais corridos.", "estilo": "empratado"}, {"id": "completo", "nome": "Completo", "descricao": "Entrada, prato principal, sobremesa e cafezinho, servidos à mesa.", "estilo": "empratado"}, {"id": "buffet", "nome": "Buffet", "descricao": "Entrada, pratos e sobremesa pra cada um se servir.", "estilo": "buffet"}, {"id": "volante", "nome": "Volante", "descricao": "Tudo em porções pequenas, passando entre os convidados.", "estilo": "volante"}]'::jsonb, 10, 'empratado'),
  ('Feijoada', 'A feijoada do Lola, com tudo o que acompanha, pra reunir a turma.', 'Louça e serviço.', 4,
    array['ccmq','mac','outro'], '[{"horas": 3, "preco_pp": null}, {"horas": 4, "preco_pp": null}]'::jsonb,
    '[{"titulo": "Já incluso", "secoes": [], "itens": ["59262383-5c17-460b-8220-07ff79d0aac8", "b468f798-64f2-4a28-9ca8-fbe0edbae9cb"], "escolher": 0, "max": 0, "qtd_pp_h": 0.4, "servicos": [], "revisar": [], "notas": {"59262383-5c17-460b-8220-07ff79d0aac8": "não tem ficha técnica"}, "fixo": true}, {"titulo": "Pra começar", "secoes": [], "itens": ["4d2f553d-86d1-47fb-b9ee-11a0467cd389", "ec7b5b42-a8cf-49cd-a128-0a0f7dcd0f2d", "780c0c90-626b-46d0-8c74-bfe7d24762cb", "f5987f42-5445-4ea7-9d52-aea381abfd0d", "2595df97-9e42-4525-bbad-190a90a573a4", "04dc51d2-cfe4-4018-8226-85f35258e7aa", "2bcf774e-ef25-47ec-ac4f-82fd14f6c271"], "escolher": 2, "max": 3, "qtd_pp_h": 0.7, "servicos": [], "revisar": ["780c0c90-626b-46d0-8c74-bfe7d24762cb", "2bcf774e-ef25-47ec-ac4f-82fd14f6c271"], "notas": {"780c0c90-626b-46d0-8c74-bfe7d24762cb": "R$ 26 a unidade — a ficha é R$ 52 a porção; quantas un por porção?", "04dc51d2-cfe4-4018-8226-85f35258e7aa": "ficha (Arraiá) sem preço de venda"}}, {"titulo": "Sobremesa", "secoes": [], "itens": ["73414900-25fd-4792-bad5-82a4ccb21928", "1d12feb8-46be-47c2-a26a-292cf6e0d362", "e57df013-b0b0-459f-aaf6-d6f797904bab", "60af9ad0-71c3-48c9-bdfc-9c401ca40b2b"], "escolher": 1, "max": 2, "qtd_pp_h": 0.35, "servicos": [], "revisar": ["60af9ad0-71c3-48c9-bdfc-9c401ca40b2b"], "notas": {"1d12feb8-46be-47c2-a26a-292cf6e0d362": "CMV da ficha 36%"}}, {"titulo": "Bebidas", "secoes": [], "itens": ["7a866081-3c6b-41ca-a801-5f031a7af259", "1b8b4f6a-0a44-4ea8-af38-8628ff35cb2e", "a2ba65f2-07e1-4b2c-b40c-1bc8b28a4a7b", "87f49d38-c5f5-4788-b125-9905f48a4bf6", "b01e8c71-c9d3-4a6f-9bad-a4f4d77af8b2", "56d0f01f-8239-42d6-8a63-13e006513416", "7efe9b96-820f-485b-8c08-111073703e20", "f4797167-a718-4f39-bd92-5f30a95ff746", "028b3b55-23a4-406a-aaa4-47bffd27a557", "d52376fe-9e82-4e50-a9c6-67ff514d1b83", "04f62b7f-1ac4-42f1-8bfd-d5b0c6553dd8", "a3580081-854f-40c8-afa6-64fcf78c964d", "efea7613-5dd4-476e-b278-3c78de507239", "69164eee-b40a-4bb4-8c95-bfbcd49f63c3", "6878b647-ca9c-46ca-a0ed-71c9b8f27e5f", "8eb45725-9e10-431b-b7b5-bc05631a4c3c", "da9b0d34-c6f5-4977-9ab9-885cc02f7d8e", "10130e6d-40e9-4fff-9228-6bb44756b3d1", "a130745f-c075-4d94-9253-43e3cc082c56", "9ef22427-20f4-40cc-b6a3-f05c5ed1b59a", "f0d57699-6244-4872-a56a-a04ee7e03ff6", "397c082f-68d2-49b5-912e-b826caa6acc6", "90240db5-7fd3-4b95-a6e3-3de93d53c815"], "escolher": 2, "max": 4, "qtd_pp_h": 0.7, "servicos": [], "revisar": ["397c082f-68d2-49b5-912e-b826caa6acc6"], "notas": {"9ef22427-20f4-40cc-b6a3-f05c5ed1b59a": "está com R$ 0 no catálogo"}}]'::jsonb,
    '[{"id": "empratado", "nome": "Empratado", "descricao": "Feijoada completa montada no prato, servida à mesa.", "estilo": "empratado"}, {"id": "buffet", "nome": "Buffet", "descricao": "Feijoada e acompanhamentos montados pra cada um se servir.", "estilo": "buffet_quente"}, {"id": "compartilhar", "nome": "Servido à mesa pra compartilhar", "descricao": "Panelinhas e travessas direto na mesa.", "estilo": "compartilhar"}]'::jsonb, 20, 'buffet_quente'),
  ('Coquetel + Jantar', 'Comidinhas passando, mini porções quentes e doces no fim: festa de pé sem ninguém ir pra casa com fome.', 'Equipe de serviço, louça e montagem.', 5,
    array['ccmq','mac','outro'], '[{"horas": 3, "preco_pp": null}, {"horas": 4, "preco_pp": null}]'::jsonb,
    '[{"titulo": "Já incluso", "secoes": [], "itens": ["b468f798-64f2-4a28-9ca8-fbe0edbae9cb"], "escolher": 0, "max": 0, "qtd_pp_h": 0.5, "servicos": [], "revisar": [], "notas": {}, "fixo": true}, {"titulo": "Comidinhas", "secoes": [], "itens": ["61972cce-267d-43e0-9e76-95a145cd2b70", "5982f023-a10c-4cc6-87bf-e8094a164a70", "990aaa30-776f-4dc4-a6b0-f1082af02a71", "780c0c90-626b-46d0-8c74-bfe7d24762cb", "9d67e2c3-49eb-4034-be24-65104684837b", "d6aa6bbd-a904-4608-9b13-753b42e24207", "ec7b5b42-a8cf-49cd-a128-0a0f7dcd0f2d", "cf443135-b793-4048-a257-44a5fa24228a", "2595df97-9e42-4525-bbad-190a90a573a4", "266428c2-b7e4-482d-95d8-290bcc51e439", "04dc51d2-cfe4-4018-8226-85f35258e7aa", "7ebf3064-55cc-4bcb-b544-3a4418e2f221", "04f5bb6c-3149-47bc-b7d4-d6312eef1e7c"], "escolher": 5, "max": 7, "qtd_pp_h": 4, "servicos": [], "revisar": ["780c0c90-626b-46d0-8c74-bfe7d24762cb", "9d67e2c3-49eb-4034-be24-65104684837b", "d6aa6bbd-a904-4608-9b13-753b42e24207", "cf443135-b793-4048-a257-44a5fa24228a"], "notas": {"780c0c90-626b-46d0-8c74-bfe7d24762cb": "R$ 26 a unidade — a ficha é R$ 52 a porção; quantas un por porção?", "d6aa6bbd-a904-4608-9b13-753b42e24207": "CMV da ficha 38%", "cf443135-b793-4048-a257-44a5fa24228a": "preço por pessoa — confirmar", "04dc51d2-cfe4-4018-8226-85f35258e7aa": "ficha (Arraiá) sem preço de venda"}}, {"titulo": "Jantar em mini porções", "secoes": [], "itens": ["3c5befdc-e212-4c3f-bc8a-29422901b9ee", "17230c35-0952-4efc-ab11-a4e9a0006f37", "00c41f13-53ef-4c03-9e9d-93ee38e66fad", "30469a41-5c78-41fa-b036-f8964be9c8f8", "dbaf871a-4a3b-4738-975f-cbdcd7755fb7", "f5987f42-5445-4ea7-9d52-aea381abfd0d", "8f4e394a-cc2f-44c7-bc75-ab04b721412e", "7ac7fd22-e7b3-4d1c-bb88-a036cb86627b", "c70497da-12cc-4f34-a270-ca7de23531e4"], "escolher": 2, "max": 3, "qtd_pp_h": 0.35, "servicos": ["volante", "ilhas"], "revisar": ["dbaf871a-4a3b-4738-975f-cbdcd7755fb7"], "notas": {"dbaf871a-4a3b-4738-975f-cbdcd7755fb7": "mini porção mais cara (R$ 39) que as outras", "c70497da-12cc-4f34-a270-ca7de23531e4": "ficha sem preço de venda"}}, {"titulo": "Jantar à mesa", "secoes": [], "itens": ["0e5605bd-4033-40f8-bd87-af01f136a051", "5cd368f0-af7a-437b-b974-f3fcf96f1d51", "42584338-c017-45ca-9f41-d941553a02f4", "065cc7e9-744f-4f23-a3bc-70373dfa0896", "629c9215-04b7-4621-bad3-cfc145b09766", "97c8b633-c200-4029-ba76-e70e1aa20d64", "2373986b-a1cb-4780-b601-db45bb709021", "825b98f1-3efd-426c-a3a9-0420667a53be", "328ace60-240a-4bb2-accf-38db796ec018", "acd5fbd0-08c9-4a6a-81d1-db88336ea887", "3c5f5e85-5dea-4f64-bdc3-637c878d06ca", "60a3e95f-6d8f-48cc-8205-50ce7c5aa6f5", "e739a9e2-0589-4626-9ef9-a0a7047a51f0", "3c5befdc-e212-4c3f-bc8a-29422901b9ee", "00c41f13-53ef-4c03-9e9d-93ee38e66fad", "30469a41-5c78-41fa-b036-f8964be9c8f8", "17230c35-0952-4efc-ab11-a4e9a0006f37", "dbaf871a-4a3b-4738-975f-cbdcd7755fb7"], "escolher": 1, "max": 2, "qtd_pp_h": 0.5, "servicos": ["empratado"], "revisar": ["dbaf871a-4a3b-4738-975f-cbdcd7755fb7"], "notas": {"acd5fbd0-08c9-4a6a-81d1-db88336ea887": "ficha sem preço de venda", "e739a9e2-0589-4626-9ef9-a0a7047a51f0": "ficha sem preço de venda", "dbaf871a-4a3b-4738-975f-cbdcd7755fb7": "mini porção mais cara (R$ 39) que as outras"}}, {"titulo": "Doces", "secoes": [], "itens": ["73414900-25fd-4792-bad5-82a4ccb21928", "1d12feb8-46be-47c2-a26a-292cf6e0d362", "e57df013-b0b0-459f-aaf6-d6f797904bab", "a1783b39-b2c6-4953-8a77-abbbcd386829", "6de20073-e7f8-45fc-b1bb-32591e2e7c77", "60af9ad0-71c3-48c9-bdfc-9c401ca40b2b", "1dbc9d07-f068-4341-98b7-20d3c5821417"], "escolher": 2, "max": 3, "qtd_pp_h": 0.5, "servicos": [], "revisar": ["60af9ad0-71c3-48c9-bdfc-9c401ca40b2b"], "notas": {"1d12feb8-46be-47c2-a26a-292cf6e0d362": "CMV da ficha 36%", "a1783b39-b2c6-4953-8a77-abbbcd386829": "CMV da ficha 42%", "6de20073-e7f8-45fc-b1bb-32591e2e7c77": "CMV da ficha 44%"}}, {"titulo": "Bebidas", "secoes": [], "itens": ["7a866081-3c6b-41ca-a801-5f031a7af259", "1b8b4f6a-0a44-4ea8-af38-8628ff35cb2e", "a2ba65f2-07e1-4b2c-b40c-1bc8b28a4a7b", "87f49d38-c5f5-4788-b125-9905f48a4bf6", "b01e8c71-c9d3-4a6f-9bad-a4f4d77af8b2", "56d0f01f-8239-42d6-8a63-13e006513416", "7efe9b96-820f-485b-8c08-111073703e20", "f4797167-a718-4f39-bd92-5f30a95ff746", "028b3b55-23a4-406a-aaa4-47bffd27a557", "d52376fe-9e82-4e50-a9c6-67ff514d1b83", "04f62b7f-1ac4-42f1-8bfd-d5b0c6553dd8", "a3580081-854f-40c8-afa6-64fcf78c964d", "efea7613-5dd4-476e-b278-3c78de507239", "69164eee-b40a-4bb4-8c95-bfbcd49f63c3", "6878b647-ca9c-46ca-a0ed-71c9b8f27e5f", "8eb45725-9e10-431b-b7b5-bc05631a4c3c", "da9b0d34-c6f5-4977-9ab9-885cc02f7d8e", "10130e6d-40e9-4fff-9228-6bb44756b3d1", "a130745f-c075-4d94-9253-43e3cc082c56", "9ef22427-20f4-40cc-b6a3-f05c5ed1b59a", "f0d57699-6244-4872-a56a-a04ee7e03ff6", "397c082f-68d2-49b5-912e-b826caa6acc6", "90240db5-7fd3-4b95-a6e3-3de93d53c815"], "escolher": 3, "max": 5, "qtd_pp_h": 1, "servicos": [], "revisar": ["397c082f-68d2-49b5-912e-b826caa6acc6"], "notas": {"9ef22427-20f4-40cc-b6a3-f05c5ed1b59a": "está com R$ 0 no catálogo"}}]'::jsonb,
    '[{"id": "volante", "nome": "Volante", "descricao": "Comidinhas passando o tempo todo e o jantar em mini porções.", "estilo": "volante"}, {"id": "ilhas", "nome": "Ilhas", "descricao": "Estações de comida pelo espaço, cada um se serve.", "estilo": "ilhas"}, {"id": "empratado", "nome": "Coquetel + jantar à mesa", "descricao": "Coquetel de pé na chegada e jantar servido à mesa.", "estilo": "jantar"}]'::jsonb, 20, 'coquetel'),
  ('Super Completo', 'O mais personalizado: coquetel, jantar completo, lanchinhos e o que mais o seu evento pedir, a gente monta junto.', 'Equipe completa, louça, montagem e estação de destaque.', 6,
    array['ccmq','mac','outro'], '[{"horas": 4, "preco_pp": null}, {"horas": 5, "preco_pp": null}]'::jsonb,
    '[{"titulo": "Já incluso", "secoes": [], "itens": ["b468f798-64f2-4a28-9ca8-fbe0edbae9cb"], "escolher": 0, "max": 0, "qtd_pp_h": 0.5, "servicos": [], "revisar": [], "notas": {}, "fixo": true}, {"titulo": "Comidinhas", "secoes": [], "itens": ["61972cce-267d-43e0-9e76-95a145cd2b70", "5982f023-a10c-4cc6-87bf-e8094a164a70", "990aaa30-776f-4dc4-a6b0-f1082af02a71", "780c0c90-626b-46d0-8c74-bfe7d24762cb", "9d67e2c3-49eb-4034-be24-65104684837b", "d6aa6bbd-a904-4608-9b13-753b42e24207", "ec7b5b42-a8cf-49cd-a128-0a0f7dcd0f2d", "cf443135-b793-4048-a257-44a5fa24228a", "2595df97-9e42-4525-bbad-190a90a573a4", "266428c2-b7e4-482d-95d8-290bcc51e439", "04dc51d2-cfe4-4018-8226-85f35258e7aa", "7ebf3064-55cc-4bcb-b544-3a4418e2f221", "04f5bb6c-3149-47bc-b7d4-d6312eef1e7c"], "escolher": 7, "max": 9, "qtd_pp_h": 4.5, "servicos": [], "revisar": ["780c0c90-626b-46d0-8c74-bfe7d24762cb", "9d67e2c3-49eb-4034-be24-65104684837b", "d6aa6bbd-a904-4608-9b13-753b42e24207", "cf443135-b793-4048-a257-44a5fa24228a"], "notas": {"780c0c90-626b-46d0-8c74-bfe7d24762cb": "R$ 26 a unidade — a ficha é R$ 52 a porção; quantas un por porção?", "d6aa6bbd-a904-4608-9b13-753b42e24207": "CMV da ficha 38%", "cf443135-b793-4048-a257-44a5fa24228a": "preço por pessoa — confirmar", "04dc51d2-cfe4-4018-8226-85f35258e7aa": "ficha (Arraiá) sem preço de venda"}}, {"titulo": "Entradas", "secoes": [], "itens": ["c8df9cbe-65cf-4342-9223-52b39e353135", "906bc0b4-f721-4ae3-bef0-25470dd20dd8", "266428c2-b7e4-482d-95d8-290bcc51e439", "4d2f553d-86d1-47fb-b9ee-11a0467cd389", "a67e8f1e-34ec-4974-b2c4-eaa577fe3102", "54473952-61a5-4801-8792-e54dd953909e", "fb1e14be-ffe0-40d3-b5f2-5582f2618f28"], "escolher": 0, "max": 2, "qtd_pp_h": 0.3, "servicos": ["empratado", "buffet", "misto"], "revisar": ["fb1e14be-ffe0-40d3-b5f2-5582f2618f28"], "notas": {"a67e8f1e-34ec-4974-b2c4-eaa577fe3102": "ficha (Arraiá) sem preço de venda"}}, {"titulo": "Jantar em mini porções", "secoes": [], "itens": ["3c5befdc-e212-4c3f-bc8a-29422901b9ee", "17230c35-0952-4efc-ab11-a4e9a0006f37", "00c41f13-53ef-4c03-9e9d-93ee38e66fad", "30469a41-5c78-41fa-b036-f8964be9c8f8", "dbaf871a-4a3b-4738-975f-cbdcd7755fb7", "f5987f42-5445-4ea7-9d52-aea381abfd0d", "8f4e394a-cc2f-44c7-bc75-ab04b721412e", "7ac7fd22-e7b3-4d1c-bb88-a036cb86627b", "c70497da-12cc-4f34-a270-ca7de23531e4"], "escolher": 3, "max": 4, "qtd_pp_h": 0.4, "servicos": ["volante", "ilhas", "misto", "buffet"], "revisar": ["dbaf871a-4a3b-4738-975f-cbdcd7755fb7"], "notas": {"dbaf871a-4a3b-4738-975f-cbdcd7755fb7": "mini porção mais cara (R$ 39) que as outras", "c70497da-12cc-4f34-a270-ca7de23531e4": "ficha sem preço de venda"}}, {"titulo": "Jantar à mesa", "secoes": [], "itens": ["0e5605bd-4033-40f8-bd87-af01f136a051", "5cd368f0-af7a-437b-b974-f3fcf96f1d51", "42584338-c017-45ca-9f41-d941553a02f4", "065cc7e9-744f-4f23-a3bc-70373dfa0896", "629c9215-04b7-4621-bad3-cfc145b09766", "97c8b633-c200-4029-ba76-e70e1aa20d64", "2373986b-a1cb-4780-b601-db45bb709021", "825b98f1-3efd-426c-a3a9-0420667a53be", "328ace60-240a-4bb2-accf-38db796ec018", "acd5fbd0-08c9-4a6a-81d1-db88336ea887", "3c5f5e85-5dea-4f64-bdc3-637c878d06ca", "60a3e95f-6d8f-48cc-8205-50ce7c5aa6f5", "e739a9e2-0589-4626-9ef9-a0a7047a51f0", "3c5befdc-e212-4c3f-bc8a-29422901b9ee", "00c41f13-53ef-4c03-9e9d-93ee38e66fad", "30469a41-5c78-41fa-b036-f8964be9c8f8", "17230c35-0952-4efc-ab11-a4e9a0006f37", "dbaf871a-4a3b-4738-975f-cbdcd7755fb7"], "escolher": 2, "max": 3, "qtd_pp_h": 0.5, "servicos": ["empratado", "misto"], "revisar": ["dbaf871a-4a3b-4738-975f-cbdcd7755fb7"], "notas": {"acd5fbd0-08c9-4a6a-81d1-db88336ea887": "ficha sem preço de venda", "e739a9e2-0589-4626-9ef9-a0a7047a51f0": "ficha sem preço de venda", "dbaf871a-4a3b-4738-975f-cbdcd7755fb7": "mini porção mais cara (R$ 39) que as outras"}}, {"titulo": "Lanchinhos de pista", "secoes": [], "itens": ["cf443135-b793-4048-a257-44a5fa24228a", "b5e92683-dc15-42d9-b77d-0262407e8eb8", "d6aa6bbd-a904-4608-9b13-753b42e24207", "4303adca-dd98-4ce1-859f-67663e9d454c", "7af1527e-04b0-4613-9217-36ced329bb0f", "2bcf774e-ef25-47ec-ac4f-82fd14f6c271"], "escolher": 2, "max": 3, "qtd_pp_h": 0.4, "servicos": [], "revisar": ["cf443135-b793-4048-a257-44a5fa24228a", "b5e92683-dc15-42d9-b77d-0262407e8eb8", "d6aa6bbd-a904-4608-9b13-753b42e24207", "2bcf774e-ef25-47ec-ac4f-82fd14f6c271"], "notas": {"cf443135-b793-4048-a257-44a5fa24228a": "preço por pessoa — confirmar", "b5e92683-dc15-42d9-b77d-0262407e8eb8": "R$ 39 por unidade?", "d6aa6bbd-a904-4608-9b13-753b42e24207": "CMV da ficha 38%", "7af1527e-04b0-4613-9217-36ced329bb0f": "ficha com preço −1"}}, {"titulo": "Doces", "secoes": [], "itens": ["73414900-25fd-4792-bad5-82a4ccb21928", "1d12feb8-46be-47c2-a26a-292cf6e0d362", "e57df013-b0b0-459f-aaf6-d6f797904bab", "a1783b39-b2c6-4953-8a77-abbbcd386829", "6de20073-e7f8-45fc-b1bb-32591e2e7c77", "60af9ad0-71c3-48c9-bdfc-9c401ca40b2b", "1dbc9d07-f068-4341-98b7-20d3c5821417"], "escolher": 3, "max": 4, "qtd_pp_h": 0.6, "servicos": [], "revisar": ["60af9ad0-71c3-48c9-bdfc-9c401ca40b2b"], "notas": {"1d12feb8-46be-47c2-a26a-292cf6e0d362": "CMV da ficha 36%", "a1783b39-b2c6-4953-8a77-abbbcd386829": "CMV da ficha 42%", "6de20073-e7f8-45fc-b1bb-32591e2e7c77": "CMV da ficha 44%"}}, {"titulo": "Bebidas", "secoes": [], "itens": ["7a866081-3c6b-41ca-a801-5f031a7af259", "1b8b4f6a-0a44-4ea8-af38-8628ff35cb2e", "a2ba65f2-07e1-4b2c-b40c-1bc8b28a4a7b", "87f49d38-c5f5-4788-b125-9905f48a4bf6", "b01e8c71-c9d3-4a6f-9bad-a4f4d77af8b2", "56d0f01f-8239-42d6-8a63-13e006513416", "7efe9b96-820f-485b-8c08-111073703e20", "f4797167-a718-4f39-bd92-5f30a95ff746", "028b3b55-23a4-406a-aaa4-47bffd27a557", "d52376fe-9e82-4e50-a9c6-67ff514d1b83", "04f62b7f-1ac4-42f1-8bfd-d5b0c6553dd8", "a3580081-854f-40c8-afa6-64fcf78c964d", "efea7613-5dd4-476e-b278-3c78de507239", "69164eee-b40a-4bb4-8c95-bfbcd49f63c3", "6878b647-ca9c-46ca-a0ed-71c9b8f27e5f", "8eb45725-9e10-431b-b7b5-bc05631a4c3c", "da9b0d34-c6f5-4977-9ab9-885cc02f7d8e", "10130e6d-40e9-4fff-9228-6bb44756b3d1", "a130745f-c075-4d94-9253-43e3cc082c56", "9ef22427-20f4-40cc-b6a3-f05c5ed1b59a", "f0d57699-6244-4872-a56a-a04ee7e03ff6", "397c082f-68d2-49b5-912e-b826caa6acc6", "90240db5-7fd3-4b95-a6e3-3de93d53c815"], "escolher": 4, "max": 6, "qtd_pp_h": 1.2, "servicos": [], "revisar": ["397c082f-68d2-49b5-912e-b826caa6acc6"], "notas": {"9ef22427-20f4-40cc-b6a3-f05c5ed1b59a": "está com R$ 0 no catálogo"}}]'::jsonb,
    '[{"id": "volante", "nome": "Volante", "descricao": "Tudo passando entre os convidados.", "estilo": "volante"}, {"id": "ilhas", "nome": "Ilhas", "descricao": "Estações temáticas pelo espaço.", "estilo": "ilhas"}, {"id": "empratado", "nome": "Empratado", "descricao": "Jantar servido à mesa.", "estilo": "jantar"}, {"id": "buffet", "nome": "Buffet", "descricao": "Cada um se serve à vontade.", "estilo": "buffet"}, {"id": "misto", "nome": "Misto", "descricao": "Um pouco de cada, a gente monta junto.", "estilo": "outro"}]'::jsonb, 30, 'coquetel')
) as v(nome, descricao, inclui, ordem, locais, duracoes, grupos, servicos, min_pax, estilo_servico)
where not exists (select 1 from public.lola_eventos_pacotes);

-- 4) Todo pedido do site vira, na hora, um evento "Pré-reserva" na aba Eventos do Portal.
--    O menu é montado a partir do catálogo de eventos (preço, unidade, louça, descrição) e da
--    ficha técnica ligada ao item (nome atual da ficha), lidos NO MOMENTO do pedido.
--    Quantidades: as que o site calculou pelo pacote (tipo × tempo × convidados), com teto de segurança.
create or replace function public.lola_pedido_site_cria_evento() returns trigger
language plpgsql security definer set search_path = public as $fn$
declare
  v_menu jsonb := '[]'::jsonb; v_it jsonb; v_ci record; v_ficha text; v_ev uuid;
  v_local text; v_cupula text; v_estilo text; v_obs text; v_det jsonb := coalesce(new.detalhes,'{}'::jsonb);
  v_qtd numeric; v_pax int := greatest(coalesce(new.pax,1),1);
begin
  for v_it in select * from jsonb_array_elements(coalesce(new.itens,'[]'::jsonb)) loop
    begin
      select * into v_ci from lola_eventos_itens where id = (v_it->>'id')::uuid;
    exception when others then continue; end;
    if not found then continue; end if;
    v_ficha := null;
    if v_ci.ficha_id is not null then select nome into v_ficha from lola_fichas_tecnicas where id = v_ci.ficha_id; end if;
    v_qtd := least(greatest(coalesce(nullif(v_it->>'qtd','')::numeric,0),0), v_pax*30);
    v_menu := v_menu || jsonb_build_array(jsonb_build_object(
      'nome', v_ci.nome,
      'qtd', case when coalesce(v_ci.per_pax,true) then 1 else v_qtd end,
      'preco', coalesce(v_ci.preco,0), 'un', coalesce(v_ci.unidade,''),
      'perPax', coalesce(v_ci.per_pax,true), 'ficha', v_ficha,
      'cat', case when v_ci.secao = 'Bebidas' then 'B' else 'C' end,
      'secao', coalesce(v_ci.secao,''), 'desc', coalesce(v_ci.descricao,''), 'louca', coalesce(v_ci.louca,''),
      'unCompra','', 'tamCompra','', 'grupoSite', v_it->>'grupo'));
  end loop;

  v_local := case new.local when 'ccmq' then 'ccmq' when 'mac' then 'mac' when 'outro' then 'catering' else '' end;
  v_cupula := case when new.local = 'ccmq' then coalesce(nullif(v_det->>'espaco_ccmq',''),'')
                   when new.local = 'mac' then 'jardim_mac' when new.local = 'outro' then 'externo' else '' end;
  v_estilo := nullif(v_det->>'servico_estilo','');
  if v_estilo is null and new.pacote_id is not null then select estilo_servico into v_estilo from lola_eventos_pacotes where id = new.pacote_id; end if;

  v_obs := 'PEDIDO PELO SITE em ' || to_char(new.created_at at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI')
    || E'\nPacote: ' || coalesce(new.formato,'—') || coalesce(' · serviço: ' || nullif(v_det->>'servico_nome',''),'') || coalesce(' · ' || new.duracao,'')
    || coalesce(' · R$ ' || replace(to_char(new.preco_pp,'FM999990.00'),'.',',') || ' por pessoa','')
    || coalesce(' · estimativa mostrada ao cliente: R$ ' || replace(to_char(new.estimativa,'FM9999990.00'),'.',','),'')
    || E'\nContato: ' || coalesce(new.telefone,'') || coalesce(' · ' || new.email,'')
    || coalesce(E'\nEndereço/local: ' || nullif(v_det->>'endereco',''),'')
    || coalesce(E'\nSom/DJ/banda: ' || nullif(v_det->>'som',''),'')
    || coalesce(E'\nDecoração: ' || nullif(v_det->>'decoracao',''),'')
    || coalesce(E'\nRestrições alimentares: ' || nullif(v_det->>'restricoes',''),'')
    || coalesce(E'\nCliente escreveu: ' || nullif(new.obs,''),'')
    || E'\n(Data e horário sujeitos à disponibilidade — conferir agenda.)';

  insert into lola_eventos (nome, cliente, contato, tipo, local, cupula, status, pax, pax_in, data, horario, duracao, ocasiao,
                            servico, exclusividade, nota, obs, menu, checks, editado_por, updated_at)
  values (left(coalesce(nullif(new.ocasiao,''), new.formato, 'Evento') || ' — ' || new.nome, 200), new.nome,
          concat_ws(' · ', new.telefone, new.email), 'personalizado', v_local, v_cupula, 'pre', new.pax, new.pax,
          new.data, new.horario, new.duracao, new.ocasiao,
          coalesce(v_estilo,''), coalesce(nullif(v_det->>'exclusividade',''),''),
          case when (v_det->>'nota') = 'sim' then 'sim' else 'nao' end,
          v_obs, v_menu, '{}'::jsonb, 'site', now())
  returning id into v_ev;

  update lola_eventos_pedidos set evento_id = v_ev, status = 'convertido', atendido_por = 'site (automático)', atendido_em = now()
   where id = new.id;
  return null;
exception when others then
  -- se algo der errado, o pedido fica salvo como "novo" e aparece em 📥 Pedidos do site pra criar à mão
  raise warning 'lola_pedido_site_cria_evento: %', sqlerrm;
  return null;
end $fn$;

drop trigger if exists trg_pedido_site_cria_evento on public.lola_eventos_pedidos;
create trigger trg_pedido_site_cria_evento after insert on public.lola_eventos_pedidos
  for each row execute function public.lola_pedido_site_cria_evento();

notify pgrst, 'reload schema';

-- Fotos de eventos enviadas pela Mahara (11/11 e 17/11), guardadas no site em img/eventos/ (fundo transparente)
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/cesta-de-paes.webp'
 where id = 'a27af8ac-d624-431b-958c-0890794f7ecb' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/chips-pao-sirio.webp'
 where id = '06c77d0d-dc0b-4910-ab28-795d05628514' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/grissinis.webp'
 where id = '14cf1cff-249e-4701-a0f3-741871ffee0c' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/pao-de-queijo.webp'
 where id = 'ec7b5b42-a8cf-49cd-a128-0a0f7dcd0f2d' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/frios.webp'
 where id = '070f1e17-02be-421b-9702-d50d21dc5a9d' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/geleia-figo.webp'
 where id = 'bc96493d-7018-4710-b012-1f2f9e6b0e9e' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/geleia-frutas-vermelhas.webp'
 where id = '12daa6ee-d314-411d-bab5-399eca220941' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/doce-de-leite.webp'
 where id = '103a4a41-15ca-495d-bfb2-fd72df66e7f8' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/mini-croissant-ovos.webp'
 where id = '0c7c1ef4-3ea9-47d2-b6de-d00a497a553e' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/brie-brulee.webp'
 where id = '3fbe92de-5be8-4b1d-8bbd-b16c7301682a' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/waffle-frutas.webp'
 where id = '609dcd0c-d295-4964-97a7-1e0d25fbb8f2' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/homus.webp'
 where id = '590f2923-df1e-45a8-87c5-d4521099949f' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/manteiga-saborizada.webp'
 where id = '7f302bcd-674c-44ea-93d9-3c015c1e820a' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/quark-pesto.webp'
 where id = '44a4123c-591e-481a-aec3-5ee4477f7ee6' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/waffle-frutas.webp'
 where id = 'bf07ae35-a8fe-47c0-8843-cdfcf297a7fd' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/waffle-frutas.webp'
 where id = '0a6ad25e-e098-4a5c-bfcc-2eb12079c13a' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/romesco.webp'
 where id = 'ef7d61bc-e059-4945-be5b-0925b7692413' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/ciabatta-presunto-queijo.webp'
 where id = 'afc1edba-cf20-4123-9221-077f0a12fa08' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/ciabatta-tomate-rucula.webp'
 where id = '2bc44c6d-6880-4c82-a01c-4a56bdb9242e' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/croissant-presunto-queijo.webp'
 where id = 'cb3d79b1-c290-4bbc-aa74-716b1b904485' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/focaccia.webp'
 where id = '6cb8dc28-38a0-42ea-9826-763c330a1353' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/suco-laranja.webp'
 where id = '397c082f-68d2-49b5-912e-b826caa6acc6' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/cha-gelado.webp'
 where id = '3df4d666-e1d0-4d88-a592-26b799a6ba04' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/toast-salmao.webp'
 where id = '3be1705e-41cb-4f52-995c-2fbee75dc7ab' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/cafe-passado.webp'
 where id = 'bdf79248-1501-4d59-9b11-a38aa3dbb977' and coalesce(foto_url,'') = '';
update public.lola_eventos_itens set foto_url = 'https://lolabar.com.br/img/eventos/toast-tomate.webp'
 where id = 'a7984af7-5995-422d-b2eb-be979ff700f9' and coalesce(foto_url,'') = '';
