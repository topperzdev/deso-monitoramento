#!/usr/bin/env node
/**
 * Limpeza diária dos dados antigos no Supabase (retenção).
 * - device_snapshots: RETENTION_DEVICE_DAYS (default 30)
 * - pressure_snapshots: RETENTION_PRESSURE_DAYS (default 90)
 * - ingest_runs: 90 dias fixos
 * Zero dependências externas. DRY_RUN=1 apenas imprime o plano.
 */
try {
  process.loadEnvFile?.(".env.local");
} catch {
  // .env.local é opcional.
}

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

function parseRetentionDays(name, fallback) {
  const raw = envText(process.env[name]);
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    console.warn(`Aviso: ${name} inválido (${raw}); usando ${fallback} dias.`);
    return fallback;
  }
  return parsed;
}

function truncate(value, max = 500) {
  const str = String(value ?? "");
  return str.length <= max ? str : `${str.slice(0, max - 1)}…`;
}

function describeError(error) {
  if (!error) return "erro desconhecido";
  if (error.name === "TimeoutError" || error.name === "AbortError") return "timeout de 30s";
  return error.message || String(error);
}

const deviceDays = parseRetentionDays("RETENTION_DEVICE_DAYS", 30);
const pressureDays = parseRetentionDays("RETENTION_PRESSURE_DAYS", 90);
const INGEST_RUNS_DAYS = 90;

const now = new Date();
function daysAgo(days) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

const tasks = [
  {
    table: "device_snapshots",
    column: "captured_at",
    cutoff: daysAgo(deviceDays),
    retentionDays: deviceDays,
  },
  {
    table: "pressure_snapshots",
    column: "captured_at",
    cutoff: daysAgo(pressureDays),
    retentionDays: pressureDays,
  },
  {
    table: "ingest_runs",
    column: "started_at",
    cutoff: daysAgo(INGEST_RUNS_DAYS),
    retentionDays: INGEST_RUNS_DAYS,
  },
];

async function deleteOldRows(task) {
  const url = `${SUPABASE_URL}/rest/v1/${task.table}?${task.column}=lt.${encodeURIComponent(task.cutoff)}`;
  let res;
  try {
    res = await fetch(url, {
      method: "DELETE",
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        Prefer: "return=minimal",
      },
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    throw new Error(`${task.table}: ${describeError(error)}`);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`${task.table}: HTTP ${res.status}${detail ? ` — ${truncate(detail)}` : ""}`);
  }
}

async function main() {
  if (DRY_RUN) {
    const plan = {
      dry_run: true,
      now: now.toISOString(),
      retention: {
        device_snapshots_days: deviceDays,
        pressure_snapshots_days: pressureDays,
        ingest_runs_days: INGEST_RUNS_DAYS,
      },
      planned_deletes: tasks.map((task) => ({
        table: task.table,
        filter: `${task.column}=lt.${task.cutoff}`,
        retention_days: task.retentionDays,
      })),
    };
    console.log(JSON.stringify(plan));
    return;
  }

  if (!SUPABASE_URL || !SERVICE_KEY) {
    console.error(
      "ERRO: faltam variáveis do Supabase. Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_SECRET_KEY) — ou use DRY_RUN=1 para apenas simular.",
    );
    process.exitCode = 1;
    return;
  }

  const failures = [];
  for (const task of tasks) {
    try {
      await deleteOldRows(task);
      console.log(`OK cleanup ${task.table} ${task.column}<${task.cutoff} (retenção ${task.retentionDays}d)`);
    } catch (error) {
      failures.push(describeError(error));
      console.error(`ERRO cleanup ${describeError(error)}`);
    }
  }

  if (failures.length > 0) {
    console.error(`Limpeza concluída com ${failures.length} falha(s).`);
    process.exitCode = 1;
  } else {
    console.log("OK cleanup concluído");
  }
}

main().catch((error) => {
  console.error(`ERRO cleanup: ${describeError(error)}`);
  process.exitCode = 1;
});
