import { loadOverview, loadPressurePoints } from "./data";
import {
  comStatusInfo,
  commStatus,
  formatNumber,
  lastCommPresentation,
  pressureMarkerColor,
  pressureStateInfo,
} from "./format";
import { findMunicipality, getSergipeMunicipalities } from "./geo";
import { flowNominal, loadMapaData, waterPointCoordinates } from "./mapa";
import type {
  CommLevel,
  DeviceRow,
  LoadResult,
  MapaData,
  MunicipalityDeviceSummary,
  MunicipalityGroupSummary,
  MunicipalityGroupsData,
  MunicipalityPressureSummary,
  MunicipalityWaterPointSummary,
  PressurePointRow,
} from "./types";
import { WATER_POINT_TYPES, waterPointTypeLabel } from "./water-points";

/**
 * Cruzamento entre os dados do RUN Iguá (medidores e pontos de pressão) e o
 * Mapa Hídrico de Sergipe, agrupados pelo município oficial (polígonos IBGE).
 * Módulo de servidor: usa loaders do Supabase e alimenta a página /municipios.
 */

const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

const NO_MUNICIPALITY_KEY = "sem-municipio";
const NO_MUNICIPALITY_NAME = "Sem município";

function emptyCommCounts(): Record<CommLevel, number> {
  return { ok: 0, warn: 0, off: 0 };
}

function commBadgeTitle(level: CommLevel, isFuture: boolean, lastComAt: string | null): string {
  if (level === "ok" && isFuture) return "Comunicando — data no futuro (horário à frente na fonte)";
  if (level === "ok") return "Comunicando — última comunicação há 6 h ou menos";
  if (level === "warn") return "Atenção — última comunicação entre 6 h e 24 h";
  return lastComAt === null
    ? "Sem comunicação — nenhum registro válido de comunicação"
    : "Sem comunicação — última comunicação há mais de 24 h";
}

function pressureMarkerColorFor(
  state: string | null | undefined,
  color: string | null | undefined,
): string {
  const normalizedState = (state ?? "").trim().toLowerCase();
  if (
    normalizedState === "green" ||
    normalizedState === "yellow" ||
    normalizedState === "amber" ||
    normalizedState === "red"
  ) {
    return pressureStateInfo(normalizedState).marker;
  }
  return pressureMarkerColor(color, state);
}

function validCoords(lat: number | null, lon: number | null): { lat: number; lon: number } | null {
  if (lat === null || lon === null) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  if (lat === 0 && lon === 0) return null;
  return { lat, lon };
}

function deviceMunicipality(device: DeviceRow): { id: string; name: string } | null {
  if (device.geo_status === "missing") return null;
  const coords = validCoords(device.latitude, device.longitude);
  if (!coords) return null;
  return findMunicipality(coords.lat, coords.lon);
}

function pressureMunicipality(point: PressurePointRow): { id: string; name: string } | null {
  const coords = validCoords(point.latitude, point.longitude);
  if (!coords) return null;
  return findMunicipality(coords.lat, coords.lon);
}

function toDeviceSummary(device: DeviceRow, now: Date): MunicipalityDeviceSummary {
  const deviceName = device.device_name?.trim() || "Sem código";
  const pointName = device.point_name?.trim() || "";
  const last = lastCommPresentation(device.last_com_at, device.last_com_raw, now);
  const comm = commStatus(device.last_com_at, now);
  return {
    device_id: device.device_id,
    display_name: pointName ? `${deviceName} - ${pointName}` : deviceName,
    ref: device.ref?.trim() || "—",
    comm: comm.level,
    comm_label: comm.label,
    comm_title: commBadgeTitle(comm.level, comm.isFuture, device.last_com_at),
    last_com_label: last.label,
    flow_lps_label: formatNumber(device.flow_rate_lps, 2),
    flow_m3h_label: formatNumber(device.flow_rate_m3h, 2),
    href: `/medidor/${encodeURIComponent(device.device_id)}`,
  };
}

function toPressureSummary(point: PressurePointRow): MunicipalityPressureSummary {
  const state = pressureStateInfo(point.pressure_state);
  const com = comStatusInfo(point.com_status);
  return {
    device_id: point.device_id,
    name: point.name?.trim() || point.device_id,
    ref: point.ref?.trim() || "—",
    pressure_label: formatNumber(point.pressure_mca, 2),
    pressure_state_label: state.label,
    marker_color: pressureMarkerColorFor(point.pressure_state, point.pressure_color),
    com_status_label: com.label,
    href: `/pressao/${encodeURIComponent(point.device_id)}`,
  };
}

function toWaterPointSummary(row: MapaData["waterPoints"][number]): MunicipalityWaterPointSummary {
  const nominal = flowNominal(row);
  return {
    id: row.id,
    name: row.name,
    code: row.code ?? row.id,
    type: row.type,
    typeLabel: waterPointTypeLabel(row.type),
    status: row.status?.trim() || "Status não informado",
    flowNominalLabel: nominal.value === null ? null : formatNumber(nominal.value, 2),
    flowNominalSource: nominal.source,
    hasCoordinates: waterPointCoordinates(row) !== null,
  };
}

export interface BuildMunicipalityGroupsInput {
  devices: DeviceRow[];
  pressures: PressurePointRow[];
  mapa: MapaData | null;
  now?: Date;
}

/**
 * Agrupa medidores, pontos de pressão e pontos hídricos por município de Sergipe.
 * Inclui um grupo final "Sem município" para registros sem geo válida.
 */
export function buildMunicipalityGroups({
  devices,
  pressures,
  mapa,
  now = new Date(),
}: BuildMunicipalityGroupsInput): MunicipalityGroupsData {
  const municipalities = getSergipeMunicipalities();
  const geometryById = new Map(municipalities.map((m) => [m.id, m]));
  const groups = new Map<string, MunicipalityGroupSummary>();

  function ensureGroup(id: string | null, name: string): MunicipalityGroupSummary {
    const key = id ?? NO_MUNICIPALITY_KEY;
    const existing = groups.get(key);
    if (existing) return existing;
    const geometry = id ? geometryById.get(id) : undefined;
    const group: MunicipalityGroupSummary = {
      key,
      municipalityId: id,
      name: id ? (geometry?.name ?? name) : NO_MUNICIPALITY_NAME,
      mesorregiao: geometry?.mesorregiao ?? null,
      microrregiao: geometry?.microrregiao ?? null,
      devices: [],
      pressures: [],
      waterPoints: [],
      commCounts: emptyCommCounts(),
    };
    groups.set(key, group);
    return group;
  }

  for (const device of devices) {
    const municipality = deviceMunicipality(device);
    const group = municipality
      ? ensureGroup(municipality.id, municipality.name)
      : ensureGroup(null, NO_MUNICIPALITY_NAME);
    const summary = toDeviceSummary(device, now);
    group.devices.push(summary);
    group.commCounts[summary.comm] += 1;
  }

  for (const point of pressures) {
    const municipality = pressureMunicipality(point);
    const group = municipality
      ? ensureGroup(municipality.id, municipality.name)
      : ensureGroup(null, NO_MUNICIPALITY_NAME);
    group.pressures.push(toPressureSummary(point));
  }

  let waterPointsWithoutMunicipality = 0;
  if (mapa) {
    for (const row of mapa.waterPoints) {
      const municipalityId = row.municipality_id;
      if (!municipalityId || !geometryById.has(municipalityId)) {
        waterPointsWithoutMunicipality += 1;
        continue;
      }
      const group = ensureGroup(municipalityId, geometryById.get(municipalityId)?.name ?? municipalityId);
      group.waterPoints.push(toWaterPointSummary(row));
    }
  }

  const sortedGroups = [...groups.values()];
  for (const group of sortedGroups) {
    group.devices.sort(
      (a, b) =>
        collator.compare(a.display_name, b.display_name) || a.device_id.localeCompare(b.device_id),
    );
    group.pressures.sort((a, b) => collator.compare(a.name, b.name));
    group.waterPoints.sort(
      (a, b) =>
        WATER_POINT_TYPES.indexOf(a.type) - WATER_POINT_TYPES.indexOf(b.type) ||
        collator.compare(a.name, b.name),
    );
  }
  sortedGroups.sort((a, b) => {
    const aEmpty = a.municipalityId === null ? 1 : 0;
    const bEmpty = b.municipalityId === null ? 1 : 0;
    return aEmpty - bEmpty || collator.compare(a.name, b.name);
  });

  let municipalitiesWithDevices = 0;
  let municipalitiesWithWaterPoints = 0;
  let withoutMunicipalityDevices = 0;
  let withoutMunicipalityPressures = 0;
  for (const group of sortedGroups) {
    if (group.municipalityId !== null) {
      if (group.devices.length > 0) municipalitiesWithDevices += 1;
      if (group.waterPoints.length > 0) municipalitiesWithWaterPoints += 1;
    } else {
      withoutMunicipalityDevices = group.devices.length;
      withoutMunicipalityPressures = group.pressures.length;
    }
  }

  return {
    groups: sortedGroups,
    mapaAvailable: mapa !== null,
    totalDevices: devices.length,
    totalPressures: pressures.length,
    totalWaterPoints: mapa ? mapa.waterPoints.length : 0,
    waterPointsWithoutMunicipality,
    municipalitiesTotal: municipalities.length,
    municipalitiesWithDevices,
    municipalitiesWithWaterPoints,
    withoutMunicipalityDevices,
    withoutMunicipalityPressures,
  };
}

/**
 * Carrega os dados das duas bases e monta os grupos por município.
 * Se o Mapa Hídrico não estiver configurado (ou falhar), a página continua
 * funcionando apenas com os dados do RUN Iguá (mapaAvailable = false).
 */
export async function loadMunicipalityGroups(): Promise<LoadResult<MunicipalityGroupsData>> {
  const [overview, pressures, mapa] = await Promise.all([
    loadOverview(),
    loadPressurePoints(),
    loadMapaData(),
  ]);
  if (!overview.ok) {
    return { ok: false, reason: overview.reason, message: overview.message };
  }
  if (!pressures.ok) {
    return { ok: false, reason: pressures.reason, message: pressures.message };
  }
  const mapaData = mapa.ok ? mapa.data : null;
  return {
    ok: true,
    data: buildMunicipalityGroups({
      devices: overview.data.devices,
      pressures: pressures.data,
      mapa: mapaData,
      now: new Date(),
    }),
  };
}
