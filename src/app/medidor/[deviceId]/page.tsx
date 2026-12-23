import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { DeviceNav } from "@/components/DeviceNav";
import { FlowChart } from "@/components/FlowChart";
import { IspMetaCard } from "@/components/IspMetaCard";
import { MapaContextCard } from "@/components/MapaContextCard";
import { SetupNotice } from "@/components/SetupNotice";
import { VolumeChart } from "@/components/VolumeChart";
import { loadDeviceDetail, parsePeriod, PERIOD_OPTIONS } from "@/lib/data";
import { loadDeviceMapaContext } from "@/lib/mapa";
import {
  commStatus,
  flowStatus,
  formatDateTime,
  formatNumber,
  formatRelative,
  geoStatusInfo,
  lastCommPresentation,
} from "@/lib/format";
import {
  extractMeterIds,
  findIspItemsByMeterIds,
  META_ISP_PCT,
} from "@/lib/metas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface PageProps {
  params: Promise<{ deviceId: string }>;
  searchParams: Promise<{ periodo?: string | string[] }>;
}

const COMM_STYLES = {
  ok: {
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dot: "bg-emerald-500",
  },
  warn: {
    badge: "bg-amber-50 text-amber-800 ring-amber-600/25",
    dot: "bg-amber-500",
  },
  off: {
    badge: "bg-rose-50 text-rose-700 ring-rose-600/20",
    dot: "bg-rose-500",
  },
} as const;

function formatDateOnly(value: string | null | undefined): string {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function StatCard({
  label,
  value,
  unit,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  unit?: string;
  hint?: ReactNode;
  tone?: "default" | "muted" | "sky";
}) {
  const valueTone =
    tone === "muted"
      ? "text-slate-400"
      : tone === "sky"
        ? "text-sky-700"
        : "text-petrol-900";
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_32px_-26px_rgba(8,51,68,0.35)]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
        {label}
      </p>
      <p className={`mt-1.5 flex items-baseline gap-1 text-2xl font-bold tracking-tight tabular-nums ${valueTone}`}>
        <span>{value}</span>
        {unit ? <span className="text-xs font-semibold text-slate-400">{unit}</span> : null}
      </p>
      {hint ? <div className="mt-1 text-[11px] leading-snug text-slate-500">{hint}</div> : null}
    </div>
  );
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-xs font-medium text-slate-800 tabular-nums">
        {children}
      </dd>
    </div>
  );
}

function ExternalLinkRow({
  href,
  label,
  description,
}: {
  href: string;
  label: string;
  description: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-3 transition-colors hover:border-cyan-300 hover:bg-cyan-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
    >
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-petrol-900">{label}</span>
        <span className="mt-0.5 block truncate text-[11px] text-slate-500">{description}</span>
      </span>
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-slate-400"
      >
        <path d="M7 17 17 7" />
        <path d="M8 7h9v9" />
      </svg>
    </a>
  );
}

export default async function DevicePage({ params, searchParams }: PageProps) {
  const { deviceId } = await params;
  const sp = await searchParams;
  const period = parsePeriod(sp.periodo);

  const result = await loadDeviceDetail(deviceId, period);

  if (!result.ok) {
    return <SetupNotice reason={result.reason} detail={result.message} />;
  }
  if (!result.data) {
    notFound();
  }

  const { device, goal, chart, metrics, hourlyVolume, hourlySource, devices } = result.data;
  const mapaContext = await loadDeviceMapaContext({
    latitude: device.latitude,
    longitude: device.longitude,
    ref: device.ref,
  });
  const hasValidCoordinates =
    device.geo_status !== "missing" && device.latitude !== null && device.longitude !== null;
  const now = new Date();

  const deviceName = device.device_name?.trim() || "Sem código";
  const pointName = device.point_name?.trim() || "";
  const title = pointName ? `${deviceName} - ${pointName}` : deviceName;
  const comm = commStatus(device.last_com_at, now);
  const commStyle = COMM_STYLES[comm.level];
  const last = lastCommPresentation(device.last_com_at, device.last_com_raw, now);
  const geo = geoStatusInfo(device.geo_status);

  const flowLps = device.flow_rate_lps;
  const flowM3h = device.flow_rate_m3h;
  const flowKind = flowStatus(flowLps);
  const flowHint =
    flowKind === "missing"
      ? "Sem leitura de flow_rate"
      : flowKind === "zero"
        ? "Zero na última leitura"
        : "Valor normalizado de flow_rate";
  const lastComAbs = device.last_com_at ? formatDateTime(device.last_com_at) : null;

  const hasFlow = flowLps !== null;
  const rawFlowLabel =
    device.flow_rate_raw !== null
      ? `${formatNumber(device.flow_rate_raw, 3)} m³/h${
          device.flow_rate_unit && device.flow_rate_unit.trim().toLowerCase() !== "m³/h"
            ? ` (rótulo da fonte: ${device.flow_rate_unit})`
            : ""
        }`
      : "—";

  const periodLabel = PERIOD_OPTIONS.find((option) => option.key === period)?.label ?? "1 semana";
  const kpiSourceLabel =
    metrics.source === "official"
      ? "Widget oficial RUN Iguá"
      : metrics.source === "computed"
        ? "Calculado das leituras do período"
        : "Sem dados no período";
  const hourlySourceLabel =
    hourlySource === "official"
      ? "Widget oficial RUN Iguá · agregação por hora"
      : hourlySource === "computed"
        ? "Calculado das leituras coletadas"
        : "Sem dados no período";

  // ----- Meta ISP (planilha) -----
  const ispItem = findIspItemsByMeterIds(extractMeterIds(device.ref, device.ref2))[0] ?? null;
  const ispMetaLps = ispItem ? ((ispItem.contratoH * META_ISP_PCT) / 100) / 3.6 : null;

  // ----- Meta (goals) -----
  const goalTarget = goal ? goal.target_value : null;
  let goalBody: ReactNode;
  if (goal && goalTarget !== null) {
    const target = goalTarget;
    const diff = hasFlow ? (flowLps as number) - target : null;
    const pct = hasFlow && target > 0 ? ((flowLps as number) / target) * 100 : null;
    const within = diff !== null && diff >= 0;
    const pctLabel = pct === null ? "—" : `${formatNumber(pct, 0)}%`;

    goalBody = (
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Meta vigente</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 tabular-nums">
            {formatNumber(target, 2)} <span className="text-xs font-semibold text-slate-400">l/s</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Vigência: {formatDateOnly(goal.valid_from)} até {goal.valid_to ? formatDateOnly(goal.valid_to) : "sem fim"}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Vazão atual</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 tabular-nums">
            {formatNumber(flowLps, 2)} <span className="text-xs font-semibold text-slate-400">l/s</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Última leitura normalizada</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Diferença</p>
          <p
            className={[
              "mt-1 text-2xl font-bold tracking-tight tabular-nums",
              diff === null ? "text-slate-400" : within ? "text-emerald-700" : "text-rose-700",
            ].join(" ")}
          >
            {diff === null ? "—" : `${diff >= 0 ? "+" : ""}${formatNumber(diff, 2)}`}{" "}
            <span className="text-xs font-semibold text-slate-400">l/s</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {pct === null ? "Sem leitura atual" : `${pctLabel} da meta`}
          </p>
        </div>
        <div className="flex items-start sm:items-center">
          {diff === null ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
              Sem leitura atual
            </span>
          ) : within ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
              Dentro da meta
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 5v14" />
                <path d="m6 13 6 6 6-6" />
              </svg>
              Abaixo da meta
            </span>
          )}
        </div>
        {goal.note ? (
          <p className="text-xs leading-relaxed text-slate-500 sm:col-span-2 lg:col-span-4">
            <span className="font-semibold text-slate-600">Observação:</span> {goal.note}
          </p>
        ) : null}
      </div>
    );
  } else if (ispItem && ispMetaLps !== null) {
    const metaM3h = ispMetaLps * 3.6;
    const diff = hasFlow ? (flowLps as number) - ispMetaLps : null;
    const pct = hasFlow && ispMetaLps > 0 ? ((flowLps as number) / ispMetaLps) * 100 : null;
    const within = diff !== null && diff >= 0;
    const pctLabel = pct === null ? "—" : `${formatNumber(pct, 0)}%`;

    goalBody = (
      <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Meta ISP ({META_ISP_PCT}%)
          </p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 tabular-nums">
            {formatNumber(ispMetaLps, 2)} <span className="text-xs font-semibold text-slate-400">l/s</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            ≥ {formatNumber(metaM3h, 2)} m³/h · 98% × demanda contratada
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Vazão atual</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 tabular-nums">
            {formatNumber(flowLps, 2)} <span className="text-xs font-semibold text-slate-400">l/s</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Última leitura normalizada</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Diferença</p>
          <p
            className={[
              "mt-1 text-2xl font-bold tracking-tight tabular-nums",
              diff === null ? "text-slate-400" : within ? "text-emerald-700" : "text-rose-700",
            ].join(" ")}
          >
            {diff === null ? "—" : `${diff >= 0 ? "+" : ""}${formatNumber(diff, 2)}`}{" "}
            <span className="text-xs font-semibold text-slate-400">l/s</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {pct === null ? "Sem leitura atual" : `${pctLabel} da meta`}
          </p>
        </div>
        <div className="flex items-start sm:items-center">
          {diff === null ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
              Sem leitura atual
            </span>
          ) : within ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
              Dentro da meta
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 5v14" />
                <path d="m6 13 6 6 6-6" />
              </svg>
              Abaixo da meta
            </span>
          )}
        </div>
        <p className="text-xs leading-relaxed text-slate-500 sm:col-span-2 lg:col-span-4">
          Meta derivada da planilha ISP: 0,98 × demanda contratada do item #{ispItem.item} —{" "}
          {ispItem.sistema}, {ispItem.regional}; não há meta manual cadastrada em{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.92em] text-slate-600">goals</code>.
        </p>
      </div>
    );
  } else {
    goalBody = (
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 ring-1 ring-slate-200">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="4.5" />
            <circle cx="12" cy="12" r="0.8" fill="currentColor" stroke="none" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-petrol-900">Sem meta cadastrada</p>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
            Nenhuma meta ativa de vazão (l/s) para este medidor. As metas podem ser cadastradas
            depois na tabela <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.92em] text-slate-600">goals</code>{" "}
            (metric <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.92em] text-slate-600">flow_lps</code>);
            quando houver uma vigente, o card mostra a comparação e o gráfico ganha uma linha de referência.
          </p>
        </div>
      </div>
    );
  }

  const meanLps = device.mean_raw !== null ? device.mean_raw / 3.6 : null;
  const hasMetadataResume =
    device.mean_raw !== null ||
    device.mean_volume_m3 !== null ||
    device.sla_7d !== null ||
    device.channeld_m3 !== null ||
    device.actual_flow !== null;
  const hasLinks = Boolean(device.link_dashboard || device.link_dashboard2 || device.link_mapa);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-petrol-700 transition-colors hover:text-petrol-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 12H5" />
          <path d="m11 18-6-6 6-6" />
        </svg>
        Visão geral
      </Link>

      <header className="mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-petrol-800 via-cyan-600 to-teal-400" />
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
                Macromedidor
              </p>
              <span className="text-xs text-slate-300" aria-hidden="true">•</span>
              <p className="font-mono text-[11px] text-slate-400">{device.device_id}</p>
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-petrol-900 sm:text-3xl">
              {title}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{device.ref || "—"}</p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span
                title={
                  comm.isFuture
                    ? "Comunicando — data no futuro (horário à frente na fonte)"
                    : `Comunicando — última comunicação ${last.label}`
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${commStyle.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${commStyle.dot}`} />
                {comm.label}
              </span>
              {comm.isFuture ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-600/20">
                  Horário à frente na fonte
                </span>
              ) : null}
              <span
                title={geo.title}
                className={[
                  "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
                  device.geo_status === "adjusted"
                    ? "bg-amber-50 text-amber-800 ring-amber-600/25"
                    : device.geo_status === "missing"
                      ? "bg-rose-50 text-rose-700 ring-rose-600/20"
                      : "bg-slate-50 text-slate-600 ring-1 ring-slate-500/15",
                ].join(" ")}
              >
                {geo.label}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {device.link_dashboard ? (
              <a
                href={device.link_dashboard}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-petrol-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-petrol-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
              >
                Abrir no RUN Iguá
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 17 17 7" />
                  <path d="M8 7h9v9" />
                </svg>
              </a>
            ) : null}
            <Link
              href="/mapa"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-300 hover:text-petrol-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
            >
              Ver no mapa
            </Link>
          </div>
        </div>
      </header>

      <DeviceNav devices={devices} deviceId={device.device_id} basePath="/medidor" period={period} />

      <section aria-labelledby="period-kpis-title" className="mt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="period-kpis-title" className="text-sm font-bold tracking-tight text-petrol-900">
              Indicadores do período
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Período selecionado: <strong className="font-semibold text-slate-700">{periodLabel}</strong> ·{" "}
              {kpiSourceLabel}
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            {periodLabel}
          </span>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Volume acumulado no período selecionado"
            value={formatNumber(metrics.volume_m3, 2)}
            unit={metrics.volume_m3 === null ? undefined : "m³"}
            tone={metrics.volume_m3 === null ? "muted" : "default"}
            hint={`${periodLabel} · ${kpiSourceLabel}`}
          />
          <StatCard
            label="Vazão média do dia"
            value={formatNumber(metrics.avg_m3h, 2)}
            unit={metrics.avg_m3h === null ? undefined : "m³/h"}
            tone={metrics.avg_m3h === null ? "muted" : "default"}
            hint={kpiSourceLabel}
          />
          <StatCard
            label="Vazão máxima do dia"
            value={formatNumber(metrics.max_m3h, 2)}
            unit={metrics.max_m3h === null ? undefined : "m³/h"}
            tone={metrics.max_m3h === null ? "muted" : "default"}
            hint={kpiSourceLabel}
          />
          <StatCard
            label="Vazão mínima do dia"
            value={formatNumber(metrics.min_m3h, 2)}
            unit={metrics.min_m3h === null ? undefined : "m³/h"}
            tone={metrics.min_m3h === null ? "muted" : "default"}
            hint={kpiSourceLabel}
          />
        </div>
      </section>

      <section aria-label="Leitura atual do medidor" className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Vazão (l/s)"
          value={formatNumber(flowLps, 2)}
          unit={flowLps === null ? undefined : "l/s"}
          tone={flowKind === "missing" ? "muted" : flowKind === "zero" ? "sky" : "default"}
          hint={flowHint}
        />
        <StatCard
          label="Vazão (m³/h)"
          value={formatNumber(flowM3h, 2)}
          unit={flowM3h === null ? undefined : "m³/h"}
          tone={flowKind === "missing" ? "muted" : "default"}
          hint={flowKind === "missing" ? "Sem leitura de flow_rate" : "flow_rate.value (sempre m³/h)"}
        />
        <StatCard
          label="Pressão"
          value={formatNumber(device.pressure_mca, 2)}
          unit={device.pressure_mca === null ? undefined : "mca"}
          tone={device.pressure_mca === null ? "muted" : "default"}
          hint="metadata.pressure"
        />
        <StatCard
          label="Consumo total"
          value={formatNumber(device.total_consumption_m3, 2)}
          unit={device.total_consumption_m3 === null ? undefined : "m³"}
          tone={device.total_consumption_m3 === null ? "muted" : "default"}
          hint="metadata.total_comsumption"
        />
        <StatCard
          label="Última comunicação"
          value={last.label}
          tone={last.isFuture ? "sky" : last.label.includes("Nunca") || !lastComAbs ? "muted" : "default"}
          hint={
            last.isFuture ? (
              <>
                <span className="font-medium text-sky-700">horário à frente na fonte</span>
                <br />
                {lastComAbs}
              </>
            ) : lastComAbs ? (
              lastComAbs
            ) : (
              device.last_com_raw && /nunca/i.test(device.last_com_raw) ? "Registro da fonte: Nunca comunicou" : "Sem registro de comunicação"
            )
          }
        />
        <StatCard
          label="Último snapshot (fonte)"
          value={device.source_time ? formatRelative(device.source_time, now) : "—"}
          tone={device.source_time ? "default" : "muted"}
          hint={device.source_time ? formatDateTime(device.source_time) : "source_time ausente"}
        />
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <FlowChart
            points={chart.points}
            goalLps={goalTarget ?? ispMetaLps}
            sourceLabel={chart.sourceLabel}
            totalPoints={chart.totalPoints}
          />

          <IspMetaCard refs={[device.ref, device.ref2]} />

          <VolumeChart points={hourlyVolume} sourceLabel={hourlySourceLabel} periodLabel={periodLabel} />

          <section
            aria-labelledby="goal-card-title"
            className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
              <h2 id="goal-card-title" className="text-sm font-bold tracking-tight text-petrol-900">
                Meta de vazão
              </h2>
              {goal ? (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  Ativa
                </span>
              ) : ispItem ? (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/25">
                  Meta ISP {META_ISP_PCT}%
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-inset ring-slate-200">
                  Não configurada
                </span>
              )}
            </div>
            {goalBody}
          </section>
        </div>

        <aside className="flex flex-col gap-5">
          <section
            aria-labelledby="device-info-title"
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)] sm:p-5"
          >
            <h2 id="device-info-title" className="text-sm font-bold tracking-tight text-petrol-900">
              Informações do medidor
            </h2>

            <dl className="mt-2 divide-y divide-slate-100">
              <InfoRow label="Source time (fonte)">
                {device.source_time ? formatDateTime(device.source_time) : "—"}
              </InfoRow>
              <InfoRow label="Coordenadas (uso)">
                {device.geo_status === "missing"
                  ? "—"
                  : `${formatNumber(device.latitude, 5)}, ${formatNumber(device.longitude, 5)}`}
              </InfoRow>
              {device.geo_status === "adjusted" ? (
                <InfoRow label="Coordenadas (fonte)">
                  {formatNumber(device.latitude_source, 5)}, {formatNumber(device.longitude_source, 5)}
                </InfoRow>
              ) : null}
              <InfoRow label="Vazão bruta (fonte)">
                {rawFlowLabel}
              </InfoRow>
              {device.mean_raw !== null ? (
                <>
                  <InfoRow label="Média 7d (fonte)">
                    {formatNumber(device.mean_raw, 2)} m³/h
                  </InfoRow>
                  <InfoRow label="Média vazão 7d (l/s)">
                    {formatNumber(meanLps, 2)} l/s
                  </InfoRow>
                </>
              ) : null}
              {device.mean_volume_m3 !== null ? (
                <InfoRow label="Média volume diária 7d">
                  {formatNumber(device.mean_volume_m3, 2)} m³
                </InfoRow>
              ) : null}
              {device.sla_7d !== null ? (
                <InfoRow label="SLA 7d">{formatNumber(device.sla_7d, 2)}</InfoRow>
              ) : null}
              {device.channeld_m3 !== null ? (
                <InfoRow label="Canal D">{formatNumber(device.channeld_m3, 2)} m³</InfoRow>
              ) : null}
              {device.actual_flow !== null ? (
                <InfoRow label="Actual flow">{formatNumber(device.actual_flow, 2)}</InfoRow>
              ) : null}
              <InfoRow label="ID do dispositivo">
                <span className="font-mono text-[11px]">{device.device_id}</span>
              </InfoRow>
              <InfoRow label="Atualizado no banco">
                {formatDateTime(device.updated_at)}
              </InfoRow>
            </dl>

            {device.geo_status === "adjusted" ? (
              <p className="mt-3 rounded-xl bg-amber-50/80 px-3 py-2 text-[11px] leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-600/15">
                A fonte trouxe coordenadas com sinal positivo; o uso no mapa aplica{" "}
                <span className="font-mono">(-|lat|, -|lon|)</span> e preserva o valor original.
              </p>
            ) : null}
            {device.geo_status === "missing" ? (
              <p className="mt-3 rounded-xl bg-rose-50/80 px-3 py-2 text-[11px] leading-relaxed text-rose-900 ring-1 ring-inset ring-rose-600/15">
                A fonte não trouxe coordenadas válidas para este medidor (ausente, inválida ou
                [0,0]); ele não aparece no mapa.
              </p>
            ) : null}
            {!hasMetadataResume ? (
              <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
                A fonte não informou médias, SLA, canal D ou actual_flow para este medidor.
              </p>
            ) : null}
          </section>

          <MapaContextCard
            context={mapaContext}
            hasCoordinates={hasValidCoordinates}
            subject="medidor"
          />

          <section
            aria-labelledby="device-links-title"
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)] sm:p-5"
          >
            <h2 id="device-links-title" className="text-sm font-bold tracking-tight text-petrol-900">
              Links na fonte
            </h2>
            {hasLinks ? (
              <div className="mt-3 flex flex-col gap-2.5">
                {device.link_dashboard ? (
                  <ExternalLinkRow
                    href={device.link_dashboard}
                    label="Dashboard no RUN Iguá"
                    description="link_dashboard"
                  />
                ) : null}
                {device.link_dashboard2 ? (
                  <ExternalLinkRow
                    href={device.link_dashboard2}
                    label="Dashboard secundário"
                    description="link_dashboard2"
                  />
                ) : null}
                {device.link_mapa ? (
                  <ExternalLinkRow
                    href={device.link_mapa}
                    label="Mapa no RUN Iguá"
                    description="link_mapa"
                  />
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                A fonte não informou links para este medidor.
              </p>
            )}
            <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
              Os links abrem o painel oficial do RUN Iguá em uma nova aba.
            </p>
          </section>

          <p className="px-1 text-[11px] leading-relaxed text-slate-400">
            A vazão normalizada usa <span className="font-mono">flow_rate.value</span> sempre como
            m³/h (o rótulo de unidade da fonte é inconsistente em parte dos registros); l/s = m³/h ÷
            3,6. Os KPIs e o volume horário vêm dos widgets do painel oficial RUN Iguá
            (&ldquo;Macromedidores - Takeover points&rdquo;) para o período selecionado; se o painel
            não responder, são calculados a partir da série de leituras. Horários em
            America/Sao_Paulo.
          </p>
        </aside>
      </div>
    </div>
  );
}
