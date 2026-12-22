"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import type { DeviceOption, PeriodKey } from "@/lib/types";

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "1d", label: "1 dia" },
  { key: "3d", label: "3 dias" },
  { key: "7d", label: "1 semana" },
];

interface ChartsNavProps {
  devices: DeviceOption[];
  pressurePoints: DeviceOption[];
  deviceId: string;
  pressureId: string;
  period: PeriodKey;
}

function chartsHref(params: { medidor?: string; periodo?: PeriodKey; pressao?: string }): string {
  const query = new URLSearchParams();
  if (params.medidor) query.set("medidor", params.medidor);
  if (params.periodo) query.set("periodo", params.periodo);
  if (params.pressao) query.set("pressao", params.pressao);
  const qs = query.toString();
  return qs ? `/graficos?${qs}` : "/graficos";
}

export function ChartsNav({
  devices,
  pressurePoints,
  deviceId,
  pressureId,
  period,
}: ChartsNavProps) {
  const router = useRouter();

  function handleDeviceChange(nextId: string) {
    router.push(chartsHref({ medidor: nextId, periodo: period, pressao: pressureId }));
  }

  function handlePressureChange(nextId: string) {
    router.push(chartsHref({ medidor: deviceId, periodo: period, pressao: nextId }));
  }

  return (
    <section
      aria-label="Selecionar medidor, período e ponto de pressão"
      className="mt-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_32px_-26px_rgba(8,51,68,0.3)] sm:p-5"
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_auto_minmax(0,1fr)] lg:items-end">
        <div className="min-w-0">
          <label
            htmlFor="charts-device-select"
            className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500"
          >
            Macromedidor · Local
          </label>
          <select
            id="charts-device-select"
            value={deviceId}
            onChange={(event) => handleDeviceChange(event.target.value)}
            className="mt-1.5 h-11 w-full truncate rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
          >
            {devices.map((device) => (
              <option key={device.device_id} value={device.device_id}>
                {device.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Período
          </p>
          <div
            role="group"
            aria-label="Selecionar período"
            className="mt-1.5 inline-flex rounded-xl bg-slate-100 p-1 ring-1 ring-inset ring-slate-200/80"
          >
            {PERIODS.map((item) => {
              const active = item.key === period;
              return (
                <Link
                  key={item.key}
                  href={chartsHref({ medidor: deviceId, periodo: item.key, pressao: pressureId })}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600",
                    active
                      ? "bg-white text-petrol-900 shadow-sm ring-1 ring-slate-200/80"
                      : "text-slate-500 hover:text-petrol-800",
                  ].join(" ")}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="min-w-0">
          <label
            htmlFor="charts-pressure-select"
            className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500"
          >
            Ponto de pressão
          </label>
          <select
            id="charts-pressure-select"
            value={pressureId}
            onChange={(event) => handlePressureChange(event.target.value)}
            disabled={pressurePoints.length === 0}
            className="mt-1.5 h-11 w-full truncate rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 disabled:opacity-60"
          >
            {pressurePoints.length === 0 ? (
              <option value="">Sem pontos de pressão</option>
            ) : (
              pressurePoints.map((point) => (
                <option key={point.device_id} value={point.device_id}>
                  {point.label}
                </option>
              ))
            )}
          </select>
        </div>
      </div>
    </section>
  );
}
