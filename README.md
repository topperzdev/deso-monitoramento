# Monitoramento Iguá · DESO

MVP de monitoramento dos **macromedidores** e **pontos de pressão** do RUN Iguá (plataforma TagoIO) para a DESO. A coleta roda a cada 5 minutos no próprio Supabase — Edge Function `ingest-igua` agendada por `pg_cron` + `pg_net` —, com o workflow do GitHub Actions como fallback. Os dados ficam no Supabase (Postgres) e um painel Next.js exibe visão geral, gráficos, mapa, detalhe por medidor com gráfico de vazão e a página de pressão, além da visão integrada por município com o Mapa Hídrico.

> **Custo: R$ 0.** Supabase Free (banco + Edge Functions + `pg_cron`) + Vercel Hobby; GitHub Actions em repositório público só como fallback. Não há autenticação nesta primeira versão: a leitura é pública e a escrita fica restrita à chave secreta usada apenas pelo robô.

---

## Como funciona

```
                       ┌──────────────────────────────────────────────┐
                       │  RUN Iguá (TagoIO) — API pública             │
                       │  macromedidores · lista/mapa de pressão      │
                       │  histórico detalhado de vazão por medidor    │
                       └──────────────────────┬───────────────────────┘
                                              │ HTTPS (token público do site)
                                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ Supabase (Postgres)                                                         │
│                                                                             │
│  pg_cron */5 * * * *  → pg_net → Edge Function ingest-igua (Deno)           │
│  ingest.yml (fallback)         → node scripts/ingest.mjs                    │
│  maintenance.yml  cron 17 3 * * * → node scripts/cleanup.mjs                │
│  keepalive.yml    cron 23 4 1 * * → commit mensal em .github/heartbeat.txt  │
│                                                                             │
│  devices · device_snapshots · pressure_points · pressure_snapshots          │
│  goals · ingest_runs     RLS: leitura pública (anon/authenticated)          │
└──────────────────────┬──────────────────────────────────────────────────────┘
                       │ leitura com Publishable/anon key
                       ▼
                       ┌──────────────────────────────────────────────┐
                       │  App Next.js (local ou Vercel)               │
                       │  / · /medidor/[id] · /graficos · /mapa       │
                       │  /municipios · /pressao                      │
                       └──────────────────────────────────────────────┘
```

- **Coleta primária** (`supabase/functions/ingest-igua/index.ts`): Edge Function em Deno chamada a cada 5 min por `pg_cron` + `pg_net`. Usa a mesma normalização do robô (`supabase/functions/_shared/normalize.mjs`, reexportada por `scripts/lib/normalize.mjs`) e grava via PostgREST com a chave secreta do próprio projeto. Exige o header `x-ingest-key` quando o secret `INGEST_KEY` está definido; `GET ?health=1` responde o diagnóstico.
- **Robô de fallback** (`scripts/ingest.mjs`): Node 22 ESM **sem dependências externas** (só `fetch` nativo). Roda em ~10 s, sem `npm ci`. Busca os 170 macromedidores (obrigatório) e os 5 pontos de pressão (best-effort), normaliza e faz upsert em lote via PostgREST.
- **Limpeza** (`scripts/cleanup.mjs`): apaga snapshots antigos uma vez por dia (30 dias para medidores, 90 dias para pressão e para o log de execuções).
- **Keepalive**: o GitHub desativa workflows agendados após 60 dias sem atividade no repositório; um commit mensal em `.github/heartbeat.txt` mantém o cron ativo.
- **App**: páginas dinâmicas no servidor (`dynamic = "force-dynamic"`). Sem variáveis de ambiente ou com o banco fora do ar, o app mostra um aviso de configuração amigável em vez de quebrar.

---

## Estrutura do repositório

```
.github/
  heartbeat.txt                 # arquivo atualizado pelo keepalive
  workflows/
    ingest.yml                  # coleta a cada 5 minutos
    maintenance.yml             # limpeza diária
    keepalive.yml               # commit mensal de atividade
scripts/
  ingest.mjs                    # robô de coleta (zero dependências)
  cleanup.mjs                   # limpeza/retenção (zero dependências)
  lib/normalize.mjs             # funções puras de normalização
  test/
    normalize.test.mjs          # testes com node:test (sem rede)
    index.js                    # compatibilidade do `node --test scripts/test/`
supabase/
  migrations/
    20261221000000_init.sql     # schema, RLS, policies e grants (idempotente)
    20261222000000_ingest_cron.sql # pg_cron + pg_net agendando a Edge Function
  functions/
    ingest-igua/index.ts        # Edge Function de coleta (Deno)
    _shared/normalize.mjs       # normalização canônica (compartilhada com scripts/)
src/
  app/
    layout.tsx · globals.css · icon.svg
    page.tsx                    # visão geral (KPIs, banner de coleta, tabela)
    medidor/[deviceId]/page.tsx # detalhe do medidor + gráfico + meta + Mapa Hídrico
    graficos/page.tsx           # gráficos de vazão e volume
    mapa/page.tsx               # mapa Leaflet (OSM): medidores, pressão e pontos hídricos
    municipios/page.tsx         # visão por município cruzando com o Mapa Hídrico
    pressao/page.tsx            # cartões dos pontos de pressão
    not-found.tsx · loading.tsx
  components/                   # SiteHeader, NavLinks, SiteFooter, SetupNotice,
                                # MacroTable, FlowChart, MapSection, MapView
  lib/                          # supabase.ts, data.ts, format.ts, types.ts
.env.example                    # modelo de variáveis (sem credenciais)
next.config.ts                  # Turbopack + loader do Tailwind v4
package.json                    # dev, build, start, lint, test:ingest
```

---

## 1) Supabase — criar o banco

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No painel do projeto, abra **SQL Editor → New query**.
3. Copie todo o conteúdo de [`supabase/migrations/20261221000000_init.sql`](supabase/migrations/20261221000000_init.sql), cole e clique em **Run**.
   - O script é idempotente: pode ser executado de novo sem erro (`create table if not exists`, `create index if not exists`, `drop policy if exists`).
   - Ele cria as 6 tabelas em `public` (`devices`, `device_snapshots`, `pressure_points`, `pressure_snapshots`, `goals`, `ingest_runs`), ativa **Row Level Security** em todas, cria a policy **"Leitura pública"** (`select` para `anon` e `authenticated`) e concede `select` a `anon`/`authenticated`, `all` a `service_role` e uso das sequences a `service_role`. Não existe policy de escrita para `anon`/`authenticated`.
4. Em **Project Settings → API Keys** (ou **Data API**), copie:
   - **Project URL** (ex.: `https://abcdefghijklmnop.supabase.co`) → vira `SUPABASE_URL` (robô) e `NEXT_PUBLIC_SUPABASE_URL` (app).
   - **Publishable key** (`sb_publishable_...`) ou a **anon key** legada → vira `NEXT_PUBLIC_SUPABASE_ANON_KEY` (app).
   - **Secret key** (`sb_secret_...`) ou a **service_role key** legada → vira `SUPABASE_SERVICE_ROLE_KEY` (somente robô; **nunca** no app).

> A tabela `goals` é criada vazia de propósito: metas ainda não existem e o painel mostra "Sem meta cadastrada" até que você cadastre alguma (veja [Metas](#5-metas-tabela-goals)).

---

## 2) GitHub — secrets, primeiro teste e por que o repo é público

### Cadastrar os secrets

No repositório do GitHub: **Settings → Secrets and variables → Actions → New repository secret**.

| Secret | Obrigatório | Onde usar | Valor |
| --- | --- | --- | --- |
| `SUPABASE_URL` | sim | robô e limpeza | Project URL do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | sim | robô e limpeza | Secret key (`sb_secret_...`) ou `service_role` legada |
| `TAGO_TOKEN` | não | robô e histórico do app | Token do TagoIO; se omitido, usa o token público embutido no site do RUN Iguá |

Os segredos ficam criptografados nos **Repository Secrets** e não aparecem nos logs (os scripts nunca imprimem chaves). Se os secrets ainda não existirem, os workflows `ingest.yml` e `maintenance.yml` apenas emitem um aviso (`::warning::`) e pulam a coleta — ficam verdes, sem falhar.

### Coleta primária: Edge Function + pg_cron (recomendado)

O agendador `schedule` do GitHub Actions atrasa com frequência (às vezes por horas). Por isso a coleta principal roda dentro do próprio Supabase:

- **Edge Function** `ingest-igua` (`supabase/functions/ingest-igua/index.ts`): mesma lógica de `scripts/ingest.mjs` (busca no TagoIO → normalização → upsert em `devices`, `device_snapshots`, `pressure_points`, `pressure_snapshots` → registro em `ingest_runs`). Usa os secrets padrão do projeto (`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`/`SUPABASE_SECRET_KEYS`), aceita `TAGO_TOKEN` opcional e exige `x-ingest-key` (secret `INGEST_KEY`) — sem ele, responde `401`. `GET ?health=1` mostra a configuração.
- **Agendamento** (`supabase/migrations/20261222000000_ingest_cron.sql`): `pg_cron` dispara `*/5 * * * *` e `pg_net` faz `POST` em `https://<ref>.supabase.co/functions/v1/ingest-igua`, com o header lido do segredo `ingest_igua_key` no Vault.
- **GitHub Actions** (`ingest.yml`): continua no repositório como **fallback** (push na `main`, execução manual e `schedule`).

Implantação (feita no projeto `oozfdrlxthcsvuceoulw`):

```bash
npx supabase functions deploy ingest-igua --remote=oozfdrlxthcsvuceoulw --use-api --no-verify-jwt
npx supabase secrets set INGEST_KEY=<chave> --remote=oozfdrlxthcsvuceoulw
```

```sql
-- uma vez, no SQL Editor (troque <chave> pela mesma chave do secret INGEST_KEY)
select vault.create_secret('<chave>', 'ingest_igua_key', 'Header x-ingest-key da Edge Function ingest-igua');
```

Depois execute `supabase/migrations/20261222000000_ingest_cron.sql` (idempotente). Para conferir: `select * from cron.job_run_details order by start_time desc limit 10;` e `select * from net._http_response order by created desc limit 10;`.

Teste manual da função:

```bash
curl -X POST "https://oozfdrlxthcsvuceoulw.supabase.co/functions/v1/ingest-igua" \
  -H "x-ingest-key: <chave>" -H "Content-Type: application/json" -d '{}'
```

### Primeiro teste

1. Abra **Actions → Ingest Iguá → Supabase → Run workflow** (branch `main`).
2. Em ~10 s o log deve mostrar algo como `OK devices=170 snapshots=170 pressure=5 pressure_snapshots=5 snapshot_time=...`.
3. No **Table Editor** do Supabase, confira: `devices` com 170 linhas, `device_snapshots` com 170, `pressure_points` com 5, `pressure_snapshots` com 5 e `ingest_runs` com 1 registro `ok`.
4. Rode **Actions → Manutenção Iguá → Limpeza → Run workflow** para testar a limpeza (o log lista as tabelas e os cortes de retenção).
5. Dali em diante a coleta principal roda a cada 5 minutos via `pg_cron` no Supabase (veja [Coleta primária](#coleta-primária-edge-function--pg_cron-recomendado)); o `ingest.yml` fica como fallback e o `maintenance.yml` roda todos os dias às 03:17 UTC.

> O agendador do GitHub pode atrasar horas em horários de pico — por isso a coleta principal não depende dele. O painel considera a coleta "atrasada" quando a última execução bem-sucedida tem mais de 20 minutos; o banner continua âmbar, mas os dados seguem disponíveis.

### Por que o repositório precisa ser público?

- **Minutos grátis do GitHub Actions**: em repositório **público** os minutos de runner padrão são gratuitos e sem limite prático. Em repositório **privado**, o plano gratuito dá 2.000 minutos/mês e **cada execução cobra no mínimo 1 minuto** — com cron de 5 minutos seriam ~8.640 execuções/mês (ou seja, cobrança garantida).
- **Os segredos continuam privados**: ficam nos Repository Secrets e são injetados só em tempo de execução; nada sensível vai para o código. O token do TagoIO é o mesmo token público que o site do RUN Iguá já embute no JavaScript.
- **Keepalive**: o GitHub desabilita workflows agendados em repositórios públicos após **60 dias sem atividade** (commits). O `keepalive.yml` roda no dia 1 de cada mês às 04:23 UTC e faz um commit em `.github/heartbeat.txt` com a data UTC, usando `github-actions[bot]`, mantendo o repositório ativo. Ele também pode ser disparado manualmente (`workflow_dispatch`).
- O banco tem **RLS**: qualquer pessoa com a Publishable/anon key só consegue **ler**; escrita só com a Secret key, que fica nos Secrets. Ainda assim, se quiser o repositório privado, troque o cron por uma frequência maior (ex.: a cada 15–30 min) para caber nos minutos grátis.

---

## 3) Rodar localmente

Requisitos: **Node.js 20+** (o GitHub Actions usa Node 22) e npm.

```bash
npm install
cp .env.example .env.local      # no PowerShell: Copy-Item .env.example .env.local
```

Edite `.env.local`:

- Para o **app**: preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Publishable/anon key). Nunca coloque a Secret key aqui.
- Para o **robô local** (opcional): descomente e preencha `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (Secret/service_role). `TAGO_TOKEN` é opcional. `DRY_RUN=1` apenas simula.

App:

```bash
npm run dev          # http://localhost:3000
npm run build        # build de produção (passa sem variáveis de ambiente)
npm run start        # serve o build
npm run lint         # ESLint
```

Robô local (PowerShell):

```powershell
$env:DRY_RUN="1"; node scripts/ingest.mjs          # busca e normaliza; NÃO grava no banco
node scripts/ingest.mjs                            # grava de verdade (precisa de SUPABASE_URL + chave secreta)
node scripts/cleanup.mjs                           # limpeza real
$env:DRY_RUN="1"; node scripts/cleanup.mjs         # só mostra o plano de exclusão
Remove-Item Env:DRY_RUN
```

Em bash/Linux/macOS: `DRY_RUN=1 node scripts/ingest.mjs`.

O `DRY_RUN=1` imprime um resumo JSON compacto com contagens (170 devices, 5 pressure points), `snapshot_time`, amostra do primeiro medidor, distribuição de `geo_status` e de comunicação. Os scripts leem `.env.local` automaticamente se o arquivo existir (`process.loadEnvFile`), mas variáveis já definidas no ambiente têm prioridade. Eles também aceitam `SUPABASE_SECRET_KEY` como alternativa a `SUPABASE_SERVICE_ROLE_KEY`.

Testes de normalização (sem rede, sem dependências):

```bash
node --test scripts/test/
npm run test:ingest
```

> No Node 24, `node --test scripts/test/` resolve o diretório como módulo; por isso existe `scripts/test/index.js`, que apenas importa `normalize.test.mjs`. No Node 20/22 o runner descobre o arquivo de teste diretamente.

---

## 4) Vercel (quando for publicar o painel)

1. Em [vercel.com](https://vercel.com), **Add New → Project** e importe este repositório.
2. Framework detectado: **Next.js** (sem comando de build customizado; `npm run build`).
3. Em **Environment Variables**, cadastre apenas as variáveis públicas:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Publishable/anon)
4. **Deploy**. O plano Hobby é gratuito para este uso. Não configure a Secret key/service_role na Vercel — o app só lê dados com a chave pública, sujeito à RLS.

As páginas consultam o banco a cada requisição (`force-dynamic`), então os dados aparecem assim que o robô grava. O histórico detalhado de vazão do TagoIO é buscado no servidor com cache de 5 minutos (`revalidate: 300`).

---

## 5) Metas (tabela `goals`)

A tabela `goals` nasce vazia. Enquanto não houver meta ativa, a página do medidor mostra **"Sem meta cadastrada"** e o gráfico não desenha linha de referência. Para cadastrar uma meta de vazão (exemplo):

```sql
-- Exemplo: meta de 10 l/s para o medidor EPMSE247
insert into public.goals (device_id, metric, target_value, valid_from, valid_to, note)
values ('6b253423aa922f0026cd18c7', 'flow_lps', 10, current_date, null, 'Meta de exemplo');
```

- `metric` aceita `flow_lps`, `flow_m3h`, `pressure_mca` ou `total_m3`; a interface usa hoje a meta ativa de **`flow_lps`**.
- Uma meta está ativa quando `valid_from <= hoje` e `valid_to` é `null` ou `>= hoje` (datas em America/Sao_Paulo). Havendo mais de uma, vale a de `valid_from` mais recente.
- Com meta ativa, a página `/medidor/[deviceId]` mostra valor da meta, vazão atual, diferença, percentual e selo **Dentro da meta** / **Abaixo da meta**, além da linha tracejada no gráfico. Para encerrar uma meta, preencha `valid_to` ou remova a linha.

---

## 6) Qualidade dos dados e fontes

### Endpoints públicos usados (TagoIO)

| Dado | Endpoint (widget do RUN Iguá) | Uso |
| --- | --- | --- |
| Lista de macromedidores (170) | `/data/68094630a44e13000acdf11a/68094630a44e13000acdf11b` com `blueprint_devices[0][id/origin/bucket]` | `devices` + `device_snapshots` |
| Pontos de pressão — lista (60 linhas = 5 grupos × 12 variáveis) | `/data/68079fae70defa000aa8f2e7/68079fae70defa000aa8f2e8` | `pressure_points` (nome, ref, pressão, última comunicação, máx/mín/média 7d, links) |
| Pontos de pressão — mapa (5 registros) | `/data/68079f7b6ae7fc000a993d55/68079f7b6ae7fc000a993d56` | `pressure_points` (device_id, coordenadas, estado, cor, alarme, vínculo com a lista via `group`) |
| Histórico detalhado de vazão por medidor (~1 min, últimos dias) | `/data/68094645e36400000abd1f42/68094645e36400000abd1f46` com `blueprint_devices[0][id]=67a26dfa61455800096cf0af` e `origin/bucket=<device_id>` | Gráfico da página do medidor |

Base: `https://api.68ac6688846dfa2ec3a507a3.tagoio.net`, header `token: <TAGO_TOKEN>` (o script usa o token público do site como fallback) e `Accept: application/json`.

### Regras de normalização (`scripts/lib/normalize.mjs`)

- **Vazão**: calculada sempre de `metadata.flow_rate.value` + `metadata.flow_rate.unit`:
  - `l/s`: `lps = v`, `m3h = v × 3,6`
  - `m3/h` (ou `m³/h`): `m3h = v`, `lps = v ÷ 3,6`
  - unidade desconhecida: `lps`/`m3h` nulos, preservando valor e unidade brutos
  - arredondamento em 3 casas. Zero é zero (não vira nulo).
- **Campo `flow_rate_lps` do metadata é ignorado**: ele é inconsistente na fonte (há dezenas de casos divergindo do `flow_rate`). O app nunca usa esse campo do metadata bruto.
- **Vazios**: `" "`, `""`, `null`, `"null"` e `NaN` viram nulo; vírgula decimal é aceita (`"5,25"` → 5,25). `num()` nunca usa truthiness, então `0` é preservado.
- **Timestamps**: cada registro traz `time` (pulso de ~5 min). Ele vira `source_time` em `devices` e `captured_at` em `device_snapshots` (idem para pressão com o `time` do mapa). A chave única `(device_id, captured_at)` mais `resolution=ignore-duplicates` torna reexecuções idempotentes. `captured_at` do snapshot é o horário da fonte, não o relógio do servidor.
- **Latência e horários**: tudo é exibido em `America/Sao_Paulo` via `Intl`. A fonte mistura timestamps ISO com `"dd/mm/aa às hh:mm"` (essa última convertida como `-03:00`).

### Anomalias conhecidas da fonte (tratadas, não "corrigidas")

- **`last_com` no futuro**: alguns medidores vêm com horário à frente do relógio. O valor é guardado como está e a UI sinaliza **"horário à frente na fonte"** (não esconde nem corrige).
- **"Nunca comunicou"**: 6 medidores vêm com essa string; `last_com_at` fica nulo, a UI mostra **"Nunca comunicou"** e o status é "Sem comunicação".
- **Status de comunicação**: `last_com_at` até 6 h → **Comunicando** (ok); entre 6 h e 24 h → **Atenção** (warn); acima de 24 h ou nulo → **Sem comunicação** (off).
- **Geolocalização**: `location.coordinates` é `[lat, lon]`. Se lat ou lon for positiva (sinal suspeito, 4 casos), a UI usa `(-|lat|, -|lon|)` e guarda os valores originais em `latitude_source`/`longitude_source` com `geo_status = 'adjusted'`. Coordenada ausente, inválida ou `[0,0]` vira `geo_status = 'missing'` e o medidor fica fora do mapa. Coordenadas repetidas entre medidores são normais (19 grupos, 44 pontos).
- **Pressão**: 5 pontos no token público; a lista e o mapa são unidos por `group`. `pressureState` (estado) e `color` (cor do marcador no mapa) podem divergir na fonte; ambos são guardados. Pressão em `mca` tem vários zeros e alguns negativos leves. O campo `location` do objeto de device **não** é usado para pressão.
- **Vazão**: unidades mistas na fonte (`l/s`, `m³/h`, `m3/h`), 7 registros vazios e vários zeros.
- **Histórico detalhado**: para alguns medidores o endpoint retorna lista vazia; nesse caso o gráfico usa os **snapshots coletados a cada 5 min** (últimos 7 dias, até 2.016 pontos). A série é reduzida para no máximo 720 pontos por média em buckets antes de ir ao navegador.
- **Retenção**: `device_snapshots` 30 dias (`RETENTION_DEVICE_DAYS`), `pressure_snapshots` 90 dias (`RETENTION_PRESSURE_DAYS`) e `ingest_runs` 90 dias fixos. A limpeza diária usa `DELETE` no PostgREST com a chave secreta.

---

## 7) Rotas do app

| Rota | Conteúdo |
| --- | --- |
| `/` | KPIs (medidores monitorados, comunicando ≤ 6 h, sem comunicação, pontos de pressão), banner da última coleta (status, horário relativo/absoluto, aviso se > 20 min ou nunca, erro truncado) e tabela de macromedidores com busca, filtro de situação, ordenação por coluna e clique para o detalhe |
| `/medidor/[deviceId]` | Cabeçalho com código, referência, ponto, selos de comunicação/geo e link "Abrir no RUN Iguá"; cards de vazão (l/s e m³/h), pressão, consumo, última comunicação e último snapshot; card de meta; gráfico Recharts (l/s, tooltip com l/s + m³/h, linha de meta), bloco lateral com coordenadas, links e metadados e o bloco **Localização no Mapa Hídrico** (município + ponto ETA/UD mais próximo em até 1,5 km) |
| `/graficos` | Gráficos de vazão e volume por medidor |
| `/mapa` | Mapa Leaflet/OpenStreetMap centrado em Sergipe (`[-10.6, -37.3]`, zoom 8) com círculos para macromedidores, pontos de pressão coloridos por estado e camada de pontos hídricos do Mapa Hídrico (ETA, UD, captações; toggles), popups e legenda sobreposta |
| `/municipios` | Visão por município (polígonos IBGE locais) com medidores Iguá (vazão, comunicação), pontos de pressão e pontos hídricos do Mapa Hídrico agrupados, busca e filtros |
| `/pressao` | Cartões dos 5 pontos de pressão: pressão atual, mínimo de alarme, selos de estado e comunicação, máx/mín/média de 7 dias, última comunicação e links para o RUN Iguá |

Se as variáveis públicas não estiverem configuradas ou o banco falhar, todas as rotas de dados renderizam o componente `SetupNotice` com o passo a passo curto — o build de produção continua passando sem nenhuma variável de ambiente.

---

## 8) Comandos úteis

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento Next.js |
| `npm run build` | Build de produção (funciona sem env) |
| `npm run start` | Serve o build de produção |
| `npm run lint` | ESLint (config do Next 16) |
| `node --test scripts/test/` ou `npm run test:ingest` | Testes unitários de normalização |
| `DRY_RUN=1 node scripts/ingest.mjs` | Simula a coleta sem gravar (PowerShell: `$env:DRY_RUN="1"; node scripts/ingest.mjs`) |
| `node scripts/ingest.mjs` | Coleta real (requer `SUPABASE_URL` + chave secreta) |
| `node scripts/cleanup.mjs` | Limpeza real de dados antigos |
| `DRY_RUN=1 node scripts/cleanup.mjs` | Mostra apenas o plano de exclusão |

### Variáveis de ambiente

| Variável | Quem usa | Observação |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | app (browser/servidor) | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | app (browser/servidor) | Publishable ou anon key; **nunca** a Secret key |
| `SUPABASE_URL` | robô/limpeza | Project URL (fallback: `NEXT_PUBLIC_SUPABASE_URL`) |
| `SUPABASE_SERVICE_ROLE_KEY` | robô/limpeza | Secret key ou service_role legada (fallback: `SUPABASE_SECRET_KEY`) |
| `TAGO_TOKEN` | robô, Edge Function e app (servidor) | Opcional; padrão é o token público do site |
| `INGEST_KEY` | Edge Function | Opcional; se definido, exige o header `x-ingest-key` igual (secret do projeto Supabase, não vai para o app) |
| `MAPA_SUPABASE_URL` | app (servidor) | Opcional; Project URL do Supabase do Mapa Hídrico (leitura dos pontos hídricos e municípios) |
| `MAPA_SUPABASE_ANON_KEY` | app (servidor) | Opcional; Publishable/anon key do Supabase do Mapa Hídrico |
| `DRY_RUN` | robô/limpeza/Edge Function | `1`/`true`/`yes` simula sem gravar |
| `RETENTION_DEVICE_DAYS` | limpeza | Padrão 30 |
| `RETENTION_PRESSURE_DAYS` | limpeza | Padrão 90 |

---

## 9) Limitações e avisos

- A fonte é pública e não oficial para integrações: endpoints do TagoIO, nomes de campos e o token público podem mudar sem aviso. Os scripts falham de forma explícita (`ingest_runs.status = 'error'` + exit code 1) e o banner do painel mostra o erro.
- A coleta principal é feita por `pg_cron` + `pg_net` dentro do Supabase (a cada 5 min). O cron do GitHub Actions não é pontual (atrasos de horas acontecem) e fica apenas como fallback; quando o projeto Supabase está pausado por inatividade, os dois caminhos falham.
- O histórico detalhado do TagoIO cobre apenas os últimos dias (~3 dias, ~1 min) e não existe para todos os medidores; os snapshots próprios (5 min) são a fonte de longo prazo.
- Este painel é um acompanhamento de leitura e **não substitui os sistemas oficiais da DESO**.
- Sem autenticação por decisão de escopo. Para escrita, apenas o robô com a Secret key (nunca exposta no app).
