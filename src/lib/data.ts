import {
  comStatusInfo,
  dateKeySaoPaulo,
  formatDateTime,
  formatNumber,
  pressureMarkerColor,
  pressureStateInfo,
  truncateText,
} from "./format";
import { getSupabaseClient } from "./supabase";
import type {
  DeviceChartData,
  DeviceDetail,
  DeviceRow,
  DeviceSnapshotRow,
  GoalRow,
  IngestRunRow,
  LoadResult,
  MapData,
  MapDeviceDbRow,
  MapDevicePoint,
  MapPressurePoint,
  PressurePointRow,
} from "./types";

const TAGO_BASE = "https://api.68ac6688846dfa2ec3a507a3.tagoio.net";
// Token público do site RUN Iguá; pode ser sobrescrito por TAGO_TOKEN no servidor.
const TAGO_PUBLIC_TOKEN = "80e303cc-6543-4b86-98c6-e89d6453ce01";
const DETAIL_WIDGET_PATH = "/data/68094645e36400000abd1f42/68094645e36400000abd1f46";
const DETAIL_BLUEPRINT_ID = "67a26dfa61455800096cf0af";

const MISSING_ENV_MESSAGE =
  "Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (.env.local ou variáveis da Vercel).";

function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "Erro desconhecido");
  return truncateText(message, 500);
}

function missingEnv<T>(): LoadResult<T> {
  return { ok: false, reason: "missing-env", message: MISSING_ENV_MESSAGE };
}

function errorResult<T>(error: unknown): LoadResult<T> {
  return { ok: false, reason: "error", message: describeError(error) };
}

// ---------------------------------------------------------------------------
// Visão geral
// ---------------------------------------------------------------------------

export interface OverviewData {
  devices: DeviceRow[];
  pressureCount: number;
  lastRun: IngestRunRow | null;
}

export async function loadOverview(): Promise<LoadResult<OverviewData>> {
  const supabase = getSupabaseClient();
  if (!supabase) return missingEnv();

  try {
    const [devicesRes, pressureRes, runsRes] = await Promise.all([
      supabase.from("devices").select("*").order("device_name", { ascending: true }),
      supabase.from("pressure_points").select("device_id", { count: "exact", head: true }),
      supabase.from("ingest_runs").select("*").order("started_at", { ascending: false }).limit(1),
    ]);

    if (devicesRes.error) throw new Error(devicesRes.error.message);
    if (pressureRes.error) throw new Error(pressureRes.error.message);
    if (runsRes.error) throw new Error(runsRes.error.message);

    const devices = (devicesRes.data ?? []) as DeviceRow[];
    const runs = (runsRes.data ?? []) as IngestRunRow[];

    return {
      ok: true,
      data: {
        devices,
        pressureCount: pressureRes.count ?? 0,
        lastRun: runs[0] ?? null,
      },
    };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------------------
// Detalhe do medidor + histórico (TagoIO com fallback para snapshots)
// ---------------------------------------------------------------------------

interface SeriesPoint {
  ts: number;
  lps: number | null;
  m3h: number | null;
}

function round3(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function finiteOrNull(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.trim().replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Mesma regra de normalização de vazão do robô, aplicada ao histórico detalhado. */
function normalizeHistoryFlow(value: unknown, unit: unknown): { lps: number | null; m3h: number | null } {
  const v = finiteOrNull(value);
  if (v === null || typeof unit !== "string") return { lps: null, m3h: null };

  const u = unit.trim().toLowerCase().replace(/³/g, "3");
  if (u === "l/s") return { lps: round3(v), m3h: round3(v * 3.6) };
  if (u === "m3/h") return { lps: round3(v / 3.6), m3h: round3(v) };
  return { lps: null, m3h: null };
}

function normalizeHistoryRows(rows: unknown[]): SeriesPoint[] {
  const points: SeriesPoint[] = [];

  for (const item of rows) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (row.variable !== undefined && row.variable !== "flow_rate") continue;

    const ts = typeof row.time === "string" ? Date.parse(row.time) : Number.NaN;
    if (!Number.isFinite(ts)) continue;

    const flow = normalizeHistoryFlow(row.value, row.unit);
    if (flow.lps === null) continue;

    points.push({ ts, lps: flow.lps, m3h: flow.m3h });
  }

  points.sort((a, b) => a.ts - b.ts);
  return points;
}

async function fetchDetailedHistory(deviceId: string): Promise<SeriesPoint[]> {
  try {
    const query = new URLSearchParams({
      "blueprint_devices[0][id]": DETAIL_BLUEPRINT_ID,
      "blueprint_devices[0][origin]": deviceId,
      "blueprint_devices[0][bucket]": deviceId,
    });

    const res = await fetch(`${TAGO_BASE}${DETAIL_WIDGET_PATH}?${query.toString()}`, {
      headers: {
        token: process.env.TAGO_TOKEN?.trim() || TAGO_PUBLIC_TOKEN,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(20000),
      next: { revalidate: 300 },
    });

    if (!res.ok) return [];

    const payload: unknown = await res.json();
    const content = (payload as { result?: { content?: Array<{ result?: unknown }> } })?.result?.content;
    const rows = Array.isArray(content) ? content[0]?.result : undefined;
    if (!Array.isArray(rows)) return [];

    return normalizeHistoryRows(rows);
  } catch {
    // Histórico detalhado é opcional: qualquer falha cai para os snapshots do banco.
    return [];
  }
}

function normalizeSnapshotSeries(rows: DeviceSnapshotRow[]): SeriesPoint[] {
  const points: SeriesPoint[] = [];
  for (const row of rows) {
    const ts = row.captured_at ? Date.parse(row.captured_at) : Number.NaN;
    const lps = finiteOrNull(row.flow_rate_lps);
    if (!Number.isFinite(ts) || lps === null) continue;
    points.push({ ts, lps, m3h: finiteOrNull(row.flow_rate_m3h) });
  }
  points.sort((a, b) => a.ts - b.ts);
  return points;
}

/** Reduz a série para no máximo `maxPoints`, fazendo média por bucket. */
export function downsampleSeries<T extends SeriesPoint>(points: T[], maxPoints = 720): T[] {
  if (points.length <= maxPoints) return points;
  const bucketSize = Math.ceil(points.length / maxPoints);
  const result: T[] = [];

  for (let i = 0; i < points.length; i += bucketSize) {
    const chunk = points.slice(i, i + bucketSize);
    let sumTs = 0;
    let sumLps = 0;
    let countLps = 0;
    let sumM3h = 0;
    let countM3h = 0;

    for (const point of chunk) {
      sumTs += point.ts;
      if (point.lps !== null) {
        sumLps += point.lps;
        countLps += 1;
      }
      if (point.m3h !== null) {
        sumM3h += point.m3h;
        countM3h += 1;
      }
    }

    result.push({
      ...chunk[0],
      ts: Math.round(sumTs / chunk.length),
      lps: countLps > 0 ? round3(sumLps / countLps) : null,
      m3h: countM3h > 0 ? round3(sumM3h / countM3h) : null,
    });
  }

  return result;
}

function toChartData(series: SeriesPoint[], source: "history" | "snapshots"): DeviceChartData {
  const downsampled = downsampleSeries(series, 720);
  return {
    points: downsampled.map((point) => {
      const iso = new Date(point.ts).toISOString();
      return {
        ts: point.ts,
        lps: point.lps,
        m3h: point.m3h,
        fullLabel: formatDateTime(iso),
        lpsLabel: formatNumber(point.lps, 2),
        m3hLabel: formatNumber(point.m3h, 2),
      };
    }),
    totalPoints: series.length,
    source,
    sourceLabel:
      source === "history"
        ? "Histórico detalhado Iguá (~1 min, últimos dias)"
        : "Histórico coletado (5 min)",
  };
}

export async function loadDeviceDetail(
  deviceId: string,
): Promise<LoadResult<DeviceDetail | null>> {
  const supabase = getSupabaseClient();
  if (!supabase) return missingEnv();

  try {
    const { data: deviceData, error: deviceError } = await supabase
      .from("devices")
      .select("*")
      .eq("device_id", deviceId)
      .maybeSingle();

    if (deviceError) throw new Error(deviceError.message);
    if (!deviceData) return { ok: true, data: null };
    const device = deviceData as DeviceRow;

    const now = new Date();
    const today = dateKeySaoPaulo(now);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const goalQuery = supabase
      .from("goals")
      .select("*")
      .eq("device_id", deviceId)
      .eq("metric", "flow_lps")
      .lte("valid_from", today)
      .or(`valid_to.is.null,valid_to.gte.${today}`)
      .order("valid_from", { ascending: false })
      .limit(1)
      .maybeSingle();

    const snapshotsQuery = supabase
      .from("device_snapshots")
      .select("*")
      .eq("device_id", deviceId)
      .gte("captured_at", sevenDaysAgo)
      .order("captured_at", { ascending: true })
      .limit(2016);

    const [goalRes, snapshotsRes, historyPoints] = await Promise.all([
      goalQuery,
      snapshotsQuery,
      fetchDetailedHistory(deviceId),
    ]);

    if (goalRes.error) throw new Error(goalRes.error.message);
    if (snapshotsRes.error) throw new Error(snapshotsRes.error.message);

    const goal = (goalRes.data ?? null) as GoalRow | null;
    const snapshots = (snapshotsRes.data ?? []) as DeviceSnapshotRow[];

    const usingHistory = historyPoints.length > 0;
    const series = usingHistory ? historyPoints : normalizeSnapshotSeries(snapshots);
    const chart = toChartData(series, usingHistory ? "history" : "snapshots");

    return { ok: true, data: { device, goal, chart } };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------------------
// Mapa
// ---------------------------------------------------------------------------

function toCoord(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function validLatLon(lat: number | null, lon: number | null): { lat: number; lon: number } | null {
  if (lat === null || lon === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  if (lat === 0 && lon === 0) return null;
  return { lat, lon };
}

// ---------------------------------------------------------------------------
// Pressão
// ---------------------------------------------------------------------------

export async function loadPressurePoints(): Promise<LoadResult<PressurePointRow[]>> {
  const supabase = getSupabaseClient();
  if (!supabase) return missingEnv();

  try {
    const { data, error } = await supabase
      .from("pressure_points")
      .select("*")
      .order("name", { ascending: true });

    if (error) throw new Error(error.message);
    return { ok: true, data: (data ?? []) as PressurePointRow[] };
  } catch (error) {
    return errorResult(error);
  }
}

export async function loadMapData(): Promise<LoadResult<MapData>> {
  const supabase = getSupabaseClient();
  if (!supabase) return missingEnv();

  try {
    const [devicesRes, pressuresRes] = await Promise.all([
      supabase
        .from("devices")
        .select(
          "device_id, device_name, ref, point_name, latitude, longitude, geo_status, flow_rate_lps, flow_rate_m3h, pressure_mca",
        )
        .not("latitude", "is", null)
        .not("longitude", "is", null)
        .neq("geo_status", "missing")
        .order("device_name", { ascending: true }),
      supabase.from("pressure_points").select("*").order("name", { ascending: true }),
    ]);

    if (devicesRes.error) throw new Error(devicesRes.error.message);
    if (pressuresRes.error) throw new Error(pressuresRes.error.message);

    const deviceRows = (devicesRes.data ?? []) as MapDeviceDbRow[];
    const pressureRows = (pressuresRes.data ?? []) as PressurePointRow[];

    const devices: MapDevicePoint[] = [];
    for (const row of deviceRows) {
      const coords = validLatLon(toCoord(row.latitude), toCoord(row.longitude));
      if (!coords) continue;
      devices.push({
        device_id: row.device_id,
        device_name: row.device_name?.trim() || "Sem código",
        ref: row.ref?.trim() || "",
        point_name: row.point_name?.trim() || "",
        latitude: coords.lat,
        longitude: coords.lon,
        flow_lps_label: formatNumber(row.flow_rate_lps, 2),
        flow_m3h_label: formatNumber(row.flow_rate_m3h, 2),
        pressure_label: formatNumber(row.pressure_mca, 2),
        href: `/medidor/${encodeURIComponent(row.device_id)}`,
        geo_status: row.geo_status,
      });
    }

    const pressures: MapPressurePoint[] = [];
    for (const row of pressureRows) {
      const coords = validLatLon(toCoord(row.latitude), toCoord(row.longitude));
      if (!coords) continue;
      pressures.push({
        device_id: row.device_id,
        name: row.name?.trim() || row.device_id,
        ref: row.ref?.trim() || "",
        latitude: coords.lat,
        longitude: coords.lon,
        pressure_label: formatNumber(row.pressure_mca, 2),
        min_label: formatNumber(row.pressure_min_alarm_mca, 2),
        pressure_state: row.pressure_state,
        pressure_color: row.pressure_color,
        pressure_state_label: pressureStateInfo(row.pressure_state).label,
        marker_color: pressureMarkerColor(row.pressure_color, row.pressure_state),
        com_status: row.com_status,
        com_status_label: comStatusInfo(row.com_status).label,
        link_dashboard: row.link_dashboard?.trim() || null,
      });
    }

    return { ok: true, data: { devices, pressures } };
  } catch (error) {
    return errorResult(error);
  }
}
