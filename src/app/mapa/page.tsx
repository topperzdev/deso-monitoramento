import type { Metadata } from "next";

import { MapSection } from "@/components/MapSection";
import { SetupNotice } from "@/components/SetupNotice";
import { loadMapData } from "@/lib/data";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mapa",
  description:
    "Mapa dos macromedidores e pontos de pressão do RUN Iguá (DESO) com coordenadas ajustadas para uso e a camada de pontos hídricos do Mapa Hídrico de Sergipe.",
};

export default async function MapaPage() {
  const result = await loadMapData();
  if (!result.ok) {
    return <SetupNotice reason={result.reason} detail={result.message} />;
  }

  const { devices, pressures, waterPoints } = result.data;
  const adjustedCount = devices.filter((device) => device.geo_status === "adjusted").length;
  const isEmpty = devices.length === 0 && pressures.length === 0 && waterPoints.length === 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
            Distribuição geográfica
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 sm:text-3xl">
            Mapa
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            Macromedidores e pontos de pressão do RUN Iguá no mapa, com a camada de pontos hídricos
            do Mapa Hídrico de Sergipe (ETA, UD e captações). Clique em um ponto para ver os valores
            mais recentes e abrir os detalhes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-petrol-800" />
            <strong className="font-semibold text-petrol-900 tabular-nums">{devices.length}</strong>{" "}
            macromedidores
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-cyan-600" />
            <strong className="font-semibold text-petrol-900 tabular-nums">{pressures.length}</strong>{" "}
            pontos de pressão
          </span>
          {waterPoints.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
              <strong className="font-semibold text-petrol-900 tabular-nums">
                {waterPoints.length}
              </strong>{" "}
              pontos hídricos
            </span>
          ) : null}
        </div>
      </header>

      {isEmpty ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Nenhum ponto com coordenadas válidas no banco
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            Execute o workflow <strong>Ingest Iguá → Supabase</strong> (ou{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.92em]">node scripts/ingest.mjs</code>{" "}
            localmente) para popular os medidores e pontos de pressão.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6">
            <MapSection devices={devices} pressures={pressures} waterPoints={waterPoints} />
          </div>

          <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 text-xs leading-relaxed text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p>
              <strong className="font-semibold text-slate-700">Coordenadas em uso:</strong>{" "}
              medidores com sinal positivo na fonte foram ajustados para{" "}
              <span className="font-mono text-[0.95em]">(-|lat|, -|lon|)</span>
              {adjustedCount > 0 ? ` (${formatNumber(adjustedCount, 0)} ajustado${adjustedCount === 1 ? "" : "s"})` : ""}.
              Pontos sem coordenada válida não aparecem no mapa. O mapa usa apenas o que está
              gravado no Supabase (snapshot mais recente da coleta).{" "}
              {waterPoints.length > 0
                ? "Os pontos hídricos vêm do Mapa Hídrico de Sergipe (projeto separado) e podem ser ligados ou desligados por tipo na barra acima do mapa — ETA e UD começam visíveis; captações, ocultas."
                : "A camada do Mapa Hídrico de Sergipe não está disponível neste ambiente."}
            </p>
            <span className="shrink-0 text-[11px] text-slate-400">
              Tiles © OpenStreetMap
            </span>
          </div>
        </>
      )}
    </div>
  );
}
