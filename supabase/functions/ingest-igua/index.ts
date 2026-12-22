// @ts-nocheck
/**
 * Edge Function: coleta RUN Iguá (TagoIO) -> Supabase.
 *
 * Mesma lógica de `scripts/ingest.mjs`, rodando dentro do Supabase a cada 5 minutos
 * via pg_cron + pg_net. Sem dependências externas; `normalize.mjs` é compartilhado
 * com os scripts Node.
 *
 * Gatilho: POST /functions/v1/ingest-igua
 *   - Se o secret INGEST_KEY existir, exige o header `x-ingest-key` igual.
 *   - GET ?health=1 responde sem autenticação (diagnóstico).
 * Secrets do Supabase (injetados automaticamente): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * (legado) ou SUPABASE_SECRET_KEYS (JSON com chave "default"). TAGO_TOKEN é opcional
 * (padrão: token público do site RUN Iguá).
 */
import {
  buildDevice,
  buildDeviceSnapshot,
  buildPressurePoints,
  buildPressureSnapshot,
  communicationLevel,
  parseTagoResult,
} from "../_shared/normalize.mjs";

const TAGO_BASE = "https://api.68ac6688846dfa2ec3a507a3.tagoio.net";
// Token público embutido no JS do site RUN Iguá; pode ser sobrescrito por TAGO_TOKEN.
const TAGO_PUBLIC_TOKEN = "80e303cc-6543-4b86-98c6-e89d6453ce01";

const MACRO_PATH = "/data/68094630a44e13000acdf11a/68094630a44e13000acdf11b";
const PRESSURE_LIST_PATH = "/data/68079fae70defa000aa8f2e7/68079fae70defa000aa8f2e8";
const PRESSURE_MAP_PATH = "/data/68079f7b6ae7fc000a993d55/68079f7b6ae7fc000a993d56";

const MACRO_QUERY = {
  "blueprint_devices[0][id]": "67c6002c4a32de000a30d2c3",
  "blueprint_devices[0][origin]": "680946b6cf9857000a516a73",
  "blueprint_devices[0][bucket]": "680946b6cf9857000a516a73",
};

const envText = (value) => (typeof value === "string" ? value.trim() : "");

function readEnv(name) {
  try {
    return envText(Deno.env.get(name));
  } catch {
    return "";
  }
}

// Aceita Project URL (https://<ref>.supabase.co) ou a Data API URL
// (https://<ref>.supabase.co/rest/v1); a função sempre acrescenta /rest/v1.
function normalizeSupabaseUrl(value) {
  return envText(value)
    .replace(/\/+$/, "")
    .replace(/\/rest\/v1$/i, "")
    .replace(/\/+$/, "");
}

function resolveServiceKey() {
  const legacy = readEnv("SUPABASE_SERVICE_ROLE_KEY") || readEnv("SUPABASE_SECRET_KEY");
  if (legacy) return legacy;

  const raw = readEnv("SUPABASE_SECRET_KEYS");
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    return envText(parsed?.default);
  } catch {
    return "";
  }
}

function readConfig() {
  return {
    dryRun: ["1", "true", "yes"].includes(readEnv("DRY_RUN").toLowerCase()),
    supabaseUrl: normalizeSupabaseUrl(readEnv("SUPABASE_URL") || readEnv("NEXT_PUBLIC_SUPABASE_URL")),
    serviceKey: resolveServiceKey(),
    tagoToken: readEnv("TAGO_TOKEN") || TAGO_PUBLIC_TOKEN,
    ingestKey: readEnv("INGEST_KEY"),
  };
}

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

async function fetchTago(cfg, name, url) {
  let res;
  try {
    res = await fetch(url, {
      headers: { token: cfg.tagoToken, Accept: "application/json" },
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

async function supabaseRequest(cfg, method, path, { body, prefer } = {}) {
  const headers = {
    apikey: cfg.serviceKey,
    Authorization: `Bearer ${cfg.serviceKey}`,
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;

  let res;
  try {
    res = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, {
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

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function runIngest(cfg, startedAt) {
  const startedMs = Date.parse(startedAt);
  console.log(`Coleta RUN Iguá iniciada em ${startedAt}${cfg.dryRun ? " (DRY_RUN — sem gravação)" : ""}`);

  const [macroRes, listRes, mapRes] = await Promise.allSettled([
    fetchTago(cfg, "macromedidores", tagoUrl(MACRO_PATH, MACRO_QUERY)),
    fetchTago(cfg, "pressão (lista)", tagoUrl(PRESSURE_LIST_PATH)),
    fetchTago(cfg, "pressão (mapa)", tagoUrl(PRESSURE_MAP_PATH)),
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
  const sourceSnapshotAt = sourceTimes.length ? new Date(Math.max(...sourceTimes)).toISOString() : null;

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

  if (cfg.dryRun) {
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

    return {
      ok: true,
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
      duration_ms: Date.now() - startedMs,
    };
  }

  // 1) Devices (sem first_seen_at; updated_at = now) — um único request em lote.
  await supabaseRequest(cfg, "POST", "devices?on_conflict=device_id", {
    body: devices,
    prefer: "resolution=merge-duplicates,return=minimal",
  });

  // 2) Snapshots dos devices (idempotente por device_id + captured_at).
  await supabaseRequest(cfg, "POST", "device_snapshots?on_conflict=device_id,captured_at", {
    body: deviceSnapshots,
    prefer: "resolution=ignore-duplicates,return=minimal",
  });

  // 3) Pressão (se disponível): estado atual + snapshots.
  let pressureCount = 0;
  let pressureSnapshotCount = 0;
  if (!pressureError) {
    try {
      await supabaseRequest(cfg, "POST", "pressure_points?on_conflict=device_id", {
        body: pressurePoints,
        prefer: "resolution=merge-duplicates,return=minimal",
      });
      pressureCount = pressurePoints.length;

      await supabaseRequest(cfg, "POST", "pressure_snapshots?on_conflict=device_id,captured_at", {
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
  await supabaseRequest(cfg, "POST", "ingest_runs", {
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

  console.log(
    `${status === "ok" ? "OK" : "PARTIAL"} devices=${devices.length} snapshots=${deviceSnapshots.length} pressure=${pressureCount} pressure_snapshots=${pressureSnapshotCount} snapshot_time=${sourceSnapshotAt ?? "-"}${
      status === "ok" ? "" : pressureError ? ` erro=${truncate(pressureError, 240)}` : ""
    }`,
  );

  return {
    ok: true,
    status,
    devices: devices.length,
    device_snapshots: deviceSnapshots.length,
    pressure_points: pressureCount,
    pressure_snapshots: pressureSnapshotCount,
    snapshot_time: sourceSnapshotAt,
    source_snapshot_at: sourceSnapshotAt,
    error_message: pressureError,
    duration_ms: Date.now() - startedMs,
  };
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const cfg = readConfig();

  if (url.searchParams.get("health") === "1") {
    return json({
      ok: true,
      service: "ingest-igua",
      time: new Date().toISOString(),
      dry_run: cfg.dryRun,
      has_supabase_url: Boolean(cfg.supabaseUrl),
      has_service_key: Boolean(cfg.serviceKey),
      auth_required: Boolean(cfg.ingestKey),
    });
  }

  if (cfg.ingestKey) {
    const provided = envText(req.headers.get("x-ingest-key"));
    if (provided !== cfg.ingestKey) {
      return json({ ok: false, status: "unauthorized", error: "x-ingest-key inválido ou ausente" }, 401);
    }
  }

  if (req.method !== "POST") {
    return json({ ok: false, status: "method_not_allowed", error: "Use POST" }, 405);
  }

  const runStartedAt = new Date().toISOString();

  if (!cfg.dryRun && (!cfg.supabaseUrl || !cfg.serviceKey)) {
    const message =
      "Faltam variáveis do Supabase. Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_SECRET_KEYS) — ou use DRY_RUN=1 para apenas simular.";
    console.error(`ERRO ingestão: ${message}`);
    return json({ ok: false, status: "error", error: message }, 500);
  }

  try {
    const summary = await runIngest(cfg, runStartedAt);
    return json(summary, 200);
  } catch (error) {
    const message = truncate(describeError(error), 1000);
    console.error(`ERRO ingestão: ${message}`);

    if (!cfg.dryRun && cfg.supabaseUrl && cfg.serviceKey) {
      try {
        await supabaseRequest(cfg, "POST", "ingest_runs", {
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

    return json({ ok: false, status: "error", error: message }, 500);
  }
});
