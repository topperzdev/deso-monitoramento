import type { Metadata } from "next";
import Link from "next/link";

import { MunicipalityExplorer } from "@/components/MunicipalityExplorer";
import { SetupNotice } from "@/components/SetupNotice";
import { loadMunicipalityGroups } from "@/lib/cross";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Municípios",
  description:
    "Cruzamento dos macromedidores e pontos de pressão do RUN Iguá com os municípios de Sergipe e os pontos hídricos do Mapa Hídrico (ETA, UD e captações).",
};

const codeClass =
  "rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[0.82em] text-petrol-800 ring-1 ring-slate-200";

export default async function MunicipiosPage() {
  const result = await loadMunicipalityGroups();
  if (!result.ok) {
    return <SetupNotice reason={result.reason} detail={result.message} />;
  }

  const data = result.data;
  const municipalitiesWithData = data.groups.filter((group) => group.municipalityId !== null).length;
  const withoutWaterPointsCount = data.totalWaterPoints - data.groups.reduce(
    (total, group) => total + group.waterPoints.length,
    0,
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
            Cruzamento de bases
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 sm:text-3xl">
            Municípios
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            Medidores e pontos de pressão do RUN Iguá agrupados pelo município oficial (polígonos
            IBGE de Sergipe), lado a lado com os pontos hídricos do Mapa Hídrico de Sergipe (ETA, UD
            e captações).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-petrol-800" />
            <strong className="font-semibold text-petrol-900 tabular-nums">
              {formatNumber(municipalitiesWithData, 0)}
            </strong>{" "}
            {municipalitiesWithData === 1 ? "município com dados" : "municípios com dados"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-cyan-600" />
            <strong className="font-semibold text-petrol-900 tabular-nums">
              {formatNumber(data.totalDevices, 0)}
            </strong>{" "}
            medidores
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-amber-600" />
            <strong className="font-semibold text-petrol-900 tabular-nums">
              {formatNumber(data.totalPressures, 0)}
            </strong>{" "}
            {data.totalPressures === 1 ? "ponto de pressão" : "pontos de pressão"}
          </span>
          {data.mapaAvailable ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
              <strong className="font-semibold text-petrol-900 tabular-nums">
                {formatNumber(data.totalWaterPoints, 0)}
              </strong>{" "}
              pontos hídricos
            </span>
          ) : null}
        </div>
      </header>

      {!data.mapaAvailable ? (
        <div className="mt-5 flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 text-xs leading-relaxed text-amber-900 sm:flex-row sm:items-start sm:justify-between sm:px-5">
          <p>
            <strong className="font-semibold">
              Mapa Hídrico de Sergipe indisponível neste ambiente.
            </strong>{" "}
            A página continua funcionando com os dados do RUN Iguá (medidores e pontos de pressão);
            os pontos hídricos do Mapa Hídrico aparecem quando{" "}
            <code className={codeClass}>MAPA_SUPABASE_URL</code> e{" "}
            <code className={codeClass}>MAPA_SUPABASE_ANON_KEY</code> estiverem configurados (somente
            servidor) e a consulta responder.
          </p>
        </div>
      ) : null}

      <div className="mt-5">
        <MunicipalityExplorer data={data} />
      </div>

      <footer className="mt-5 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-4 text-xs leading-relaxed text-slate-500 sm:px-5">
        <p>
          <strong className="font-semibold text-slate-700">Como o município é definido:</strong>{" "}
          cada medidor e ponto de pressão é atribuído ao município pelo polígono oficial do IBGE
          que contém suas coordenadas em uso. Registros sem coordenadas válidas (como{" "}
          <span className="font-mono text-[0.95em]">geo_status = missing</span>) aparecem no grupo
          final <strong className="font-semibold text-slate-600">Sem município</strong>.
          {data.withoutMunicipalityDevices > 0 || data.withoutMunicipalityPressures > 0 ? (
            <>
              {" "}
              Hoje:{" "}
              {formatNumber(data.withoutMunicipalityDevices, 0)}{" "}
              {data.withoutMunicipalityDevices === 1 ? "medidor" : "medidores"} e{" "}
              {formatNumber(data.withoutMunicipalityPressures, 0)}{" "}
              {data.withoutMunicipalityPressures === 1 ? "ponto de pressão" : "pontos de pressão"}
              .
            </>
          ) : null}
        </p>
        <p>
          <strong className="font-semibold text-slate-700">Pontos hídricos:</strong> vêm do Mapa
          Hídrico de Sergipe e são agrupados pelo{" "}
          <span className="font-mono text-[0.95em]">municipality_id</span> do próprio Mapa ({" "}
          {data.municipalitiesWithWaterPoints} de {data.municipalitiesTotal} municípios têm pontos
          hídricos cadastrados).
          {withoutWaterPointsCount > 0 ? (
            <>
              {" "}
              {formatNumber(withoutWaterPointsCount, 0)}{" "}
              {withoutWaterPointsCount === 1 ? "ponto ficou" : "pontos ficaram"} sem município no
              Mapa (fora dos polígonos de Sergipe ou sem{" "}
              <span className="font-mono text-[0.95em]">municipality_id</span>) e não aparecem nos
              grupos. Pontos sem latitude/longitude são listados, mas marcados como “sem coordenadas
              no mapa”.
            </>
          ) : null}{" "}
          A vazão nominal exibida é{" "}
          <span className="font-mono text-[0.95em]">flow_rate_m3h</span> quando informada; na falta
          dela, a capacidade de projeto (
          <span className="font-mono text-[0.95em]">design_capacity_m3h</span>), indicada como
          “vazão projeto”.
        </p>
        <p>
          <strong className="font-semibold text-slate-700">Vínculo medidor → ponto hídrico:</strong>{" "}
          na página do medidor, procura-se o ponto ETA/UD mais próximo em até 1,5 km, priorizando o
          tipo (ETA/UD) indicado na referência; se não houver do mesmo tipo, aceita-se o tipo
          oposto somente até 100 m, com o aviso “tipo divergente entre as bases”. Pontos de pressão
          seguem o ETA/UD mais próximo no mesmo município, em até 1,5 km.{" "}
          <Link
            href="/mapa"
            className="font-semibold text-petrol-700 underline-offset-4 hover:text-petrol-900 hover:underline"
          >
            Ver tudo no mapa
          </Link>
          .
        </p>
      </footer>
    </div>
  );
}
