import Link from "next/link";

import { MetaAlert, MetaStatusPill } from "@/components/MetaAlert";
import {
  extractMeterIds,
  findIspItemsByMeterIds,
  formatDecimal,
  formatInteiro,
  formatM3h,
  formatPct,
  ispMetas,
  META_ISP_ACIMA_PCT,
  META_ISP_PCT,
  type IspItem,
} from "@/lib/metas";

function IspItemBlock({ item }: { item: IspItem }) {
  const abaixo = item.ispRefPct < META_ISP_PCT;
  const ispNota = item.ispAgregado
    ? `Coluna M da planilha usa o ISP agregado do isolado (${formatPct(
        ispMetas.totais.isolado.ispPct,
      )}); aqui usamos o ISP do item (fornecido ÷ contrato).`
    : "ISP do item = demanda fornecida ÷ demanda contratada × 100";

  return (
    <li
      className={[
        "rounded-xl border p-3",
        abaixo ? "border-rose-200 bg-rose-50/30" : "border-slate-200/80 bg-slate-50/50",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-snug text-petrol-900">{item.sistema}</p>
          {item.local && item.local !== item.sistema ? (
            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{item.local}</p>
          ) : null}
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            <span>#{item.item}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>{item.regional}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>{item.tipo === "INT" ? "Integrado" : "Isolado"}</span>
          </p>
        </div>
        <span
          title={ispNota}
          className={[
            "shrink-0 rounded-xl px-3 py-2 text-lg font-bold leading-none tabular-nums ring-1 ring-inset",
            abaixo
              ? "bg-rose-50 text-rose-700 ring-rose-600/20"
              : "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
          ].join(" ")}
        >
          {formatPct(item.ispRefPct)}
        </span>
      </div>

      <p className="mt-2.5 text-[11px] leading-snug text-slate-600">
        Contrato{" "}
        <strong className="font-semibold tabular-nums text-slate-800">
          {formatM3h(item.contratoH, 1)}
        </strong>{" "}
        · Fornecido{" "}
        <strong className="font-semibold tabular-nums text-slate-800">
          {formatM3h(item.fornecidoH, 1)}
        </strong>
      </p>
      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
        Leituras:{" "}
        <strong className="font-semibold tabular-nums text-slate-700">
          {formatInteiro(item.coberturaMeses)}/12
        </strong>{" "}
        meses
      </p>

      {abaixo ? (
        <MetaAlert
          tone="danger"
          size="compact"
          className="mt-2.5"
          title={`Fora da meta: ISP ${formatPct(item.ispRefPct)} < ${formatInteiro(META_ISP_PCT)}% (meta)`}
        >
          {formatDecimal(META_ISP_PCT - item.ispRefPct, 2)} p.p. abaixo da meta de{" "}
          {formatInteiro(META_ISP_PCT)}% — o fornecimento cobre {formatPct(item.ispRefPct)} da
          demanda contratada.
        </MetaAlert>
      ) : (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <MetaStatusPill status="ok">
            {item.ispRefPct >= META_ISP_ACIMA_PCT
              ? `Acima de ${formatInteiro(META_ISP_ACIMA_PCT)}%`
              : "Dentro da meta"}
          </MetaStatusPill>
          <span className="text-[11px] text-slate-500">
            ISP {formatPct(item.ispRefPct)} ≥ {formatInteiro(META_ISP_PCT)}% (meta)
          </span>
        </div>
      )}
    </li>
  );
}

export interface IspMetaCardProps {
  /** Textos de referência do medidor (ex.: [device.ref, device.ref2]); IDs são extraídos com extractMeterIds. */
  refs: Array<string | null | undefined>;
}

/**
 * Card "Metas ISP" exibido na página do medidor: cruza os IDs presentes nas
 * referências do aparelho com os itens da planilha ISP e mostra o ISP do item
 * contra a meta de 98%, com aviso visual quando está fora da meta.
 * Não renderiza nada quando o medidor não está vinculado a nenhum item ISP.
 */
export function IspMetaCard({ refs }: IspMetaCardProps) {
  const ids = extractMeterIds(...refs);
  const itens = findIspItemsByMeterIds(ids);
  if (itens.length === 0) return null;

  return (
    <section
      aria-labelledby="isp-meta-title"
      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)] sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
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
            <h2 id="isp-meta-title" className="text-sm font-bold tracking-tight text-petrol-900">
              Metas ISP
            </h2>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
              Índice de Satisfação do item vinculado a este medidor (demanda fornecida ÷ contratada).
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/25">
          Meta {formatInteiro(META_ISP_PCT)}%
        </span>
      </div>

      <ul className="mt-3 space-y-3">
        {itens.map((item) => (
          <IspItemBlock key={item.item} item={item} />
        ))}
      </ul>

      <div className="mt-3 border-t border-slate-100 pt-3">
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
    </section>
  );
}
