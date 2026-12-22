import test from "node:test";
import assert from "node:assert/strict";

import {
  buildDevice,
  buildDeviceSnapshot,
  buildPressurePoint,
  buildPressurePoints,
  buildPressureSnapshot,
  communicationLevel,
  geoFromLocation,
  groupPressureList,
  normalizeFlow,
  num,
  parseBrDate,
  parseDate,
  parseTagoResult,
  text,
} from "../lib/normalize.mjs";

const NOW = "2026-12-21T12:45:00.000Z";

function makeMacroRecord(overrides = {}) {
  const base = {
    id: "6b291f08aa922f002654fa4f",
    time: "2026-12-21T12:43:45.573Z",
    value: "EPMSE242 - Ologger15290",
    variable: "device_info",
    location: { type: "Point", coordinates: [-10.5642, -37.1776] },
    metadata: {
      ref: "ID 186 - UD Campo Grande",
      ref2: null,
      device_name: "EPMSE242",
      point_name: "Ologger15290",
      last_com: "2026-12-21T09:38:46-03:00",
      link_dashboard: "https://run.igua.com.br/dashboards/info/abc?dispositivo=dev-1",
      link_dashboard2: "https://run.igua.com.br/dashboards/info/def?dispositivo=dev-1",
      link_mapa: "https://igua.run.tago.io/dashboards/info/ghi?dispositivo2=dev-1",
      device_id: "dev-1",
      sla_7d: "0.00",
      mean: "84.69770916334686",
      mean_volume: "204.5",
      channeld: { value: 0, unit: "m³" },
      flow_rate: { value: 1.67, unit: "l/s" },
      // Campo propositalmente divergente: deve ser ignorado no cálculo.
      flow_rate_lps: { value: 0.46, unit: "l/s" },
      pressure: { value: -0.32, unit: "mca" },
      total_comsumption: { value: 145.5, unit: "m³" },
      actual_flow: { value: " ", unit: " " },
      geolocation: { value: "-10.5642,-37.1776", unit: " " },
    },
  };
  return {
    ...base,
    ...overrides,
    metadata: { ...base.metadata, ...(overrides.metadata ?? {}) },
  };
}

test("num: zeros, vazios, vírgula e lixo", () => {
  assert.equal(num(0), 0);
  assert.equal(num("0"), 0);
  assert.equal(num("0.00"), 0);
  assert.equal(num(-0.32), -0.32);
  assert.equal(num("5,25"), 5.25);
  assert.equal(num("1.234,56"), 1234.56);
  assert.equal(num("1,234.56"), 1234.56);
  assert.equal(num("  "), null);
  assert.equal(num(""), null);
  assert.equal(num(null), null);
  assert.equal(num(undefined), null);
  assert.equal(num("null"), null);
  assert.equal(num("NaN"), null);
  assert.equal(num("abc"), null);
});

test("text: limpa espaços e trata vazio/null como null", () => {
  assert.equal(text(" EPMSE242 "), "EPMSE242");
  assert.equal(text("Nunca comunicou"), "Nunca comunicou");
  assert.equal(text(" "), null);
  assert.equal(text(""), null);
  assert.equal(text("null"), null);
  assert.equal(text(null), null);
  assert.equal(text("0"), "0");
});

test("normalizeFlow: valor é sempre m³/h, mesmo quando a fonte rotula l/s", () => {
  // O rótulo de unidade da fonte é inconsistente; o valor numérico é sempre m³/h.
  const lps = normalizeFlow(1.67, "l/s");
  assert.deepEqual(lps, { raw: 1.67, unit: "l/s", lps: 0.464, m3h: 1.67 });

  const zero = normalizeFlow(0, "l/s");
  assert.deepEqual(zero, { raw: 0, unit: "l/s", lps: 0, m3h: 0 });
  assert.notEqual(zero.lps, null);

  assert.deepEqual(normalizeFlow(250, "l/s"), { raw: 250, unit: "l/s", lps: 69.444, m3h: 250 });
});

test("normalizeFlow: m3/h e m³/h -> m3h e lps", () => {
  assert.deepEqual(normalizeFlow(18, "m3/h"), { raw: 18, unit: "m3/h", lps: 5, m3h: 18 });
  assert.deepEqual(normalizeFlow(5, "m³/h"), { raw: 5, unit: "m³/h", lps: 1.389, m3h: 5 });
  assert.deepEqual(normalizeFlow(0, "m³/h"), { raw: 0, unit: "m³/h", lps: 0, m3h: 0 });
});

test("normalizeFlow: vazio vira tudo null; unidade desconhecida preserva bruto", () => {
  assert.deepEqual(normalizeFlow(" ", " "), { raw: null, unit: null, lps: null, m3h: null });
  assert.deepEqual(normalizeFlow("", "l/s"), { raw: null, unit: null, lps: null, m3h: null });
  assert.deepEqual(normalizeFlow("null", "l/s"), { raw: null, unit: null, lps: null, m3h: null });
  assert.deepEqual(normalizeFlow(null, "l/s"), { raw: null, unit: null, lps: null, m3h: null });

  assert.deepEqual(normalizeFlow(3, "GPM"), { raw: 3, unit: "GPM", lps: null, m3h: null });
  assert.deepEqual(normalizeFlow(0, " "), { raw: 0, unit: null, lps: null, m3h: null });
});

test("parseDate / parseBrDate: ISO, data brasileira e Nunca comunicou", () => {
  assert.equal(parseDate("2026-12-21T09:38:46-03:00"), "2026-12-21T12:38:46.000Z");
  assert.equal(parseDate("Nunca comunicou"), null);
  assert.equal(parseDate("null"), null);
  assert.equal(parseDate(""), null);
  assert.equal(parseDate("data inválida"), null);

  assert.equal(parseBrDate("29/10/26 às 14:16"), "2026-10-29T17:16:00.000Z");
  assert.equal(parseBrDate("21/12/2026 às 09:00"), "2026-12-21T12:00:00.000Z");
  assert.equal(parseBrDate("31/02/26 às 10:00"), null);
  assert.equal(parseBrDate("Nunca comunicou"), null);
  assert.equal(parseBrDate(""), null);
});

test("geoFromLocation: ok, adjusted (sinal positivo) e missing ([0,0]/inválido)", () => {
  const ok = geoFromLocation({ type: "Point", coordinates: [-10.5642, -37.1776] });
  assert.deepEqual(ok, {
    latitude: -10.5642,
    longitude: -37.1776,
    latitude_source: -10.5642,
    longitude_source: -37.1776,
    geo_status: "ok",
  });

  const adjusted = geoFromLocation({ type: "Point", coordinates: [10.881854, 37.514709] });
  assert.deepEqual(adjusted, {
    latitude: -10.881854,
    longitude: -37.514709,
    latitude_source: 10.881854,
    longitude_source: 37.514709,
    geo_status: "adjusted",
  });

  const parcial = geoFromLocation({ type: "Point", coordinates: [10.8, -37.5] });
  assert.equal(parcial.geo_status, "adjusted");
  assert.equal(parcial.latitude, -10.8);
  assert.equal(parcial.longitude, -37.5);

  const zero = geoFromLocation({ type: "Point", coordinates: [0, 0] });
  assert.equal(zero.geo_status, "missing");
  assert.equal(zero.latitude, null);
  assert.equal(zero.longitude, null);
  assert.equal(zero.latitude_source, 0);
  assert.equal(zero.longitude_source, 0);

  const ausente = geoFromLocation(undefined);
  assert.equal(ausente.geo_status, "missing");
  assert.equal(ausente.latitude_source, null);

  const invalido = geoFromLocation({ type: "Point", coordinates: [123, -37] });
  assert.equal(invalido.geo_status, "missing");
});

test("buildDevice: mapeia campos, ignora flow_rate_lps do metadata e normaliza escalares", () => {
  const record = makeMacroRecord();
  const device = buildDevice(record, NOW);

  assert.equal(device.device_id, "dev-1");
  assert.equal(device.device_name, "EPMSE242");
  assert.equal(device.ref, "ID 186 - UD Campo Grande");
  assert.equal(device.point_name, "Ologger15290");

  // O valor 1.67 é sempre m³/h (0.464 l/s), mesmo com unit "l/s" no metadata.
  assert.equal(device.flow_rate_raw, 1.67);
  assert.equal(device.flow_rate_unit, "l/s");
  assert.equal(device.flow_rate_lps, 0.464);
  assert.equal(device.flow_rate_m3h, 1.67);
  assert.equal(device.metadata.flow_rate_lps.value, 0.46);

  assert.equal(device.pressure_mca, -0.32);
  assert.equal(device.total_consumption_m3, 145.5);
  assert.equal(device.channeld_m3, 0);
  assert.equal(device.mean_raw, 84.69770916334686);
  assert.equal(device.mean_volume_m3, 204.5);
  assert.equal(device.sla_7d, 0);
  assert.equal(device.actual_flow, null);
  assert.equal(device.geolocation_raw, "-10.5642,-37.1776");
  assert.equal(device.last_com_at, "2026-12-21T12:38:46.000Z");
  assert.equal(device.last_com_raw, "2026-12-21T09:38:46-03:00");
  assert.equal(device.source_time, "2026-12-21T12:43:45.573Z");
  assert.equal(device.geo_status, "ok");
  assert.equal(device.latitude, -10.5642);
  assert.equal(device.updated_at, NOW);
  assert.equal(device.first_seen_at, undefined);
  assert.deepEqual(device.metadata, record.metadata);
});

test("buildDevice: zeros são preservados, vazios viram null e Nunca comunicou -> last_com_at null", () => {
  const record = makeMacroRecord({
    location: { type: "Point", coordinates: [10.881854, 37.514709] },
    metadata: {
      last_com: "Nunca comunicou",
      flow_rate: { value: 0, unit: "m3/h" },
      pressure: { value: 0, unit: "mca" },
      total_comsumption: { value: " ", unit: "m³" },
      channeld: { value: "", unit: "m³" },
      mean: " ",
      mean_volume: "null",
      sla_7d: null,
      actual_flow: { value: "null", unit: " " },
      geolocation: { value: " ", unit: " " },
      ref2: " ",
      point_name: null,
    },
  });
  const device = buildDevice(record, NOW);

  assert.equal(device.flow_rate_raw, 0);
  assert.equal(device.flow_rate_lps, 0);
  assert.equal(device.flow_rate_m3h, 0);
  assert.equal(device.pressure_mca, 0);
  assert.equal(device.total_consumption_m3, null);
  assert.equal(device.channeld_m3, null);
  assert.equal(device.mean_raw, null);
  assert.equal(device.mean_volume_m3, null);
  assert.equal(device.sla_7d, null);
  assert.equal(device.actual_flow, null);
  assert.equal(device.geolocation_raw, null);
  assert.equal(device.ref2, null);
  assert.equal(device.point_name, null);
  assert.equal(device.last_com_at, null);
  assert.equal(device.last_com_raw, "Nunca comunicou");
  assert.equal(device.geo_status, "adjusted");
  assert.equal(device.latitude, -10.881854);
  assert.equal(device.longitude, -37.514709);
  assert.equal(device.latitude_source, 10.881854);
});

test("buildDevice: metadata.mean em formato {value} também funciona", () => {
  const record = makeMacroRecord({ metadata: { mean: { value: 12.5, unit: "l/s" } } });
  const device = buildDevice(record, NOW);
  assert.equal(device.mean_raw, 12.5);
});

test("buildDevice exige device_id", () => {
  const record = makeMacroRecord({ metadata: { device_id: " " } });
  assert.throws(() => buildDevice(record, NOW), /device_id/);
});

test("buildDeviceSnapshot: só campos do snapshot, captured_at = source_time e sem timestamps voláteis", () => {
  const device = buildDevice(makeMacroRecord(), NOW);
  const snapshot = buildDeviceSnapshot(device);

  assert.deepEqual(Object.keys(snapshot).sort(), [
    "captured_at",
    "channeld_m3",
    "device_id",
    "flow_rate_lps",
    "flow_rate_m3h",
    "flow_rate_raw",
    "flow_rate_unit",
    "last_com_at",
    "pressure_mca",
    "total_consumption_m3",
  ]);
  assert.equal(snapshot.device_id, "dev-1");
  assert.equal(snapshot.captured_at, device.source_time);
  assert.equal(snapshot.flow_rate_lps, 0.464);
  assert.equal(snapshot.flow_rate_m3h, 1.67);
  assert.equal(snapshot.first_seen_at, undefined);
  assert.equal(snapshot.updated_at, undefined);
});

test("buildDeviceSnapshot exige source_time", () => {
  const device = buildDevice(makeMacroRecord(), NOW);
  device.source_time = null;
  assert.throws(() => buildDeviceSnapshot(device), /source_time/);
});

test("parseTagoResult extrai content[0].result e falha em formato inesperado", () => {
  const payload = { status: true, result: { content: [{ result: [{ id: 1 }] }] } };
  assert.deepEqual(parseTagoResult(payload), [{ id: 1 }]);
  assert.throws(() => parseTagoResult({ result: { content: [] } }), /inesperada/);
  assert.throws(() => parseTagoResult(null), /inesperada/);
});

function makePressureListRows() {
  return [
    { group: "1", variable: "names", value: "EPPAJU242" },
    { group: "1", variable: "device_name_tag", value: "AguaSolucoes_860751074167013" },
    { group: "1", variable: "refs", value: "Regional Norte - TC Propria" },
    { group: "1", variable: "pressures", value: "5.25" },
    { group: "1", variable: "last_com", value: "29/10/26 às 14:16" },
    { group: "1", variable: "max", value: "54.77" },
    { group: "1", variable: "min", value: "3.12" },
    { group: "1", variable: "mean", value: "27.443371266002828" },
    { group: "1", variable: "link_mapa", value: "https://run.igua.com.br/mapa?d=1" },
    { group: "1", variable: "links", value: "https://run.igua.com.br/dash?dispositivo=1" },
    { group: "1", variable: "last_com_iso", value: "2026-10-29T14:16:00-03:00" },
    { group: "1", variable: "last_mov", value: "0" },
    // Grupo 2 com vírgula decimal e sem alguns campos para testar fallback do mapa.
    { group: "2", variable: "names", value: "EPPAJU250" },
    { group: "2", variable: "refs", value: "Regional Norte - TC Ribeiropolis" },
    { group: "2", variable: "pressures", value: "6,29" },
    { group: "2", variable: "last_com", value: "21/12/26 às 09:00" },
    { group: "2", variable: "links", value: "https://run.igua.com.br/dash?dispositivo=2" },
    // Ruído de outros widgets não deve quebrar.
    { group: null, variable: "ignored", value: "x" },
  ];
}

function makePressureMapRecord(overrides = {}) {
  return {
    id: "map-1",
    time: "2026-12-21T12:43:45.184Z",
    value: "-10.2267,-36.8403",
    variable: "location",
    location: { type: "Point", coordinates: [-10.2267, -36.8403] },
    metadata: {
      color: "red",
      device_name: "EPPAJU242",
      pressure: "5.25",
      device_id: "p-1",
      link_quality: "https://run.igua.com.br/dash?dispositivo=1",
      com_status: "red",
      last_input: "29/10/26 às 14:16",
      ref: "Regional Norte - TC Propria Saída da EAT",
      minPressure: "3",
      pressureState: "green",
    },
    group: "1",
    ...overrides,
  };
}

test("groupPressureList agrupa por group e ignora linhas sem group", () => {
  const grouped = groupPressureList(makePressureListRows());
  assert.equal(grouped["1"].names, "EPPAJU242");
  assert.equal(grouped["1"].pressures, "5.25");
  assert.equal(grouped["2"].pressures, "6,29");
  assert.equal(grouped[null], undefined);
  assert.deepEqual(groupPressureList(null), {});
});

test("buildPressurePoint: join lista + mapa mapeia todos os campos", () => {
  const grouped = groupPressureList(makePressureListRows());
  const point = buildPressurePoint(makePressureMapRecord(), grouped["1"], NOW);

  assert.equal(point.device_id, "p-1");
  assert.equal(point.name, "EPPAJU242");
  assert.equal(point.device_name_tag, "AguaSolucoes_860751074167013");
  assert.equal(point.ref, "Regional Norte - TC Propria");
  assert.equal(point.latitude, -10.2267);
  assert.equal(point.longitude, -36.8403);
  assert.equal(point.pressure_mca, 5.25);
  assert.equal(point.pressure_min_alarm_mca, 3);
  assert.equal(point.pressure_state, "green");
  assert.equal(point.pressure_color, "red");
  assert.equal(point.com_status, "red");
  assert.equal(point.last_com_at, "2026-10-29T17:16:00.000Z");
  assert.equal(point.last_com_raw, "29/10/26 às 14:16");
  assert.equal(point.last_input_raw, "29/10/26 às 14:16");
  assert.equal(point.last_mov_raw, "0");
  assert.equal(point.max_7d_mca, 54.77);
  assert.equal(point.min_7d_mca, 3.12);
  assert.equal(point.mean_7d_mca, 27.443371266002828);
  assert.equal(point.link_dashboard, "https://run.igua.com.br/dash?dispositivo=1");
  assert.equal(point.link_mapa, "https://run.igua.com.br/mapa?d=1");
  assert.equal(point.link_quality, "https://run.igua.com.br/dash?dispositivo=1");
  assert.equal(point.source_time, "2026-12-21T12:43:45.184Z");
  assert.equal(point.updated_at, NOW);
  assert.equal(point.first_seen_at, undefined);
  assert.equal(point.raw.map.metadata.device_id, "p-1");
  assert.equal(point.raw.list.names, "EPPAJU242");
});

test("buildPressurePoint: fallbacks (nome/ref/pressão do mapa), vírgula decimal e last_input", () => {
  const grouped = groupPressureList(makePressureListRows());
  const mapRecord = makePressureMapRecord({
    group: "2",
    time: "2026-12-21T12:50:00.000Z",
    location: undefined,
    value: "-10.5434,-37.4315",
    metadata: {
      color: "green",
      device_name: "EPPAJU250",
      pressure: "6.29",
      device_id: "p-2",
      link_quality: "https://quality/2",
      com_status: "green",
      last_input: "21/12/26 às 09:00",
      ref: "Ref do mapa",
      minPressure: "2",
      pressureState: "green",
    },
  });
  const point = buildPressurePoint(mapRecord, grouped["2"], NOW);

  assert.equal(point.device_id, "p-2");
  assert.equal(point.name, "EPPAJU250");
  assert.equal(point.ref, "Regional Norte - TC Ribeiropolis");
  assert.equal(point.pressure_mca, 6.29); // vírgula da lista
  assert.equal(point.latitude, -10.5434); // fallback map.value
  assert.equal(point.longitude, -37.4315);
  assert.equal(point.max_7d_mca, null);
  assert.equal(point.min_7d_mca, null);
  assert.equal(point.mean_7d_mca, null);
  assert.equal(point.link_mapa, null);
  assert.equal(point.device_name_tag, null);
  // Sem last_com_iso: usa last_input do mapa ("21/12/26 às 09:00" -> 12:00Z)
  assert.equal(point.last_com_at, "2026-12-21T12:00:00.000Z");
  assert.equal(point.source_time, "2026-12-21T12:50:00.000Z");
});

test("buildPressurePoint: grupo sem lista usa todos os fallbacks do mapa", () => {
  const mapRecord = makePressureMapRecord({ group: "9" });
  const point = buildPressurePoint(mapRecord, undefined, NOW);
  assert.equal(point.name, "EPPAJU242");
  assert.equal(point.ref, "Regional Norte - TC Propria Saída da EAT");
  assert.equal(point.pressure_mca, 5.25);
  assert.equal(point.last_com_at, "2026-10-29T17:16:00.000Z");
  assert.equal(point.link_dashboard, null);
  assert.equal(point.last_com_raw, null);
  assert.equal(point.last_mov_raw, null);
});

test("buildPressurePoints junta 5 mapas com lista por group e gera snapshots", () => {
  const listRows = makePressureListRows();
  const mapRows = [
    makePressureMapRecord(),
    makePressureMapRecord({
      group: "2",
      metadata: { ...makePressureMapRecord().metadata, device_id: "p-2", device_name: "EPPAJU250" },
    }),
  ];
  const points = buildPressurePoints(listRows, mapRows, NOW);
  assert.equal(points.length, 2);
  assert.deepEqual(points.map((p) => p.device_id), ["p-1", "p-2"]);
  assert.equal(points[1].pressure_mca, 6.29);

  const snapshot = buildPressureSnapshot(points[0]);
  assert.deepEqual(snapshot, {
    device_id: "p-1",
    captured_at: "2026-12-21T12:43:45.184Z",
    pressure_mca: 5.25,
    pressure_state: "green",
    com_status: "red",
  });
  assert.deepEqual(buildPressurePoints(null, null, NOW), []);
});

test("buildPressureSnapshot exige source_time", () => {
  const grouped = groupPressureList(makePressureListRows());
  const point = buildPressurePoint(makePressureMapRecord(), grouped["1"], NOW);
  point.source_time = null;
  assert.throws(() => buildPressureSnapshot(point), /source_time/);
});

test("communicationLevel: limites de 6h/24h, futuro e null", () => {
  const now = new Date("2026-12-21T12:00:00.000Z");
  const isoHoursAgo = (hours) => new Date(now.getTime() - hours * 3600000).toISOString();

  assert.equal(communicationLevel(isoHoursAgo(0.1), now), "ok");
  assert.equal(communicationLevel(isoHoursAgo(6), now), "ok");
  assert.equal(communicationLevel(isoHoursAgo(6.01), now), "warn");
  assert.equal(communicationLevel(isoHoursAgo(24), now), "warn");
  assert.equal(communicationLevel(isoHoursAgo(24.01), now), "off");
  assert.equal(communicationLevel(isoHoursAgo(-2), now), "ok"); // futuro
  assert.equal(communicationLevel(null, now), "off");
  assert.equal(communicationLevel("Nunca comunicou", now), "off");
});

test("idempotência: payloads determinísticos com o mesmo now e chaves estáveis", () => {
  const record = makeMacroRecord();
  const deviceA = buildDevice(record, NOW);
  const deviceB = buildDevice(record, NOW);
  assert.deepEqual(deviceA, deviceB);

  const snapA = buildDeviceSnapshot(deviceA);
  const snapB = buildDeviceSnapshot(deviceB);
  assert.deepEqual(snapA, snapB);
  assert.equal(snapA.device_id, deviceA.device_id);
  assert.equal(snapA.captured_at, deviceA.source_time);

  const grouped = groupPressureList(makePressureListRows());
  const mapRecord = makePressureMapRecord();
  const pointA = buildPressurePoint(mapRecord, grouped["1"], NOW);
  const pointB = buildPressurePoint(mapRecord, grouped["1"], NOW);
  assert.deepEqual(pointA, pointB);

  const pressureSnapA = buildPressureSnapshot(pointA);
  const pressureSnapB = buildPressureSnapshot(pointB);
  assert.deepEqual(pressureSnapA, pressureSnapB);
  assert.equal(pressureSnapA.captured_at, mapRecord.time);

  // O payload de upsert não carrega first_seen_at (default do banco).
  assert.equal("first_seen_at" in deviceA, false);
  assert.equal("first_seen_at" in pointA, false);
  assert.equal("updated_at" in snapA, false);
  assert.equal("updated_at" in pressureSnapA, false);
});
