import {
  comStatusInfo,
  dateKeySaoPaulo,
  formatDateTime,
  formatHourLabel,
  formatNumber,
  pressureMarkerColor,
  pressureStateInfo,
  truncateText,
} from "./format";
import { buildMapWaterPoints, loadMapaData } from "./mapa";
import { getSupabaseClient } from "./supabase";
import type {
  DeviceChartData,
  DeviceDetail,
  DeviceMetrics,
  DeviceOption,
  DeviceRow,
  DeviceSnapshotRow,
  GoalRow,
  HourlyVolumePoint,
  IngestRunRow,
  LoadResult,
  MapData,
  MapDeviceDbRow,
  MapDevicePoint,
  MapPressurePoint,
  PeriodKey,
  PressureDetail,
  PressurePointRow,
  PressureSeriesPoint,
} from "./types";

const TAGO_BASE = "https://api.68ac6688846dfa2ec3a507a3.tagoio.net";
// Token público do site RUN Iguá; pode ser sobrescrito por TAGO_TOKEN no servidor.
const TAGO_PUBLIC_TOKEN = "80e303cc-6543-4b86-98c6-e89d6453ce01";

// Painel oficial "Macromedidores - Takeover points" (RUN Iguá).
const TAKEOVER_DASH = "67c5eae1b53f5a000a3bce38";
const TAKEOVER_BLUEPRINT = "67a26dfa61455800096cf0af";
const W_FLOW_CHART = "67c5eae1b53f5a000a3bce39";
const W_VOLUME_SUM = "67c5eae1b53f5a000a3bce3a";
const W_FLOW_MAX = "67c5eae1b53f5a000a3bce3b";
const W_FLOW_MIN = "67c5eae1b53f5a000a3bce3c";
const W_VOLUME_BARS = "67c5eae1b53f5a000a3bce41";
const W_FLOW_AVG = "67c5eae1b53f5a000a3bce42";

// Widget antigo (fallback quando o Takeover não devolve dados).
const LEGACY_DETAIL_DASH = "68094645e36400000abd1f42";
const LEGACY_DETAIL_WIDGET = "68094645e36400000abd1f46";
const LEGACY_DETAIL_BLUEPRINT = "67a26dfa614558000096cf0af";

// Painel oficial de pressão.
const PRESSURE_DASH = "6807a079089c37000acb3cff";
const PRESSURE_BLUEPRINT = "613a61f82f69160018b47e26";
const W_PRESSURE_CHART = "6807a079089c37000acb3d00";
const W_PRESSURE_LATEST = "6807a079089c37000acb3d01";
const W_PRESSURE_MOVAVG = "6807a079089c37000acb3d02";

const MISSING_ENV_MESSAGE =
  "Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (.env.local ou variáveis da Vercel).";

const DAY_MS = 24 * 60 * 60 * 1000;
const SAO_PAULO_OFFSET_MS = 3 * 60 * 60 * 1000; // America/Sao_Paulo (GMT-3, sem horário de verão)

export const PERIOD_OPTIONS: { key: PeriodKey; label: string; days: number }[] = [
  { key: "1d", label: "1 dia", days: 1 },
  { key: "3d", label: "3 dias", days: 3 },
  { key: "7d", label: "1 semana", days: 7 },
];

export function parsePeriod(value: string | string[] | undefined | null): PeriodKey {
  const first = Array.isArray(value) ? value[0] : value;
  return first === "1d" || first === "3d" || first === "7d" ? first : "7d";
}

function periodDays(period: PeriodKey): number {
  return PERIOD_OPTIONS.find((option) => option.key === period)?.days ?? 7;
}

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Regra única de vazão: o valor numérico de `flow_rate` é SEMPRE m³/h, mesmo quando a
 * fonte rotula "l/s" (rótulo inconsistente em parte dos registros). l/s = m³/h ÷ 3,6.
 */
function flowFromRaw(rawValue: number): { m3h: number; lps: number } {
  const m3h = round3(rawValue);
  return { m3h, lps: round3(rawValue / 3.6) };
}

/** Corrige em memória linhas antigas gravadas com a regra errada de unidade. */
function correctDeviceFlow(device: DeviceRow): DeviceRow {
  const raw = finiteOrNull(device.flow_rate_raw);
  if (raw === null) return device;
  const flow = flowFromRaw(raw);
  return { ...device, flow_rate_m3h: flow.m3h, flow_rate_lps: flow.lps };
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

    const devices = ((devicesRes.data ?? []) as DeviceRow[]).map(correctDeviceFlow);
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

/**
 * Sugere um macromedidor padrão para abrir já com gráficos: prefere o medidor com vazão
 * positiva e comunicação mais recente; se não houver, cai para o primeiro cadastrado.
 */
export async function loadDefaultDeviceId(): Promise<LoadResult<string | null>> {
  const supabase = getSupabaseClient();
  if (!supabase) return missingEnv();

  try {
    const positive = await supabase
      .from("devices")
      .select("device_id")
      .gt("flow_rate_raw", 0)
      .order("last_com_at", { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    if (positive.error) throw new Error(positive.error.message);
    if (positive.data?.device_id) return { ok: true, data: String(positive.data.device_id) };

    const anyDevice = await supabase
      .from("devices")
      .select("device_id")
      .order("device_name", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (anyDevice.error) throw new Error(anyDevice.error.message);
    return { ok: true, data: anyDevice.data?.device_id ? String(anyDevice.data.device_id) : null };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------------------
// TagoIO (widgets oficiais) com retentativa
// ---------------------------------------------------------------------------

type TagoRow = Record<string, unknown>;

function tagoHeaders(): Record<string, string> {
  return {
    token: process.env.TAGO_TOKEN?.trim() || TAGO_PUBLIC_TOKEN,
    Accept: "application/json",
  };
}

function extractTagoRows(payload: unknown): TagoRow[] {
  const content = (payload as { result?: { content?: unknown } })?.result?.content;
  if (!Array.isArray(content)) return [];
  const rows: TagoRow[] = [];
  for (const segment of content) {
    const result = (segment as { result?: unknown })?.result;
    if (!Array.isArray(result)) continue;
    for (const item of result) {
      if (item && typeof item === "object") rows.push(item as TagoRow);
    }
  }
  return rows;
}

interface TagoWidgetRequest {
  dash: string;
  widget: string;
  blueprint: string;
  deviceId: string;
  extra?: Record<string, string>;
  attempts?: number;
  timeoutMs?: number;
}

async function fetchTagoRows(request: TagoWidgetRequest): Promise<TagoRow[]> {
  const attempts = request.attempts ?? 2;
  let rows: TagoRow[] = [];

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const query = new URLSearchParams({
        "blueprint_devices[0][id]": request.blueprint,
        "blueprint_devices[0][origin]": request.deviceId,
        "blueprint_devices[0][bucket]": request.deviceId,
        ...(request.extra ?? {}),
      });
      const response = await fetch(
        `${TAGO_BASE}/data/${request.dash}/${request.widget}?${query.toString()}`,
        {
          headers: tagoHeaders(),
          signal: AbortSignal.timeout(request.timeoutMs ?? 15000),
          cache: "no-store",
        },
      );
      rows = response.ok ? extractTagoRows(await response.json()) : [];
    } catch {
      rows = [];
    }
    if (rows.length > 0) return rows;
    if (attempt < attempts - 1) await sleep(350);
  }

  return rows;
}

function overwriteRange(
  startMs: number,
  endMs: number,
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    "overwrite[start_date]": new Date(startMs).toISOString(),
    "overwrite[end_date]": new Date(endMs).toISOString(),
    "overwrite[timezone]": "America/Sao_Paulo",
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// Séries de vazão
// ---------------------------------------------------------------------------

interface SeriesPoint {
  ts: number;
  lps: number | null;
  m3h: number | null;
}

function normalizeFlowRows(rows: TagoRow[]): SeriesPoint[] {
  const points: SeriesPoint[] = [];

  for (const row of rows) {
    if (row.variable !== undefined && row.variable !== "flow_rate") continue;
    const ts = typeof row.time === "string" ? Date.parse(row.time) : Number.NaN;
    const value = finiteOrNull(row.value);
    if (!Number.isFinite(ts) || value === null) continue;
    const flow = flowFromRaw(value);
    points.push({ ts, lps: flow.lps, m3h: flow.m3h });
  }

  points.sort((a, b) => a.ts - b.ts);
  return points;
}

async function fetchOfficialFlowSeries(
  deviceId: string,
  startMs: number,
  endMs: number,
): Promise<SeriesPoint[]> {
  const takeoverRows = await fetchTagoRows({
    dash: TAKEOVER_DASH,
    widget: W_FLOW_CHART,
    blueprint: TAKEOVER_BLUEPRINT,
    deviceId,
    extra: overwriteRange(startMs, endMs),
    attempts: 2,
    timeoutMs: 18000,
  });
  let points = normalizeFlowRows(takeoverRows);

  if (points.length === 0) {
    const legacyRows = await fetchTagoRows({
      dash: LEGACY_DETAIL_DASH,
      widget: LEGACY_DETAIL_WIDGET,
      blueprint: LEGACY_DETAIL_BLUEPRINT,
      deviceId,
      extra: overwriteRange(startMs, endMs),
      attempts: 1,
      timeoutMs: 12000,
    });
    points = normalizeFlowRows(legacyRows);
  }

  const margin = 5 * 60 * 1000;
  return points.filter((point) => point.ts >= startMs - margin && point.ts <= endMs + margin);
}

function normalizeSnapshotSeries(rows: DeviceSnapshotRow[], startMs: number, endMs: number): SeriesPoint[] {
  const points: SeriesPoint[] = [];
  for (const row of rows) {
    const ts = row.captured_at ? Date.parse(row.captured_at) : Number.NaN;
    if (!Number.isFinite(ts) || ts < startMs || ts > endMs) continue;

    // O bruto é sempre m³/h e tem prioridade sobre valores antigos possivelmente errados.
    let m3h = finiteOrNull(row.flow_rate_raw);
    if (m3h === null) m3h = finiteOrNull(row.flow_rate_m3h);
    if (m3h === null) {
      const lps = finiteOrNull(row.flow_rate_lps);
      if (lps !== null) m3h = lps * 3.6;
    }
    if (m3h === null) continue;

    const flow = flowFromRaw(m3h);
    points.push({ ts, lps: flow.lps, m3h: flow.m3h });
  }
  points.sort((a, b) => a.ts - b.ts);
  return points;
}

/** Reduz a série para no máximo `maxPoints`, fazendo média por bucket dos campos numéricos. */
export function downsampleSeries<T extends { ts: number }>(points: T[], maxPoints = 720): T[] {
  if (points.length <= maxPoints) return points;
  const bucketSize = Math.ceil(points.length / maxPoints);
  const result: T[] = [];

  for (let i = 0; i < points.length; i += bucketSize) {
    const chunk = points.slice(i, i + bucketSize);
    let sumTs = 0;
    for (const point of chunk) sumTs += point.ts;

    const merged: Record<string, unknown> = {
      ...(chunk[0] as unknown as Record<string, unknown>),
    };
    merged.ts = Math.round(sumTs / chunk.length);

    const numericKeys = new Set<string>();
    for (const point of chunk) {
      for (const [key, value] of Object.entries(point as unknown as Record<string, unknown>)) {
        if (key === "ts") continue;
        if (typeof value === "number" && Number.isFinite(value)) numericKeys.add(key);
      }
    }
    for (const key of numericKeys) {
      let sum = 0;
      let count = 0;
      for (const point of chunk) {
        const value = (point as unknown as Record<string, unknown>)[key];
        if (typeof value === "number" && Number.isFinite(value)) {
          sum += value;
          count += 1;
        }
      }
      if (count > 0) merged[key] = round3(sum / count);
    }

    result.push(merged as unknown as T);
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
        ? "Painel oficial RUN Iguá (Takeover) · leituras ~1 min"
        : "Histórico coletado localmente (a cada 5 min)",
  };
}

// ---------------------------------------------------------------------------
// KPIs e volume horário
// ---------------------------------------------------------------------------

async function fetchOfficialScalar(
  deviceId: string,
  widget: string,
  startMs: number,
  endMs: number,
): Promise<number | null> {
  const rows = await fetchTagoRows({
    dash: TAKEOVER_DASH,
    widget,
    blueprint: TAKEOVER_BLUEPRINT,
    deviceId,
    extra: overwriteRange(startMs, endMs),
    attempts: 2,
    timeoutMs: 15000,
  });
  if (rows.length === 0) return null;
  return finiteOrNull(rows[0].value);
}

function wallClockParts(value: string): { label: string; fullLabel: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})(?::(\d{2}))?/.exec(value);
  if (!match) return { label: "", fullLabel: "" };
  const [, year, month, day, hour, minute] = match;
  const hh = hour ?? "00";
  return {
    label: `${day}/${month} ${hh}h`,
    fullLabel: `${day}/${month}/${year} às ${hh}:${minute ?? "00"}`,
  };
}

async function fetchOfficialHourlyBars(
  deviceId: string,
  startMs: number,
  endMs: number,
): Promise<HourlyVolumePoint[]> {
  const rows = await fetchTagoRows({
    dash: TAKEOVER_DASH,
    widget: W_VOLUME_BARS,
    blueprint: TAKEOVER_BLUEPRINT,
    deviceId,
    extra: overwriteRange(startMs, endMs, { "overwrite[interval]": "hour" }),
    attempts: 2,
    timeoutMs: 15000,
  });

  const points: HourlyVolumePoint[] = [];
  for (const row of rows) {
    const time = typeof row.time === "string" ? row.time : "";
    const ts = time ? Date.parse(time) : Number.NaN;
    const raw = finiteOrNull(row.value);
    if (!Number.isFinite(ts) || raw === null) continue;
    const volume = raw / 4; // fórmula oficial do widget: $VALUE$/4 (m³/hora)
    const parts = wallClockParts(time);
    points.push({
      ts,
      label: parts.label || formatHourLabel(ts),
      fullLabel: parts.fullLabel || formatDateTime(new Date(ts).toISOString()),
      volume_m3: round3(volume),
      volumeLabel: formatNumber(volume, 2),
    });
  }

  points.sort((a, b) => a.ts - b.ts);
  return points;
}

interface ComputedMetrics {
  volume_m3: number | null;
  avg_m3h: number | null;
  max_m3h: number | null;
  min_m3h: number | null;
  hourly: HourlyVolumePoint[];
  hasData: boolean;
}

function localHourStart(ts: number): number {
  const localMs = ts - SAO_PAULO_OFFSET_MS;
  const hourStartLocal = Math.floor(localMs / 3600000) * 3600000;
  return hourStartLocal + SAO_PAULO_OFFSET_MS;
}

function computeFromSeries(series: SeriesPoint[], startMs: number, endMs: number): ComputedMetrics {
  const inRange = series.filter(
    (point): point is SeriesPoint & { m3h: number } =>
      point.ts >= startMs && point.ts <= endMs && point.m3h !== null,
  );
  if (inRange.length === 0) {
    return { volume_m3: null, avg_m3h: null, max_m3h: null, min_m3h: null, hourly: [], hasData: false };
  }

  let sum = 0;
  let max = -Infinity;
  let min = Infinity;
  for (const point of inRange) {
    sum += point.m3h;
    if (point.m3h > max) max = point.m3h;
    if (point.m3h < min) min = point.m3h;
  }

  let volume = 0;
  let hasSegment = false;
  const buckets = new Map<number, number>();
  for (let i = 1; i < inRange.length; i += 1) {
    const previous = inRange[i - 1];
    const current = inRange[i];
    const dtMs = current.ts - previous.ts;
    if (dtMs <= 0) continue;
    // Lacunas longas (> 2 h) não entram na integração para não inventar volume.
    if (dtMs > 2 * 3600000) continue;
    hasSegment = true;
    const volumePart = ((previous.m3h + current.m3h) / 2) * (dtMs / 3600000);
    volume += volumePart;
    const bucket = localHourStart(previous.ts + dtMs / 2);
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + volumePart);
  }

  const hourly: HourlyVolumePoint[] = [...buckets.entries()]
    .map(([ts, bucketVolume]) => ({
      ts,
      label: formatHourLabel(ts),
      fullLabel: formatDateTime(new Date(ts).toISOString()),
      volume_m3: round3(bucketVolume),
      volumeLabel: formatNumber(bucketVolume, 2),
    }))
    .sort((a, b) => a.ts - b.ts);

  return {
    volume_m3: hasSegment ? round3(volume) : null,
    avg_m3h: round3(sum / inRange.length),
    max_m3h: round3(max),
    min_m3h: round3(min),
    hourly,
    hasData: true,
  };
}

// ---------------------------------------------------------------------------
// Detalhe do medidor
// ---------------------------------------------------------------------------

function toDeviceOptions(
  rows: Array<{ device_id: string; device_name: string | null; point_name: string | null; ref: string | null }>,
): DeviceOption[] {
  return rows.map((row) => {
    const name = row.device_name?.trim() || "Sem código";
    const ref = row.ref?.trim();
    const point = row.point_name?.trim();
    const detail = ref || point;
    return {
      device_id: row.device_id,
      label: detail ? `${name} — ${detail}` : name,
    };
  });
}

export async function loadDeviceDetail(
  deviceId: string,
  period: PeriodKey = "7d",
): Promise<LoadResult<DeviceDetail | null>> {
  const supabase = getSupabaseClient();
  if (!supabase) return missingEnv();

  try {
    const endMs = Date.now();
    const startMs = endMs - periodDays(period) * DAY_MS;
    const now = new Date(endMs);
    const today = dateKeySaoPaulo(now);
    const sevenDaysAgo = new Date(endMs - 7 * DAY_MS).toISOString();

    const deviceQuery = supabase.from("devices").select("*").eq("device_id", deviceId).maybeSingle();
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
    const devicesQuery = supabase
      .from("devices")
      .select("device_id, device_name, point_name, ref")
      .order("device_name", { ascending: true });

    const [
      deviceRes,
      goalRes,
      snapshotsRes,
      devicesRes,
      officialSeries,
      volumeRaw,
      avgRaw,
      maxRaw,
      minRaw,
      officialBars,
    ] = await Promise.all([
      deviceQuery,
      goalQuery,
      snapshotsQuery,
      devicesQuery,
      fetchOfficialFlowSeries(deviceId, startMs, endMs),
      fetchOfficialScalar(deviceId, W_VOLUME_SUM, startMs, endMs),
      fetchOfficialScalar(deviceId, W_FLOW_AVG, startMs, endMs),
      fetchOfficialScalar(deviceId, W_FLOW_MAX, startMs, endMs),
      fetchOfficialScalar(deviceId, W_FLOW_MIN, startMs, endMs),
      fetchOfficialHourlyBars(deviceId, startMs, endMs),
    ]);

    if (deviceRes.error) throw new Error(deviceRes.error.message);
    if (goalRes.error) throw new Error(goalRes.error.message);
    if (snapshotsRes.error) throw new Error(snapshotsRes.error.message);
    if (!deviceRes.data) return { ok: true, data: null };

    const device = correctDeviceFlow(deviceRes.data as DeviceRow);
    const goal = (goalRes.data ?? null) as GoalRow | null;
    const snapshots = (snapshotsRes.data ?? []) as DeviceSnapshotRow[];
    const devices = toDeviceOptions(
      (devicesRes.data ?? []) as Array<{
        device_id: string;
        device_name: string | null;
        point_name: string | null;
        ref: string | null;
      }>,
    );

    const snapshotSeries = normalizeSnapshotSeries(snapshots, startMs, endMs);
    const usingHistory = officialSeries.length > 0;
    const series = usingHistory ? officialSeries : snapshotSeries;
    const chart = toChartData(series, usingHistory ? "history" : "snapshots");

    // KPIs: widgets oficiais (fórmulas do painel Takeover) com fallback calculado da série.
    const volumeScalar = volumeRaw !== null ? round3(volumeRaw * 0.25) : null; // $VALUE$*0.25 (m³)
    const computed = computeFromSeries(series, startMs, endMs);
    const hasOfficialKpi =
      volumeScalar !== null || avgRaw !== null || maxRaw !== null || minRaw !== null;

    const metrics: DeviceMetrics = {
      volume_m3: volumeScalar !== null ? volumeScalar : computed.volume_m3,
      avg_m3h: avgRaw !== null ? round3(avgRaw) : computed.avg_m3h,
      max_m3h: maxRaw !== null ? round3(maxRaw) : computed.max_m3h,
      min_m3h: minRaw !== null ? round3(minRaw) : computed.min_m3h,
      source: hasOfficialKpi ? "official" : computed.hasData ? "computed" : "none",
    };

    const hourlyVolume = officialBars.length > 0 ? officialBars : computed.hourly;
    const hourlySource: DeviceDetail["hourlySource"] =
      officialBars.length > 0 ? "official" : computed.hourly.length > 0 ? "computed" : "none";

    return {
      ok: true,
      data: {
        device,
        goal,
        chart,
        metrics,
        hourlyVolume,
        hourlySource,
        period,
        devices,
      },
    };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------------------
// Pressão (lista, mapa e detalhe)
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

/** Cor do marcador: o estado (pressure_state) é a fonte confiável; a cor só entra se não houver estado. */
function pressureColorFor(state: string | null | undefined, color: string | null | undefined): string {
  const normalizedState = (state ?? "").trim().toLowerCase();
  if (normalizedState === "green" || normalizedState === "yellow" || normalizedState === "amber" || normalizedState === "red") {
    return pressureStateInfo(normalizedState).marker;
  }
  return pressureMarkerColor(color, state);
}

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

function normalizePressureRows(rows: TagoRow[]): Array<{ ts: number; value: number }> {
  const points: Array<{ ts: number; value: number }> = [];
  for (const row of rows) {
    if (row.variable !== undefined && row.variable !== "pressure" && row.variable !== "mov_avg") continue;
    const ts = typeof row.time === "string" ? Date.parse(row.time) : Number.NaN;
    const value = finiteOrNull(row.value);
    if (!Number.isFinite(ts) || value === null) continue;
    points.push({ ts, value });
  }
  points.sort((a, b) => a.ts - b.ts);
  return points;
}

function toPressureSeries(points: Array<{ ts: number; value: number }>): PressureSeriesPoint[] {
  return points.map((point) => ({
    ts: point.ts,
    value: point.value,
    fullLabel: formatDateTime(new Date(point.ts).toISOString()),
    valueLabel: formatNumber(point.value, 2),
  }));
}

function rollingAverage24h(points: Array<{ ts: number; value: number }>): Array<{ ts: number; value: number }> {
  const result: Array<{ ts: number; value: number }> = [];
  let windowStart = 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    sum += points[i].value;
    while (windowStart < i && points[i].ts - points[windowStart].ts > DAY_MS) {
      sum -= points[windowStart].value;
      windowStart += 1;
    }
    result.push({ ts: points[i].ts, value: sum / (i - windowStart + 1) });
  }
  return result;
}

export async function loadPressureDetail(
  deviceId: string,
): Promise<LoadResult<PressureDetail | null>> {
  const supabase = getSupabaseClient();
  if (!supabase) return missingEnv();

  try {
    const [allRes, pointRes, snapshotsRes, chartRows, latestRows, movRows] = await Promise.all([
      supabase.from("pressure_points").select("device_id, name").order("name", { ascending: true }),
      supabase.from("pressure_points").select("*").eq("device_id", deviceId).maybeSingle(),
      supabase
        .from("pressure_snapshots")
        .select("captured_at, pressure_mca")
        .eq("device_id", deviceId)
        .order("captured_at", { ascending: true })
        .limit(2016),
      fetchTagoRows({
        dash: PRESSURE_DASH,
        widget: W_PRESSURE_CHART,
        blueprint: PRESSURE_BLUEPRINT,
        deviceId,
        attempts: 2,
        timeoutMs: 15000,
      }),
      fetchTagoRows({
        dash: PRESSURE_DASH,
        widget: W_PRESSURE_LATEST,
        blueprint: PRESSURE_BLUEPRINT,
        deviceId,
        attempts: 2,
        timeoutMs: 12000,
      }),
      fetchTagoRows({
        dash: PRESSURE_DASH,
        widget: W_PRESSURE_MOVAVG,
        blueprint: PRESSURE_BLUEPRINT,
        deviceId,
        attempts: 2,
        timeoutMs: 15000,
      }),
    ]);

    if (allRes.error) throw new Error(allRes.error.message);
    if (pointRes.error) throw new Error(pointRes.error.message);
    if (snapshotsRes.error) throw new Error(snapshotsRes.error.message);
    if (!pointRes.data) return { ok: true, data: null };

    const point = pointRes.data as PressurePointRow;
    const devices: DeviceOption[] = (
      (allRes.data ?? []) as Array<{ device_id: string; name: string | null }>
    ).map((row) => ({
      device_id: row.device_id,
      label: row.name?.trim() || row.device_id,
    }));

    // Pressão instantânea: widget oficial; fallback para o banco.
    let instantMca: number | null = null;
    let instantAt: string | null = null;
    let instantSource: PressureDetail["instantSource"] = "db";
    const latest = normalizePressureRows(latestRows);
    if (latest.length > 0) {
      const last = latest[latest.length - 1];
      instantMca = last.value;
      instantAt = new Date(last.ts).toISOString();
      instantSource = "official";
    } else {
      instantMca = point.pressure_mca;
      instantAt = point.source_time ?? point.updated_at ?? null;
    }

    // Série de pressão: widget oficial; fallback para snapshots do banco.
    const officialChart = normalizePressureRows(chartRows);
    const snapshotPoints = ((snapshotsRes.data ?? []) as Array<{
      captured_at: string | null;
      pressure_mca: number | null;
    }>)
      .map((row) => ({
        ts: row.captured_at ? Date.parse(row.captured_at) : Number.NaN,
        value: finiteOrNull(row.pressure_mca),
      }))
      .filter((row): row is { ts: number; value: number } => Number.isFinite(row.ts) && row.value !== null)
      .sort((a, b) => a.ts - b.ts);

    const usingOfficial = officialChart.length > 0;
    const chartPoints = usingOfficial ? officialChart : snapshotPoints;

    const officialMov = normalizePressureRows(movRows);
    const movPoints = officialMov.length > 0 ? officialMov : rollingAverage24h(chartPoints);

    const pressureSeries = toPressureSeries(downsampleSeries(chartPoints, 720));
    const movingAvgSeries = toPressureSeries(downsampleSeries(movPoints, 720));

    return {
      ok: true,
      data: {
        point,
        devices,
        instantMca,
        instantAt,
        instantSource,
        pressureSeries,
        movingAvgSeries,
        seriesSource: usingOfficial ? "official" : "db",
        seriesSourceLabel: usingOfficial
          ? "Painel oficial RUN Iguá · leituras a cada 15 min"
          : "Snapshots coletados localmente (a cada 5 min)",
      },
    };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------------------
// Mapa
// ---------------------------------------------------------------------------

export async function loadMapData(): Promise<LoadResult<MapData>> {
  const supabase = getSupabaseClient();
  if (!supabase) return missingEnv();

  try {
    const [devicesRes, pressuresRes, mapaResult] = await Promise.all([
      supabase
        .from("devices")
        .select(
          "device_id, device_name, ref, point_name, latitude, longitude, geo_status, flow_rate_raw, flow_rate_lps, flow_rate_m3h, pressure_mca",
        )
        .not("latitude", "is", null)
        .not("longitude", "is", null)
        .neq("geo_status", "missing")
        .order("device_name", { ascending: true }),
      supabase.from("pressure_points").select("*").order("name", { ascending: true }),
      loadMapaData(),
    ]);

    if (devicesRes.error) throw new Error(devicesRes.error.message);
    if (pressuresRes.error) throw new Error(pressuresRes.error.message);

    const deviceRows = (devicesRes.data ?? []) as MapDeviceDbRow[];
    const pressureRows = (pressuresRes.data ?? []) as PressurePointRow[];

    const devices: MapDevicePoint[] = [];
    for (const row of deviceRows) {
      const coords = validLatLon(toCoord(row.latitude), toCoord(row.longitude));
      if (!coords) continue;
      const raw = finiteOrNull(row.flow_rate_raw);
      const m3h = raw !== null ? raw : finiteOrNull(row.flow_rate_m3h);
      const lps = m3h !== null ? m3h / 3.6 : finiteOrNull(row.flow_rate_lps);
      devices.push({
        device_id: row.device_id,
        device_name: row.device_name?.trim() || "Sem código",
        ref: row.ref?.trim() || "",
        point_name: row.point_name?.trim() || "",
        latitude: coords.lat,
        longitude: coords.lon,
        flow_lps_label: formatNumber(lps, 2),
        flow_m3h_label: formatNumber(m3h, 2),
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
        pressure_short_label:
          row.pressure_mca === null ? "— mca" : `${formatNumber(row.pressure_mca, 1)} mca`,
        min_label: formatNumber(row.pressure_min_alarm_mca, 2),
        pressure_state: row.pressure_state,
        pressure_color: row.pressure_color,
        pressure_state_label: pressureStateInfo(row.pressure_state).label,
        marker_color: pressureColorFor(row.pressure_state, row.pressure_color),
        com_status: row.com_status,
        com_status_label: comStatusInfo(row.com_status).label,
        link_dashboard: row.link_dashboard?.trim() || null,
        href: `/pressao/${encodeURIComponent(row.device_id)}`,
      });
    }

    // Camada do Mapa Hídrico: degrada para vazia quando o Mapa não está configurado ou falha.
    const waterPoints = buildMapWaterPoints(mapaResult.ok ? mapaResult.data : null);

    return { ok: true, data: { devices, pressures, waterPoints } };
  } catch (error) {
    return errorResult(error);
  }
}
