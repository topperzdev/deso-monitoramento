"use client";

import { useMemo, useState, type ReactNode } from "react";

import { AlertTriangleIcon, MetaAlert, MetaStatusPill } from "@/components/MetaAlert";
import {
  CicloAnteriorChart,
  CoberturaMensalChart,
  FarolItensCard,
  GaugesIspCard,
  HeatmapMensalCard,
  HistogramaIspCard,
  IntegradoIsoladoChart,
  IspRegionalChart,
  MensalEvolucaoChart,
  RankingDesviosCard,
  RegionalVolumeChart,
  ScatterDispersaoCard,
} from "@/components/MetasCharts";
import {
  formatDecimal,
  formatInteiro,
  formatPct,
  formatVolumeAno,
  formatVolumeCompacto,
  ispFaixa,
  ispFaixaCounts,
  ispHeatmap,
  ispHistograma,
  ispMetas,
  ispTopDeficits,
  ispTopSuperavits,
  ISP_FAIXA_LABEL,
  META_ISP_PCT,
  type IspFaixa,
  type IspItem,
  type IspRegional,
  type IspTipo,
} from "@/lib/metas";

// ---------------------------------------------------------------------------
// Dados derivados (estáticos — calculados uma vez a partir do JSON local)
// ---------------------------------------------------------------------------

const TOTAIS = ispMetas.totais;
const ITENS = ispMetas.itens;
const REGIONAIS = ispMetas.regionais;
const REGIONAIS_ABAIXO = REGIONAIS.filter((row) => row.ispPct < META_ISP_PCT);
const REGIONAIS_OK = REGIONAIS.filter((row) => row.ispPct >= META_ISP_PCT);
const FAIXA_COUNTS = ispFaixaCounts(ITENS);
const HISTOGRAMA = ispHistograma(ITENS);
const TOP_DEFICITS = ispTopDeficits(ITENS, 10);
const TOP_SUPERAVITS = ispTopSuperavits(ITENS, 10);
const HEATMAP = ispHeatmap(ITENS, 40);
const ALERTA_DEFICITS = TOP_DEFICITS.slice(0, 5);
const ALERTA_MENORES_ISPS = [...ITENS]
  .filter((item) => item.coberturaMeses > 0)
  .sort((a, b) => a.ispRefPct - b.ispRefPct || a.item - b.item)
  .slice(0, 5);
const REGIONAIS_NOMES = REGIONAIS.map((row) => row.regional);
const PERCENTUAL_ABAIXO = TOTAIS.itens > 0 ? (TOTAIS.abaixoMeta / TOTAIS.itens) * 100 : 0;
const ISP_GLOBAL_OK = TOTAIS.ispPct >= META_ISP_PCT;
const INTEGRADO_OK = TOTAIS.integrado.ispPct >= META_ISP_PCT;
const ISOLADO_OK = TOTAIS.isolado.ispPct >= META_ISP_PCT;

const DATA_ATUALIZACAO = (() => {
  const partes = ispMetas.atualizadoEm.split("-");
  return partes.length === 3 ? partes.reverse().join("/") : ispMetas.atualizadoEm;
})();

// ---------------------------------------------------------------------------
// Constantes de UI
// ---------------------------------------------------------------------------

const CARD_SHADOW =
  "shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]";

const FAIXA_BADGE: Record<IspFaixa, string> = {
  abaixo: "bg-rose-50 text-rose-700 ring-rose-600/20",
  dentro: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  acima: "bg-amber-50 text-amber-800 ring-amber-600/25",
};

const SELECT_CLASS =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-800 focus:border-petrol-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-petrol-200";

const NAV_ITEMS: Array<{ href: string; label: string }> = [
  { href: "#metas-resumo", label: "Resumo & alertas" },
  { href: "#metas-regionais", label: "Visão regional" },
  { href: "#metas-evolucao", label: "Evolução mensal" },
  { href: "#metas-distribuicao", label: "Distribuição & desempenho" },
  { href: "#metas-ranking", label: "Ranking de desvios" },
  { href: "#metas-heatmap-secao", label: "Heatmap mensal" },
  { href: "#metas-itens", label: `Itens (${formatInteiro(TOTAIS.itens)})` },
];

type OrdemKey = "isp-asc" | "isp-desc" | "contrato-desc" | "nome-asc";
type StatusKey = "todos" | IspFaixa;
type TipoKey = "todos" | IspTipo;

const ORDEM_OPCOES: Array<{ value: OrdemKey; label: string }> = [
  { value: "isp-asc", label: "ISP ↑ (menor primeiro)" },
  { value: "isp-desc", label: "ISP ↓ (maior primeiro)" },
  { value: "contrato-desc", label: "Contrato ↓ (maior primeiro)" },
  { value: "nome-asc", label: "Nome A–Z" },
];

const STATUS_OPCOES: Array<{ value: StatusKey; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "abaixo", label: ISP_FAIXA_LABEL.abaixo },
  { value: "dentro", label: ISP_FAIXA_LABEL.dentro },
  { value: "acima", label: ISP_FAIXA_LABEL.acima },
];

// ---------------------------------------------------------------------------
// Helpers locais
// ---------------------------------------------------------------------------

function normalizar(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function itemIdsLabel(item: IspItem): string {
  if (item.ids.length > 0) return `IDs ${item.ids.join(" · ")}`;
  if (item.idsTexto.length > 0) return item.idsTexto.join(" · ");
  return "sem ID vinculado";
}

// ---------------------------------------------------------------------------
// Blocos visuais
// ---------------------------------------------------------------------------

function SectionHeader({
  id,
  title,
  description,
}: {
  id: string;
  title: string;
  description: string;
}) {
  return (
    <div className="max-w-3xl">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">Dashboards</p>
      <h2 id={id} className="mt-1 text-xl font-bold tracking-tight text-petrol-900 sm:text-2xl">
        {title}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>
    </div>
  );
}

function KpiLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
      {children}
    </p>
  );
}

function RegionalStatusCard({ row }: { row: IspRegional }) {
  const abaixo = row.ispPct < META_ISP_PCT;
  const diferenca = Math.abs(row.ispPct - META_ISP_PCT);
  return (
    <article
      className={[
        "rounded-2xl border p-4",
        CARD_SHADOW,
        abaixo ? "border-rose-300 bg-rose-50/60" : "border-slate-200/80 bg-white",
      ].join(" ")}
      aria-label={`Regional ${row.regional}: ISP ${formatPct(row.ispPct)}${
        abaixo ? " — abaixo da meta" : " — acima da meta"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold tracking-tight text-petrol-900">
            {row.regional}
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {formatInteiro(row.itens)} itens · {formatInteiro(row.abaixoMeta)} abaixo da meta
          </p>
        </div>
        <MetaStatusPill status={abaixo ? "abaixo" : "ok"}>
          {abaixo ? "Abaixo da meta" : "Acima da meta"}
        </MetaStatusPill>
      </div>
      <p
        className={`mt-3 text-2xl font-bold leading-none tabular-nums ${
          abaixo ? "text-rose-700" : "text-emerald-700"
        }`}
      >
        {formatPct(row.ispPct)}
      </p>
      <p
        className={`mt-1.5 text-xs font-semibold ${
          abaixo ? "text-rose-800" : "text-emerald-800"
        }`}
      >
        {abaixo
          ? `${formatDecimal(diferenca, 2)} p.p. abaixo da meta ${formatInteiro(META_ISP_PCT)}%`
          : `+${formatDecimal(diferenca, 2)} p.p. acima da meta ${formatInteiro(META_ISP_PCT)}%`}
      </p>
      <p className="mt-2 text-[11px] leading-snug text-slate-500">
        Contrato {formatVolumeAno(row.contratoAno)} · Fornecido {formatVolumeAno(row.fornecidoAno)}
      </p>
    </article>
  );
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="text-[10px] font-semibold uppercase tracking-[0.14em] text-petrol-700"
      >
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={SELECT_CLASS}
      >
        {children}
      </select>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export function MetasDashboard() {
  const [busca, setBusca] = useState("");
  const [regionalFiltro, setRegionalFiltro] = useState("todas");
  const [tipoFiltro, setTipoFiltro] = useState<TipoKey>("todos");
  const [statusFiltro, setStatusFiltro] = useState<StatusKey>("todos");
  const [ordem, setOrdem] = useState<OrdemKey>("isp-asc");

  const filtrados = useMemo(() => {
    const termo = normalizar(busca);
    const rows = ITENS.filter((item) => {
      if (regionalFiltro !== "todas" && item.regional !== regionalFiltro) return false;
      if (tipoFiltro !== "todos" && item.tipo !== tipoFiltro) return false;
      if (statusFiltro !== "todos" && ispFaixa(item.ispRefPct) !== statusFiltro) return false;
      if (termo) {
        const alvo = normalizar(`${item.sistema} ${item.local}`);
        if (!alvo.includes(termo)) return false;
      }
      return true;
    });
    const sorted = [...rows];
    switch (ordem) {
      case "isp-asc":
        sorted.sort((a, b) => a.ispRefPct - b.ispRefPct || a.item - b.item);
        break;
      case "isp-desc":
        sorted.sort((a, b) => b.ispRefPct - a.ispRefPct || a.item - b.item);
        break;
      case "contrato-desc":
        sorted.sort((a, b) => b.contratoAno - a.contratoAno || a.item - b.item);
        break;
      case "nome-asc":
        sorted.sort(
          (a, b) => a.sistema.localeCompare(b.sistema, "pt-BR") || a.item - b.item,
        );
        break;
    }
    return sorted;
  }, [busca, regionalFiltro, tipoFiltro, statusFiltro, ordem]);

  const totaisFiltrados = useMemo(() => {
    let contrato = 0;
    let fornecido = 0;
    for (const item of filtrados) {
      contrato += item.contratoAno;
      fornecido += item.fornecidoAno;
    }
    return {
      contrato,
      fornecido,
      isp: contrato > 0 ? (fornecido / contrato) * 100 : null,
    };
  }, [filtrados]);

  const temFiltro =
    busca.trim() !== "" ||
    regionalFiltro !== "todas" ||
    tipoFiltro !== "todos" ||
    statusFiltro !== "todos";

  function limparFiltros() {
    setBusca("");
    setRegionalFiltro("todas");
    setTipoFiltro("todos");
    setStatusFiltro("todos");
  }

  function verItensAbaixoDaMeta() {
    setBusca("");
    setRegionalFiltro("todas");
    setTipoFiltro("todos");
    setStatusFiltro("abaixo");
    window.requestAnimationFrame(() => {
      document.getElementById("metas-itens")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  const regioesAbaixoTexto =
    REGIONAIS_ABAIXO.length > 0
      ? ` ${REGIONAIS_ABAIXO.map(
          (row) =>
            `${row.regional} (${formatPct(row.ispPct)} · ${formatDecimal(
              META_ISP_PCT - row.ispPct,
              2,
            )} p.p. abaixo)`,
        ).join(", ")}.`
      : " Nenhuma regional está abaixo da meta.";

  const isoAgregadoPct = ispMetas.totais.isolado.ispPct;

  return (
    <div>
      {/* ------------------------------------------------------------------ */}
      {/* Cabeçalho                                                           */}
      {/* ------------------------------------------------------------------ */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">Painel</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 sm:text-3xl">
            Metas ISP — Índice de Satisfação
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Meta {formatInteiro(META_ISP_PCT)}% · ano {ispMetas.ano} · ISP = demanda fornecida ÷ demanda
            contratada
          </p>
          <ul
            className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold"
            aria-label="Legenda das faixas de ISP"
          >
            <li className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-rose-700 ring-1 ring-inset ring-rose-600/20">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-rose-500" />
              Abaixo da meta (&lt;{formatInteiro(META_ISP_PCT)}%)
            </li>
            <li className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-500" />
              Na meta ({formatInteiro(META_ISP_PCT)}–150%)
            </li>
            <li className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-amber-800 ring-1 ring-inset ring-amber-600/25">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-500" />
              Acima (≥150%)
            </li>
          </ul>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-600 shadow-sm">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-petrol-800" />
            <strong className="font-semibold tabular-nums text-petrol-900">
              {formatInteiro(TOTAIS.itens)}
            </strong>{" "}
            itens · {formatInteiro(REGIONAIS.length)} regionais
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-600 shadow-sm">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-cyan-600" />
            Atualizado em <strong className="font-semibold text-petrol-900">{DATA_ATUALIZACAO}</strong>
          </span>
        </div>
      </header>

      {/* ------------------------------------------------------------------ */}
      {/* Banner principal de meta                                            */}
      {/* ------------------------------------------------------------------ */}
      <div className="mt-5">
        {ISP_GLOBAL_OK ? (
          <MetaAlert
            tone="success"
            title={`Meta de ${formatInteiro(META_ISP_PCT)}% atingida — ISP geral ${formatPct(TOTAIS.ispPct)} (+${formatDecimal(
              TOTAIS.ispPct - META_ISP_PCT,
              2,
            )} p.p.)`}
          >
            A média geral ({formatPct(TOTAIS.ispPct)}) supera a meta de {formatInteiro(META_ISP_PCT)}%,
            mas {formatInteiro(TOTAIS.abaixoMeta)} de {formatInteiro(TOTAIS.itens)} itens (
            {formatPct(PERCENTUAL_ABAIXO, 1)}) continuam abaixo dela.{regioesAbaixoTexto} Veja os
            alertas e os dashboards abaixo.
          </MetaAlert>
        ) : (
          <MetaAlert
            tone="danger"
            title={`Meta não atingida: ISP geral ${formatPct(TOTAIS.ispPct)} está ${formatDecimal(
              META_ISP_PCT - TOTAIS.ispPct,
              2,
            )} p.p. abaixo da meta de ${formatInteiro(META_ISP_PCT)}%`}
          >
            {formatInteiro(TOTAIS.abaixoMeta)} de {formatInteiro(TOTAIS.itens)} itens (
            {formatPct(PERCENTUAL_ABAIXO, 1)}) estão abaixo da meta de{" "}
            {formatInteiro(META_ISP_PCT)}%.{regioesAbaixoTexto}
          </MetaAlert>
        )}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Navegação interna                                                   */}
      {/* ------------------------------------------------------------------ */}
      <nav
        aria-label="Seções da página de metas"
        className="mt-4 flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        {NAV_ITEMS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-petrol-50 hover:text-petrol-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* ------------------------------------------------------------------ */}
      {/* 1) Resumo & alertas                                                 */}
      {/* ------------------------------------------------------------------ */}
      <section id="metas-resumo" aria-labelledby="metas-resumo-title" className="mt-10 scroll-mt-24">
        <SectionHeader
          id="metas-resumo-title"
          title="Resumo & alertas"
          description={`Conformidade da média contra a meta de ${formatInteiro(
            META_ISP_PCT,
          )}%, indicadores-chave e os desvios que mais pesam no resultado de ${ispMetas.ano}.`}
        />

        {/* KPIs */}
        <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {/* ISP Global */}
          <div
            className={[
              "rounded-2xl border bg-white p-4",
              CARD_SHADOW,
              ISP_GLOBAL_OK ? "border-emerald-200/80" : "border-rose-300",
            ].join(" ")}
          >
            <KpiLabel>ISP Global · {ispMetas.ano}</KpiLabel>
            <p
              className={`mt-1.5 text-2xl font-bold leading-none tracking-tight tabular-nums ${
                ISP_GLOBAL_OK ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {formatPct(TOTAIS.ispPct)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <MetaStatusPill status={ISP_GLOBAL_OK ? "ok" : "abaixo"}>
                {ISP_GLOBAL_OK ? "Acima da meta 98%" : "Abaixo da meta 98%"}
              </MetaStatusPill>
              <span className="text-[11px] font-medium text-slate-500">
                {ISP_GLOBAL_OK ? "+" : "−"}
                {formatDecimal(Math.abs(TOTAIS.ispPct - META_ISP_PCT), 2)} p.p. vs meta{" "}
                {formatInteiro(META_ISP_PCT)}%
              </span>
            </div>
          </div>

          {/* Demanda contratada */}
          <div className={`rounded-2xl border border-slate-200/80 bg-white p-4 ${CARD_SHADOW}`}>
            <KpiLabel>Demanda contratada</KpiLabel>
            <p className="mt-1.5 text-2xl font-bold leading-none tracking-tight tabular-nums text-petrol-900">
              {formatVolumeAno(TOTAIS.contratoAno)}
            </p>
            <p className="mt-2 text-[11px] font-medium leading-snug text-slate-600">
              {formatInteiro(Math.round(TOTAIS.contratoH))} m³/h em média ·{" "}
              {formatInteiro(TOTAIS.itens)} itens
            </p>
            <p className="mt-1 text-[11px] leading-snug text-slate-400">
              Volume anual e vazão média horária contratados
            </p>
          </div>

          {/* Demanda fornecida */}
          <div className={`rounded-2xl border border-slate-200/80 bg-white p-4 ${CARD_SHADOW}`}>
            <KpiLabel>Demanda fornecida</KpiLabel>
            <p className="mt-1.5 text-2xl font-bold leading-none tracking-tight tabular-nums text-petrol-900">
              {formatVolumeAno(TOTAIS.fornecidoAno)}
            </p>
            <p className="mt-2 text-[11px] font-medium leading-snug text-slate-600">
              {formatInteiro(Math.round(TOTAIS.fornecidoH))} m³/h em média ·{" "}
              {TOTAIS.fornecidoAno >= TOTAIS.contratoAno ? "+" : "−"}
              {formatVolumeCompacto(Math.abs(TOTAIS.fornecidoAno - TOTAIS.contratoAno))} vs contrato
            </p>
            <p className="mt-1 text-[11px] leading-snug text-slate-400">
              {ISP_GLOBAL_OK
                ? `Cobre ${formatPct(TOTAIS.ispPct)} da demanda contratada`
                : `Cobre ${formatPct(TOTAIS.ispPct)} da demanda contratada — abaixo da meta`}
            </p>
          </div>

          {/* Itens abaixo da meta */}
          <div
            className={[
              "rounded-2xl border p-4",
              CARD_SHADOW,
              TOTAIS.abaixoMeta > 0 ? "border-rose-300 bg-rose-50/60" : "border-emerald-200 bg-emerald-50/50",
            ].join(" ")}
          >
            <KpiLabel>Itens abaixo da meta</KpiLabel>
            <p
              className={`mt-1.5 flex items-baseline gap-1 text-2xl font-bold leading-none tracking-tight tabular-nums ${
                TOTAIS.abaixoMeta > 0 ? "text-rose-700" : "text-emerald-700"
              }`}
            >
              {formatInteiro(TOTAIS.abaixoMeta)}
              <span className="text-sm font-semibold text-slate-500">
                de {formatInteiro(TOTAIS.itens)}
              </span>
            </p>
            <p
              className={`mt-2 text-[11px] font-medium leading-snug ${
                TOTAIS.abaixoMeta > 0 ? "text-rose-900/85" : "text-emerald-900/85"
              }`}
            >
              {formatPct(PERCENTUAL_ABAIXO, 1)} dos itens ·{" "}
              {formatInteiro(TOTAIS.abaixoMetaIntegrado)} integrado ·{" "}
              {formatInteiro(TOTAIS.abaixoMetaIsolado)} isolado
            </p>
            <button
              type="button"
              onClick={verItensAbaixoDaMeta}
              className="mt-2 inline-flex items-center gap-1 rounded-md text-[11px] font-semibold text-rose-800 underline decoration-rose-300 underline-offset-2 transition-colors hover:text-rose-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
            >
              Ver itens abaixo da meta ({formatInteiro(TOTAIS.abaixoMeta)})
            </button>
          </div>

          {/* Integrado × Isolado */}
          <div className={`rounded-2xl border border-slate-200/80 bg-white p-4 ${CARD_SHADOW}`}>
            <KpiLabel>Integrado × Isolado</KpiLabel>
            <dl className="mt-1.5 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-xs font-semibold text-slate-600">Integrado</dt>
                <dd
                  className={`text-xl font-bold leading-none tabular-nums ${
                    INTEGRADO_OK ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {formatPct(TOTAIS.integrado.ispPct)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-xs font-semibold text-slate-600">Isolado</dt>
                <dd
                  className={`text-xl font-bold leading-none tabular-nums ${
                    ISOLADO_OK ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {formatPct(TOTAIS.isolado.ispPct)}
                </dd>
              </div>
            </dl>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {ISOLADO_OK ? (
                <MetaStatusPill status="ok">Isolado acima da meta</MetaStatusPill>
              ) : (
                <MetaStatusPill status="abaixo">
                  Isolado {formatDecimal(META_ISP_PCT - TOTAIS.isolado.ispPct, 2)} p.p. abaixo
                </MetaStatusPill>
              )}
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
              {INTEGRADO_OK ? "Integrado acima da meta" : "Integrado abaixo da meta"} · {formatInteiro(TOTAIS.integrado.itens)}{" "}
              INT / {formatInteiro(TOTAIS.isolado.itens)} ISO itens
            </p>
          </div>
        </div>

        {/* Alertas */}
        <section
          aria-labelledby="metas-alertas-title"
          className={`mt-4 rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 ${CARD_SHADOW}`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h3
                id="metas-alertas-title"
                className="flex items-center gap-2 text-base font-bold tracking-tight text-petrol-900"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700 ring-1 ring-rose-200">
                  <AlertTriangleIcon width={14} height={14} />
                </span>
                Alertas
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">
                {REGIONAIS_ABAIXO.length > 0
                  ? `${formatInteiro(REGIONAIS_ABAIXO.length)} de ${formatInteiro(
                      REGIONAIS.length,
                    )} regionais e ${formatInteiro(TOTAIS.abaixoMeta)} de ${formatInteiro(
                      TOTAIS.itens,
                    )} itens estão abaixo da meta de ${formatInteiro(META_ISP_PCT)}%.`
                  : `Todas as ${formatInteiro(
                      REGIONAIS.length,
                    )} regionais estão acima da meta, mas ${formatInteiro(
                      TOTAIS.abaixoMeta,
                    )} de ${formatInteiro(TOTAIS.itens)} itens continuam abaixo de ${formatInteiro(
                      META_ISP_PCT,
                    )}%.`}
              </p>
            </div>
            <button
              type="button"
              onClick={verItensAbaixoDaMeta}
              className="inline-flex w-fit items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:border-rose-400 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
            >
              <AlertTriangleIcon width={13} height={13} />
              Ver itens abaixo da meta ({formatInteiro(TOTAIS.abaixoMeta)})
            </button>
          </div>

          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            {/* Regionais abaixo da meta */}
            <div
              className={`rounded-xl border p-3.5 ${
                REGIONAIS_ABAIXO.length > 0
                  ? "border-rose-200 bg-rose-50/60"
                  : "border-emerald-200 bg-emerald-50/60"
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Regionais abaixo da meta
              </p>
              {REGIONAIS_ABAIXO.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {REGIONAIS_ABAIXO.map((row) => (
                    <li
                      key={row.regional}
                      className="rounded-lg border border-rose-200 bg-white/85 px-2.5 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-rose-900">{row.regional}</span>
                        <MetaStatusPill status="abaixo">Abaixo da meta</MetaStatusPill>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-rose-900/85">
                        <strong className="font-semibold">{formatPct(row.ispPct)}</strong> ·{" "}
                        {formatDecimal(META_ISP_PCT - row.ispPct, 2)} p.p. abaixo da meta{" "}
                        {formatInteiro(META_ISP_PCT)}% · {formatInteiro(row.abaixoMeta)} de{" "}
                        {formatInteiro(row.itens)} itens abaixo
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-emerald-900">
                  Todas as regionais estão acima de {formatInteiro(META_ISP_PCT)}%.
                </p>
              )}
              <p className="mt-2 text-[11px] leading-snug text-slate-600">
                <span className="font-semibold text-slate-700">Acima da meta:</span>{" "}
                {REGIONAIS_OK.length > 0
                  ? REGIONAIS_OK.map((row) => `${row.regional} ${formatPct(row.ispPct)}`).join(" · ")
                  : "—"}
              </p>
            </div>

            {/* Maiores déficits */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                5 maiores déficits anuais
              </p>
              <ol className="mt-2 space-y-2">
                {ALERTA_DEFICITS.map(({ item, valor }, index) => (
                  <li
                    key={item.item}
                    className="flex items-start justify-between gap-2 text-[11px]"
                    title={`#${item.item} · ${item.sistema} · ${item.local} · ${item.regional}`}
                  >
                    <span className="min-w-0">
                      <span className="font-semibold text-slate-700">
                        {index + 1}. #{item.item} {item.sistema}
                      </span>
                      <span className="block text-slate-500">
                        {item.regional} · ISP {formatPct(item.ispRefPct)}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-rose-700">
                      −{formatVolumeCompacto(valor, 2)}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-[10px] leading-snug text-slate-400">
                Déficit = contratoAno − fornecidoAno (m³/ano) dos itens abaixo da meta.
              </p>
            </div>

            {/* Menores ISPs */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                5 menores ISPs (com leitura)
              </p>
              <ol className="mt-2 space-y-2">
                {ALERTA_MENORES_ISPS.map((item, index) => (
                  <li
                    key={item.item}
                    className="flex items-start justify-between gap-2 text-[11px]"
                    title={`#${item.item} · ${item.sistema} · ${item.local} · ${item.regional}`}
                  >
                    <span className="min-w-0">
                      <span className="font-semibold text-slate-700">
                        {index + 1}. #{item.item} {item.sistema}
                      </span>
                      <span className="block text-slate-500">
                        {item.regional} · contrato {formatVolumeAno(item.contratoAno)}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-rose-700">
                      {formatPct(item.ispRefPct)}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-[10px] leading-snug text-slate-400">
                Considera apenas itens com ao menos 1 mês de leitura (JAN–NOV).
              </p>
            </div>
          </div>
        </section>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 2) Visão regional                                                   */}
      {/* ------------------------------------------------------------------ */}
      <section
        id="metas-regionais"
        aria-labelledby="metas-regionais-title"
        className="mt-10 scroll-mt-24"
      >
        <SectionHeader
          id="metas-regionais-title"
          title="Visão regional"
          description={`Farol de cada regional contra a meta de ${formatInteiro(
            META_ISP_PCT,
          )}%, ISP médio e demanda contratada × fornecida no ano.`}
        />

        <div className="mt-4 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {REGIONAIS.map((row) => (
            <RegionalStatusCard key={row.regional} row={row} />
          ))}
        </div>

        <div className="mt-4 grid gap-5 xl:grid-cols-2">
          <IspRegionalChart regionais={REGIONAIS} />
          <RegionalVolumeChart regionais={REGIONAIS} />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 3) Evolução mensal                                                  */}
      {/* ------------------------------------------------------------------ */}
      <section
        id="metas-evolucao"
        aria-labelledby="metas-evolucao-title"
        className="mt-10 scroll-mt-24"
      >
        <SectionHeader
          id="metas-evolucao-title"
          title="Evolução mensal"
          description={`Série mês a mês de ${ispMetas.ano} (JAN–NOV): vazão medida, ISP, cobertura de leituras e o ciclo anterior completo.`}
        />

        <div className="mt-4 grid gap-5 xl:grid-cols-2">
          <MensalEvolucaoChart mensal={ispMetas.mensal} />
          <CoberturaMensalChart mensal={ispMetas.mensal} />
        </div>

        <div className="mt-5">
          <CicloAnteriorChart ciclo={ispMetas.cicloResumo} />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 4) Distribuição & desempenho                                        */}
      {/* ------------------------------------------------------------------ */}
      <section
        id="metas-distribuicao"
        aria-labelledby="metas-distribuicao-title"
        className="mt-10 scroll-mt-24"
      >
        <SectionHeader
          id="metas-distribuicao-title"
          title="Distribuição & desempenho"
          description="Gauges de ISP, comparativo Integrado × Isolado, farol de faixas, histograma da distribuição e dispersão contrato × fornecido por item."
        />

        <div className="mt-4 grid gap-5 xl:grid-cols-2">
          <GaugesIspCard totais={TOTAIS} />
          <IntegradoIsoladoChart totais={TOTAIS} />
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <FarolItensCard counts={FAIXA_COUNTS} total={ITENS.length} />
          <HistogramaIspCard bins={HISTOGRAMA} total={ITENS.length} />
        </div>

        <div className="mt-5">
          <ScatterDispersaoCard itens={ITENS} />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 5) Ranking de desvios                                               */}
      {/* ------------------------------------------------------------------ */}
      <section id="metas-ranking" aria-labelledby="metas-ranking-title" className="mt-10 scroll-mt-24">
        <SectionHeader
          id="metas-ranking-title"
          title="Ranking de desvios"
          description="Itens abaixo da meta com maior déficit anual (contrato − fornecido) e os maiores superávits (fornecido − contrato)."
        />

        <div className="mt-4 grid gap-5 xl:grid-cols-2">
          <RankingDesviosCard tipo="deficit" entries={TOP_DEFICITS} />
          <RankingDesviosCard tipo="superavit" entries={TOP_SUPERAVITS} />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 6) Heatmap mensal                                                   */}
      {/* ------------------------------------------------------------------ */}
      <section
        id="metas-heatmap-secao"
        aria-labelledby="metas-heatmap-secao-title"
        className="mt-10 scroll-mt-24"
      >
        <SectionHeader
          id="metas-heatmap-secao-title"
          title="Heatmap mensal"
          description="ISP mensal item a item (JAN–NOV) para identificar quem puxa a média para baixo e em quais meses."
        />

        <div className="mt-4">
          <HeatmapMensalCard heatmap={HEATMAP} />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* 7) Detalhe por item (tabela)                                        */}
      {/* ------------------------------------------------------------------ */}
      <section id="metas-itens" aria-labelledby="metas-itens-title" className="mt-10 scroll-mt-24">
        <SectionHeader
          id="metas-itens-title"
          title="Detalhe por item"
          description={`Tabela completa dos ${formatInteiro(
            TOTAIS.itens,
          )} itens com busca, filtros por regional, tipo e status, ordenação e totais.`}
        />

        <div className={`mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-white ${CARD_SHADOW}`}>
          {/* Filtros */}
          <div className="border-b border-slate-100 px-4 py-4 sm:px-6">
            <div className="grid gap-3 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-4">
                <label
                  htmlFor="metas-busca"
                  className="text-[10px] font-semibold uppercase tracking-[0.14em] text-petrol-700"
                >
                  Buscar sistema ou local
                </label>
                <div className="relative mt-1.5">
                  <svg
                    aria-hidden="true"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.2-3.2" />
                  </svg>
                  <input
                    id="metas-busca"
                    type="search"
                    value={busca}
                    onChange={(event) => setBusca(event.target.value)}
                    placeholder="Ex.: ETA Poxim, Lagarto, UD Ibura…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-petrol-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-petrol-200"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:col-span-8 lg:grid-cols-4">
                <FilterSelect
                  id="metas-filtro-regional"
                  label="Regional"
                  value={regionalFiltro}
                  onChange={setRegionalFiltro}
                >
                  <option value="todas">Todas</option>
                  {REGIONAIS_NOMES.map((nome) => (
                    <option key={nome} value={nome}>
                      {nome}
                    </option>
                  ))}
                </FilterSelect>

                <FilterSelect
                  id="metas-filtro-tipo"
                  label="Tipo"
                  value={tipoFiltro}
                  onChange={(value) => setTipoFiltro(value as TipoKey)}
                >
                  <option value="todos">Todos</option>
                  <option value="INT">INT — Integrado</option>
                  <option value="ISO">ISO — Isolado</option>
                </FilterSelect>

                <FilterSelect
                  id="metas-filtro-status"
                  label="Status"
                  value={statusFiltro}
                  onChange={(value) => setStatusFiltro(value as StatusKey)}
                >
                  {STATUS_OPCOES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </FilterSelect>

                <FilterSelect
                  id="metas-filtro-ordem"
                  label="Ordenar por"
                  value={ordem}
                  onChange={(value) => setOrdem(value as OrdemKey)}
                >
                  {ORDEM_OPCOES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </FilterSelect>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p role="status" aria-live="polite" className="text-xs text-slate-500">
                Exibindo{" "}
                <strong className="font-semibold tabular-nums text-petrol-900">
                  {formatInteiro(filtrados.length)}
                </strong>{" "}
                de {formatInteiro(TOTAIS.itens)} itens
                {temFiltro ? " · filtros ativos" : ""}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={statusFiltro === "abaixo"}
                  onClick={() =>
                    setStatusFiltro(statusFiltro === "abaixo" ? "todos" : "abaixo")
                  }
                  className={[
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600",
                    statusFiltro === "abaixo"
                      ? "border-rose-400 bg-rose-100 text-rose-900"
                      : "border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-800",
                  ].join(" ")}
                >
                  <AlertTriangleIcon width={12} height={12} />
                  Somente abaixo da meta ({formatInteiro(TOTAIS.abaixoMeta)})
                </button>
                {temFiltro ? (
                  <button
                    type="button"
                    onClick={limparFiltros}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-petrol-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
                  >
                    Limpar filtros
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {filtrados.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Nenhum item corresponde aos filtros
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Tente outro termo de busca ou limpe os filtros para ver os{" "}
                {formatInteiro(TOTAIS.itens)} itens.
              </p>
              <button
                type="button"
                onClick={limparFiltros}
                className="mt-3 inline-flex items-center rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-petrol-800 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <>
              <p className="px-4 pt-3 text-[11px] text-slate-400 sm:hidden">
                Deslize horizontalmente para ver todas as colunas →
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] border-collapse text-left text-xs sm:text-sm">
                  <caption className="sr-only">
                    Tabela dos {formatInteiro(TOTAIS.itens)} itens do ISP ({ispMetas.ano}): código do
                    item, sistema e local, regional, tipo (INT ou ISO), demanda contratada anual,
                    demanda fornecida anual, ISP de referência e meses com dado. Itens com ISP abaixo
                    de {formatInteiro(META_ISP_PCT)}% aparecem com ícone de alerta e fundo rosado.
                  </caption>
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] uppercase tracking-wider text-slate-500">
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        #
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        Sistema · local · IDs
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        Regional
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">
                        Tipo
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                        Contrato (m³/ano)
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                        Fornecido (m³/ano)
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                        ISP %
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                        Meses com dado
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtrados.map((item) => {
                      const faixa = ispFaixa(item.ispRefPct);
                      const abaixo = faixa === "abaixo";
                      const isoNota = `A coluna M da planilha usa o ISP agregado do isolado (${formatPct(
                        isoAgregadoPct,
                      )}); o ISP exibido aqui é o do item (fornecido ÷ contrato).`;
                      return (
                        <tr
                          key={item.item}
                          className={abaixo ? "bg-rose-50/40" : "hover:bg-slate-50/60"}
                        >
                          <td className="px-3 py-2.5 align-top">
                            <span className="inline-flex items-center gap-1.5">
                              {abaixo ? (
                                <span
                                  role="img"
                                  aria-label={`Abaixo da meta ${formatInteiro(META_ISP_PCT)}%`}
                                  title={`Abaixo da meta ${formatInteiro(META_ISP_PCT)}%`}
                                  className="inline-flex text-rose-600"
                                >
                                  <AlertTriangleIcon width={13} height={13} />
                                </span>
                              ) : null}
                              <span className="font-semibold tabular-nums text-slate-600">
                                {item.item}
                              </span>
                            </span>
                          </td>
                          <td className="max-w-[320px] px-3 py-2.5 align-top">
                            <p className="font-semibold leading-snug text-petrol-900">
                              {item.sistema}
                            </p>
                            {item.local && item.local !== item.sistema ? (
                              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                                {item.local}
                              </p>
                            ) : null}
                            <p className="mt-0.5 font-mono text-[10px] leading-snug text-slate-400">
                              {itemIdsLabel(item)}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 align-top text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            {item.regional}
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <span
                              title={item.tipo === "ISO" && item.ispAgregado ? isoNota : undefined}
                              className={[
                                "inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset",
                                item.tipo === "INT"
                                  ? "bg-cyan-50 text-petrol-700 ring-cyan-600/20"
                                  : "bg-violet-50 text-violet-700 ring-violet-600/20",
                                item.tipo === "ISO" && item.ispAgregado ? "cursor-help" : "",
                              ].join(" ")}
                            >
                              {item.tipo}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right align-top tabular-nums text-slate-700">
                            {formatInteiro(item.contratoAno)}
                          </td>
                          <td className="px-3 py-2.5 text-right align-top tabular-nums text-slate-700">
                            {formatInteiro(item.fornecidoAno)}
                          </td>
                          <td className="px-3 py-2.5 text-right align-top">
                            <span
                              title={`${ISP_FAIXA_LABEL[faixa]} · ISP do item = fornecido ÷ contrato`}
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ring-1 ring-inset ${FAIXA_BADGE[faixa]}`}
                            >
                              {formatPct(item.ispRefPct)}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <div className="flex items-center justify-end gap-2">
                              <span className="tabular-nums text-[11px] font-semibold text-slate-600">
                                {item.coberturaMeses}/12
                              </span>
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-100"
                              >
                                <span
                                  className={`block h-full rounded-full ${
                                    abaixo ? "bg-rose-400" : "bg-petrol-500"
                                  }`}
                                  style={{ width: `${(item.coberturaMeses / 12) * 100}%` }}
                                />
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50/90 font-semibold text-slate-700">
                      <td colSpan={4} className="px-3 py-3 text-xs">
                        Totais dos {formatInteiro(filtrados.length)} itens exibidos
                        <span className="block text-[10px] font-normal text-slate-400">
                          ISP ponderado = soma fornecida ÷ soma contratada
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right text-xs tabular-nums">
                        {formatInteiro(totaisFiltrados.contrato)}
                      </td>
                      <td className="px-3 py-3 text-right text-xs tabular-nums">
                        {formatInteiro(totaisFiltrados.fornecido)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {totaisFiltrados.isp === null ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : (
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ring-1 ring-inset ${
                              FAIXA_BADGE[ispFaixa(totaisFiltrados.isp)]
                            }`}
                          >
                            {formatPct(totaisFiltrados.isp)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right text-[11px] font-normal text-slate-400">
                        —
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className="border-t border-slate-100 px-4 py-3 text-[11px] leading-relaxed text-slate-400 sm:px-6">
                Itens com <span className="text-rose-600">⚠</span> e fundo rosado estão abaixo da meta
                de {formatInteiro(META_ISP_PCT)}%. A coluna ISP usa o ISP de referência do item
                (fornecido ÷ contrato); nas linhas ISO ({formatInteiro(TOTAIS.isolado.itens)} itens) a
                coluna M da planilha repete o ISP agregado do isolado ({formatPct(isoAgregadoPct)}) —
                passe o mouse sobre o selo ISO para ver a nota.
              </p>
            </>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Rodapé / fonte                                                      */}
      {/* ------------------------------------------------------------------ */}
      <footer
        className={`mt-6 rounded-2xl border border-slate-200/80 bg-white px-4 py-4 text-[11px] leading-relaxed text-slate-500 sm:px-5 ${CARD_SHADOW}`}
      >
        <p>
          <strong className="font-semibold text-slate-700">Fonte:</strong> {ispMetas.fonte} ·
          atualizado em {DATA_ATUALIZACAO} · {formatInteiro(TOTAIS.itens)} itens ·{" "}
          {formatInteiro(REGIONAIS.length)} regionais.
        </p>
        <p className="mt-1">
          <strong className="font-semibold text-slate-700">Definições:</strong> ISP = demanda
          fornecida ÷ demanda contratada × 100. Meta de {formatInteiro(META_ISP_PCT)}%; faixa
          &ldquo;na meta&rdquo; de {formatInteiro(META_ISP_PCT)}% a &lt;150%; &ldquo;acima&rdquo;
          a partir de 150%. O ISP por item usa o fornecimento anual de cada item
          (<code className="font-mono text-[0.95em]">ispRefPct</code>); para os itens ISO a coluna M
          da planilha usa o ISP agregado do isolado ({formatPct(isoAgregadoPct)}). O ISP mensal
          considera apenas os itens com leitura no mês (JAN–NOV); DEZ/{ispMetas.ano} é parcial e
          fica fora dos gráficos mensais.
        </p>
      </footer>
    </div>
  );
}
