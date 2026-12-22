export type GeoStatus = "ok" | "adjusted" | "missing";
export type CommLevel = "ok" | "warn" | "off";
export type IngestStatus = "ok" | "partial" | "error";

/** Tipos de ponto hídrico do Mapa Hídrico de Sergipe (tabela water_points). */
export type WaterPointType = "ETA" | "UD" | "CAPTACAO_SUPERFICIAL" | "CAPTACAO_SUBTERRANEA";

export interface DeviceRow {
  device_id: string;
  device_name: string | null;
  ref: string | null;
  ref2: string | null;
  point_name: string | null;
  latitude: number | null;
  longitude: number | null;
  latitude_source: number | null;
  longitude_source: number | null;
  geo_status: GeoStatus | string;
  link_dashboard: string | null;
  link_dashboard2: string | null;
  link_mapa: string | null;
  last_com_at: string | null;
  last_com_raw: string | null;
  flow_rate_raw: number | null;
  flow_rate_unit: string | null;
  flow_rate_m3h: number | null;
  flow_rate_lps: number | null;
  pressure_mca: number | null;
  total_consumption_m3: number | null;
  channeld_m3: number | null;
  mean_raw: number | null;
  mean_volume_m3: number | null;
  sla_7d: number | null;
  actual_flow: number | null;
  geolocation_raw: string | null;
  source_time: string | null;
  metadata: Record<string, unknown> | null;
  first_seen_at: string;
  updated_at: string;
}

export interface DeviceSnapshotRow {
  id: number;
  device_id: string;
  captured_at: string;
  flow_rate_raw: number | null;
  flow_rate_unit: string | null;
  flow_rate_m3h: number | null;
  flow_rate_lps: number | null;
  pressure_mca: number | null;
  total_consumption_m3: number | null;
  channeld_m3: number | null;
  last_com_at: string | null;
}

export interface PressurePointRow {
  device_id: string;
  name: string | null;
  device_name_tag: string | null;
  ref: string | null;
  latitude: number | null;
  longitude: number | null;
  pressure_mca: number | null;
  pressure_min_alarm_mca: number | null;
  pressure_state: string | null;
  pressure_color: string | null;
  com_status: string | null;
  last_com_at: string | null;
  last_com_raw: string | null;
  last_input_raw: string | null;
  last_mov_raw: string | null;
  max_7d_mca: number | null;
  min_7d_mca: number | null;
  mean_7d_mca: number | null;
  link_dashboard: string | null;
  link_mapa: string | null;
  link_quality: string | null;
  source_time: string | null;
  raw: Record<string, unknown> | null;
  first_seen_at: string;
  updated_at: string;
}

export interface GoalRow {
  id: number;
  device_id: string;
  metric: "flow_lps" | "flow_m3h" | "pressure_mca" | "total_m3" | string;
  target_value: number;
  valid_from: string;
  valid_to: string | null;
  note: string | null;
  created_at: string;
}

export interface IngestRunRow {
  id: number;
  started_at: string;
  finished_at: string;
  status: IngestStatus | string;
  source_snapshot_at: string | null;
  devices_count: number;
  pressure_points_count: number;
  error_message: string | null;
}

export type LoadResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "missing-env" | "error"; message: string };

// ---------------------------------------------------------------------------
// Mapa Hídrico de Sergipe (segundo Supabase, leitura pública no servidor)
// ---------------------------------------------------------------------------

export interface MapaMunicipalityRow {
  id: string;
  name: string;
  slug: string | null;
}

export interface MapaWaterPointRow {
  id: string;
  municipality_id: string | null;
  name: string;
  code: string | null;
  type: WaterPointType;
  status: string | null;
  longitude: number | null;
  latitude: number | null;
  /** Vazão informada (m³/h); esparsa no banco. */
  flow_rate_m3h: number | null;
  /** Capacidade de projeto (m³/h); usada como vazão nominal quando não há vazão informada. */
  design_capacity_m3h: number | null;
}

export interface MapaData {
  municipalities: MapaMunicipalityRow[];
  waterPoints: MapaWaterPointRow[];
}

export type WaterPointFlowSource = "flow" | "design";

/** Ponto hídrico já pronto para a camada do /mapa (somente com coordenadas válidas). */
export interface MapWaterPoint {
  id: string;
  name: string;
  code: string;
  type: WaterPointType;
  typeLabel: string;
  status: string;
  latitude: number;
  longitude: number;
  municipalityId: string | null;
  municipalityName: string | null;
  /** Vazão nominal formatada (flow_rate_m3h ou, na falta, design_capacity_m3h). */
  flowLabel: string | null;
}

/** Contexto do Mapa Hídrico para a página de um medidor ou ponto de pressão. */
export interface MapaContextWaterPoint {
  id: string;
  name: string;
  code: string | null;
  type: WaterPointType;
  typeLabel: string;
  status: string | null;
  distanceMeters: number;
  /** flow_rate_m3h quando informado; senão design_capacity_m3h; senão null. */
  flowNominalM3h: number | null;
  flowNominalSource: WaterPointFlowSource | null;
  /** true quando o tipo indicado no ref do medidor (ETA/UD) difere do tipo do ponto do Mapa. */
  typeMismatch: boolean;
}

export interface MapaContext {
  municipality: { id: string; name: string } | null;
  waterPoint: MapaContextWaterPoint | null;
  /** false quando MAPA_SUPABASE_* não está configurado ou a consulta ao Mapa Hídrico falhou. */
  mapaAvailable: boolean;
}

// ----- Página /municipios (view models serializáveis para o componente cliente) -----

export interface MunicipalityDeviceSummary {
  device_id: string;
  display_name: string;
  ref: string;
  comm: CommLevel;
  comm_label: string;
  comm_title: string;
  last_com_label: string;
  flow_lps_label: string;
  flow_m3h_label: string;
  href: string;
}

export interface MunicipalityPressureSummary {
  device_id: string;
  name: string;
  ref: string;
  pressure_label: string;
  pressure_state_label: string;
  marker_color: string;
  com_status_label: string;
  href: string;
}

export interface MunicipalityWaterPointSummary {
  id: string;
  name: string;
  code: string;
  type: WaterPointType;
  typeLabel: string;
  status: string;
  /** Vazão nominal formatada (m³/h); null quando não informada. */
  flowNominalLabel: string | null;
  flowNominalSource: WaterPointFlowSource | null;
  /** false quando o ponto do Mapa Hídrico não tem latitude/longitude válida. */
  hasCoordinates: boolean;
}

export interface MunicipalityGroupSummary {
  key: string;
  municipalityId: string | null;
  name: string;
  mesorregiao: string | null;
  microrregiao: string | null;
  devices: MunicipalityDeviceSummary[];
  pressures: MunicipalityPressureSummary[];
  waterPoints: MunicipalityWaterPointSummary[];
  commCounts: Record<CommLevel, number>;
}

export interface MunicipalityGroupsData {
  groups: MunicipalityGroupSummary[];
  mapaAvailable: boolean;
  totalDevices: number;
  totalPressures: number;
  totalWaterPoints: number;
  /** Pontos hídricos sem municipality_id (ou com id fora dos municípios de Sergipe). */
  waterPointsWithoutMunicipality: number;
  municipalitiesTotal: number;
  municipalitiesWithDevices: number;
  municipalitiesWithWaterPoints: number;
  withoutMunicipalityDevices: number;
  withoutMunicipalityPressures: number;
}

// ---------------------------------------------------------------------------
// View models (dados já formatados no servidor quando aplicável)
// ---------------------------------------------------------------------------

export interface MacroTableRow {
  device_id: string;
  device_name: string;
  display_name: string;
  ref: string;
  locality: string;
  /** Município oficial (polígono IBGE) resolvido no servidor; fallback "Sem município". */
  municipality: string;
  point_name: string;
  flow_lps: number | null;
  flow_m3h: number | null;
  mean_lps: number | null;
  mean_volume_m3: number | null;
  pressure_mca: number | null;
  flow_lps_label: string;
  flow_m3h_label: string;
  mean_lps_label: string;
  mean_volume_label: string;
  pressure_label: string;
  last_com_label: string;
  last_com_abs_label: string;
  last_com_title: string;
  last_com_ts: number | null;
  comm: CommLevel;
  comm_label: string;
  comm_title: string;
  comm_note: string | null;
  geo_status: GeoStatus;
  geo_label: string | null;
  geo_title: string;
  href: string;
  dashboard_url: string | null;
  search: string;
}

export type PeriodKey = "1d" | "3d" | "7d";

export interface DeviceOption {
  device_id: string;
  label: string;
}

export interface FlowChartPoint {
  ts: number;
  lps: number | null;
  m3h: number | null;
  fullLabel: string;
  lpsLabel: string;
  m3hLabel: string;
}

export interface DeviceChartData {
  points: FlowChartPoint[];
  totalPoints: number;
  source: "history" | "snapshots";
  sourceLabel: string;
}

export interface HourlyVolumePoint {
  ts: number;
  label: string;
  fullLabel: string;
  volume_m3: number;
  volumeLabel: string;
}

export interface DeviceMetrics {
  volume_m3: number | null;
  avg_m3h: number | null;
  max_m3h: number | null;
  min_m3h: number | null;
  source: "official" | "computed" | "none";
}

export interface DeviceDetail {
  device: DeviceRow;
  goal: GoalRow | null;
  chart: DeviceChartData;
  metrics: DeviceMetrics;
  hourlyVolume: HourlyVolumePoint[];
  hourlySource: "official" | "computed" | "none";
  period: PeriodKey;
  devices: DeviceOption[];
}

export interface MapDeviceDbRow {
  device_id: string;
  device_name: string | null;
  ref: string | null;
  point_name: string | null;
  latitude: number | null;
  longitude: number | null;
  geo_status: string;
  flow_rate_lps: number | null;
  flow_rate_m3h: number | null;
  flow_rate_raw: number | null;
  pressure_mca: number | null;
}

export interface MapDevicePoint {
  device_id: string;
  device_name: string;
  ref: string;
  point_name: string;
  latitude: number;
  longitude: number;
  flow_lps_label: string;
  flow_m3h_label: string;
  pressure_label: string;
  href: string;
  geo_status: string;
}

export interface MapPressurePoint {
  device_id: string;
  name: string;
  ref: string;
  latitude: number;
  longitude: number;
  pressure_label: string;
  pressure_short_label: string;
  min_label: string;
  pressure_state: string | null;
  pressure_color: string | null;
  pressure_state_label: string;
  marker_color: string;
  com_status: string | null;
  com_status_label: string;
  link_dashboard: string | null;
  href: string;
}

export interface MapData {
  devices: MapDevicePoint[];
  pressures: MapPressurePoint[];
  /** Camada do Mapa Hídrico (ETA, UD e captações); vazia quando o Mapa Hídrico não está disponível. */
  waterPoints: MapWaterPoint[];
}

export interface PressureSeriesPoint {
  ts: number;
  value: number;
  fullLabel: string;
  valueLabel: string;
}

export interface PressureDetail {
  point: PressurePointRow;
  devices: DeviceOption[];
  instantMca: number | null;
  instantAt: string | null;
  instantSource: "official" | "db";
  pressureSeries: PressureSeriesPoint[];
  movingAvgSeries: PressureSeriesPoint[];
  seriesSource: "official" | "db";
  seriesSourceLabel: string;
}
