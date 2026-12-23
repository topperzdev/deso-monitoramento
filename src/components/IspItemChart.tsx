"use client";

import type { ReactNode } from "react";
import type { TooltipContentProps } from "recharts";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  formatInteiro,
  formatM3h,
  formatPct,
  formatVolumeCompacto,
  ispMensalItemPct,
  ispMetas,
  ISP_MESES,
  ISP_MES_INDICE_PARCIAL,
  META_ISP_PCT,
  type IspItem,
} from "@/lib/metas";

// ---------------------------------------------------------------------------
// Cores e blocos visuais (mesma paleta dos dashboards de /metas)
// ---------------------------------------------------------------------------

const COR_ABAIXO = "#e11d48"; // rose-600
const COR_OK = "#16a34a"; // emerald-600
const COR_META_LINE = "#d97706"; // amber-600
const COR_CONTRATO = "#94a3b8"; // slate-400
const COR_ISP = "#0e4a60"; // petrol-700
const COR_SEM_DADO = "#cbd5e1"; // slate-300

const TOOLTIP_BOX =
  "min-w-[220px] rounded-xl border border-slate-200 bg-white/95 px-3.5 py-3 text-xs shadow-[0_16px_40px_-16px_rgba(8,51,68,0.35)] backdrop-blur";

const LABEL_BG = {
  fill: "#ffffff",
  rx: 4,
  padding: { x: 4, y: 2 },
} as const;

function SwatchBar({
  color,
  className = "h-2.5 w-2.5 rounded-sm",
}: {
  color: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
      style={{ backgroundColor: color }}
    />
  );
}

function SwatchLine({ color, dashed = false }: { color: string; dashed?: boolean }) {
  return dashed ? (
    <span
      aria-hidden="true"
      className="inline-block w-4 shrink-0 border-t-2 border-dashed"
      style={{ borderColor: color }}
    />
  ) : (
    <span
      aria-hidden="true"
      className="inline-block h-0.5 w-4 shrink-0 rounded"
      style={{ backgroundColor: color }}
    />
  );
}

function LegendItem({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {swatch}
      {children}
    </span>
  );
}

function TooltipRow({
  label,
  value,
  valueClassName = "text-petrol-900",
}: {
  label: ReactNode;
  value: ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-5">
      <dt className="flex items-center gap-1.5 text-slate-500">{label}</dt>
      <dd className={`text-right font-semibold tabular-nums ${valueClassName}`}>{value}</dd>
    </div>
  );
}

/** Volume anual com 2 casas quando compacto (ex.: "2,56 mi m³/ano"). */
function volumeAnual(value: number): string {
  return `${formatVolumeCompacto(value, 2)}/ano`;
}

/** Passo "redondo" (1, 2, 2.5, 5 × 10^n) para eixos com ticks legíveis. */
function passoAgradavel(valor: number): number {
  if (!Number.isFinite(valor) || valor <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(valor));
  const normalizado = valor / magnitude;
  const fator =
    normalizado <= 1 ? 1 : normalizado <= 2 ? 2 : normalizado <= 2.5 ? 2.5 : normalizado <= 5 ? 5 : 10;
  return fator * magnitude;
}

function ticksAte(maximo: number, passo: number): number[] {
  const ticks: number[] = [];
  for (let valor = 0; valor <= maximo + passo * 1e-6; valor += passo) {
    ticks.push(Number(valor.toFixed(6)));
  }
  return ticks;
}

// ---------------------------------------------------------------------------
// 1) Com leituras mensais: vazão medida (barras) × contrato/meta × ISP mensal
// ---------------------------------------------------------------------------

interface MesPonto {
  mes: string;
  rotulo: string;
  q: number | null;
  ispPct: number | null;
  contratoH: number;
  metaM3h: number;
  bateuMeta: boolean | null;
}

function MensalTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as MesPonto | undefined;
  if (!row) return null;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[255px]`}>
      <p className="flex items-center justify-between gap-3 font-semibold text-petrol-900">
        <span>{row.rotulo}</span>
        {row.bateuMeta === null ? null : (
          <span
            className={
              row.bateuMeta
                ? "text-[10px] font-semibold text-emerald-700"
                : "text-[10px] font-semibold text-rose-700"
            }
          >
            {row.bateuMeta ? "Bateu a meta" : "Abaixo da meta"}
          </span>
        )}
      </p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow
          label={
            <LegendItem
              swatch={
                <SwatchBar
                  color={
                    row.q === null ? COR_SEM_DADO : row.bateuMeta ? COR_OK : COR_ABAIXO
                  }
                />
              }
            >
              Vazão média
            </LegendItem>
          }
          value={row.q === null ? "—" : formatM3h(row.q, 1)}
          valueClassName={row.q === null ? "text-slate-400" : "text-petrol-900"}
        />
        <TooltipRow
          label={
            <LegendItem swatch={<SwatchLine color={COR_CONTRATO} dashed />}>
              Demanda contratada
            </LegendItem>
          }
          value={formatM3h(row.contratoH, 2)}
        />
        <TooltipRow
          label={
            <LegendItem swatch={<SwatchLine color={COR_META_LINE} dashed />}>
              Meta {formatInteiro(META_ISP_PCT)}%
            </LegendItem>
          }
          value={formatM3h(row.metaM3h, 2)}
        />
        <TooltipRow
          label={<LegendItem swatch={<SwatchLine color={COR_ISP} />}>ISP mensal</LegendItem>}
          value={row.ispPct === null ? "—" : formatPct(row.ispPct)}
          valueClassName={
            row.ispPct === null
              ? "text-slate-400"
              : row.ispPct >= META_ISP_PCT
                ? "text-emerald-700"
                : "text-rose-700"
          }
        />
      </dl>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2) Sem leituras mensais: consolidado anual (contrato × meta 98% × fornecido)
// ---------------------------------------------------------------------------

interface AnualPonto {
  nome: string;
  valor: number;
  fill: string;
  descricao: string;
  metaAno: number;
}

function AnualTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as AnualPonto | undefined;
  if (!row) return null;
  const diff = row.valor - row.metaAno;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[240px]`}>
      <p className="flex items-center justify-between gap-3 font-semibold text-petrol-900">
        <span>{row.nome}</span>
        <span
          aria-hidden="true"
          className="inline-block h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: row.fill }}
        />
      </p>
      <p className="mt-0.5 text-[11px] text-slate-500">{row.descricao}</p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow label="Volume anual" value={volumeAnual(row.valor)} />
        <TooltipRow
          label={`vs. meta ${formatInteiro(META_ISP_PCT)}%`}
          value={`${diff > 0 ? "+" : diff < 0 ? "−" : ""}${formatVolumeCompacto(
            Math.abs(diff),
            2,
          )}`}
          valueClassName={diff < 0 ? "text-rose-700" : diff > 0 ? "text-emerald-700" : "text-slate-500"}
        />
      </dl>
    </div>
  );
}

/**
 * Rótulo de barra próprio: o `<Text>` do Recharts quebra "15,60 mi m³" em duas
 * linhas quando a largura da barra é pequena; aqui o texto sai sempre em linha única.
 */
function AnualBarLabel({
  x,
  y,
  value,
}: {
  x?: number | string;
  y?: number | string;
  value?: unknown;
}) {
  const valor = Number(value);
  const cx = Number(x);
  const cy = Number(y);
  if (!Number.isFinite(valor) || !Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  return (
    <text x={cx} y={cy} textAnchor="middle" fill="#334155" fontSize={11} fontWeight={600}>
      {formatVolumeCompacto(valor, 2)}
    </text>
  );
}

function ConsolidadoAnual({ item, metaAno }: { item: IspItem; metaAno: number }) {
  const maiorAnual = Math.max(item.contratoAno, metaAno, item.fornecidoAno);
  const passoAnual = passoAgradavel((maiorAnual * 1.12) / 4);
  const maxAnual = Math.max(passoAnual, Math.ceil((maiorAnual * 1.12) / passoAnual) * passoAnual);
  const ticksAnual = ticksAte(maxAnual, passoAnual);

  const barras: AnualPonto[] = [
    {
      nome: "Contrato",
      valor: item.contratoAno,
      fill: COR_CONTRATO,
      descricao: "Demanda contratada anual",
      metaAno,
    },
    {
      nome: `Meta ${formatInteiro(META_ISP_PCT)}%`,
      valor: metaAno,
      fill: COR_META_LINE,
      descricao: `${formatInteiro(META_ISP_PCT)}% da demanda contratada anual`,
      metaAno,
    },
    {
      nome: "Fornecido",
      valor: item.fornecidoAno,
      fill: item.fornecidoAno >= metaAno ? COR_OK : COR_ABAIXO,
      descricao: "Demanda fornecida anual",
      metaAno,
    },
  ];

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h4 className="text-sm font-bold tracking-tight text-petrol-900">
            Consolidado anual do item: contrato × meta {formatInteiro(META_ISP_PCT)}% × fornecido
          </h4>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            Volume anual (m³/ano) contratado, meta de {formatInteiro(META_ISP_PCT)}% e fornecido para
            este item.
          </p>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200/80">
          0/{formatInteiro(ISP_MESES.length)} meses com leitura
        </span>
      </div>

      <p className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] leading-relaxed text-slate-600">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-slate-400"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5" />
          <path d="M12 8h.01" />
        </svg>
        <span>
          Sem leituras mensais na planilha ISP para este item — exibindo o consolidado anual.
        </span>
      </p>

      <div
        className="mt-2 h-[260px] w-full"
        role="img"
        aria-label={`${item.sistema}: consolidado anual de ${ispMetas.ano} — contrato de ${volumeAnual(
          item.contratoAno,
        )}, meta de ${formatInteiro(META_ISP_PCT)}% de ${volumeAnual(metaAno)} e fornecido de ${volumeAnual(
          item.fornecidoAno,
        )}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={barras} margin={{ top: 26, right: 14, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="nome"
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tickMargin={8}
              interval={0}
            />
            <YAxis
              tickFormatter={(value) => formatVolumeCompacto(Number(value), 1)}
              tick={{ fontSize: 10.5, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={84}
              tickMargin={6}
              domain={[0, maxAnual]}
              ticks={ticksAnual}
              allowDecimals={false}
            />
            <Tooltip content={AnualTooltip} cursor={{ fill: "rgba(14, 116, 144, 0.06)" }} />
            <Bar dataKey="valor" name="Volume anual (m³/ano)" maxBarSize={64} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              <LabelList dataKey="valor" position="top" offset={6} content={AnualBarLabel} />
              {barras.map((barra) => (
                <Cell key={barra.nome} fill={barra.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <ul
        className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[11px] text-slate-600"
        aria-label="Legenda do consolidado anual"
      >
        <li>
          <LegendItem swatch={<SwatchBar color={COR_CONTRATO} />}>Contrato</LegendItem>
        </li>
        <li>
          <LegendItem swatch={<SwatchBar color={COR_META_LINE} />}>
            Meta {formatInteiro(META_ISP_PCT)}%
          </LegendItem>
        </li>
        <li>
          <LegendItem swatch={<SwatchBar color={COR_ABAIXO} />}>Fornecido abaixo da meta</LegendItem>
        </li>
        <li>
          <LegendItem swatch={<SwatchBar color={COR_OK} />}>Fornecido acima da meta</LegendItem>
        </li>
      </ul>

      <p className="mt-1.5 px-1 text-[11px] leading-relaxed text-slate-400">
        Consolidado anual {ispMetas.ano} (m³/ano) · ISP do item {formatPct(item.ispRefPct)} (meta{" "}
        {formatInteiro(META_ISP_PCT)}%).
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Componente público
// ---------------------------------------------------------------------------

/**
 * Gráfico específico do item ISP vinculado ao medidor.
 *
 * - Com leituras mensais (JAN–NOV): ComposedChart com a vazão média medida
 *   (barras verde/vermelho conforme bate ou não a meta de 98%), linhas de
 *   referência de demanda contratada e meta (eixo esquerdo, m³/h) e a linha
 *   do ISP mensal (eixo direito, %). DEZ é parcial e fica fora do gráfico.
 * - Sem leituras mensais: consolidado anual em barras (contrato, meta 98% e
 *   fornecido em m³/ano).
 */
export function IspItemChart({ item }: { item: IspItem }) {
  const metaM3h = item.contratoH * (META_ISP_PCT / 100);
  const metaAno = item.contratoAno * (META_ISP_PCT / 100);

  const dados: MesPonto[] = ISP_MESES.slice(0, ISP_MES_INDICE_PARCIAL).map((mes, indice) => {
    const leitura = item.meses[indice];
    const q = leitura && Number.isFinite(leitura.q) ? leitura.q : null;
    return {
      mes,
      rotulo: `${mes}/${ispMetas.ano}`,
      q,
      ispPct: ispMensalItemPct(item, indice),
      contratoH: item.contratoH,
      metaM3h,
      bateuMeta: q === null ? null : q >= metaM3h,
    };
  });

  const mesesComLeitura = dados.filter((ponto) => ponto.q !== null).length;
  // `coberturaMeses` conta os 12 meses; DEZ é parcial e não entra no gráfico,
  // então exigimos ao menos uma leitura em JAN–NOV para desenhar a série mensal.
  const temLeiturasMensais = item.coberturaMeses > 0 && mesesComLeitura > 0;

  if (!temLeiturasMensais) {
    return <ConsolidadoAnual item={item} metaAno={metaAno} />;
  }

  // Escala do eixo direito (ISP %) derivada do eixo esquerdo (m³/h) para que a
  // linha de 98% do ISP e a linha de meta (0,98 × contrato) fiquem na mesma altura.
  const maiorValor = Math.max(metaM3h, item.contratoH, ...dados.map((ponto) => ponto.q ?? 0));
  const leftStep = passoAgradavel((maiorValor * 1.12) / 4);
  const leftMax = Math.max(leftStep, Math.ceil((maiorValor * 1.12) / leftStep) * leftStep);
  const leftTicks = ticksAte(leftMax, leftStep);
  const rightMax = item.contratoH > 0 ? (leftMax / item.contratoH) * 100 : 120;
  const rightStep = passoAgradavel(rightMax / 4);
  const rightTicks = ticksAte(rightMax, rightStep);

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h4 className="text-sm font-bold tracking-tight text-petrol-900">
            Gráfico do item: vazão mensal × meta {formatInteiro(META_ISP_PCT)}%
          </h4>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            Barras = vazão média medida no mês (m³/h, eixo esquerdo); linha = ISP mensal (%, eixo
            direito). Barra verde quando o mês atinge a meta de {formatInteiro(META_ISP_PCT)}%;
            vermelha quando fica abaixo.
          </p>
        </div>
        <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200/80">
          {formatInteiro(mesesComLeitura)} de {formatInteiro(ISP_MES_INDICE_PARCIAL)} meses com leitura
        </span>
      </div>

      <div
        className="mt-3 h-[280px] w-full"
        role="img"
        aria-label={`${item.sistema}: vazão média mensal de JAN a NOV de ${ispMetas.ano} contra a demanda contratada de ${formatM3h(
          item.contratoH,
          2,
        )} e a meta de ${formatInteiro(META_ISP_PCT)}% (${formatM3h(
          metaM3h,
          2,
        )}), com a linha do ISP mensal em % no eixo direito.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={dados} margin={{ top: 14, right: 4, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="mes"
              tick={{ fontSize: 10.5, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tickMargin={8}
              interval={0}
            />
            <YAxis
              yAxisId="left"
              tickFormatter={(value) => formatInteiro(Number(value))}
              tick={{ fontSize: 10.5, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={48}
              tickMargin={6}
              domain={[0, leftMax]}
              ticks={leftTicks}
              allowDecimals={false}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tickFormatter={(value) => `${formatInteiro(Number(value))}%`}
              tick={{ fontSize: 10.5, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={42}
              tickMargin={6}
              domain={[0, rightMax]}
              ticks={rightTicks}
              allowDecimals={false}
            />
            <Tooltip content={MensalTooltip} cursor={{ fill: "rgba(14, 116, 144, 0.06)" }} />
            <ReferenceLine
              yAxisId="left"
              y={item.contratoH}
              stroke={COR_CONTRATO}
              strokeDasharray="5 4"
              strokeWidth={1.25}
              label={{
                value: `Contratada ${formatM3h(item.contratoH, 1)}`,
                position: "insideTopLeft",
                fill: "#475569",
                fontSize: 10,
                fontWeight: 600,
                background: LABEL_BG,
              }}
            />
            <ReferenceLine
              yAxisId="left"
              y={metaM3h}
              stroke={COR_META_LINE}
              strokeDasharray="6 4"
              strokeWidth={1.5}
              label={{
                value: `Meta ${formatInteiro(META_ISP_PCT)}% · ${formatM3h(metaM3h, 1)}`,
                position: "insideBottomLeft",
                fill: "#b45309",
                fontSize: 10,
                fontWeight: 600,
                background: LABEL_BG,
              }}
            />
            <ReferenceLine
              yAxisId="right"
              y={META_ISP_PCT}
              stroke={COR_META_LINE}
              strokeDasharray="6 4"
              strokeWidth={1.5}
              label={{
                value: `Meta ${formatInteiro(META_ISP_PCT)}%`,
                position: "insideBottomRight",
                fill: "#b45309",
                fontSize: 10,
                fontWeight: 600,
                background: LABEL_BG,
              }}
            />
            <Bar
              yAxisId="left"
              dataKey="q"
              name="Vazão média (m³/h)"
              radius={[4, 4, 0, 0]}
              maxBarSize={26}
              isAnimationActive={false}
            >
              {dados.map((ponto) => (
                <Cell
                  key={ponto.mes}
                  fill={
                    ponto.q === null ? COR_SEM_DADO : ponto.bateuMeta ? COR_OK : COR_ABAIXO
                  }
                />
              ))}
            </Bar>
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="ispPct"
              name="ISP mensal (%)"
              stroke={COR_ISP}
              strokeWidth={2}
              dot={{ r: 3, fill: COR_ISP, stroke: "#ffffff", strokeWidth: 1.5 }}
              activeDot={{ r: 4.5, fill: COR_ISP, stroke: "#ffffff", strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <ul
        className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[11px] text-slate-600"
        aria-label="Legenda do gráfico do item"
      >
        <li>
          <LegendItem swatch={<SwatchBar color={COR_OK} />}>Bateu a meta no mês</LegendItem>
        </li>
        <li>
          <LegendItem swatch={<SwatchBar color={COR_ABAIXO} />}>Abaixo da meta no mês</LegendItem>
        </li>
        <li>
          <LegendItem swatch={<SwatchLine color={COR_ISP} />}>ISP mensal (eixo direito)</LegendItem>
        </li>
        <li>
          <LegendItem swatch={<SwatchLine color={COR_CONTRATO} dashed />}>
            Demanda contratada
          </LegendItem>
        </li>
        <li>
          <LegendItem swatch={<SwatchLine color={COR_META_LINE} dashed />}>
            Meta {formatInteiro(META_ISP_PCT)}%
          </LegendItem>
        </li>
      </ul>

      <p className="mt-1.5 px-1 text-[11px] leading-relaxed text-slate-400">
        ISP mensal = vazão média medida no mês ÷ demanda contratada (m³/h) × 100 · JAN–NOV/
        {ispMetas.ano}. DEZ/{ispMetas.ano} é parcial e fica fora do gráfico.
      </p>
    </div>
  );
}
