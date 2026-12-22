import type { ReactNode } from "react";

import { MacroTable } from "@/components/MacroTable";
import { SetupNotice } from "@/components/SetupNotice";
import { loadOverview } from "@/lib/data";
import {
  commStatus,
  formatDateTime,
  formatNumber,
  formatRelative,
  geoStatusInfo,
  lastCommPresentation,
  truncateText,
} from "@/lib/format";
import { findMunicipality } from "@/lib/geo";
import { deriveLocality } from "@/lib/locality";
import type { CommLevel, MacroTableRow } from "@/lib/types";

export const dynamic = "force-dynamic";

const KPI_TONES = {
  petrol: { chip: "bg-petrol-50 text-petrol-700 ring-petrol-600/15", value: "text-petrol-900" },
  emerald: { chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", value: "text-emerald-800" },
  rose: { chip: "bg-rose-50 text-rose-700 ring-rose-600/20", value: "text-rose-800" },
  cyan: { chip: "bg-cyan-50 text-cyan-800 ring-cyan-600/20", value: "text-petrol-900" },
} as const;

function KpiCard({
  label,
  value,
  hint,
  tone,
  icon,
}: {
  label: string;
  value: number;
  hint: string;
  tone: keyof typeof KPI_TONES;
  icon: ReactNode;
}) {
  const styles = KPI_TONES[tone];
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_36px_-28px_rgba(8,51,68,0.35)] transition-shadow hover:shadow-[0_1px_2px_rgba(15,23,42,0.04),0_20px_40px_-24px_rgba(8,51,68,0.45)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
        <span
          className={["flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1", styles.chip].join(
            " ",
          )}
        >
          {icon}
        </span>
      </div>
      <p className={["mt-2 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl", styles.value].join(" ")}>
        {value}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{hint}</p>
    </div>
  );
}

function commBadgeTitle(level: CommLevel, isFuture: boolean, lastComAt: string | null): string {
  if (level === "ok" && isFuture) return "Comunicando — data no futuro (horário à frente na fonte)";
  if (level === "ok") return "Comunicando — última comunicação há 6 h ou menos";
  if (level === "warn") return "Atenção — última comunicação entre 6 h e 24 h";
  return lastComAt === null
    ? "Sem comunicação — nenhum registro válido de comunicação"
    : "Sem comunicação — última comunicação há mais de 24 h";
}

export default async function HomePage() {
  const result = await loadOverview();
  if (!result.ok) {
    return <SetupNotice reason={result.reason} detail={result.message} />;
  }

  const { devices, pressureCount, lastRun } = result.data;
  const now = new Date();

  const rows: MacroTableRow[] = devices.map((device) => {
    const deviceName = device.device_name?.trim() || "Sem código";
    const last = lastCommPresentation(device.last_com_at, device.last_com_raw, now);
    const comm = commStatus(device.last_com_at, now);
    const geo = geoStatusInfo(device.geo_status);
    const geoBadgeVisible = device.geo_status === "adjusted" || device.geo_status === "missing";
    const lastTs = device.last_com_at ? Date.parse(device.last_com_at) : Number.NaN;
    const pointName = device.point_name?.trim() || "";
    const locality = deriveLocality(device.ref, deviceName);
    const municipality =
      device.geo_status !== "missing" && device.latitude !== null && device.longitude !== null
        ? (findMunicipality(device.latitude, device.longitude)?.name ?? "Sem município")
        : "Sem município";
    const meanLps = device.mean_raw !== null ? device.mean_raw / 3.6 : null;
    const lastComAbs = device.last_com_at
      ? formatDateTime(device.last_com_at)
      : device.last_com_raw && /nunca/i.test(device.last_com_raw)
        ? "Nunca comunicou"
        : "—";

    let geoTitle = geo.title;
    if (device.geo_status === "adjusted" && device.latitude_source !== null) {
      geoTitle = `${geo.title} Origem: ${formatNumber(device.latitude_source, 4)}, ${formatNumber(device.longitude_source, 4)}.`;
    }

    return {
      device_id: device.device_id,
      device_name: deviceName,
      display_name: pointName ? `${deviceName} - ${pointName}` : deviceName,
      ref: device.ref?.trim() || "—",
      locality,
      municipality,
      point_name: pointName,
      flow_lps: device.flow_rate_lps,
      flow_m3h: device.flow_rate_m3h,
      mean_lps: meanLps,
      mean_volume_m3: device.mean_volume_m3,
      pressure_mca: device.pressure_mca,
      flow_lps_label: formatNumber(device.flow_rate_lps, 2),
      flow_m3h_label: formatNumber(device.flow_rate_m3h, 2),
      mean_lps_label: formatNumber(meanLps, 2),
      mean_volume_label: formatNumber(device.mean_volume_m3, 2),
      pressure_label: formatNumber(device.pressure_mca, 2),
      last_com_label: last.label,
      last_com_abs_label: lastComAbs,
      last_com_title: last.title,
      last_com_ts: Number.isFinite(lastTs) ? lastTs : null,
      comm: comm.level,
      comm_label: comm.label,
      comm_title: commBadgeTitle(comm.level, comm.isFuture, device.last_com_at),
      comm_note: last.note,
      geo_status:
        device.geo_status === "adjusted" || device.geo_status === "missing"
          ? device.geo_status
          : "ok",
      geo_label: geoBadgeVisible ? geo.label : null,
      geo_title: geoTitle,
      href: `/medidor/${encodeURIComponent(device.device_id)}`,
      dashboard_url: device.link_dashboard?.trim() || null,
      search: [
        deviceName,
        device.ref,
        device.point_name,
        device.ref2,
        device.device_id,
        locality,
        municipality,
      ]
        .filter(Boolean)
        .join(" "),
    };
  });

  const commCounts: Record<CommLevel, number> = { ok: 0, warn: 0, off: 0 };
  let futureCount = 0;
  for (const row of rows) {
    commCounts[row.comm] += 1;
    if (row.comm_note) futureCount += 1;
  }

  // ----- Banner de coleta -----
  let banner: ReactNode;
  if (!lastRun) {
    banner = (
      <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 px-4 py-4 sm:px-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 ring-1 ring-amber-200">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4" />
              <path d="M12 16h.01" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-950">Nenhuma coleta registrada ainda</p>
            <p className="mt-1 text-sm leading-relaxed text-amber-950/75">
              Rode o workflow <strong>Ingest Iguá → Supabase</strong> no GitHub Actions (aba Actions →
              Run workflow) ou, localmente,{" "}
              <code className="rounded bg-amber-100/80 px-1.5 py-0.5 font-mono text-[0.85em] text-amber-950 ring-1 ring-amber-200/80">
                node scripts/ingest.mjs
              </code>
              . Depois que os secrets forem cadastrados, a coleta roda automaticamente a cada 5 min.
            </p>
          </div>
        </div>
      </div>
    );
  } else {
    const runStatus =
      lastRun.status === "ok" || lastRun.status === "partial" || lastRun.status === "error"
        ? lastRun.status
        : "error";
    const finishedMs = Date.parse(lastRun.finished_at);
    const finishedValid = Number.isFinite(finishedMs);
    const stale = !finishedValid || now.getTime() - finishedMs > 20 * 60 * 1000;
    const finishedRel = finishedValid ? formatRelative(lastRun.finished_at, now) : "em horário inválido";
    const finishedAbs = formatDateTime(lastRun.finished_at);
    const errorText = lastRun.error_message?.trim() || null;

    const isError = runStatus === "error";
    const isAmber = runStatus === "partial" || stale;
    const tone = isError
      ? {
          box: "border-rose-200/80 bg-rose-50/70",
          icon: "bg-rose-100 text-rose-700 ring-rose-200",
          title: "text-rose-950",
          text: "text-rose-950/75",
          badge: "bg-rose-100 text-rose-800 ring-rose-600/20",
        }
      : isAmber
        ? {
            box: "border-amber-200/80 bg-amber-50/70",
            icon: "bg-amber-100 text-amber-700 ring-amber-200",
            title: "text-amber-950",
            text: "text-amber-950/75",
            badge: "bg-amber-100 text-amber-900 ring-amber-600/25",
          }
        : {
            box: "border-emerald-200/80 bg-emerald-50/60",
            icon: "bg-emerald-100 text-emerald-700 ring-emerald-200",
            title: "text-emerald-950",
            text: "text-emerald-950/75",
            badge: "bg-emerald-100 text-emerald-800 ring-emerald-600/20",
          };

    const statusLabel = runStatus === "ok" ? "OK" : runStatus === "partial" ? "Parcial" : "Erro";

    let message: string | null = null;
    if (isError) {
      message = `A última coleta falhou${errorText ? `: ${truncateText(errorText, 220)}` : " sem detalhes registrados."}`;
    } else if (runStatus === "partial") {
      message = `Coleta parcial: os pontos de pressão podem não ter sido atualizados${errorText ? ` — ${truncateText(errorText, 220)}` : "."}`;
    } else if (stale) {
      message = finishedValid
        ? "Coleta atrasada: a última execução tem mais de 20 min. O cron do GitHub Actions pode atrasar alguns minutos."
        : "Coleta atrasada: não foi possível interpretar o horário da última execução.";
    } else {
      message = "Coleta em dia — o robô é agendado a cada 5 min pelo GitHub Actions.";
    }

    banner = (
      <div className={`rounded-2xl border px-4 py-4 sm:px-5 ${tone.box}`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${tone.icon}`}>
              {isError ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="m15 9-6 6M9 9l6 6" />
                </svg>
              ) : isAmber ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10.3 3.6 2.5 17a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0Z" />
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="m8.5 12.2 2.3 2.3 4.8-4.8" />
                </svg>
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className={`text-sm font-semibold ${tone.title}`}>
                  Última coleta {finishedRel}
                </p>
                <span
                  title={`status registrado: ${lastRun.status}`}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ring-1 ring-inset ${tone.badge}`}
                >
                  {statusLabel}
                </span>
                {stale && !isError ? (
                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-900 ring-1 ring-inset ring-amber-600/25">
                    Atrasada
                  </span>
                ) : null}
              </div>
              <p className={`mt-1 text-xs leading-relaxed ${tone.text}`}>
                Concluída em <strong className="font-semibold">{finishedAbs}</strong> ·{" "}
                {lastRun.devices_count ?? 0} medidores · {lastRun.pressure_points_count ?? 0} pontos de
                pressão
              </p>
              <p className={`mt-1.5 text-sm leading-relaxed ${tone.text}`} title={errorText ?? undefined}>
                {message}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
            Painel operacional
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 sm:text-3xl">
            Visão geral
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            Acompanhe a comunicação e os valores mais recentes dos macromedidores e pontos de
            pressão do RUN Iguá.
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500 shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" />
          Atualizado em {formatDateTime(now)}
        </div>
      </header>

      <div className="mt-6">{banner}</div>

      <section aria-label="Indicadores" className="mt-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Medidores monitorados"
            value={rows.length}
            hint="Macromedidores no RUN Iguá"
            tone="petrol"
            icon={
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
                <path d="M12 14 16 9" />
                <path d="M4.5 17.5a9 9 0 1 1 15 0" />
                <path d="M7 21h10" />
              </svg>
            }
          />
          <KpiCard
            label="Comunicando (≤ 6 h)"
            value={commCounts.ok}
            hint={
              futureCount > 0
                ? `Comunicação recente · ${futureCount} com horário à frente na fonte`
                : "Comunicação recente (até 6 h)"
            }
            tone="emerald"
            icon={
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5a10 10 0 0 1 14 0" />
                <path d="M8.5 16a5 5 0 0 1 7 0" />
                <circle cx="12" cy="19" r="1" fill="currentColor" stroke="none" />
              </svg>
            }
          />
          <KpiCard
            label="Sem comunicação"
            value={commCounts.off}
            hint="Mais de 24 h sem comunicar ou nunca comunicou"
            tone="rose"
            icon={
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 3l18 18" />
                <path d="M8.5 16a5 5 0 0 1 5.2-1.2" />
                <path d="M5 12.5a10 10 0 0 1 4.2-2.4" />
                <path d="M14.8 10.1A10 10 0 0 1 19 12.5" />
                <circle cx="12" cy="19" r="1" fill="currentColor" stroke="none" />
              </svg>
            }
          />
          <KpiCard
            label="Pontos de pressão"
            value={pressureCount}
            hint="Disponíveis neste token público"
            tone="cyan"
            icon={
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3.2c3.2 3.7 6 6.9 6 10.3a6 6 0 0 1-12 0c0-3.4 2.8-6.6 6-10.3Z" />
                <path d="M9 14.5c.7 1 1.7 1.5 3 1.5s2.3-.5 3-1.5" />
              </svg>
            }
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Atenção (6–24 h): <strong className="font-semibold text-slate-700">{commCounts.warn}</strong>{" "}
            {commCounts.warn === 1 ? "medidor" : "medidores"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Comunicando: <strong className="font-semibold text-slate-700">{commCounts.ok}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
            Sem comunicação: <strong className="font-semibold text-slate-700">{commCounts.off}</strong>
          </span>
          {futureCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-sky-700">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              Horário à frente na fonte: <strong className="font-semibold">{futureCount}</strong>
            </span>
          ) : null}
        </div>
      </section>

      <div className="mt-8">
        <MacroTable rows={rows} />
      </div>
    </div>
  );
}
