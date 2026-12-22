"use client";

import dynamic from "next/dynamic";

import type { MapDevicePoint, MapPressurePoint, MapWaterPoint } from "@/lib/types";

const MapView = dynamic(() => import("./MapView").then((mod) => mod.MapView), {
  ssr: false,
  loading: () => (
    <div className="flex h-[560px] w-full flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-100 text-sm text-slate-500">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-petrol-700" />
      Carregando mapa…
    </div>
  ),
});

export function MapSection({
  devices,
  pressures,
  waterPoints,
}: {
  devices: MapDevicePoint[];
  pressures: MapPressurePoint[];
  waterPoints: MapWaterPoint[];
}) {
  return <MapView devices={devices} pressures={pressures} waterPoints={waterPoints} />;
}
