import type { Metadata } from "next";
import Link from "next/link";

import { SetupNotice } from "@/components/SetupNotice";
import { loadPressurePoints } from "@/lib/data";
import {
  comStatusInfo,
  formatDateTime,
  formatNumber,
  formatRelative,
  lastCommPresentation,
  pressureMarkerColor,
  pressureStateInfo,
} from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pressão",
  description: "Pontos de pressão do RUN Iguá (DESO): pressão atual, alarme, estado e histórico de 7 dias.",
};

export default async function PressaoPage() {
  const result = await loadPressurePoints();
  if (!result.ok) {
    return <SetupNotice reason={result.reason} detail={result.message} />;
  }

  const points = result.data;
  const now = new Date();

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
            Rede de distribuição
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 sm:text-3xl">
            Pontos de pressão
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            Pressão atual, mínimo de alarme, estado operacional e resumo dos últimos 7 dias de cada
            ponto monitorado no RUN Iguá.
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-cyan-200/80 bg-cyan-50/70 px-3.5 py-1.5 text-xs font-medium text-petrol-800 shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-600" />
          {points.length} {points.length === 1 ? "ponto" : "pontos"} de pressão disponíveis neste
          token público
        </div>
      </header>

      {points.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 ring-1 ring-slate-200">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
              <path d="M12 14 16 9" />
              <path d="M4.5 17.5a9 9 0 1 1 15 0" />
              <path d="M7 21h10" />
            </svg>
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-700">
            Nenhum ponto de pressão no banco
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            Execute o workflow <strong>Ingest Iguá → Supabase</strong> (ou{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.92em]">node scripts/ingest.mjs</code>{" "}
            localmente) para popular os pontos de pressão.
          </p>
        </div>
      ) : (
        <>
          <section aria-label="Pontos de pressão" className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {points.map((point) => {
              const state = pressureStateInfo(point.pressure_state);
              const com = comStatusInfo(point.com_status);
              const last = lastCommPresentation(
                point.last_com_at,
                point.last_com_raw ?? point.last_input_raw,
                now,
              );
              const normalizedState = (point.pressure_state ?? "").trim().toLowerCase();
              const markerColor = ["green", "yellow", "amber", "red"].includes(normalizedState)
                ? pressureStateInfo(normalizedState).marker
                : pressureMarkerColor(point.pressure_color, point.pressure_state);
              const name = point.name?.trim() || point.device_id;
              const detailHref = `/pressao/${encodeURIComponent(point.device_id)}`;
              const hasLast = Boolean(point.last_com_at);

              return (
                <article
                  key={point.device_id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]"
                >
                  <div
                    className="h-1.5 w-full"
                    style={{ backgroundColor: markerColor }}
                    aria-hidden="true"
                  />
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-bold tracking-tight text-petrol-900">
                          <Link
                            href={detailHref}
                            className="underline-offset-4 transition-colors hover:text-petrol-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
                          >
                            {name}
                          </Link>
                        </h2>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                          {point.ref || "—"}
                        </p>
                        {point.device_name_tag ? (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {point.device_name_tag}
                          </p>
                        ) : null}
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">
                        {point.device_id.slice(0, 10)}…
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${state.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} />
                        Pressão: {state.label}
                      </span>
                      <span
                        title={`com_status na fonte: ${point.com_status ?? "não informado"}`}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${com.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${com.dot}`} />
                        {com.label}
                      </span>
                    </div>

                    <div className="mt-5 flex items-end justify-between gap-4 border-b border-slate-100 pb-5">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                          Pressão atual
                        </p>
                        <p className="mt-1 flex items-baseline gap-1.5 text-4xl font-bold tracking-tight text-petrol-900 tabular-nums">
                          {formatNumber(point.pressure_mca, 2)}
                          <span className="text-sm font-semibold text-slate-400">mca</span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                          Mín. alarme
                        </p>
                        <p className="mt-1 text-lg font-bold tracking-tight text-slate-700 tabular-nums">
                          {formatNumber(point.pressure_min_alarm_mca, 2)}{" "}
                          <span className="text-[11px] font-semibold text-slate-400">mca</span>
                        </p>
                      </div>
                    </div>

                    <dl className="mt-4 grid grid-cols-3 gap-3">
                      <div className="rounded-xl bg-slate-50/80 px-3 py-2.5 ring-1 ring-inset ring-slate-100">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Máx. 7d
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">
                          {formatNumber(point.max_7d_mca, 2)}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-slate-50/80 px-3 py-2.5 ring-1 ring-inset ring-slate-100">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Mín. 7d
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">
                          {formatNumber(point.min_7d_mca, 2)}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-slate-50/80 px-3 py-2.5 ring-1 ring-inset ring-slate-100">
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Média 7d
                        </dt>
                        <dd className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums">
                          {formatNumber(point.mean_7d_mca, 2)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 flex flex-wrap items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                          Última comunicação
                        </p>
                        {hasLast ? (
                          <>
                            <p
                              className={`mt-0.5 font-semibold ${last.isFuture ? "text-sky-700" : "text-slate-800"}`}
                              title={last.title}
                            >
                              {formatDateTime(point.last_com_at)}{" "}
                              <span className="font-normal text-slate-500">
                                ({formatRelative(point.last_com_at, now)})
                              </span>
                            </p>
                            {last.isFuture ? (
                              <p className="mt-0.5 text-[11px] font-medium text-sky-700">
                                horário à frente na fonte
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <p className="mt-0.5 font-semibold text-slate-500" title={last.title}>
                            {last.label}
                          </p>
                        )}
                        {point.last_input_raw && point.last_input_raw !== point.last_com_raw ? (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            Último input na fonte: {point.last_input_raw}
                          </p>
                        ) : null}
                      </div>
                      {point.last_mov_raw ? (
                        <div className="text-right">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                            Último movimento
                          </p>
                          <p className="mt-0.5 font-semibold text-slate-700">
                            {point.last_mov_raw}
                          </p>
                        </div>
                      ) : null}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                      <Link
                        href={detailHref}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-petrol-800 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-petrol-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
                      >
                        Ver detalhes e gráficos
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M5 12h14" />
                          <path d="m13 6 6 6-6 6" />
                        </svg>
                      </Link>
                      {point.link_dashboard ? (
                        <a
                          href={point.link_dashboard}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-petrol-800 transition-colors hover:border-cyan-300 hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
                        >
                          Abrir no RUN Iguá
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M7 17 17 7" />
                            <path d="M8 7h9v9" />
                          </svg>
                        </a>
                      ) : null}
                      {point.link_mapa ? (
                        <a
                          href={point.link_mapa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-300 hover:text-petrol-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
                        >
                          Mapa na fonte
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M7 17 17 7" />
                            <path d="M8 7h9v9" />
                          </svg>
                        </a>
                      ) : null}
                      {!point.link_dashboard && !point.link_mapa ? (
                        <span className="text-[11px] text-slate-400">
                          Sem links disponíveis na fonte.
                        </span>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          <p className="mt-5 px-1 text-xs leading-relaxed text-slate-500">
            <strong className="font-semibold text-slate-600">Sobre a fonte:</strong> o estado da
            pressão (<span className="font-mono text-[0.95em]">pressureState</span>) define a cor do
            marcador no mapa e dos pinos; a comunicação usa{" "}
            <span className="font-mono text-[0.95em]">com_status</span>. Pressão em metros de coluna
            d’água (mca). Clique em um ponto para ver a pressão instantânea e os gráficos. Datas em
            America/Sao_Paulo.
          </p>
        </>
      )}
    </div>
  );
}
