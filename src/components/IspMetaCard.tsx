import Link from "next/link";

import { IspItemChart } from "@/components/IspItemChart";
import { MetaAlert, MetaStatusPill } from "@/components/MetaAlert";
import {
  extractMeterIds,
  findIspItemsByMeterIds,
  formatDecimal,
  formatInteiro,
  formatM3h,
  formatPct,
  formatVolumeCompacto,
  ispMetas,
  META_ISP_ACIMA_PCT,
  META_ISP_PCT,
  type IspItem,
} from "@/lib/metas";

/** Volume anual compacto com 2 casas: 7097099 -> "7,10 mi m³/ano"; 430752 -> "430.752 m³/ano". */
function volumeAnoCompacto(value: number): string {
  return `${formatVolumeCompacto(value, 2)}/ano`;
}

/** Volume anual exato (inteiro pt-BR): 7097099 -> "7.097.099 m³/ano". */
function volumeAnoExato(value: number): string {
  return `${formatInteiro(value)} m³/ano`;
}

function IspItemBlock({ item }: { item: IspItem }) {
  const abaixo = item.ispRefPct < META_ISP_PCT;
  const metaM3h = item.contratoH * (META_ISP_PCT / 100);
  const metaLps = metaM3h / 3.6;
  const metaAno = item.contratoAno * (META_ISP_PCT / 100);
  const faltaM3h = Math.max(0, metaM3h - item.fornecidoH);
  const faltaAno = Math.max(0, metaAno - item.fornecidoAno);
  const folgaM3h = Math.max(0, item.fornecidoH - metaM3h);
  const pp = Math.abs(item.ispRefPct - META_ISP_PCT);
  const local = item.local.trim();
  const ispNota = item.ispAgregado
    ? `Coluna M da planilha usa o ISP agregado do isolado (${formatPct(
        ispMetas.totais.isolado.ispPct,
      )}); aqui usamos o ISP do item (fornecido ÷ contrato).`
    : "ISP do item = demanda fornecida ÷ demanda contratada × 100";

  return (
    <div>
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        <span className="rounded-md bg-petrol-50 px-1.5 py-0.5 font-bold text-petrol-800 ring-1 ring-inset ring-petrol-200/70">
          #{item.item}
        </span>
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <span className="text-petrol-900">{item.sistema}</span>
        {local ? (
          <>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="normal-case tracking-normal">{local}</span>
          </>
        ) : null}
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <span>{item.regional}</span>
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <span>{item.tipo === "INT" ? "Integrado" : "Isolado"}</span>
      </p>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h3 className="text-sm font-bold tracking-tight text-petrol-900">
          Meta que este medidor deveria bater
        </h3>
        <span className="text-[11px] text-slate-400">
          0,98 × demanda contratada · planilha ISP {ispMetas.ano}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:p-3.5">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-800">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="shrink-0"
            >
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="5" />
              <circle cx="12" cy="12" r="1" />
            </svg>
            Vazão meta · {formatInteiro(META_ISP_PCT)}% do contrato
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-petrol-900 tabular-nums">
            ≥ {formatM3h(metaM3h, 2)}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-petrol-800 tabular-nums">
            = {formatDecimal(metaLps, 2)} l/s
          </p>
          <p className="mt-1 text-[11px] leading-snug text-amber-900/70">
            Mínimo mensal para bater a meta de {formatInteiro(META_ISP_PCT)}% · 0,98 ×{" "}
            {formatM3h(item.contratoH, 2)}
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:p-3.5">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-800">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="shrink-0"
            >
              <path d="M3 3v18h18" />
              <path d="M7 15l3.5-4 3 2.5L19 8" />
            </svg>
            Volume meta · {formatInteiro(META_ISP_PCT)}% do contrato
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-petrol-900 tabular-nums">
            ≥ {volumeAnoCompacto(metaAno)}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-petrol-800 tabular-nums">
            {volumeAnoExato(metaAno)}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-amber-900/70">
            Mínimo anual para bater a meta de {formatInteiro(META_ISP_PCT)}% · 0,98 ×{" "}
            {formatInteiro(item.contratoAno)} m³/ano
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 sm:p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Contrato
          </p>
          <p className="mt-1.5 text-base font-bold tracking-tight text-petrol-900 tabular-nums">
            {formatM3h(item.contratoH, 2)}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
            {volumeAnoExato(item.contratoAno)}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">
            Demanda contratada (hora · ano)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 sm:p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Fornecido
          </p>
          <p className="mt-1.5 text-base font-bold tracking-tight text-petrol-900 tabular-nums">
            {formatM3h(item.fornecidoH, 2)}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
            {volumeAnoExato(item.fornecidoAno)}
          </p>
          <p
            className={[
              "mt-1 text-[11px] font-semibold leading-snug tabular-nums",
              abaixo ? "text-rose-700" : "text-emerald-700",
            ].join(" ")}
          >
            {abaixo
              ? `Faltam ${formatM3h(faltaM3h, 2)} para a meta`
              : `Folga de ${formatM3h(folgaM3h, 2)} sobre a meta`}
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            ISP do item · fornecido ÷ contrato
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <span
              title={ispNota}
              className={[
                "inline-flex items-center rounded-xl px-3 py-1.5 text-2xl font-bold leading-none tabular-nums ring-1 ring-inset",
                abaixo
                  ? "bg-rose-50 text-rose-700 ring-rose-600/20"
                  : "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
              ].join(" ")}
            >
              {formatPct(item.ispRefPct)}
            </span>
            <MetaStatusPill status={abaixo ? "abaixo" : "ok"}>
              {abaixo
                ? "Abaixo da meta"
                : item.ispRefPct >= META_ISP_ACIMA_PCT
                  ? `Acima de ${formatInteiro(META_ISP_ACIMA_PCT)}%`
                  : "Dentro da meta"}
            </MetaStatusPill>
            <span className="text-[11px] text-slate-500">
              meta {formatInteiro(META_ISP_PCT)}% · leituras:{" "}
              <strong className="font-semibold tabular-nums text-slate-700">
                {formatInteiro(item.coberturaMeses)}/12
              </strong>{" "}
              meses
            </span>
          </div>
          {item.ispAgregado ? (
            <p className="mt-1.5 text-[11px] leading-snug text-slate-400">{ispNota}</p>
          ) : null}
        </div>
      </div>

      {abaixo ? (
        <MetaAlert
          tone="danger"
          size="compact"
          className="mt-3"
          title={`Fora da meta: ISP ${formatPct(item.ispRefPct)} < ${formatInteiro(META_ISP_PCT)}% (meta)`}
        >
          <strong className="font-semibold tabular-nums">{formatDecimal(pp, 2)} p.p.</strong>{" "}
          abaixo da meta — faltam{" "}
          <strong className="font-semibold tabular-nums">{formatM3h(faltaM3h, 2)}</strong> (e{" "}
          <strong className="font-semibold tabular-nums">{volumeAnoExato(faltaAno)}</strong>) para
          atingir a meta de {formatInteiro(META_ISP_PCT)}%.
        </MetaAlert>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
          <MetaStatusPill status="ok">
            {item.ispRefPct >= META_ISP_ACIMA_PCT
              ? `Acima de ${formatInteiro(META_ISP_ACIMA_PCT)}%`
              : "Dentro da meta"}
          </MetaStatusPill>
          <span className="text-xs leading-snug text-emerald-900">
            <strong className="font-semibold tabular-nums">{formatDecimal(pp, 2)} p.p.</strong> acima
            da meta — folga de{" "}
            <strong className="font-semibold tabular-nums">{formatM3h(folgaM3h, 2)}</strong> sobre a
            meta de {formatInteiro(META_ISP_PCT)}%
          </span>
        </div>
      )}

      <div className="mt-3">
        <IspItemChart item={item} />
      </div>
    </div>
  );
}

export interface IspMetaCardProps {
  /** Textos de referência do medidor (ex.: [device.ref, device.ref2]); IDs são extraídos com extractMeterIds. */
  refs: Array<string | null | undefined>;
}

/**
 * Seção "Meta ISP do medidor" exibida na página do medidor: cruza os IDs
 * presentes nas referências do aparelho com os itens da planilha ISP e mostra
 * a meta derivada (98% × demanda contratada) em vazão e volume, o ISP do item
 * contra a meta de 98%, alerta visual e o gráfico específico do item.
 * Não renderiza nada quando o medidor não está vinculado a nenhum item ISP.
 */
export function IspMetaCard({ refs }: IspMetaCardProps) {
  const ids = extractMeterIds(...refs);
  const itens = findIspItemsByMeterIds(ids);
  if (itens.length === 0) return null;

  return (
    <section
      aria-labelledby="isp-meta-title"
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]"
    >
      <div className="flex flex-col gap-2.5 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200">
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
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="5" />
              <circle cx="12" cy="12" r="1" />
            </svg>
          </span>
          <div className="min-w-0">
            <h2
              id="isp-meta-title"
              className="text-base font-bold tracking-tight text-petrol-900 sm:text-lg"
            >
              Meta ISP do medidor
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500 sm:text-sm">
              Índice de Satisfação = demanda fornecida ÷ demanda contratada · meta{" "}
              {formatInteiro(META_ISP_PCT)}% = 0,98 × demanda contratada
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/25">
          Meta {formatInteiro(META_ISP_PCT)}%
        </span>
      </div>

      <div className="px-4 py-4 sm:px-5">
        <ul className="space-y-5">
          {itens.map((item) => (
            <li key={item.item}>
              <IspItemBlock item={item} />
            </li>
          ))}
        </ul>

        <div className="mt-4 border-t border-slate-100 pt-3">
          <Link
            href="/metas"
            className="inline-flex items-center gap-1 rounded-md text-[11px] font-semibold text-petrol-700 underline-offset-4 transition-colors hover:text-petrol-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
          >
            Ver painel de metas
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
    </section>
  );
}
