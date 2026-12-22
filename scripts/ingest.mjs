#!/usr/bin/env node
/**
 * Robô de coleta RUN Iguá (TagoIO) -> Supabase.
 * Zero dependências externas (Node 20+, fetch nativo). Executado pelo GitHub Actions
 * a cada 5 minutos ou localmente via `node scripts/ingest.mjs`.
 */
import {
  buildDevice,
  buildDeviceSnapshot,
  buildPressurePoints,
  buildPressureSnapshot,
  communicationLevel,
  parseTagoResult,
} from "./lib/normalize.mjs";

try {
  process.loadEnvFile?.(".env.local");
} catch {
  // .env.local é opcional (no GitHub Actions tudo vem de Secrets).
}

const TAGO_BASE = "https://api.68ac6688846dfa2ec3a507a3.tagoio.net";
// Token público embutido no JS do site RUN Iguá; pode ser sobrescrito por TAGO_TOKEN.
const TAGO_PUBLIC_TOKEN = "80e303cc-6543-4b86-98c6-e89d6453ce01";

const envText = (value) => (typeof value === "string" ? value.trim() : "");
const DRY_RUN = ["1", "true", "yes"].includes(envText(process.env.DRY_RUN).toLowerCase());

// Aceita Project URL (https://<ref>.supabase.co) ou a Data API URL
// (https://<ref>.supabase.co/rest/v1); o script sempre acrescenta /rest/v1.
function normalizeSupabaseUrl(value) {
  return envText(value)
    .replace(/\/+$/, "")
    .replace(/\/rest\/v1$/i, "")
    .replace(/\/+$/, "");
}

const SUPABASE_URL = normalizeSupabaseUrl(
  envText(process.env.SUPABASE_URL) || envText(process.env.NEXT_PUBLIC_SUPABASE_URL),
);
const SERVICE_KEY = envText(process.env.SUPABASE_SERVICE_ROLE_KEY) || envText(process.env.SUPABASE_SECRET_KEY);
const TAGO_TOKEN = envText(process.env.TAGO_TOKEN) || TAGO_PUBLIC_TOKEN;

const MACRO_PATH = "/data/68094630a44e13000acdf11a/68094630a44e13000acdf11b";
const PRESSURE_LIST_PATH = "/data/68079fae70defa000aa8f2e7/68079fae70defa000aa8f2e8";
const PRESSURE_MAP_PATH = "/data/68079f7b6ae7fc000a993d55/68079f7b6ae7fc000a993d56";

const MACRO_QUERY = {
  "blueprint_devices[0][id]": "67c6002c4a32de000a30d2c3",
  "blueprint_devices[0][origin]": "680946b6cf9857000a516a73",
  "blueprint_devices[0][bucket]": "680946b6cf9857000a516a73",
};

function truncate(value, max = 1000) {
  const str = String(value ?? "");
  if (str.length <= max) return str;
  return `${str.slice(0, Math.max(0, max - 1))}…`;
}

function describeError(error) {
  if (!error) return "erro desconhecido";
  if (error.name === "TimeoutError" || error.name === "AbortError") return "timeout de 20s";
  const cause = error.cause && error.cause.message ? ` (${error.cause.message})` : "";
  return `${error.message || String(error)}${cause}`;
}

function tagoUrl(path, query) {
  const qs = query ? new URLSearchParams(query).toString() : "";
  return `${TAGO_BASE}${path}${qs ? `?${qs}` : ""}`;
}

async function fetchTago(name, url) {
  let res;
  try {
    res = await fetch(url, {
      headers: { token: TAGO_TOKEN, Accept: "application/json" },
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    throw new Error(`TagoIO ${name}: ${describeError(error)}`);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`TagoIO ${name}: HTTP ${res.status}${body ? ` — ${truncate(body, 200)}` : ""}`);
  }

  let payload;
  try {
    payload = await res.json();
  } catch {
    throw new Error(`TagoIO ${name}: resposta não é JSON válido`);
  }

  try {
    return parseTagoResult(payload);
  } catch (error) {
    throw new Error(`TagoIO ${name}: ${describeError(error)}`);
  }
}

async function supabaseRequest(method, path, { body, prefer } = {}) {
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;

  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    throw new Error(`Supabase ${method} ${path.split("?")[0]}: ${describeError(error)}`);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `Supabase ${method} ${path.split("?")[0]}: HTTP ${res.status}${detail ? ` — ${truncate(detail, 500)}` : ""}`,
    );
  }
}

async function supabaseSelect(path) {
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    Accept: "application/json",
  };

  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    throw new Error(`Supabase GET ${path.split("?")[0]}: ${describeError(error)}`);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `Supabase GET ${path.split("?")[0]}: HTTP ${res.status}${detail ? ` — ${truncate(detail, 500)}` : ""}`,
    );
  }
  return res.json();
}

let runStartedAt = new Date().toISOString();

/**
 * Corrige snapshots antigos gravados com a regra errada de unidade (flow_rate_unit='l/s'
 * tratado como l/s de verdade). O valor bruto sempre foi m³/h; recalculamos m3h e lps.
 * Idempotente: depois da primeira execução não encontra mais linhas divergentes.
 */
async function repairLegacySnapshots() {
  const rows = await supabaseSelect(
    "device_snapshots?select=id,flow_rate_raw,flow_rate_m3h,flow_rate_lps&flow_rate_unit=eq.l%2Fs&flow_rate_raw=not.is.null&order=id.asc&limit=5000",
  );
  if (!Array.isArray(rows) || rows.length === 0) return 0;

  const round3 = (value) => Math.round((value + Number.EPSILON) * 1000) / 1000;
  const pending = rows.filter((row) => {
    const raw = Number(row.flow_rate_raw);
    if (!Number.isFinite(raw)) return false;
    const expectedLps = round3(raw / 3.6);
    const m3hOk = row.flow_rate_m3h !== null && Math.abs(Number(row.flow_rate_m3h) - raw) <= 0.0005;
    const lpsOk = row.flow_rate_lps !== null && Math.abs(Number(row.flow_rate_lps) - expectedLps) <= 0.0005;
    return !m3hOk || !lpsOk;
  });
  if (pending.length === 0) return 0;

  for (let i = 0; i < pending.length; i += 8) {
    const chunk = pending.slice(i, i + 8);
    await Promise.all(
      chunk.map((row) => {
        const raw = Number(row.flow_rate_raw);
        return supabaseRequest("PATCH", `device_snapshots?id=eq.${row.id}`, {
          body: { flow_rate_m3h: round3(raw), flow_rate_lps: round3(raw / 3.6) },
          prefer: "return=minimal",
        });
      }),
    );
  }
  return pending.length;
}

function logSummary(status, { devices, snapshots, pressure, pressureSnapshots, snapshotTime, error }) {
  const line = `${status} devices=${devices} snapshots=${snapshots} pressure=${pressure} pressure_snapshots=${pressureSnapshots} snapshot_time=${snapshotTime ?? "-"}`;
  if (status === "OK") console.log(line);
  else console.log(`${line}${error ? ` erro=${truncate(error, 240)}` : ""}`);
}

async function main() {
  runStartedAt = new Date().toISOString();
  const startedAt = runStartedAt;

  console.log(`Coleta RUN Iguá iniciada em ${startedAt}${DRY_RUN ? " (DRY_RUN — sem gravação)" : ""}`);

  const [macroRes, listRes, mapRes] = await Promise.allSettled([
    fetchTago("macromedidores", tagoUrl(MACRO_PATH, MACRO_QUERY)),
    fetchTago("pressão (lista)", tagoUrl(PRESSURE_LIST_PATH)),
    fetchTago("pressão (mapa)", tagoUrl(PRESSURE_MAP_PATH)),
  ]);

  if (macroRes.status === "rejected") {
    throw new Error(`Falha ao buscar macromedidores: ${describeError(macroRes.reason)}`);
  }

  const nowIso = new Date().toISOString();
  const nowDate = new Date(nowIso);

  const devices = macroRes.value.map((record) => buildDevice(record, nowIso));
  const deviceSnapshots = devices.map((device) => buildDeviceSnapshot(device));

  const sourceTimes = devices
    .map((device) => (device.source_time ? Date.parse(device.source_time) : Number.NaN))
    .filter((value) => Number.isFinite(value));
  const sourceSnapshotAt = sourceTimes.length
    ? new Date(Math.max(...sourceTimes)).toISOString()
    : null;

  // Pressão é best-effort: qualquer falha vira status "partial", sem impedir os devices.
  let pressureError = null;
  let pressurePoints = [];
  let pressureSnapshots = [];

  const pressureFetchErrors = [];
  if (listRes.status === "rejected") pressureFetchErrors.push(describeError(listRes.reason));
  if (mapRes.status === "rejected") pressureFetchErrors.push(describeError(mapRes.reason));

  if (pressureFetchErrors.length > 0) {
    pressureError = pressureFetchErrors.join("; ");
  } else {
    try {
      pressurePoints = buildPressurePoints(listRes.value, mapRes.value, nowIso);
      if (pressurePoints.length === 0) {
        pressureError = "TagoIO pressão: nenhum ponto retornado";
        pressurePoints = [];
      } else {
        pressureSnapshots = pressurePoints.map((point) => buildPressureSnapshot(point));
      }
    } catch (error) {
      pressureError = `Falha ao normalizar pressão: ${describeError(error)}`;
      pressurePoints = [];
      pressureSnapshots = [];
    }
  }

  if (DRY_RUN) {
    const geo = { ok: 0, adjusted: 0, missing: 0 };
    const communication = { ok: 0, warn: 0, off: 0, future: 0 };
    for (const device of devices) {
      geo[device.geo_status] = (geo[device.geo_status] ?? 0) + 1;
      const level = communicationLevel(device.last_com_at, nowDate);
      communication[level] += 1;
      if (device.last_com_at && Date.parse(device.last_com_at) > nowDate.getTime()) {
        communication.future += 1;
      }
    }

    const first = devices[0];
    const sample = first
      ? {
          device_id: first.device_id,
          device_name: first.device_name,
          ref: first.ref,
          point_name: first.point_name,
          source_time: first.source_time,
          flow_rate_raw: first.flow_rate_raw,
          flow_rate_unit: first.flow_rate_unit,
          flow_rate_lps: first.flow_rate_lps,
          flow_rate_m3h: first.flow_rate_m3h,
          pressure_mca: first.pressure_mca,
          geo_status: first.geo_status,
          latitude: first.latitude,
          longitude: first.longitude,
          last_com_at: first.last_com_at,
        }
      : null;

    const summary = {
      dry_run: true,
      status: pressureError ? "partial" : "ok",
      devices: devices.length,
      device_snapshots: deviceSnapshots.length,
      pressure_points: pressurePoints.length,
      pressure_snapshots: pressureSnapshots.length,
      snapshot_time: sourceSnapshotAt,
      source_snapshot_at: sourceSnapshotAt,
      pressure_status: pressureError ? "partial" : "ok",
      error_message: pressureError,
      geo_status: geo,
      communication,
      sample,
    };
    console.log(JSON.stringify(summary));
    return;
  }

  // 1) Devices (sem first_seen_at; updated_at = now) — um único request em lote.
  await supabaseRequest("POST", "devices?on_conflict=device_id", {
    body: devices,
    prefer: "resolution=merge-duplicates,return=minimal",
  });

  // 2) Snapshots dos devices (idempotente por device_id + captured_at).
  await supabaseRequest("POST", "device_snapshots?on_conflict=device_id,captured_at", {
    body: deviceSnapshots,
    prefer: "resolution=ignore-duplicates,return=minimal",
  });

  // 2b) Reparo único de snapshots antigos com unidade "l/s" gravados com a regra errada.
  let repairedSnapshots = 0;
  try {
    repairedSnapshots = await repairLegacySnapshots();
    if (repairedSnapshots > 0) {
      console.log(`Reparados ${repairedSnapshots} snapshots com unidade l/s legada.`);
    }
  } catch (error) {
    console.error(`Aviso: falha ao reparar snapshots legados: ${describeError(error)}`);
  }

  // 3) Pressão (se disponível): estado atual + snapshots.
  let pressureCount = 0;
  let pressureSnapshotCount = 0;
  if (!pressureError) {
    try {
      await supabaseRequest("POST", "pressure_points?on_conflict=device_id", {
        body: pressurePoints,
        prefer: "resolution=merge-duplicates,return=minimal",
      });
      pressureCount = pressurePoints.length;

      await supabaseRequest("POST", "pressure_snapshots?on_conflict=device_id,captured_at", {
        body: pressureSnapshots,
        prefer: "resolution=ignore-duplicates,return=minimal",
      });
      pressureSnapshotCount = pressureSnapshots.length;
    } catch (error) {
      pressureError = `Falha ao gravar pressão: ${describeError(error)}`;
    }
  }

  const status = pressureError ? "partial" : "ok";
  const finishedAt = new Date().toISOString();

  // 4) Registro da execução (monitoramento do robô).
  await supabaseRequest("POST", "ingest_runs", {
    body: {
      started_at: startedAt,
      finished_at: finishedAt,
      status,
      source_snapshot_at: sourceSnapshotAt,
      devices_count: devices.length,
      pressure_points_count: pressureCount,
      error_message: pressureError ? truncate(pressureError, 1000) : null,
    },
    prefer: "return=minimal",
  });

  if (status === "ok") {
    logSummary("OK", {
      devices: devices.length,
      snapshots: deviceSnapshots.length,
      pressure: pressureCount,
      pressureSnapshots: pressureSnapshotCount,
      snapshotTime: sourceSnapshotAt,
    });
  } else {
    logSummary("PARTIAL", {
      devices: devices.length,
      snapshots: deviceSnapshots.length,
      pressure: pressureCount,
      pressureSnapshots: pressureSnapshotCount,
      snapshotTime: sourceSnapshotAt,
      error: pressureError,
    });
  }
}

async function handleFatal(error) {
  const message = truncate(describeError(error), 1000);
  console.error(`ERRO ingestão: ${message}`);

  if (!DRY_RUN && SUPABASE_URL && SERVICE_KEY) {
    try {
      await supabaseRequest("POST", "ingest_runs", {
        body: {
          started_at: runStartedAt,
          finished_at: new Date().toISOString(),
          status: "error",
          source_snapshot_at: null,
          devices_count: 0,
          pressure_points_count: 0,
          error_message: message,
        },
        prefer: "return=minimal",
      });
    } catch (insertError) {
      console.error(`ERRO ao registrar ingest_run de erro: ${describeError(insertError)}`);
    }
  }

  process.exitCode = 1;
}

if (!DRY_RUN && (!SUPABASE_URL || !SERVICE_KEY)) {
  console.error(
    "ERRO: faltam variáveis do Supabase. Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_SECRET_KEY) no ambiente/.env.local — ou use DRY_RUN=1 para apenas simular.",
  );
  process.exit(1);
} else {
  main().catch(handleFatal);
}
