"use client";

import type { TooltipContentProps } from "recharts";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatNumber } from "@/lib/format";
import type { HourlyVolumePoint } from "@/lib/types";

interface VolumeChartProps {
  points: HourlyVolumePoint[];
  sourceLabel: string;
  periodLabel: string;
}

function VolumeTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as HourlyVolumePoint | undefined;
  if (!point) return null;
  return (
    <div className="min-w-[170px] rounded-xl border border-slate-200 bg-white/95 px-3.5 py-3 text-xs shadow-[0_16px_40px_-16px_rgba(8,51,68,0.35)] backdrop-blur">
      <p className="font-semibold text-petrol-900">{point.fullLabel}</p>
      <p className="mt-1.5 flex items-center justify-between gap-5">
        <span className="text-slate-500">Volume</span>
        <span className="font-semibold tabular-nums text-petrol-900">{point.volumeLabel} m³</span>
      </p>
    </div>
  );
}

export function VolumeChart({ points, sourceLabel, periodLabel }: VolumeChartProps) {
  const total = points.reduce((sum, point) => sum + point.volume_m3, 0);
  const hasData = points.length > 0;

  return (
    <section
      aria-labelledby="volume-chart-title"
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:py-5">
        <div className="min-w-0">
          <h2 id="volume-chart-title" className="text-base font-bold tracking-tight text-petrol-900 sm:text-lg">
            Volume horário
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 sm:text-sm">
            <span className="inline-block h-2 w-2 rounded-sm bg-emerald-600" aria-hidden="true" />
            {sourceLabel}
          </p>
        </div>
        <div className="flex flex-col items-start gap-1 text-xs text-slate-500 sm:items-end sm:text-right">
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600 ring-1 ring-inset ring-slate-200/80">
            {formatNumber(points.length, 0)} {points.length === 1 ? "hora" : "horas"} · {periodLabel}
          </span>
          {hasData ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-600" aria-hidden="true" />
              Volume (m³) · soma {formatNumber(total, 2)} m³
            </span>
          ) : null}
        </div>
      </div>

      {!hasData ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 ring-1 ring-slate-200">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 20V10" />
              <path d="M10 20V4" />
              <path d="M16 20v-7" />
              <path d="M22 20H2" />
            </svg>
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-700">
            Sem volume por hora para exibir neste período
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            O widget de volume do RUN Iguá pode estar indisponível e ainda não há leituras
            coletadas suficientes para calcular o volume deste período.
          </p>
        </div>
      ) : (
        <div className="px-2 pb-3 pt-4 sm:px-4">
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={points} margin={{ top: 10, right: 18, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickLine={false}
                  axisLine={{ stroke: "#cbd5e1" }}
                  minTickGap={38}
                  tickMargin={8}
                />
                <YAxis
                  tickFormatter={(value) => formatNumber(Number(value), 0)}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tickMargin={6}
                />
                <Tooltip content={VolumeTooltip} cursor={{ fill: "rgba(22, 163, 74, 0.08)" }} />
                <Bar
                  dataKey="volume_m3"
                  name="Volume (m³)"
                  fill="#16a34a"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={26}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 px-3 text-[11px] leading-relaxed text-slate-400">
            Volume acumulado em cada hora (m³), no fuso America/Sao_Paulo. A fonte oficial agrega
            as leituras de vazão por hora e converte para m³; quando o widget não responde, o valor
            é calculado por integração das leituras coletadas.
          </p>
        </div>
      )}
    </section>
  );
}
