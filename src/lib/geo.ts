import municipalitiesData from "@/data/municipalities-sergipe.json";

/**
 * Geometria dos municípios de Sergipe (polígonos do IBGE, [lon, lat]) usada para
 * atribuir cada medidor/ponto de pressão ao seu município sem depender do banco.
 *
 * O arquivo src/data/municipalities-sergipe.json foi extraído do projeto do Mapa
 * Hídrico (chaves id, name, mesorregiao, microrregiao, centroid, polygons).
 */

export type LonLat = [number, number];

export interface MunicipalityGeometry {
  id: string;
  name: string;
  mesorregiao: string | null;
  microrregiao: string | null;
  centroid: LonLat | null;
  /** Lista de polígonos; cada polígono é uma lista de anéis e o anel [0] é o contorno externo. */
  polygons: LonLat[][][];
}

export interface MunicipalityRef {
  id: string;
  name: string;
}

const SERGIPE_MUNICIPALITIES = municipalitiesData as unknown as MunicipalityGeometry[];

const EARTH_RADIUS_M = 6371008.8;

/** Municípios de Sergipe (75) com geometria, em memória. */
export function getSergipeMunicipalities(): readonly MunicipalityGeometry[] {
  return SERGIPE_MUNICIPALITIES;
}

/**
 * Teste de ponto em polígono (ray casting) para um anel [lon, lat].
 * Pontos exatamente sobre a borda podem cair para dentro ou fora (irrelevante na prática).
 */
export function pointInPolygon(lon: number, lat: number, ring: readonly LonLat[]): boolean {
  if (ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * Município que contém o ponto (latitude, longitude). Usa apenas o anel externo
 * (polygons[i][0]) de cada polígono. Retorna null quando o ponto está fora de Sergipe.
 */
export function findMunicipality(
  lat: number,
  lon: number,
  municipalities: readonly MunicipalityGeometry[] = SERGIPE_MUNICIPALITIES,
): MunicipalityRef | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  for (const municipality of municipalities) {
    for (const rings of municipality.polygons) {
      const outer = rings[0];
      if (outer && pointInPolygon(lon, lat, outer)) {
        return { id: municipality.id, name: municipality.name };
      }
    }
  }
  return null;
}

/** Distância ortodrômica entre dois pontos em metros (fórmula de haversine). */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}
