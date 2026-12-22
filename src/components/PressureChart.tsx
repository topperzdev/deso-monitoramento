"use client";

import type { TooltipContentProps } from "recharts";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatAxisDateTime, formatNumber } from "@/lib/format";
import type { PressureSeriesPoint } from "@/lib/types";

interface PressureChartProps {
  id: string;
  title: string;
  points: PressureSeriesPoint[];
  color: string;
  sourceLabel: string;
  emptyMessage: string;
  footnote?: string;
}

function PressureTooltip({
  active,
  payload,
  color,
}: TooltipContentProps & { color: string }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as PressureSeriesPoint | undefined;
  if (!point) return null;
  return (
    <div className="min-w-[170px] rounded-xl border border-slate-200 bg-white/95 px-3.5 py-3 text-xs shadow-[0_16px_40px_-16px_rgba(8,51,68,0.35)] backdrop-blur">
      <p className="font-semibold text-petrol-900">{point.fullLabel}</p>
      <p className="mt-1.5 flex items-center justify-between gap-5">
        <span className="flex items-center gap-1.5 text-slate-500">
          <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
          Pressão
        </span>
        <span className="font-semibold tabular-nums text-petrol-900">{point.valueLabel} mca</span>
      </p>
    </div>
  );
}

export function PressureChart({
  id,
  title,
  points,
  color,
  sourceLabel,
  emptyMessage,
  footnote,
}: PressureChartProps) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]"
    >
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:py-5">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-base font-bold tracking-tight text-petrol-900 sm:text-lg">
            {title}
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 sm:text-sm">
            <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
            {sourceLabel}
          </p>
        </div>
        <span className="inline-flex w-fit items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200/80">
          {formatNumber(points.length, 0)} {points.length === 1 ? "ponto" : "pontos"} · mca
        </span>
      </div>

      {points.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 ring-1 ring-slate-200">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 17 8 11l4 3 5-7 4 4" />
              <path d="M3 21h18" />
            </svg>
          </span>
          <p className="mt-3 max-w-md text-sm font-semibold text-slate-700">{emptyMessage}</p>
        </div>
      ) : (
        <div className="px-2 pb-3 pt-4 sm:px-4">
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 12, right: 18, left: 4, bottom: 4 }}>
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
                  tickFormatter={(value) => formatNumber(Number(value), 1)}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tickMargin={6}
                  domain={["auto", "auto"]}
                />
                <Tooltip content={(props) => <PressureTooltip {...props} color={color} />} />
                <Line
                  type="monotone"
                  dataKey="value"
                  name="Pressão (mca)"
                  stroke={color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 3.5, fill: color, stroke: "#ffffff", strokeWidth: 2 }}
                  isAnimationActive={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 px-3 text-[11px] leading-relaxed text-slate-400">
            {footnote ?? "Pressão em metros de coluna d’água (mca). Horários em America/Sao_Paulo."}
          </p>
        </div>
      )}
    </section>
  );
}
