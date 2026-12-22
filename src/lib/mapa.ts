import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { findMunicipality, haversineMeters } from "./geo";
import { formatNumber, truncateText } from "./format";
import type {
  LoadResult,
  MapaContext,
  MapaContextWaterPoint,
  MapaData,
  MapaMunicipalityRow,
  MapaWaterPointRow,
  MapWaterPoint,
  WaterPointFlowSource,
  WaterPointType,
} from "./types";
import {
  normalizeWaterPointType,
  WATER_POINT_LINK_MAX_METERS,
  WATER_POINT_TYPE_MISMATCH_MAX_METERS,
  waterPointTypeLabel,
} from "./water-points";

export { WATER_POINT_LINK_MAX_METERS, WATER_POINT_TYPE_MISMATCH_MAX_METERS };

/**
 * Integração com o Mapa Hídrico de Sergipe (segundo Supabase, projeto separado).
 *
 * Somente servidor: as variáveis MAPA_SUPABASE_URL / MAPA_SUPABASE_ANON_KEY não
 * usam o prefixo NEXT_PUBLIC_, então não vão para o browser. Todas as funções
 * degradam com elegância: sem as variáveis (ou se a consulta falhar), retornam
 * "indisponível"/null sem derrubar o painel.
 */

const MAPA_SUPABASE_URL = process.env.MAPA_SUPABASE_URL?.trim() ?? "";
const MAPA_SUPABASE_ANON_KEY = process.env.MAPA_SUPABASE_ANON_KEY?.trim() ?? "";

export const MAPA_MISSING_ENV_MESSAGE =
  "Defina MAPA_SUPABASE_URL e MAPA_SUPABASE_ANON_KEY (.env.local ou variáveis da Vercel) para habilitar os dados do Mapa Hídrico de Sergipe.";

/** Tipos do Mapa Hídrico que podem ser vinculados a medidores e pontos de pressão. */
const LINKABLE_WATER_POINT_TYPES: readonly WaterPointType[] = ["ETA", "UD"];

export function isMapaConfigured(): boolean {
  return Boolean(MAPA_SUPABASE_URL && MAPA_SUPABASE_ANON_KEY);
}

/** Cliente Supabase de leitura pública do Mapa Hídrico (somente servidor). */
export function getMapaSupabaseClient(): SupabaseClient | null {
  if (!isMapaConfigured()) return null;
  return createClient(MAPA_SUPABASE_URL, MAPA_SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });
}

function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "Erro desconhecido");
  return truncateText(message, 500);
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.trim().replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function validLatLon(lat: number | null, lon: number | null): { lat: number; lon: number } | null {
  if (lat === null || lon === null) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  if (lat === 0 && lon === 0) return null;
  return { lat, lon };
}

/** Coordenadas válidas de uma linha de water_points (null quando ausente/inválida). */
export function waterPointCoordinates(row: MapaWaterPointRow): { lat: number; lon: number } | null {
  return validLatLon(numberOrNull(row.latitude), numberOrNull(row.longitude));
}

function normalizeWaterPointRow(raw: Record<string, unknown>): MapaWaterPointRow | null {
  const type = normalizeWaterPointType(raw.type);
  if (!type) return null;
  const id = typeof raw.id === "string" ? raw.id : raw.id === null || raw.id === undefined ? "" : String(raw.id);
  if (!id) return null;
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : id;
  return {
    id,
    municipality_id:
      typeof raw.municipality_id === "string" && raw.municipality_id.trim()
        ? raw.municipality_id.trim()
        : null,
    name,
    code: typeof raw.code === "string" && raw.code.trim() ? raw.code.trim() : null,
    type,
    status: typeof raw.status === "string" && raw.status.trim() ? raw.status.trim() : null,
    longitude: numberOrNull(raw.longitude),
    latitude: numberOrNull(raw.latitude),
    flow_rate_m3h: numberOrNull(raw.flow_rate_m3h),
    design_capacity_m3h: numberOrNull(raw.design_capacity_m3h),
  };
}

/**
 * Carrega municípios e pontos hídricos do Mapa Hídrico de Sergipe.
 * Retorna missing-env/error sem lançar exceção (chamadores decidem como degradar).
 */
export async function loadMapaData(): Promise<LoadResult<MapaData>> {
  const supabase = getMapaSupabaseClient();
  if (!supabase) {
    return { ok: false, reason: "missing-env", message: MAPA_MISSING_ENV_MESSAGE };
  }

  try {
    const [municipalitiesRes, waterPointsRes] = await Promise.all([
      supabase.from("municipalities").select("id, name, slug").order("name", { ascending: true }),
      supabase
        .from("water_points")
        .select(
          "id, municipality_id, name, code, type, status, longitude, latitude, flow_rate_m3h, design_capacity_m3h",
        )
        .order("name", { ascending: true }),
    ]);

    if (municipalitiesRes.error) throw new Error(municipalitiesRes.error.message);
    if (waterPointsRes.error) throw new Error(waterPointsRes.error.message);

    const municipalities: MapaMunicipalityRow[] = [];
    for (const raw of (municipalitiesRes.data ?? []) as Array<Record<string, unknown>>) {
      const id = typeof raw.id === "string" ? raw.id : raw.id === null || raw.id === undefined ? "" : String(raw.id);
      const name = typeof raw.name === "string" ? raw.name.trim() : "";
      if (!id || !name) continue;
      municipalities.push({
        id,
        name,
        slug: typeof raw.slug === "string" && raw.slug.trim() ? raw.slug.trim() : null,
      });
    }

    const waterPoints: MapaWaterPointRow[] = [];
    for (const raw of (waterPointsRes.data ?? []) as Array<Record<string, unknown>>) {
      const row = normalizeWaterPointRow(raw);
      if (row) waterPoints.push(row);
    }

    return { ok: true, data: { municipalities, waterPoints } };
  } catch (error) {
    return { ok: false, reason: "error", message: describeError(error) };
  }
}

// ---------------------------------------------------------------------------
// Vazão nominal e formatação
// ---------------------------------------------------------------------------

/**
 * Vazão nominal do ponto: flow_rate_m3h quando informado; senão design_capacity_m3h.
 * O banco do Mapa Hídrico é esparso nesses campos — ambos podem ser null.
 */
export function flowNominal(row: {
  flow_rate_m3h: number | null;
  design_capacity_m3h: number | null;
}): { value: number | null; source: WaterPointFlowSource | null } {
  const flow = numberOrNull(row.flow_rate_m3h);
  if (flow !== null && flow > 0) return { value: flow, source: "flow" };
  const design = numberOrNull(row.design_capacity_m3h);
  if (design !== null && design > 0) return { value: design, source: "design" };
  return { value: null, source: null };
}

/** "120,00 m³/h" (ou null quando não há vazão nem capacidade de projeto). */
export function flowNominalLabel(row: {
  flow_rate_m3h: number | null;
  design_capacity_m3h: number | null;
}): string | null {
  const nominal = flowNominal(row);
  if (nominal.value === null) return null;
  return `${formatNumber(nominal.value, 2)} m³/h`;
}

// ---------------------------------------------------------------------------
// Camada do /mapa
// ---------------------------------------------------------------------------

/**
 * Monta a camada de pontos hídricos do /mapa. Pontos sem coordenadas válidas
 * (o banco tem 15 linhas sem latitude/longitude) ficam de fora.
 */
export function buildMapWaterPoints(data: MapaData | null | undefined): MapWaterPoint[] {
  if (!data) return [];
  const municipalityNames = new Map(data.municipalities.map((m) => [m.id, m.name]));
  const points: MapWaterPoint[] = [];

  for (const row of data.waterPoints) {
    const coords = waterPointCoordinates(row);
    if (!coords) continue;
    points.push({
      id: row.id,
      name: row.name,
      code: row.code ?? row.id,
      type: row.type,
      typeLabel: waterPointTypeLabel(row.type),
      status: row.status?.trim() || "Status não informado",
      latitude: coords.lat,
      longitude: coords.lon,
      municipalityId: row.municipality_id,
      municipalityName: row.municipality_id ? (municipalityNames.get(row.municipality_id) ?? null) : null,
      flowLabel: flowNominalLabel(row),
    });
  }

  return points;
}

// ---------------------------------------------------------------------------
// Vínculo medidor/pressão -> ponto hídrico
// ---------------------------------------------------------------------------

/**
 * Tipo do ponto hídrico indicado no texto do ref do medidor:
 * "ETA ..." -> ETA; "UD ..." -> UD; sem token -> null.
 */
export function inferWaterPointTypeFromRef(ref: string | null | undefined): "ETA" | "UD" | null {
  const text = ref ?? "";
  if (/\bETA\b/i.test(text)) return "ETA";
  if (/\bUD\b/i.test(text)) return "UD";
  return null;
}

export interface WaterPointLink {
  waterPoint: MapaWaterPointRow;
  distanceMeters: number;
  /** true quando o vínculo caiu no tipo oposto ao indicado no ref (divergência entre as bases). */
  typeMismatch: boolean;
}

function nearestWaterPointWithinLimit(
  lat: number,
  lon: number,
  candidates: readonly MapaWaterPointRow[],
  maxMeters: number = WATER_POINT_LINK_MAX_METERS,
): { waterPoint: MapaWaterPointRow; distanceMeters: number } | null {
  let best: { waterPoint: MapaWaterPointRow; distanceMeters: number } | null = null;
  for (const candidate of candidates) {
    const coords = waterPointCoordinates(candidate);
    if (!coords) continue;
    const distanceMeters = haversineMeters(lat, lon, coords.lat, coords.lon);
    if (!best || distanceMeters < best.distanceMeters) {
      best = { waterPoint: candidate, distanceMeters };
    }
  }
  if (!best || best.distanceMeters > maxMeters) return null;
  return best;
}

function linkableWaterPoints(waterPoints: readonly MapaWaterPointRow[]): MapaWaterPointRow[] {
  return waterPoints.filter((wp) =>
    (LINKABLE_WATER_POINT_TYPES as readonly WaterPointType[]).includes(wp.type),
  );
}

function linkableWaterPointsInMunicipality(
  municipalityId: string | null | undefined,
  waterPoints: readonly MapaWaterPointRow[],
): MapaWaterPointRow[] {
  if (!municipalityId) return [];
  return linkableWaterPoints(waterPoints).filter((wp) => wp.municipality_id === municipalityId);
}

/**
 * Regra final de vínculo medidor -> ponto hídrico (a mesma do mapa-deso):
 * 1. ponto ETA/UD do mesmo tipo indicado no ref em até 1500 m (só distância, sem restrição de município);
 * 2. ponto ETA/UD de tipo oposto somente até 100 m (typeMismatch = true), que prevalece quando for mais
 *    próximo que o do mesmo tipo (ex.: ID 120 UD Santo Amaro a 18 m da ETA, contra UD a 1.239 m);
 * 3. medidores sem token ETA/UD no ref podem casar com qualquer ETA/UD em até 1500 m.
 */
export function findDeviceWaterPointLink(
  lat: number,
  lon: number,
  ref: string | null | undefined,
  waterPoints: readonly MapaWaterPointRow[],
): WaterPointLink | null {
  const candidates = linkableWaterPoints(waterPoints);
  if (candidates.length === 0) return null;

  const inferredType = inferWaterPointTypeFromRef(ref);
  if (inferredType) {
    const sameType = nearestWaterPointWithinLimit(
      lat,
      lon,
      candidates.filter((wp) => wp.type === inferredType),
    );
    const otherType = nearestWaterPointWithinLimit(
      lat,
      lon,
      candidates.filter((wp) => wp.type !== inferredType),
      WATER_POINT_TYPE_MISMATCH_MAX_METERS,
    );
    if (otherType && (!sameType || otherType.distanceMeters < sameType.distanceMeters)) {
      return { ...otherType, typeMismatch: true };
    }
    if (sameType) return { ...sameType, typeMismatch: false };
    return null;
  }

  const any = nearestWaterPointWithinLimit(lat, lon, candidates);
  return any ? { ...any, typeMismatch: false } : null;
}

/**
 * Vínculo ponto de pressão -> ponto hídrico: ETA/UD mais próximo no mesmo município,
 * até 1500 m (sem inferência de tipo pelo ref).
 */
export function findPressureWaterPointLink(
  lat: number,
  lon: number,
  municipalityId: string | null | undefined,
  waterPoints: readonly MapaWaterPointRow[],
): WaterPointLink | null {
  const candidates = linkableWaterPointsInMunicipality(municipalityId, waterPoints);
  if (candidates.length === 0) return null;
  const nearest = nearestWaterPointWithinLimit(lat, lon, candidates);
  return nearest ? { ...nearest, typeMismatch: false } : null;
}

function toContextWaterPoint(link: WaterPointLink): MapaContextWaterPoint {
  const nominal = flowNominal(link.waterPoint);
  return {
    id: link.waterPoint.id,
    name: link.waterPoint.name,
    code: link.waterPoint.code,
    type: link.waterPoint.type,
    typeLabel: waterPointTypeLabel(link.waterPoint.type),
    status: link.waterPoint.status,
    distanceMeters: link.distanceMeters,
    flowNominalM3h: nominal.value,
    flowNominalSource: nominal.source,
    typeMismatch: link.typeMismatch,
  };
}

export interface MapaContextInput {
  latitude: number | null;
  longitude: number | null;
  ref: string | null;
}

interface BaseContext {
  municipality: MapaContext["municipality"];
  coordinates: { lat: number; lon: number } | null;
}

function baseContext(input: MapaContextInput): BaseContext {
  const coordinates = validLatLon(numberOrNull(input.latitude), numberOrNull(input.longitude));
  if (!coordinates) return { municipality: null, coordinates: null };
  const municipality = findMunicipality(coordinates.lat, coordinates.lon);
  return { municipality, coordinates };
}

/**
 * Contexto do Mapa Hídrico para a página de um macromedidor.
 * Município vem dos polígonos IBGE locais (sempre disponível com geo válida);
 * o ponto hídrico depende do Mapa Hídrico estar configurado e responder.
 */
export async function loadDeviceMapaContext(input: MapaContextInput): Promise<MapaContext> {
  const base = baseContext(input);
  const mapaResult = await loadMapaData();
  if (!mapaResult.ok) {
    return { municipality: base.municipality, waterPoint: null, mapaAvailable: false };
  }
  if (!base.coordinates || !base.municipality) {
    return { municipality: base.municipality, waterPoint: null, mapaAvailable: true };
  }
  const link = findDeviceWaterPointLink(
    base.coordinates.lat,
    base.coordinates.lon,
    input.ref,
    mapaResult.data.waterPoints,
  );
  return {
    municipality: base.municipality,
    waterPoint: link ? toContextWaterPoint(link) : null,
    mapaAvailable: true,
  };
}

/** Contexto do Mapa Hídrico para a página de um ponto de pressão. */
export async function loadPressureMapaContext(input: MapaContextInput): Promise<MapaContext> {
  const base = baseContext(input);
  const mapaResult = await loadMapaData();
  if (!mapaResult.ok) {
    return { municipality: base.municipality, waterPoint: null, mapaAvailable: false };
  }
  if (!base.coordinates || !base.municipality) {
    return { municipality: base.municipality, waterPoint: null, mapaAvailable: true };
  }
  const link = findPressureWaterPointLink(
    base.coordinates.lat,
    base.coordinates.lon,
    base.municipality.id,
    mapaResult.data.waterPoints,
  );
  return {
    municipality: base.municipality,
    waterPoint: link ? toContextWaterPoint(link) : null,
    mapaAvailable: true,
  };
}
