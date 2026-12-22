/**
 * Funções puras de normalização dos dados públicos do RUN Iguá (TagoIO).
 * Sem dependências externas: usadas pelo robô de ingestão e pelos testes.
 */

const FIXED_OFFSET_BR = "-03:00";

function pad2(value) {
  return String(value).padStart(2, "0");
}

function round3(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const rounded = Math.round((value + Number.EPSILON) * 1000) / 1000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Converte texto bruto em texto limpo; vazio/"null"/"undefined" viram null. */
export function text(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === "null" || lower === "undefined") return null;
  return raw;
}

/**
 * Converte números/strings numéricas em number finito.
 * Aceita vírgula decimal (pt-BR), preserva 0 e rejeita vazio, "null", espaços e NaN.
 */
export function num(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? (Object.is(value, -0) ? 0 : value) : null;
  }
  if (typeof value === "boolean" || typeof value === "object") return null;

  let raw = String(value).trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === "null" || lower === "undefined" || lower === "nan" || lower === "n/a") {
    return null;
  }

  if (raw.includes(",") && raw.includes(".")) {
    // Formato pt-BR com milhar: "1.234,56" -> "1234.56"
    raw = raw.lastIndexOf(",") > raw.lastIndexOf(".")
      ? raw.replace(/\./g, "").replace(",", ".")
      : raw.replace(/,/g, "");
  } else if (raw.includes(",")) {
    raw = raw.replace(",", ".");
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return Object.is(parsed, -0) ? 0 : parsed;
}

/**
 * Converte datas ISO (ou Date/epoch) em ISO UTC.
 * "Nunca comunicou", vazio, "null" e datas inválidas retornam null.
 */
export function parseDate(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  const raw = text(value);
  if (!raw) return null;
  if (/^nunca\b/i.test(raw)) return null;

  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/**
 * Converte datas no formato brasileiro da fonte ("29/10/26 às 14:16") em ISO UTC,
 * interpretando o horário local de Sergipe (UTC-03:00, sem horário de verão).
 */
export function parseBrDate(value) {
  const raw = text(value);
  if (!raw) return null;

  const match = raw.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*(?:às|as)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?$/i,
  );
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3].length === 2 ? `20${match[3]}` : match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");

  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > daysInMonth) return null;

  const iso = `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${FIXED_OFFSET_BR}`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Normaliza a vazão de metadata.flow_rate (valor + unidade originais).
 *
 * Regra de negócio (validada contra o painel oficial RUN Iguá em 22/12/2026):
 * `flow_rate.value` está SEMPRE em m³/h, mesmo quando a fonte rotula a unidade
 * como "l/s" (rótulo incorreto em parte dos medidores). Portanto:
 *   m3h = valor;  lps = valor / 3,6.
 * O rótulo de unidade é preservado em `unit` apenas para auditoria.
 * Retorno: { raw, unit, m3h, lps }.
 */
export function normalizeFlow(value, unit) {
  const rawValue = num(value);
  if (rawValue === null) {
    return { raw: null, unit: null, m3h: null, lps: null };
  }

  const rawUnit = text(unit);
  if (!rawUnit) {
    return { raw: rawValue, unit: null, m3h: null, lps: null };
  }

  const normalizedUnit = rawUnit.toLowerCase().replace(/³/g, "3");
  if (normalizedUnit === "l/s" || normalizedUnit === "m3/h") {
    return {
      raw: rawValue,
      unit: rawUnit,
      m3h: round3(rawValue),
      lps: round3(rawValue / 3.6),
    };
  }

  // Unidade desconhecida: preserva bruto/unidade, sem inventar conversão.
  return { raw: rawValue, unit: rawUnit, m3h: null, lps: null };
}

/**
 * Alguns campos do metadata vêm como escalar ("84.69") e outros como { value, unit }.
 * Aceita os dois formatos ao ler valores numéricos.
 */
function numericField(value) {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return num(value.value);
  }
  return num(value);
}

function validCoordinates(lat, lon) {
  return (
    lat !== null &&
    lon !== null &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

function coordsFromLocation(location) {
  const coords = location && Array.isArray(location.coordinates) ? location.coordinates : null;
  if (!coords || coords.length < 2) return null;
  const lat = num(coords[0]);
  const lon = num(coords[1]);
  if (!validCoordinates(lat, lon)) return null;
  return { lat, lon };
}

function coordsFromString(value) {
  const raw = text(value);
  if (!raw) return null;
  const parts = raw.split(",");
  if (parts.length < 2) return null;
  const lat = num(parts[0]);
  const lon = num(parts[1]);
  if (!validCoordinates(lat, lon)) return null;
  return { lat, lon };
}

/**
 * Aplica a regra de geolocalização dos macromedidores sobre location.coordinates.
 * - missing: coordenada ausente/inválida ou [0,0]
 * - adjusted: lat > 0 ou lon > 0 -> usa -|lat|, -|lon| e preserva a origem
 * - ok: demais casos
 */
export function geoFromLocation(location) {
  const coords = coordsFromLocation(location);
  if (!coords) {
    return {
      latitude: null,
      longitude: null,
      latitude_source: null,
      longitude_source: null,
      geo_status: "missing",
    };
  }

  const { lat, lon } = coords;
  const base = {
    latitude_source: lat,
    longitude_source: lon,
  };

  if (lat === 0 && lon === 0) {
    return { ...base, latitude: null, longitude: null, geo_status: "missing" };
  }
  if (lat > 0 || lon > 0) {
    return {
      ...base,
      latitude: -Math.abs(lat),
      longitude: -Math.abs(lon),
      geo_status: "adjusted",
    };
  }
  return { ...base, latitude: lat, longitude: lon, geo_status: "ok" };
}

/**
 * Nível de comunicação a partir de last_com_at.
 * ok: <= 6h ou data no futuro; warn: 6–24h; off: > 24h ou null.
 */
export function communicationLevel(lastComAt, now = new Date()) {
  if (!lastComAt) return "off";
  const then = new Date(lastComAt);
  const nowDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(then.getTime()) || Number.isNaN(nowDate.getTime())) return "off";
  const diffMs = nowDate.getTime() - then.getTime();
  if (diffMs < 0) return "ok";
  const hours = diffMs / 3600000;
  if (hours <= 6) return "ok";
  if (hours <= 24) return "warn";
  return "off";
}

/** Extrai o array de resultado de uma resposta de widget da API TagoIO. */
export function parseTagoResult(payload) {
  const content = payload && payload.result && payload.result.content;
  const result = Array.isArray(content) ? content[0] && content[0].result : undefined;
  if (!Array.isArray(result)) {
    throw new Error("Resposta TagoIO inesperada: result.content[0].result não é uma lista");
  }
  return result;
}

/** Agrupa as 60 linhas da lista de pressão por `group` -> { variavel: valor }. */
export function groupPressureList(rows) {
  const grouped = {};
  if (!Array.isArray(rows)) return grouped;
  for (const row of rows) {
    if (!row || row.group === null || row.group === undefined) continue;
    const group = String(row.group);
    if (!grouped[group]) grouped[group] = {};
    if (row.variable !== null && row.variable !== undefined) {
      grouped[group][String(row.variable)] = row.value;
    }
  }
  return grouped;
}

/**
 * Monta a linha da tabela `devices` a partir de um registro `device_info`.
 * Não inclui first_seen_at (default do banco); inclui updated_at = nowIso.
 */
export function buildDevice(record, nowIso = new Date().toISOString()) {
  const meta = record && record.metadata && typeof record.metadata === "object"
    ? record.metadata
    : {};
  const deviceId = text(meta.device_id);
  if (!deviceId) throw new Error("Registro device_info sem metadata.device_id");

  const flow = normalizeFlow(meta.flow_rate && meta.flow_rate.value, meta.flow_rate && meta.flow_rate.unit);
  const geo = geoFromLocation(record && record.location);

  return {
    device_id: deviceId,
    device_name: text(meta.device_name),
    ref: text(meta.ref),
    ref2: text(meta.ref2),
    point_name: text(meta.point_name),
    latitude: geo.latitude,
    longitude: geo.longitude,
    latitude_source: geo.latitude_source,
    longitude_source: geo.longitude_source,
    geo_status: geo.geo_status,
    link_dashboard: text(meta.link_dashboard),
    link_dashboard2: text(meta.link_dashboard2),
    link_mapa: text(meta.link_mapa),
    last_com_at: parseDate(meta.last_com),
    last_com_raw: text(meta.last_com),
    flow_rate_raw: flow.raw,
    flow_rate_unit: flow.unit,
    flow_rate_m3h: flow.m3h,
    flow_rate_lps: flow.lps,
    pressure_mca: numericField(meta.pressure),
    total_consumption_m3: numericField(meta.total_comsumption),
    channeld_m3: numericField(meta.channeld),
    mean_raw: numericField(meta.mean),
    mean_volume_m3: numericField(meta.mean_volume),
    sla_7d: numericField(meta.sla_7d),
    actual_flow: numericField(meta.actual_flow),
    geolocation_raw: text(meta.geolocation && meta.geolocation.value),
    source_time: parseDate(record && record.time),
    metadata: meta,
    updated_at: nowIso,
  };
}

/**
 * Monta a linha de `device_snapshots` a partir de um device já normalizado.
 * captured_at = source_time (time do registro na API); chave única device_id + captured_at.
 */
export function buildDeviceSnapshot(deviceRow) {
  if (!deviceRow || !deviceRow.device_id) {
    throw new Error("Snapshot de device sem device_id");
  }
  if (!deviceRow.source_time) {
    throw new Error(`Device ${deviceRow.device_id} sem source_time para snapshot`);
  }
  return {
    device_id: deviceRow.device_id,
    captured_at: deviceRow.source_time,
    flow_rate_raw: deviceRow.flow_rate_raw ?? null,
    flow_rate_unit: deviceRow.flow_rate_unit ?? null,
    flow_rate_m3h: deviceRow.flow_rate_m3h ?? null,
    flow_rate_lps: deviceRow.flow_rate_lps ?? null,
    pressure_mca: deviceRow.pressure_mca ?? null,
    total_consumption_m3: deviceRow.total_consumption_m3 ?? null,
    channeld_m3: deviceRow.channeld_m3 ?? null,
    last_com_at: deviceRow.last_com_at ?? null,
  };
}

function pressureCoords(mapRecord) {
  const fromLocation = coordsFromLocation(mapRecord && mapRecord.location);
  if (fromLocation) return fromLocation;
  // Fallback: mapa.value no formato "lat,lon".
  return coordsFromString(mapRecord && mapRecord.value);
}

/**
 * Combina um registro do mapa de pressão com o registro da lista (mesmo group).
 * Retorno pronto para upsert em `pressure_points` (sem first_seen_at, com updated_at).
 */
export function buildPressurePoint(mapRecord, listRecord, nowIso = new Date().toISOString()) {
  const mapMeta = mapRecord && mapRecord.metadata && typeof mapRecord.metadata === "object"
    ? mapRecord.metadata
    : {};
  const list = listRecord && typeof listRecord === "object" ? listRecord : {};

  const deviceId = text(mapMeta.device_id);
  if (!deviceId) throw new Error("Registro do mapa de pressão sem metadata.device_id");

  const coords = pressureCoords(mapRecord);
  let lastComAt = parseDate(list.last_com_iso);
  if (!lastComAt) lastComAt = parseBrDate(mapMeta.last_input);

  return {
    device_id: deviceId,
    name: text(list.names) ?? text(mapMeta.device_name),
    device_name_tag: text(list.device_name_tag),
    ref: text(list.refs) ?? text(mapMeta.ref),
    latitude: coords ? coords.lat : null,
    longitude: coords ? coords.lon : null,
    pressure_mca: num(list.pressures) ?? num(mapMeta.pressure),
    pressure_min_alarm_mca: num(mapMeta.minPressure),
    pressure_state: text(mapMeta.pressureState),
    pressure_color: text(mapMeta.color),
    com_status: text(mapMeta.com_status),
    last_com_at: lastComAt,
    last_com_raw: text(list.last_com),
    last_input_raw: text(mapMeta.last_input),
    last_mov_raw: text(list.last_mov),
    max_7d_mca: num(list.max),
    min_7d_mca: num(list.min),
    mean_7d_mca: num(list.mean),
    link_dashboard: text(list.links),
    link_mapa: text(list.link_mapa),
    link_quality: text(mapMeta.link_quality),
    source_time: parseDate(mapRecord && mapRecord.time),
    raw: {
      list: listRecord ?? null,
      map: mapRecord ?? null,
    },
    updated_at: nowIso,
  };
}

/** Junta a lista (60 linhas) e o mapa (5 registros) de pressão por `group`. */
export function buildPressurePoints(listRows, mapRows, nowIso = new Date().toISOString()) {
  const byGroup = groupPressureList(listRows);
  if (!Array.isArray(mapRows)) return [];
  return mapRows.map((mapRecord) => {
    const group = mapRecord && mapRecord.group !== null && mapRecord.group !== undefined
      ? String(mapRecord.group)
      : "";
    return buildPressurePoint(mapRecord, byGroup[group] ?? null, nowIso);
  });
}

/** Monta a linha de `pressure_snapshots` a partir de um pressure point normalizado. */
export function buildPressureSnapshot(pointRow) {
  if (!pointRow || !pointRow.device_id) {
    throw new Error("Snapshot de pressão sem device_id");
  }
  if (!pointRow.source_time) {
    throw new Error(`Ponto de pressão ${pointRow.device_id} sem source_time para snapshot`);
  }
  return {
    device_id: pointRow.device_id,
    captured_at: pointRow.source_time,
    pressure_mca: pointRow.pressure_mca ?? null,
    pressure_state: pointRow.pressure_state ?? null,
    com_status: pointRow.com_status ?? null,
  };
}
