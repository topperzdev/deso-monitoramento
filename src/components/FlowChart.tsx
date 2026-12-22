"use client";

import type { TooltipContentProps } from "recharts";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatAxisDateTime, formatNumber } from "@/lib/format";
import type { FlowChartPoint } from "@/lib/types";

interface FlowChartProps {
  points: FlowChartPoint[];
  goalLps: number | null;
  sourceLabel: string;
  totalPoints: number;
}

function ChartTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as FlowChartPoint | undefined;
  if (!point) return null;

  return (
    <div className="min-w-[190px] rounded-xl border border-slate-200 bg-white/95 px-3.5 py-3 text-xs shadow-[0_16px_40px_-16px_rgba(8,51,68,0.35)] backdrop-blur">
      <p className="font-semibold text-petrol-900">{point.fullLabel}</p>
      <dl className="mt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-5">
          <dt className="flex items-center gap-1.5 text-slate-500">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
            Vazão
          </dt>
          <dd className="font-semibold tabular-nums text-petrol-900">{point.m3hLabel} m³/h</dd>
        </div>
        <div className="flex items-center justify-between gap-5">
          <dt className="text-slate-500">Equivalente</dt>
          <dd className="tabular-nums text-slate-600">{point.lpsLabel} l/s</dd>
        </div>
      </dl>
    </div>
  );
}

export function FlowChart({ points, goalLps, sourceLabel, totalPoints }: FlowChartProps) {
  const shownPoints = points.length;
  const downsampled = totalPoints > shownPoints;
  const goalM3h = goalLps !== null ? goalLps * 3.6 : null;

  return (
    <section
      aria-labelledby="flow-chart-title"
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:py-5">
        <div className="min-w-0">
          <h2 id="flow-chart-title" className="text-base font-bold tracking-tight text-petrol-900 sm:text-lg">
            Gráfico de Vazão e Pressão
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 sm:text-sm">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
            {sourceLabel}
          </p>
        </div>
        <div className="flex flex-col items-start gap-1 text-xs text-slate-500 sm:items-end sm:text-right">
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600 ring-1 ring-inset ring-slate-200/80">
            {downsampled
              ? `${formatNumber(shownPoints, 0)} de ${formatNumber(totalPoints, 0)} pontos`
              : `${formatNumber(totalPoints, 0)} ${totalPoints === 1 ? "ponto" : "pontos"}`}
          </span>
          <span className="flex items-center gap-3 pt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 rounded bg-emerald-600" aria-hidden="true" />
              Vazão (m³/h)
            </span>
            {goalM3h !== null ? (
              <span className="inline-flex items-center gap-1.5 text-amber-700">
                <span
                  className="inline-block h-0.5 w-4 rounded border-t-2 border-dashed border-amber-500"
                  aria-hidden="true"
                />
                Meta
              </span>
            ) : null}
          </span>
        </div>
      </div>

      {shownPoints === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 ring-1 ring-slate-200">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 17 8 11l4 3 5-7 4 4" />
              <path d="M3 21h18" />
            </svg>
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-700">
            Sem dados de vazão para exibir neste período
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            O histórico detalhado do RUN Iguá pode estar indisponível para este medidor no momento.
            Assim que houver coleta de snapshots com vazão, o gráfico aparecerá aqui.
          </p>
        </div>
      ) : (
        <div className="px-2 pb-3 pt-4 sm:px-4">
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={points} margin={{ top: 12, right: 18, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="flow-m3h-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#16a34a" stopOpacity={0.26} />
                    <stop offset="70%" stopColor="#16a34a" stopOpacity={0.06} />
                    <stop offset="100%" stopColor="#16a34a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="ts"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(value) => formatAxisDateTime(Number(value))}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickLine={false}
                  axisLine={{ stroke: "#cbd5e1" }}
                  minTickGap={44}
                  tickMargin={8}
                />
                <YAxis
                  dataKey="m3h"
                  tickFormatter={(value) => formatNumber(Number(value), 1)}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tickMargin={6}
                  domain={[
                    0,
                    (dataMax: number) => {
                      if (goalM3h !== null && goalM3h > dataMax) return Math.ceil(goalM3h * 1.12);
                      return dataMax > 0 ? Math.ceil(dataMax * 1.15 * 10) / 10 : 1;
                    },
                  ]}
                />
                <Tooltip
                  content={ChartTooltip}
                  cursor={{ stroke: "#94a3b8", strokeDasharray: "4 4" }}
                />
                {goalM3h !== null ? (
                  <ReferenceLine
                    y={goalM3h}
                    stroke="#d97706"
                    strokeDasharray="6 4"
                    strokeWidth={1.5}
                    label={{
                      value: `Meta ${formatNumber(goalLps, 2)} l/s (${formatNumber(goalM3h, 1)} m³/h)`,
                      position: "insideTopRight",
                      fill: "#b45309",
                      fontSize: 11,
                    }}
                  />
                ) : null}
                <Area
                  type="monotone"
                  dataKey="m3h"
                  name="Vazão (m³/h)"
                  stroke="#16a34a"
                  strokeWidth={2}
                  fill="url(#flow-m3h-fill)"
                  dot={false}
                  activeDot={{ r: 3.5, fill: "#16a34a", stroke: "#ffffff", strokeWidth: 2 }}
                  isAnimationActive={false}
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 px-3 text-[11px] leading-relaxed text-slate-400">
            Horários em America/Sao_Paulo.{" "}
            {downsampled
              ? "A série foi reduzida por média em intervalos para manter o gráfico leve; o tooltip mostra os valores do bucket."
              : "Cada ponto é uma leitura de flow_rate convertida para m³/h (l/s = m³/h ÷ 3,6)."}{" "}
            O widget oficial do RUN Iguá tem o nome “Gráfico de Vazão e Pressão”; para estes
            macromedidores a fonte pública devolve a série de vazão.
          </p>
        </div>
      )}
    </section>
  );
}
