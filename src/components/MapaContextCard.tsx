import Link from "next/link";
import type { ReactNode } from "react";

import { formatNumber } from "@/lib/format";
import type { MapaContext, MapaContextWaterPoint } from "@/lib/types";
import {
  WATER_POINT_LINK_MAX_METERS,
  WATER_POINT_TYPE_COLOR,
  WATER_POINT_TYPE_MISMATCH_MAX_METERS,
} from "@/lib/water-points";

interface MapaContextCardProps {
  context: MapaContext;
  /** O registro tem latitude/longitude válidas em uso? */
  hasCoordinates: boolean;
  subject?: "medidor" | "ponto de pressão";
}

function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return "—";
  if (meters < 1000) return `${formatNumber(Math.round(meters), 0)} m`;
  return `${formatNumber(meters / 1000, 2)} km`;
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-xs font-medium text-slate-800">
        {children}
      </dd>
    </div>
  );
}

function WaterPointBlock({ waterPoint }: { waterPoint: MapaContextWaterPoint }) {
  const color = WATER_POINT_TYPE_COLOR[waterPoint.type];
  const flowText =
    waterPoint.flowNominalM3h === null
      ? "Não informada"
      : `${formatNumber(waterPoint.flowNominalM3h, 2)} m³/h`;
  const flowSourceLabel =
    waterPoint.flowNominalSource === "flow"
      ? "vazão informada"
      : waterPoint.flowNominalSource === "design"
        ? "capacidade de projeto"
        : null;

  return (
    <>
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
        Ponto hídrico mais próximo · Mapa Hídrico
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: color }}
          />
          {waterPoint.typeLabel}
        </span>
        {waterPoint.typeMismatch ? (
          <span
            title="O texto de referência do medidor indica um tipo (ETA/UD) diferente do ponto encontrado no Mapa Hídrico."
            className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20"
          >
            Tipo divergente entre as bases
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 text-sm font-semibold leading-snug text-petrol-900">
        {waterPoint.name}
      </p>
      {waterPoint.code ? (
        <p className="mt-0.5 font-mono text-[10px] text-slate-400">{waterPoint.code}</p>
      ) : null}

      <dl className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
        <InfoRow label="Distância aproximada">{formatDistance(waterPoint.distanceMeters)}</InfoRow>
        <InfoRow label="Status">{waterPoint.status?.trim() || "Não informado"}</InfoRow>
        <InfoRow label="Vazão nominal">
          {flowText}
          {flowSourceLabel ? (
            <span className="block text-[10px] font-normal text-slate-400">{flowSourceLabel}</span>
          ) : null}
        </InfoRow>
      </dl>
    </>
  );
}

/**
 * Bloco "Localização no Mapa Hídrico" exibido nas páginas de medidor e de ponto
 * de pressão. O município vem dos polígonos IBGE locais; o vínculo com um ponto
 * hídrico (ETA/UD) do Mapa Hídrico de Sergipe depende do Mapa estar disponível.
 */
export function MapaContextCard({
  context,
  hasCoordinates,
  subject = "medidor",
}: MapaContextCardProps) {
  return (
    <section
      aria-labelledby="mapa-context-title"
      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)] sm:p-5"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 ring-1 ring-violet-200">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11Z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
        </span>
        <div className="min-w-0">
          <h2 id="mapa-context-title" className="text-sm font-bold tracking-tight text-petrol-900">
            Localização no Mapa Hídrico
          </h2>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
            Município (polígono IBGE) e ponto hídrico mais próximo (Mapa Hídrico de Sergipe).
          </p>
        </div>
      </div>

      {!hasCoordinates ? (
        <p className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
          Este {subject} não possui coordenadas válidas na fonte; por isso não é possível
          localizá-lo no Mapa Hídrico de Sergipe.
        </p>
      ) : !context.municipality ? (
        <p className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
          As coordenadas em uso ficam fora dos municípios de Sergipe — não foi possível localizar
          este {subject} no Mapa Hídrico.
        </p>
      ) : (
        <>
          <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              Município
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-petrol-900">{context.municipality.name}</p>
              <Link
                href={`/municipios#municipio-${context.municipality.id}`}
                className="inline-flex items-center gap-1 rounded-md text-[11px] font-semibold text-petrol-700 underline-offset-4 transition-colors hover:text-petrol-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
              >
                Ver município
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m13 6 6 6-6 6" />
                </svg>
              </Link>
            </div>
          </div>

          <div className="mt-2.5 rounded-xl border border-slate-200/80 px-3.5 py-3">
            {context.waterPoint ? (
              <WaterPointBlock waterPoint={context.waterPoint} />
            ) : context.mapaAvailable ? (
              <>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Pontos hídricos · Mapa Hídrico
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Nenhum ponto hídrico (ETA ou UD) do Mapa Hídrico em um raio de{" "}
                  {formatNumber(WATER_POINT_LINK_MAX_METERS, 0)} m.
                </p>
              </>
            ) : (
              <>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Pontos hídricos · Mapa Hídrico
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Dados de pontos hídricos do Mapa Hídrico de Sergipe indisponíveis neste ambiente
                  (verifique <code className="font-mono text-[0.92em]">MAPA_SUPABASE_URL</code> e{" "}
                  <code className="font-mono text-[0.92em]">MAPA_SUPABASE_ANON_KEY</code>).
                </p>
              </>
            )}
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
            O vínculo considera um raio de até{" "}
            {formatNumber(WATER_POINT_LINK_MAX_METERS / 1000, 1)} km; para medidores, prioriza o
            tipo indicado na referência (ETA ou UD) e, se não houver, aceita o tipo oposto somente
            até {formatNumber(WATER_POINT_TYPE_MISMATCH_MAX_METERS, 0)} m (marcado como tipo
            divergente entre as bases).
          </p>
        </>
      )}
    </section>
  );
}
