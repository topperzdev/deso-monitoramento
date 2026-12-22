import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { DeviceNav } from "@/components/DeviceNav";
import { MapaContextCard } from "@/components/MapaContextCard";
import { PressureChart } from "@/components/PressureChart";
import { SetupNotice } from "@/components/SetupNotice";
import { loadPressureDetail } from "@/lib/data";
import { loadPressureMapaContext } from "@/lib/mapa";
import {
  comStatusInfo,
  formatDateTime,
  formatNumber,
  formatRelative,
  lastCommPresentation,
  pressureMarkerColor,
  pressureStateInfo,
} from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const metadata: Metadata = {
  title: "Detalhe do ponto de pressão",
  description:
    "Pressão instantânea, gráfico de pressão e média móvel de 24 h de um ponto de pressão do RUN Iguá (DESO).",
};

interface PageProps {
  params: Promise<{ deviceId: string }>;
}

function InfoCard({
  label,
  value,
  unit,
  hint,
}: {
  label: string;
  value: string;
  unit?: string;
  hint?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_32px_-26px_rgba(8,51,68,0.35)]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1 text-2xl font-bold tracking-tight text-petrol-900 tabular-nums">
        <span>{value}</span>
        {unit ? <span className="text-xs font-semibold text-slate-400">{unit}</span> : null}
      </p>
      {hint ? <div className="mt-1 text-[11px] leading-snug text-slate-500">{hint}</div> : null}
    </div>
  );
}

export default async function PressureDetailPage({ params }: PageProps) {
  const { deviceId } = await params;
  const result = await loadPressureDetail(deviceId);

  if (!result.ok) {
    return <SetupNotice reason={result.reason} detail={result.message} />;
  }
  if (!result.data) {
    notFound();
  }

  const {
    point,
    devices,
    instantMca,
    instantAt,
    instantSource,
    pressureSeries,
    movingAvgSeries,
    seriesSourceLabel,
  } = result.data;

  const mapaContext = await loadPressureMapaContext({
    latitude: point.latitude,
    longitude: point.longitude,
    ref: point.ref,
  });
  const hasValidCoordinates = point.latitude !== null && point.longitude !== null;

  const now = new Date();
  const state = pressureStateInfo(point.pressure_state);
  const com = comStatusInfo(point.com_status);
  const last = lastCommPresentation(point.last_com_at, point.last_com_raw ?? point.last_input_raw, now);
  const normalizedState = (point.pressure_state ?? "").trim().toLowerCase();
  const hasKnownState = ["green", "yellow", "amber", "red"].includes(normalizedState);
  const markerColor = hasKnownState
    ? state.marker
    : pressureMarkerColor(point.pressure_color, point.pressure_state);

  const name = point.name?.trim() || point.device_id;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link
        href="/pressao"
        className="inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-petrol-700 transition-colors hover:text-petrol-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 12H5" />
          <path d="m11 18-6-6 6-6" />
        </svg>
        Pontos de pressão
      </Link>

      <header className="mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]">
        <div className="h-1.5 w-full" style={{ backgroundColor: markerColor }} aria-hidden="true" />
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
                Ponto de pressão
              </p>
              <span className="text-xs text-slate-300" aria-hidden="true">•</span>
              <p className="font-mono text-[11px] text-slate-400">{point.device_id}</p>
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-petrol-900 sm:text-3xl">
              {name}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{point.ref || "—"}</p>
            {point.device_name_tag ? (
              <p className="mt-0.5 text-xs text-slate-500">{point.device_name_tag}</p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${state.badge}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} />
                Pressão: {state.label}
              </span>
              <span
                title={`com_status na fonte: ${point.com_status ?? "não informado"}`}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${com.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${com.dot}`} />
                {com.label}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {point.link_dashboard ? (
              <a
                href={point.link_dashboard}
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

      <DeviceNav
        devices={devices}
        deviceId={point.device_id}
        basePath="/pressao"
        showPeriod={false}
        label="Ponto de pressão"
      />

      <section
        aria-label="Pressão instantânea"
        className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)] sm:p-6"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Pressão Instantânea
            </p>
            <p className="mt-1.5 flex items-baseline gap-2 text-5xl font-bold tracking-tight text-petrol-900 tabular-nums sm:text-6xl">
              {formatNumber(instantMca, 2)}
              <span className="text-lg font-semibold text-slate-400">mca</span>
            </p>
            <p className="mt-2 text-xs text-slate-500">
              {instantSource === "official"
                ? "Última leitura no painel oficial RUN Iguá"
                : "Último valor salvo no banco (fonte oficial indisponível no momento)"}
              {instantAt ? (
                <>
                  {" · "}
                  <strong className="font-semibold text-slate-700">{formatDateTime(instantAt)}</strong>{" "}
                  ({formatRelative(instantAt, now)})
                </>
              ) : null}
            </p>
          </div>
          <div className="grid w-full gap-3 sm:grid-cols-3 lg:w-auto lg:min-w-[420px]">
            <InfoCard label="Mín. alarme" value={formatNumber(point.pressure_min_alarm_mca, 2)} unit="mca" />
            <InfoCard
              label="Última comunicação"
              value={last.label}
              hint={
                point.last_com_at
                  ? formatDateTime(point.last_com_at)
                  : last.title
              }
            />
            <InfoCard
              label="Média 7d"
              value={formatNumber(point.mean_7d_mca, 2)}
              unit="mca"
            />
          </div>
        </div>
        <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Máx. 7d</p>
            <p className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">{formatNumber(point.max_7d_mca, 2)} mca</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Mín. 7d</p>
            <p className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">{formatNumber(point.min_7d_mca, 2)} mca</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Último movimento</p>
            <p className="mt-0.5 text-sm font-bold text-slate-800">{point.last_mov_raw || "—"}</p>
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <PressureChart
          id="pressure-chart"
          title="Gráfico de Pressão"
          points={pressureSeries}
          color="#0891b2"
          sourceLabel={seriesSourceLabel}
          emptyMessage="Sem série de pressão para exibir neste ponto."
        />
        <PressureChart
          id="pressure-avg-chart"
          title="Pressão - Média Móvel de 24h"
          points={movingAvgSeries}
          color="#16a34a"
          sourceLabel={seriesSourceLabel}
          emptyMessage="Sem média móvel de 24 h para exibir neste ponto."
          footnote="Média móvel das leituras de pressão nas últimas 24 horas (mca). Quando o widget oficial não responde, a média é calculada a partir da série de pressão. Horários em America/Sao_Paulo."
        />
      </div>

      <div className="mt-5">
        <MapaContextCard
          context={mapaContext}
          hasCoordinates={hasValidCoordinates}
          subject="ponto de pressão"
        />
      </div>

      <p className="mt-5 px-1 text-[11px] leading-relaxed text-slate-400">
        Pressão em metros de coluna d’água (mca). O estado da pressão (
        <span className="font-mono">pressureState</span>) define a cor do marcador no mapa; a
        comunicação usa <span className="font-mono">com_status</span>. As séries vêm dos widgets do
        painel oficial de pressão do RUN Iguá e, quando indisponíveis, dos snapshots coletados a
        cada 5 minutos. Horários em America/Sao_Paulo.
      </p>
    </div>
  );
}
