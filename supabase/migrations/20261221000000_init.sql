-- ============================================================================
-- MVP Monitoramento Iguá / DESO — schema inicial (idempotente)
-- Rodar no SQL Editor do Supabase (ou `supabase db push`).
-- Leitura pública (anon/authenticated); escrita apenas via service_role (robô).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- devices: estado mais recente de cada macromedidor
-- ----------------------------------------------------------------------------
create table if not exists public.devices (
  device_id text primary key,
  device_name text,
  ref text,
  ref2 text,
  point_name text,
  latitude double precision,
  longitude double precision,
  latitude_source double precision,
  longitude_source double precision,
  geo_status text not null default 'missing'
    constraint devices_geo_status_check check (geo_status in ('ok', 'adjusted', 'missing')),
  link_dashboard text,
  link_dashboard2 text,
  link_mapa text,
  last_com_at timestamptz,
  last_com_raw text,
  flow_rate_raw numeric,
  flow_rate_unit text,
  flow_rate_m3h numeric,
  flow_rate_lps numeric,
  pressure_mca numeric,
  total_consumption_m3 numeric,
  channeld_m3 numeric,
  mean_raw numeric,
  mean_volume_m3 numeric,
  sla_7d numeric,
  actual_flow numeric,
  geolocation_raw text,
  source_time timestamptz,
  metadata jsonb,
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- device_snapshots: histórico coletado a cada 5 min
-- ----------------------------------------------------------------------------
create table if not exists public.device_snapshots (
  id bigint generated always as identity primary key,
  device_id text not null references public.devices (device_id) on delete cascade,
  captured_at timestamptz not null,
  flow_rate_raw numeric,
  flow_rate_unit text,
  flow_rate_m3h numeric,
  flow_rate_lps numeric,
  pressure_mca numeric,
  total_consumption_m3 numeric,
  channeld_m3 numeric,
  last_com_at timestamptz,
  constraint device_snapshots_device_captured_key unique (device_id, captured_at)
);

create index if not exists device_snapshots_device_captured_idx
  on public.device_snapshots (device_id, captured_at desc);

create index if not exists device_snapshots_captured_at_idx
  on public.device_snapshots (captured_at);

-- ----------------------------------------------------------------------------
-- pressure_points: estado atual dos pontos de pressão
-- ----------------------------------------------------------------------------
create table if not exists public.pressure_points (
  device_id text primary key,
  name text,
  device_name_tag text,
  ref text,
  latitude double precision,
  longitude double precision,
  pressure_mca numeric,
  pressure_min_alarm_mca numeric,
  pressure_state text,
  pressure_color text,
  com_status text,
  last_com_at timestamptz,
  last_com_raw text,
  last_input_raw text,
  last_mov_raw text,
  max_7d_mca numeric,
  min_7d_mca numeric,
  mean_7d_mca numeric,
  link_dashboard text,
  link_mapa text,
  link_quality text,
  source_time timestamptz,
  raw jsonb,
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- pressure_snapshots: histórico dos pontos de pressão
-- ----------------------------------------------------------------------------
create table if not exists public.pressure_snapshots (
  id bigint generated always as identity primary key,
  device_id text not null references public.pressure_points (device_id) on delete cascade,
  captured_at timestamptz not null,
  pressure_mca numeric,
  pressure_state text,
  com_status text,
  constraint pressure_snapshots_device_captured_key unique (device_id, captured_at)
);

create index if not exists pressure_snapshots_device_captured_idx
  on public.pressure_snapshots (device_id, captured_at desc);

-- ----------------------------------------------------------------------------
-- goals: metas (criada vazia; suporta metas futuras por device/métrica)
-- ----------------------------------------------------------------------------
create table if not exists public.goals (
  id bigint generated always as identity primary key,
  device_id text not null references public.devices (device_id) on delete cascade,
  metric text not null default 'flow_lps'
    constraint goals_metric_check check (metric in ('flow_lps', 'flow_m3h', 'pressure_mca', 'total_m3')),
  target_value numeric not null,
  valid_from date not null default current_date,
  valid_to date,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists goals_device_metric_idx
  on public.goals (device_id, metric);

-- ----------------------------------------------------------------------------
-- ingest_runs: monitoramento de cada execução do robô
-- ----------------------------------------------------------------------------
create table if not exists public.ingest_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  status text not null
    constraint ingest_runs_status_check check (status in ('ok', 'partial', 'error')),
  source_snapshot_at timestamptz,
  devices_count integer not null default 0,
  pressure_points_count integer not null default 0,
  error_message text
);

create index if not exists ingest_runs_started_at_idx
  on public.ingest_runs (started_at desc);

-- ----------------------------------------------------------------------------
-- Row Level Security: leitura pública; sem policies de escrita para
-- anon/authenticated. O service_role ignora RLS e é usado apenas pelo robô.
-- ----------------------------------------------------------------------------
alter table public.devices enable row level security;
alter table public.device_snapshots enable row level security;
alter table public.pressure_points enable row level security;
alter table public.pressure_snapshots enable row level security;
alter table public.goals enable row level security;
alter table public.ingest_runs enable row level security;

drop policy if exists "Leitura pública" on public.devices;
create policy "Leitura pública" on public.devices
  for select to anon, authenticated using (true);

drop policy if exists "Leitura pública" on public.device_snapshots;
create policy "Leitura pública" on public.device_snapshots
  for select to anon, authenticated using (true);

drop policy if exists "Leitura pública" on public.pressure_points;
create policy "Leitura pública" on public.pressure_points
  for select to anon, authenticated using (true);

drop policy if exists "Leitura pública" on public.pressure_snapshots;
create policy "Leitura pública" on public.pressure_snapshots
  for select to anon, authenticated using (true);

drop policy if exists "Leitura pública" on public.goals;
create policy "Leitura pública" on public.goals
  for select to anon, authenticated using (true);

drop policy if exists "Leitura pública" on public.ingest_runs;
create policy "Leitura pública" on public.ingest_runs
  for select to anon, authenticated using (true);

-- ----------------------------------------------------------------------------
-- Grants
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select on table
  public.devices,
  public.device_snapshots,
  public.pressure_points,
  public.pressure_snapshots,
  public.goals,
  public.ingest_runs
to anon, authenticated;

grant all on table
  public.devices,
  public.device_snapshots,
  public.pressure_points,
  public.pressure_snapshots,
  public.goals,
  public.ingest_runs
to service_role;

grant usage, select on all sequences in schema public to service_role;
