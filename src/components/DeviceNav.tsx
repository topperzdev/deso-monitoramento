"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import type { DeviceOption, PeriodKey } from "@/lib/types";

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "1d", label: "1 dia" },
  { key: "3d", label: "3 dias" },
  { key: "7d", label: "1 semana" },
];

interface DeviceNavProps {
  devices: DeviceOption[];
  deviceId: string;
  basePath: "/medidor" | "/pressao";
  period?: PeriodKey;
  showPeriod?: boolean;
  label?: string;
}

export function DeviceNav({
  devices,
  deviceId,
  basePath,
  period = "7d",
  showPeriod = true,
  label = "Local",
}: DeviceNavProps) {
  const router = useRouter();

  function handleChange(nextId: string) {
    const base = `${basePath}/${encodeURIComponent(nextId)}`;
    router.push(showPeriod ? `${base}?periodo=${period}` : base);
  }

  return (
    <section
      aria-label="Selecionar local e período"
      className="mt-5 flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_32px_-26px_rgba(8,51,68,0.3)] sm:flex-row sm:items-end sm:justify-between sm:p-5"
    >
      <div className="min-w-0 flex-1">
        <label
          htmlFor="device-nav-select"
          className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500"
        >
          {label}
        </label>
        <select
          id="device-nav-select"
          value={deviceId}
          onChange={(event) => handleChange(event.target.value)}
          className="mt-1.5 h-11 w-full max-w-2xl truncate rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
        >
          {devices.map((device) => (
            <option key={device.device_id} value={device.device_id}>
              {device.label}
            </option>
          ))}
        </select>
      </div>

      {showPeriod ? (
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
                  href={`${basePath}/${encodeURIComponent(deviceId)}?periodo=${item.key}`}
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
      ) : null}
    </section>
  );
}
