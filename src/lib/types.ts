export type GeoStatus = "ok" | "adjusted" | "missing";
export type CommLevel = "ok" | "warn" | "off";
export type IngestStatus = "ok" | "partial" | "error";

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
// View models (dados já formatados no servidor quando aplicável)
// ---------------------------------------------------------------------------

export interface MacroTableRow {
  device_id: string;
  device_name: string;
  display_name: string;
  ref: string;
  locality: string;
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
