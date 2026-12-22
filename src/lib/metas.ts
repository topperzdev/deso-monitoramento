/**
 * Metas ISP (Índice de Satisfação) da DESO — dados locais da planilha
 * "Planilha ISP por mês (RESUMO + ISP - 2026 + ANEXO VII)".
 *
 * Módulo server-safe (sem "use client"): pode ser importado por server
 * components e por client components.
 */
import raw from "@/data/isp-metas.json";

export type IspTipo = "INT" | "ISO";
export type IspMatchTipo = "exact" | "alias" | "none";
export type IspFaixa = "abaixo" | "dentro" | "acima";

/** Um mês de leitura de um item: q = vazão média medida (m³/h); varPct = % da célula original. */
export interface IspItemMes {
  q: number;
  varPct: number;
}

export interface IspItem {
  row: number;
  item: number;
  regional: string;
  local: string;
  sistema: string;
  tipo: IspTipo;
  /** IDs numéricos de medidores vinculados (pode ser vazio em itens sem medidor). */
  ids: number[];
  /** IDs em texto ainda sem medidor (ex.: ["ID NOVO - 11"]). */
  idsTexto: string[];
  contratoAno: number;
  contratoH: number;
  fornecidoAno: number;
  fornecidoH: number;
  ref: string;
  /** Coluna M da planilha (para itens ISO é o agregado 91,53% em todas as linhas ISO). */
  ispAnualPct: number;
  /** fornecidoAno ÷ contratoAno × 100 (sempre por item). */
  ispCalcPct: number;
  /** ISP de referência para comparar com a meta — use este nos gráficos/tabela. */
  ispRefPct: number;
  /** true para linhas ISO (ispAnualPct é o agregado do isolado). */
  ispAgregado: boolean;
  abaixoMeta: boolean;
  /** Quantos meses (0..12) têm leitura. */
  coberturaMeses: number;
  /** 12 posições (0 = JAN). */
  meses: Array<IspItemMes | null>;
  pontosMapa: string[];
  matchTipo: IspMatchTipo;
}

/** Totais de um grupo (global, regional, integrado ou isolado). */
export interface IspGrupo {
  itens: number;
  contratoAno: number;
  contratoH: number;
  fornecidoAno: number;
  fornecidoH: number;
  ispPct: number;
}

export interface IspTotais extends IspGrupo {
  abaixoMeta: number;
  acimaMeta150: number;
  integrado: IspGrupo;
  isolado: IspGrupo;
  abaixoMetaIntegrado: number;
  abaixoMetaIsolado: number;
}

export interface IspRegional extends IspGrupo {
  regional: string;
  abaixoMeta: number;
  acimaMeta150: number;
  integrado: IspGrupo;
  isolado: IspGrupo;
}

export interface IspMensal {
  mes: string;
  indice: number;
  qTotal: number;
  contratoHTotal: number;
  fornecidoHTotal: number;
  /** Soma da vazão medida (m³/h) dos itens com leitura ÷ soma da demanda contratada (m³/h) desses itens × 100. */
  ispMesPct: number;
  itensComDado: number;
  linhasComDado: number;
  coberturaPct: number;
}

export interface IspCicloResumo {
  rotulo: string;
  contratoAno: number;
  contratoH: number;
  fornecidoAno: number;
  fornecidoH: number;
  ispPct: number;
  /** 12 números em m³/mês (JAN..DEZ). */
  vol12: number[];
  itens: number;
  abaixoMeta: number;
}

export interface IspAnexoVII {
  ano1: number;
  ano2: number;
  ano3: number;
}

export interface IspMetasData {
  metaPct: number;
  ano: number;
  fonte: string;
  atualizadoEm: string;
  totais: IspTotais;
  regionais: IspRegional[];
  mensal: IspMensal[];
  cicloResumo: IspCicloResumo;
  anexoVII: IspAnexoVII;
  aliases: Record<string, string[]>;
  itens: IspItem[];
}

/** O JSON inferido pelo TS tem `string` onde usamos uniões; o cast preserva a tipagem forte. */
export const ispMetas = raw as unknown as IspMetasData;

export const META_ISP_PCT = 98;
export const META_ISP_ACIMA_PCT = 150;

/** Índice do último mês da série mensal (0 = JAN ... 11 = DEZ). */
export const ISP_MES_INDICE_DEZ = 11;

/** DEZ/2026 é parcial (1 item) e fica fora dos gráficos e do heatmap. */
export const ISP_MES_INDICE_PARCIAL = ISP_MES_INDICE_DEZ;

export const ISP_MESES = [
  "JAN",
  "FEV",
  "MAR",
  "ABR",
  "MAI",
  "JUN",
  "JUL",
  "AGO",
  "SET",
  "OUT",
  "NOV",
  "DEZ",
] as const;

export const ISP_FAIXA_LABEL: Record<IspFaixa, string> = {
  abaixo: `Abaixo da meta (<${META_ISP_PCT}%)`,
  dentro: `Na meta (${META_ISP_PCT}–${META_ISP_ACIMA_PCT}%)`,
  acima: `Acima de ${META_ISP_ACIMA_PCT}%`,
};

// ---------------------------------------------------------------------------
// Classificação e formatação
// ---------------------------------------------------------------------------

/** abaixo: < 98%; dentro: 98% a < 150%; acima: >= 150%. */
export function ispFaixa(pct: number): IspFaixa {
  if (!Number.isFinite(pct) || pct < META_ISP_PCT) return "abaixo";
  if (pct >= META_ISP_ACIMA_PCT) return "acima";
  return "dentro";
}

const numberFormats = new Map<number, Intl.NumberFormat>();

function decimalFormatter(digits: number): Intl.NumberFormat {
  let formatter = numberFormats.get(digits);
  if (!formatter) {
    formatter = new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    numberFormats.set(digits, formatter);
  }
  return formatter;
}

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Número no padrão pt-BR com quantidade fixa de casas; valor inválido vira "—". */
export function formatDecimal(value: number | null | undefined, casas = 2): string {
  if (!isFiniteNumber(value)) return "—";
  const safe = Object.is(value, -0) ? 0 : value;
  return decimalFormatter(casas).format(safe);
}

/** Percentual pt-BR: formatPct(113.44) -> "113,44%". */
export function formatPct(value: number | null | undefined, casas = 2): string {
  if (!isFiniteNumber(value)) return "—";
  return `${formatDecimal(value, casas)}%`;
}

/** Inteiro pt-BR com separador de milhar: formatInteiro(185528469) -> "185.528.469". */
export function formatInteiro(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return "—";
  return formatDecimal(value, 0);
}

/** Volume compacto em m³: "430.752 m³", "185,5 mi m³" (1 casa) ou "1,20 bi m³". */
export function formatVolumeCompacto(value: number | null | undefined, casas = 1): string {
  if (!isFiniteNumber(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${formatDecimal(value / 1e9, 2)} bi m³`;
  if (abs >= 1e6) return `${formatDecimal(value / 1e6, casas)} mi m³`;
  return `${formatInteiro(value)} m³`;
}

/** Volume anual compacto: "430.752 m³/ano" ou "185,5 mi m³/ano". */
export function formatVolumeAno(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return "—";
  return `${formatVolumeCompacto(value)}/ano`;
}

/** Vazão em m³/h: formatM3h(21179.05) -> "21.179 m³/h"; casas opcional (padrão 0). */
export function formatM3h(value: number | null | undefined, casas = 0): string {
  if (!isFiniteNumber(value)) return "—";
  return `${formatDecimal(value, casas)} m³/h`;
}

// ---------------------------------------------------------------------------
// Vínculo medidor (ID) -> item ISP
// ---------------------------------------------------------------------------

/**
 * Extrai IDs de medidor de textos livres de referência.
 *
 * Formatos reais: "ID 152 | ETA Arauá", "ID 12/184 ...", "ID 7 | Poxim...",
 * "ID130". Cada ocorrência rende 1–2 IDs ("ID 12/184" -> 12 e 184).
 * Textos como "ID NOVO - 11" não casam (não há número logo após "ID").
 */
export function extractMeterIds(...textos: Array<string | null | undefined>): number[] {
  const ids: number[] = [];
  const seen = new Set<number>();
  for (const texto of textos) {
    if (!texto) continue;
    const pattern = /\bID\s*(\d+)(?:\s*\/\s*(\d+))?/gi;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(texto)) !== null) {
      for (const rawId of [match[1], match[2]]) {
        if (!rawId) continue;
        const id = Number.parseInt(rawId, 10);
        if (!Number.isSafeInteger(id) || seen.has(id)) continue;
        seen.add(id);
        ids.push(id);
      }
    }
  }
  return ids;
}

const ISP_ITEMS_BY_METER_ID = (() => {
  const map = new Map<number, IspItem[]>();
  for (const item of ispMetas.itens) {
    for (const id of item.ids) {
      const list = map.get(id);
      if (list) list.push(item);
      else map.set(id, [item]);
    }
  }
  return map;
})();

/** Itens ISP vinculados aos IDs de medidor informados (sem duplicar; ordem dos IDs). */
export function findIspItemsByMeterIds(ids: number[]): IspItem[] {
  const out: IspItem[] = [];
  const seen = new Set<number>();
  for (const id of ids) {
    const matches = ISP_ITEMS_BY_METER_ID.get(id);
    if (!matches) continue;
    for (const item of matches) {
      if (seen.has(item.item)) continue;
      seen.add(item.item);
      out.push(item);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Cálculos derivados (funções puras, testáveis)
// ---------------------------------------------------------------------------

/** Contagem de itens por faixa de ISP de referência. */
export function ispFaixaCounts(itens: IspItem[]): Record<IspFaixa, number> {
  const counts: Record<IspFaixa, number> = { abaixo: 0, dentro: 0, acima: 0 };
  for (const item of itens) {
    counts[ispFaixa(item.ispRefPct)] += 1;
  }
  return counts;
}

export interface IspHistogramaBin {
  id: string;
  rotulo: string;
  minimo: number;
  /** Exclusivo; null = sem limite superior. */
  maximo: number | null;
  quantidade: number;
  /** % do total de itens analisados. */
  pct: number;
  faixa: IspFaixa;
}

const ISP_HISTOGRAMA_DEF: Array<Omit<IspHistogramaBin, "quantidade" | "pct">> = [
  { id: "lt50", rotulo: "<50%", minimo: 0, maximo: 50, faixa: "abaixo" },
  { id: "50-70", rotulo: "50–70%", minimo: 50, maximo: 70, faixa: "abaixo" },
  { id: "70-98", rotulo: "70–98%", minimo: 70, maximo: META_ISP_PCT, faixa: "abaixo" },
  { id: "98-110", rotulo: "98–110%", minimo: META_ISP_PCT, maximo: 110, faixa: "dentro" },
  { id: "110-150", rotulo: "110–150%", minimo: 110, maximo: META_ISP_ACIMA_PCT, faixa: "dentro" },
  { id: "ge150", rotulo: "≥150%", minimo: META_ISP_ACIMA_PCT, maximo: null, faixa: "acima" },
];

/**
 * Histograma de distribuição do ISP de referência por faixas:
 * <50, 50–70, 70–98, 98–110, 110–150 e >=150 (%).
 */
export function ispHistograma(itens: IspItem[]): IspHistogramaBin[] {
  const total = itens.length;
  return ISP_HISTOGRAMA_DEF.map((bin) => {
    const quantidade = itens.filter((item) => {
      const pct = item.ispRefPct;
      if (!Number.isFinite(pct)) return false;
      const acimaMin = pct >= bin.minimo;
      const abaixoMax = bin.maximo === null ? true : pct < bin.maximo;
      return acimaMin && abaixoMax;
    }).length;
    return {
      ...bin,
      quantidade,
      pct: total > 0 ? (quantidade / total) * 100 : 0,
    };
  });
}

export interface IspDesvioRanking {
  item: IspItem;
  /** Valor positivo: déficit (contrato - fornecido) ou superávit (fornecido - contrato) em m³/ano. */
  valor: number;
}

/** Itens abaixo da meta com maior déficit anual (contratoAno − fornecidoAno). */
export function ispTopDeficits(itens: IspItem[], limite = 10): IspDesvioRanking[] {
  return itens
    .filter((item) => item.ispRefPct < META_ISP_PCT)
    .map((item) => ({ item, valor: item.contratoAno - item.fornecidoAno }))
    .filter((entry) => entry.valor > 0)
    .sort((a, b) => b.valor - a.valor || a.item.item - b.item.item)
    .slice(0, limite);
}

/** Itens com maior superávit anual (fornecidoAno − contratoAno). */
export function ispTopSuperavits(itens: IspItem[], limite = 10): IspDesvioRanking[] {
  return itens
    .map((item) => ({ item, valor: item.fornecidoAno - item.contratoAno }))
    .filter((entry) => entry.valor > 0)
    .sort((a, b) => b.valor - a.valor || a.item.item - b.item.item)
    .slice(0, limite);
}

/**
 * ISP mensal de um item: vazão média medida no mês ÷ demanda contratada (m³/h) × 100.
 * Retorna null quando o mês não tem leitura válida.
 */
export function ispMensalItemPct(item: IspItem, mesIndice: number): number | null {
  const mes = item.meses[mesIndice];
  if (!mes) return null;
  if (!Number.isFinite(mes.q) || !Number.isFinite(item.contratoH) || item.contratoH <= 0) return null;
  return (mes.q / item.contratoH) * 100;
}

export interface IspHeatmapCell {
  mesIndice: number;
  mes: string;
  pct: number | null;
  q: number | null;
}

export interface IspHeatmapRow {
  item: IspItem;
  celulas: IspHeatmapCell[];
}

export interface IspHeatmapData {
  rows: IspHeatmapRow[];
  /** Total de itens com ao menos uma leitura em JAN–NOV. */
  totalComLeitura: number;
  /** Meses exibidos (JAN–NOV; DEZ parcial fica fora). */
  meses: string[];
}

/**
 * Matriz item × mês (JAN–NOV) com o ISP mensal de cada item.
 * Ordena pelos piores ISPs primeiro e limita a `limite` linhas.
 */
export function ispHeatmap(itens: IspItem[], limite = 40): IspHeatmapData {
  const meses = ISP_MESES.slice(0, ISP_MES_INDICE_PARCIAL);
  const comLeitura = itens.filter((item) =>
    item.meses.slice(0, ISP_MES_INDICE_PARCIAL).some((mes) => mes !== null),
  );
  const ordenados = [...comLeitura].sort(
    (a, b) => a.ispRefPct - b.ispRefPct || a.item - b.item,
  );
  const rows = ordenados.slice(0, limite).map((item) => ({
    item,
    celulas: meses.map((mes, mesIndice) => {
      const celula = item.meses[mesIndice];
      const pct = ispMensalItemPct(item, mesIndice);
      return { mesIndice, mes, pct, q: celula ? celula.q : null };
    }),
  }));
  return { rows, totalComLeitura: comLeitura.length, meses: [...meses] };
}
