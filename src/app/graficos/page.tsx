import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { ChartsNav } from "@/components/ChartsNav";
import { FlowChart } from "@/components/FlowChart";
import { PressureChart } from "@/components/PressureChart";
import { SetupNotice } from "@/components/SetupNotice";
import { VolumeChart } from "@/components/VolumeChart";
import {
  loadDefaultDeviceId,
  loadDeviceDetail,
  loadPressureDetail,
  loadPressurePoints,
  parsePeriod,
  PERIOD_OPTIONS,
} from "@/lib/data";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import type { DeviceOption, PeriodKey } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const metadata: Metadata = {
  title: "Gráficos",
  description:
    "Gráficos de vazão, volume horário e pressão do RUN Iguá (DESO) já carregados ao abrir a aba.",
};

interface PageProps {
  searchParams: Promise<{
    medidor?: string | string[];
    periodo?: string | string[];
    pressao?: string | string[];
  }>;
}

function firstParam(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" ? raw.trim() : "";
}

/** IDs de dispositivo são códigos hexadecimais; evita mandar lixo ao banco. */
function isPlausibleId(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

function chartsHref(params: { medidor?: string; periodo?: PeriodKey; pressao?: string }): string {
  const query = new URLSearchParams();
  if (params.medidor) query.set("medidor", params.medidor);
  if (params.periodo) query.set("periodo", params.periodo);
  if (params.pressao) query.set("pressao", params.pressao);
  const qs = query.toString();
  return qs ? `/graficos?${qs}` : "/graficos";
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
  tone?: "default" | "muted";
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_32px_-26px_rgba(8,51,68,0.35)]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
        {label}
      </p>
      <p
        className={`mt-1.5 flex items-baseline gap-1 text-2xl font-bold tracking-tight tabular-nums ${
          tone === "muted" ? "text-slate-400" : "text-petrol-900"
        }`}
      >
        <span>{value}</span>
        {unit ? <span className="text-xs font-semibold text-slate-400">{unit}</span> : null}
      </p>
      {hint ? <div className="mt-1 text-[11px] leading-snug text-slate-500">{hint}</div> : null}
    </div>
  );
}

export default async function GraficosPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const period = parsePeriod(sp.periodo);
  const rawRequestedDevice = firstParam(sp.medidor);
  const rawRequestedPressure = firstParam(sp.pressao);
  const requestedDevice = isPlausibleId(rawRequestedDevice) ? rawRequestedDevice : "";
  const requestedPressure = isPlausibleId(rawRequestedPressure) ? rawRequestedPressure : "";

  if (rawRequestedDevice && !requestedDevice) {
    redirect(chartsHref({ periodo: period, pressao: requestedPressure || undefined }));
  }

  let deviceId = requestedDevice;
  if (!deviceId) {
    const defaultRes = await loadDefaultDeviceId();
    if (!defaultRes.ok) {
      return <SetupNotice reason={defaultRes.reason} detail={defaultRes.message} />;
    }
    deviceId = defaultRes.data ?? "";
  }

  if (!deviceId) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-petrol-900">Gráficos</h1>
        <p className="mt-2 text-sm text-slate-600">
          Nenhum macromedidor cadastrado no banco ainda. Execute o workflow de coleta para
          popular os dados.
        </p>
      </div>
    );
  }

  const [deviceRes, pointsRes] = await Promise.all([
    loadDeviceDetail(deviceId, period),
    loadPressurePoints(),
  ]);

  if (!deviceRes.ok) {
    return <SetupNotice reason={deviceRes.reason} detail={deviceRes.message} />;
  }

  if (!deviceRes.data) {
    if (requestedDevice) {
      redirect(chartsHref({ periodo: period, pressao: requestedPressure || undefined }));
    }
    return <SetupNotice reason="error" detail="Medidor não encontrado no banco." />;
  }

  const detail = deviceRes.data;
  const { device, goal, chart, metrics, hourlyVolume, hourlySource, devices } = detail;

  const pressureRows = pointsRes.ok ? pointsRes.data : [];
  const pressureRowsSorted = [...pressureRows].sort((a, b) => {
    const ta = a.last_com_at ? Date.parse(a.last_com_at) : 0;
    const tb = b.last_com_at ? Date.parse(b.last_com_at) : 0;
    if (tb !== ta) return tb - ta;
    return (a.name ?? "").localeCompare(b.name ?? "", "pt-BR");
  });
  const pressureOptions: DeviceOption[] = pressureRowsSorted.map((row) => ({
    device_id: row.device_id,
    label: row.name?.trim() || row.device_id,
  }));
  const pressureId =
    requestedPressure && pressureOptions.some((option) => option.device_id === requestedPressure)
      ? requestedPressure
      : (pressureOptions[0]?.device_id ?? "");

  const pressureRes = pressureId ? await loadPressureDetail(pressureId) : null;
  const pressure = pressureRes && pressureRes.ok ? pressureRes.data : null;
  const pressureError =
    pressureRes && !pressureRes.ok
      ? pressureRes.message
      : !pressureId
        ? "Nenhum ponto de pressão cadastrado no banco."
        : !pressure
          ? "Ponto de pressão não encontrado no banco."
          : null;

  const now = new Date();
  const deviceName = device.device_name?.trim() || "Sem código";
  const pointName = device.point_name?.trim() || "";
  const deviceTitle = pointName ? `${deviceName} - ${pointName}` : deviceName;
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

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
            Painel
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 sm:text-3xl">
            Gráficos
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            Vazão, volume horário e pressão já carregados para o medidor e o ponto de pressão
            selecionados — sem precisar abrir cada aparelho.
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-cyan-200/80 bg-cyan-50/70 px-3.5 py-1.5 text-xs font-medium text-petrol-800 shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-600" />
          Período: {periodLabel}
        </div>
      </header>

      <ChartsNav
        devices={devices}
        pressurePoints={pressureOptions}
        deviceId={device.device_id}
        pressureId={pressureId}
        period={period}
      />

      <section aria-labelledby="graficos-macro-title" className="mt-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
              Macromedidor
            </p>
            <h2
              id="graficos-macro-title"
              className="mt-1 text-xl font-bold tracking-tight text-petrol-900 sm:text-2xl"
            >
              {deviceTitle}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{device.ref || "—"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
              {periodLabel}
            </span>
            <Link
              href={`/medidor/${encodeURIComponent(device.device_id)}?periodo=${period}`}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-300 hover:text-petrol-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
            >
              Abrir página do medidor
            </Link>
          </div>
        </div>

        <div className="mt-4 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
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

        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <FlowChart
            points={chart.points}
            goalLps={goal ? goal.target_value : null}
            sourceLabel={chart.sourceLabel}
            totalPoints={chart.totalPoints}
          />
          <VolumeChart
            points={hourlyVolume}
            sourceLabel={hourlySourceLabel}
            periodLabel={periodLabel}
          />
        </div>
      </section>

      <section aria-labelledby="graficos-pressure-title" className="mt-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
              Pressão
            </p>
            <h2
              id="graficos-pressure-title"
              className="mt-1 text-xl font-bold tracking-tight text-petrol-900 sm:text-2xl"
            >
              {pressure ? pressure.point.name?.trim() || pressure.point.device_id : "Ponto de pressão"}
            </h2>
            {pressure ? (
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {pressure.point.ref || "—"}
              </p>
            ) : null}
          </div>
          {pressure ? (
            <Link
              href={`/pressao/${encodeURIComponent(pressure.point.device_id)}`}
              className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-300 hover:text-petrol-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
            >
              Abrir página do ponto
            </Link>
          ) : null}
        </div>

        {pressure ? (
          <>
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)] sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                    Pressão Instantânea
                  </p>
                  <p className="mt-1.5 flex items-baseline gap-2 text-4xl font-bold tracking-tight text-petrol-900 tabular-nums sm:text-5xl">
                    {formatNumber(pressure.instantMca, 2)}
                    <span className="text-base font-semibold text-slate-400">mca</span>
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {pressure.instantSource === "official"
                      ? "Última leitura no painel oficial RUN Iguá"
                      : "Último valor salvo no banco (fonte oficial indisponível no momento)"}
                    {pressure.instantAt ? (
                      <>
                        {" · "}
                        <strong className="font-semibold text-slate-700">
                          {formatDateTime(pressure.instantAt)}
                        </strong>{" "}
                        ({formatRelative(pressure.instantAt, now)})
                      </>
                    ) : null}
                  </p>
                </div>
                <dl className="grid w-full gap-3 sm:grid-cols-3 lg:w-auto lg:min-w-[420px]">
                  <div className="rounded-xl bg-slate-50/80 px-3 py-2.5 ring-1 ring-inset ring-slate-100">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Mín. alarme
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">
                      {formatNumber(pressure.point.pressure_min_alarm_mca, 2)} mca
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 px-3 py-2.5 ring-1 ring-inset ring-slate-100">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Média 7d
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">
                      {formatNumber(pressure.point.mean_7d_mca, 2)} mca
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 px-3 py-2.5 ring-1 ring-inset ring-slate-100">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Última comunicação
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold text-slate-800">
                      {pressure.point.last_com_at
                        ? formatDateTime(pressure.point.last_com_at)
                        : "—"}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <PressureChart
                id="graficos-pressure-chart"
                title="Gráfico de Pressão"
                points={pressure.pressureSeries}
                color="#0891b2"
                sourceLabel={pressure.seriesSourceLabel}
                emptyMessage="Sem série de pressão para exibir neste ponto."
              />
              <PressureChart
                id="graficos-pressure-avg-chart"
                title="Pressão - Média Móvel de 24h"
                points={pressure.movingAvgSeries}
                color="#16a34a"
                sourceLabel={pressure.seriesSourceLabel}
                emptyMessage="Sem média móvel de 24 h para exibir neste ponto."
                footnote="Média móvel das leituras de pressão nas últimas 24 horas (mca). Quando o widget oficial não responde, a média é calculada a partir da série de pressão. Horários em America/Sao_Paulo."
              />
            </div>
          </>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Não foi possível carregar os gráficos de pressão agora
            </p>
            {pressureError ? (
              <p className="mx-auto mt-1 max-w-xl text-xs leading-relaxed text-slate-500">
                {pressureError}
              </p>
            ) : null}
          </div>
        )}
      </section>

      <p className="mt-6 px-1 text-[11px] leading-relaxed text-slate-400">
        A vazão usa <span className="font-mono">flow_rate.value</span> sempre como m³/h (o rótulo
        de unidade da fonte é inconsistente em parte dos registros); l/s = m³/h ÷ 3,6. KPIs e
        volume horário vêm dos widgets oficiais do RUN Iguá e, se o painel não responder, são
        calculados das leituras coletadas. Horários em America/Sao_Paulo.
      </p>
    </div>
  );
}
