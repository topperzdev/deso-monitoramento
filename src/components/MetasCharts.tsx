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
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  formatDecimal,
  formatInteiro,
  formatM3h,
  formatPct,
  formatVolumeAno,
  formatVolumeCompacto,
  ispFaixa,
  ispMetas,
  ISP_FAIXA_LABEL,
  ISP_MES_INDICE_PARCIAL,
  META_ISP_PCT,
  type IspCicloResumo,
  type IspDesvioRanking,
  type IspFaixa,
  type IspHeatmapData,
  type IspHistogramaBin,
  type IspItem,
  type IspMensal,
  type IspRegional,
  type IspTotais,
} from "@/lib/metas";
import { AlertTriangleIcon, MetaStatusPill } from "@/components/MetaAlert";

// ---------------------------------------------------------------------------
// Cores e constantes visuais (alinhadas às classes emerald/rose/amber/petrol)
// ---------------------------------------------------------------------------

const COR_ABAIXO = "#e11d48"; // rose-600
const COR_OK = "#16a34a"; // emerald-600
const COR_META_LINE = "#d97706"; // amber-600
const COR_CONTRATO = "#94a3b8"; // slate-400
const COR_VOLUME_MENSAL = "#12617c"; // petrol-600
const COR_LINHA_ISP = "#16a34a"; // emerald-600
const COR_COBERTURA_BARRA = "#0e7490"; // cyan-700
const COR_COBERTURA_LINHA = "#d97706"; // amber-600
const COR_CICLO_BARRA = "#2d87a8"; // petrol-500
const COR_ISP_LINHA = "#0e4a60"; // petrol-700
const COR_FAROL_ACIMA = "#f59e0b"; // amber-500

const TOTAL_ITENS = ispMetas.totais.itens;

const FAIXA_BADGE: Record<IspFaixa, string> = {
  abaixo: "bg-rose-50 text-rose-700 ring-rose-600/20",
  dentro: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  acima: "bg-amber-50 text-amber-800 ring-amber-600/25",
};

const META_LABEL_BG = {
  fill: "#ffffff",
  rx: 4,
  padding: { x: 4, y: 2 },
} as const;

// ---------------------------------------------------------------------------
// Blocos visuais reutilizados
// ---------------------------------------------------------------------------

function ChartCard({
  id,
  title,
  subtitle,
  aside,
  footnote,
  children,
}: {
  id: string;
  title: string;
  subtitle?: ReactNode;
  aside?: ReactNode;
  footnote?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:py-5">
        <div className="min-w-0">
          <h3
            id={`${id}-title`}
            className="text-base font-bold tracking-tight text-petrol-900 sm:text-lg"
          >
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500 sm:text-sm">{subtitle}</p>
          ) : null}
        </div>
        {aside ? (
          <div className="flex flex-col items-start gap-1 text-xs text-slate-500 sm:items-end sm:text-right">
            {aside}
          </div>
        ) : null}
      </div>
      <div className="px-2 pb-3 pt-4 sm:px-4">
        {children}
        {footnote ? (
          <p className="mt-1 px-3 text-[11px] leading-relaxed text-slate-400">{footnote}</p>
        ) : null}
      </div>
    </section>
  );
}

function ChartPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex w-fit items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200/80">
      {children}
    </span>
  );
}

function SwatchBar({ color, className = "h-2.5 w-2.5 rounded-sm" }: { color: string; className?: string }) {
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

const TOOLTIP_BOX =
  "min-w-[210px] rounded-xl border border-slate-200 bg-white/95 px-3.5 py-3 text-xs shadow-[0_16px_40px_-16px_rgba(8,51,68,0.35)] backdrop-blur";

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

function truncateLabel(value: string, max = 22): string {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

// ---------------------------------------------------------------------------
// 1) ISP por regional
// ---------------------------------------------------------------------------

function RegionalTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as IspRegional | undefined;
  if (!row) return null;
  const ok = row.ispPct >= META_ISP_PCT;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[250px]`}>
      <p className="font-semibold text-petrol-900">{row.regional}</p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow
          label="ISP"
          value={formatPct(row.ispPct)}
          valueClassName={ok ? "text-emerald-700" : "text-rose-700"}
        />
        <TooltipRow
          label="Itens"
          value={`${formatInteiro(row.itens)} · ${formatInteiro(row.abaixoMeta)} abaixo da meta`}
        />
        <TooltipRow
          label={`Acima de ${formatInteiro(150)}%`}
          value={formatInteiro(row.acimaMeta150)}
        />
        <TooltipRow label="Contrato" value={formatVolumeAno(row.contratoAno)} />
        <TooltipRow label="Fornecido" value={formatVolumeAno(row.fornecidoAno)} />
      </dl>
    </div>
  );
}

export function IspRegionalChart({ regionais }: { regionais: IspRegional[] }) {
  return (
    <ChartCard
      id="metas-regional-chart"
      title="ISP por regional"
      subtitle={`Demanda fornecida ÷ contratada em ${ispMetas.ano} · verde ≥ ${formatInteiro(META_ISP_PCT)}% · vermelho abaixo da meta`}
      aside={
        <ChartPill>
          {formatInteiro(regionais.length)} regionais ·{" "}
          {formatInteiro(regionais.reduce((total, row) => total + row.itens, 0))} itens
        </ChartPill>
      }
      footnote="ISP da regional = soma da demanda fornecida ÷ soma da demanda contratada dos seus itens. A linha tracejada marca a meta de 98%."
    >
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={regionais} margin={{ top: 24, right: 16, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="regional"
              tick={{ fontSize: 10.5, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tickMargin={8}
              interval={0}
            />
            <YAxis
              tickFormatter={(value) => `${formatInteiro(Number(value))}%`}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={44}
              tickMargin={6}
              domain={[0, (dataMax: number) => Math.ceil(Math.max(dataMax * 1.1, 120) / 50) * 50]}
            />
            <Tooltip content={RegionalTooltip} cursor={{ fill: "rgba(14, 116, 144, 0.06)" }} />
            <ReferenceLine
              y={META_ISP_PCT}
              stroke={COR_META_LINE}
              strokeDasharray="6 4"
              strokeWidth={1.5}
              label={{
                value: `Meta ${formatInteiro(META_ISP_PCT)}%`,
                position: "insideTopRight",
                fill: "#b45309",
                fontSize: 11,
                fontWeight: 600,
                background: META_LABEL_BG,
              }}
            />
            <Bar
              dataKey="ispPct"
              name="ISP (%)"
              radius={[4, 4, 0, 0]}
              maxBarSize={64}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="ispPct"
                position="top"
                offset={8}
                formatter={(value) => formatPct(Number(value))}
                fill="#334155"
                fontSize={11}
                fontWeight={600}
              />
              {regionais.map((row) => (
                <Cell
                  key={row.regional}
                  fill={row.ispPct >= META_ISP_PCT ? COR_OK : COR_ABAIXO}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 2) Contrato × Fornecido por regional
// ---------------------------------------------------------------------------

function RegionalVolumeTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as IspRegional | undefined;
  if (!row) return null;
  const ok = row.ispPct >= META_ISP_PCT;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[250px]`}>
      <p className="font-semibold text-petrol-900">{row.regional}</p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow
          label={<LegendItem swatch={<SwatchBar color={COR_CONTRATO} />}>Contrato</LegendItem>}
          value={formatVolumeAno(row.contratoAno)}
        />
        <TooltipRow
          label={
            <LegendItem swatch={<SwatchBar color={ok ? COR_OK : COR_ABAIXO} />}>Fornecido</LegendItem>
          }
          value={formatVolumeAno(row.fornecidoAno)}
        />
        <TooltipRow
          label="ISP"
          value={formatPct(row.ispPct)}
          valueClassName={ok ? "text-emerald-700" : "text-rose-700"}
        />
        <TooltipRow
          label="Itens abaixo da meta"
          value={`${formatInteiro(row.abaixoMeta)} de ${formatInteiro(row.itens)}`}
        />
      </dl>
    </div>
  );
}

export function RegionalVolumeChart({ regionais }: { regionais: IspRegional[] }) {
  return (
    <ChartCard
      id="metas-regional-volume"
      title="Contrato × Fornecido por regional"
      subtitle="Demanda contratada e fornecida no ano (m³/ano; eixo em mi m³)."
      aside={
        <>
          <ChartPill>{formatInteiro(regionais.length)} regionais · mi m³/ano</ChartPill>
          <span className="flex flex-wrap items-center gap-3 pt-0.5">
            <LegendItem swatch={<SwatchBar color={COR_CONTRATO} />}>Contrato</LegendItem>
            <LegendItem swatch={<SwatchBar color={COR_OK} />}>
              Fornecido ≥ {formatInteiro(META_ISP_PCT)}%
            </LegendItem>
            <LegendItem swatch={<SwatchBar color={COR_ABAIXO} />}>Fornecido abaixo da meta</LegendItem>
          </span>
        </>
      }
      footnote={`Barras de fornecimento em verde quando a regional atinge a meta de ${formatInteiro(META_ISP_PCT)}% e em vermelho quando fica abaixo dela.`}
    >
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={regionais} margin={{ top: 16, right: 12, left: 0, bottom: 4 }} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="regional"
              tick={{ fontSize: 10.5, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tickMargin={8}
              interval={0}
            />
            <YAxis
              tickFormatter={(value) => `${formatInteiro(Number(value) / 1e6)} mi`}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={52}
              tickMargin={6}
              domain={[0, (dataMax: number) => Math.ceil((dataMax * 1.12) / 25e6) * 25e6]}
            />
            <Tooltip content={RegionalVolumeTooltip} cursor={{ fill: "rgba(14, 116, 144, 0.06)" }} />
            <Bar
              dataKey="contratoAno"
              name="Contrato (m³/ano)"
              fill={COR_CONTRATO}
              radius={[3, 3, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
            <Bar
              dataKey="fornecidoAno"
              name="Fornecido (m³/ano)"
              radius={[3, 3, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            >
              {regionais.map((row) => (
                <Cell
                  key={row.regional}
                  fill={row.ispPct >= META_ISP_PCT ? COR_OK : COR_ABAIXO}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 3) Evolução mensal 2026 (JAN–NOV; DEZ parcial fica fora)
// ---------------------------------------------------------------------------

function MensalTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as IspMensal | undefined;
  if (!row) return null;
  const ok = row.ispMesPct >= META_ISP_PCT;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[250px]`}>
      <p className="font-semibold text-petrol-900">
        {row.mes}/{ispMetas.ano}
      </p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow
          label={<LegendItem swatch={<SwatchBar color={COR_VOLUME_MENSAL} />}>Vazão medida</LegendItem>}
          value={formatM3h(row.qTotal)}
        />
        <TooltipRow
          label={<LegendItem swatch={<SwatchBar color={COR_LINHA_ISP} />}>ISP do mês</LegendItem>}
          value={formatPct(row.ispMesPct)}
          valueClassName={ok ? "text-emerald-700" : "text-rose-700"}
        />
        <TooltipRow
          label="Itens com dado"
          value={`${formatInteiro(row.itensComDado)} de ${formatInteiro(TOTAL_ITENS)} (${formatPct(row.coberturaPct, 1)})`}
        />
        <TooltipRow label="Linhas com dado" value={formatInteiro(row.linhasComDado)} />
      </dl>
    </div>
  );
}

export function MensalEvolucaoChart({ mensal }: { mensal: IspMensal[] }) {
  const plot = mensal.filter((row) => row.indice < ISP_MES_INDICE_PARCIAL);
  const parciais = mensal.filter((row) => row.indice >= ISP_MES_INDICE_PARCIAL);
  const itensMin = plot.length > 0 ? Math.min(...plot.map((row) => row.itensComDado)) : 0;
  const itensMax = plot.length > 0 ? Math.max(...plot.map((row) => row.itensComDado)) : 0;
  const cobMin = plot.length > 0 ? Math.min(...plot.map((row) => row.coberturaPct)) : 0;
  const cobMax = plot.length > 0 ? Math.max(...plot.map((row) => row.coberturaPct)) : 0;
  const parcialTexto = parciais
    .map(
      (row) =>
        `${row.mes}/${ispMetas.ano} parcial (${formatInteiro(row.itensComDado)} ${
          row.itensComDado === 1 ? "item" : "itens"
        }, ${formatPct(row.coberturaPct, 1)})`,
    )
    .join(" · ");

  return (
    <ChartCard
      id="metas-mensal-chart"
      title={`Evolução mensal ${ispMetas.ano}`}
      subtitle="Barras: soma da vazão média medida pelos itens com leitura (m³/h, eixo esquerdo) · Linha: ISP mensal (%, eixo direito)."
      aside={
        <>
          <ChartPill>
            {formatInteiro(plot.length)} meses · JAN–NOV/{ispMetas.ano}
          </ChartPill>
          <span className="flex flex-wrap items-center gap-3 pt-0.5">
            <LegendItem swatch={<SwatchBar color={COR_VOLUME_MENSAL} />}>Vazão medida (m³/h)</LegendItem>
            <LegendItem swatch={<SwatchLine color={COR_LINHA_ISP} />}>ISP do mês (%)</LegendItem>
            <LegendItem swatch={<SwatchLine color={COR_META_LINE} dashed />}>
              Meta {formatInteiro(META_ISP_PCT)}%
            </LegendItem>
          </span>
        </>
      }
      footnote={`${parcialTexto} — fora do gráfico. ISP mensal considera apenas os itens com leitura no mês (${formatInteiro(itensMin)}–${formatInteiro(itensMax)} de ${formatInteiro(TOTAL_ITENS)}); cobertura de ${formatPct(cobMin, 1)} a ${formatPct(cobMax, 1)}.`}
    >
      <div className="h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={plot} margin={{ top: 24, right: 6, left: 0, bottom: 4 }}>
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
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={52}
              tickMargin={6}
              domain={[0, (dataMax: number) => Math.ceil((dataMax * 1.15) / 5000) * 5000]}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tickFormatter={(value) => `${formatInteiro(Number(value))}%`}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={42}
              tickMargin={6}
              domain={[0, (dataMax: number) => Math.ceil(Math.max(dataMax * 1.12, 120) / 50) * 50]}
            />
            <Tooltip content={MensalTooltip} cursor={{ fill: "rgba(14, 116, 144, 0.06)" }} />
            <ReferenceLine
              yAxisId="right"
              y={META_ISP_PCT}
              stroke={COR_META_LINE}
              strokeDasharray="6 4"
              strokeWidth={1.5}
              label={{
                value: `Meta ${formatInteiro(META_ISP_PCT)}%`,
                position: "insideTopRight",
                fill: "#b45309",
                fontSize: 11,
                fontWeight: 600,
                background: META_LABEL_BG,
              }}
            />
            <Bar
              yAxisId="left"
              dataKey="qTotal"
              name="Vazão medida (m³/h)"
              fill={COR_VOLUME_MENSAL}
              radius={[3, 3, 0, 0]}
              maxBarSize={30}
              isAnimationActive={false}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="ispMesPct"
              name="ISP do mês (%)"
              stroke={COR_LINHA_ISP}
              strokeWidth={2.2}
              dot={{ r: 3, fill: COR_LINHA_ISP, stroke: "#ffffff", strokeWidth: 1.5 }}
              activeDot={{ r: 5, fill: COR_LINHA_ISP, stroke: "#ffffff", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 4) Cobertura mensal (itens com dado × % de cobertura)
// ---------------------------------------------------------------------------

function CoberturaTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as IspMensal | undefined;
  if (!row) return null;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[230px]`}>
      <p className="font-semibold text-petrol-900">
        {row.mes}/{ispMetas.ano}
      </p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow
          label={<LegendItem swatch={<SwatchBar color={COR_COBERTURA_BARRA} />}>Itens com dado</LegendItem>}
          value={`${formatInteiro(row.itensComDado)} de ${formatInteiro(TOTAL_ITENS)}`}
        />
        <TooltipRow
          label={<LegendItem swatch={<SwatchBar color={COR_COBERTURA_LINHA} />}>Cobertura</LegendItem>}
          value={formatPct(row.coberturaPct, 1)}
        />
        <TooltipRow label="Linhas com dado" value={formatInteiro(row.linhasComDado)} />
      </dl>
    </div>
  );
}

export function CoberturaMensalChart({ mensal }: { mensal: IspMensal[] }) {
  const plot = mensal.filter((row) => row.indice < ISP_MES_INDICE_PARCIAL);
  return (
    <ChartCard
      id="metas-cobertura-chart"
      title="Cobertura mensal de leituras"
      subtitle={`Itens com leitura por mês (barras, de ${formatInteiro(TOTAL_ITENS)}) e % de cobertura (linha).`}
      aside={
        <>
          <ChartPill>JAN–NOV/{ispMetas.ano}</ChartPill>
          <span className="flex flex-wrap items-center gap-3 pt-0.5">
            <LegendItem swatch={<SwatchBar color={COR_COBERTURA_BARRA} />}>Itens com dado</LegendItem>
            <LegendItem swatch={<SwatchLine color={COR_COBERTURA_LINHA} />}>Cobertura (%)</LegendItem>
          </span>
        </>
      }
      footnote={`Cobertura = itens com leitura ÷ ${formatInteiro(TOTAL_ITENS)} itens. DEZ/2026 é parcial (1 item, 0,7%) e fica fora do gráfico.`}
    >
      <div className="h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={plot} margin={{ top: 16, right: 4, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="mes"
              tick={{ fontSize: 10, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tickMargin={8}
              interval={0}
            />
            <YAxis
              yAxisId="left"
              allowDecimals={false}
              tickFormatter={(value) => formatInteiro(Number(value))}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={32}
              tickMargin={4}
              domain={[0, (dataMax: number) => Math.ceil(Math.max(dataMax * 1.25, 20) / 20) * 20]}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tickFormatter={(value) => `${formatInteiro(Number(value))}%`}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={38}
              tickMargin={4}
              domain={[0, 100]}
            />
            <Tooltip content={CoberturaTooltip} cursor={{ fill: "rgba(14, 116, 144, 0.06)" }} />
            <Bar
              yAxisId="left"
              dataKey="itensComDado"
              name="Itens com dado"
              fill={COR_COBERTURA_BARRA}
              radius={[3, 3, 0, 0]}
              maxBarSize={22}
              isAnimationActive={false}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="coberturaPct"
              name="Cobertura (%)"
              stroke={COR_COBERTURA_LINHA}
              strokeWidth={2.2}
              dot={{ r: 2.8, fill: COR_COBERTURA_LINHA, stroke: "#ffffff", strokeWidth: 1.5 }}
              activeDot={{ r: 4.5, fill: COR_COBERTURA_LINHA, stroke: "#ffffff", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 5) Ciclo anterior (RESUMO) — 12 meses de volume (m³/mês)
// ---------------------------------------------------------------------------

interface CicloPoint {
  mes: string;
  indice: number;
  volume: number;
}

function CicloTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as CicloPoint | undefined;
  if (!row) return null;
  const contratoMes = ispMetas.cicloResumo.contratoAno / 12;
  const metaMes = contratoMes * (META_ISP_PCT / 100);
  const pctContrato = contratoMes > 0 ? (row.volume / contratoMes) * 100 : null;
  const ok = pctContrato !== null && pctContrato >= META_ISP_PCT;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[240px]`}>
      <p className="font-semibold text-petrol-900">
        {row.mes} · {ispMetas.cicloResumo.rotulo}
      </p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow
          label={<LegendItem swatch={<SwatchBar color={COR_CICLO_BARRA} />}>Volume</LegendItem>}
          value={formatVolumeCompacto(row.volume, 2)}
        />
        <TooltipRow label="Contrato mensal" value={formatVolumeCompacto(contratoMes, 2)} />
        <TooltipRow
          label={`Meta ${formatInteiro(META_ISP_PCT)}%`}
          value={formatVolumeCompacto(metaMes, 2)}
        />
        <TooltipRow
          label="Volume ÷ contrato"
          value={formatPct(pctContrato, 1)}
          valueClassName={ok ? "text-emerald-700" : "text-rose-700"}
        />
      </dl>
    </div>
  );
}

export function CicloAnteriorChart({ ciclo }: { ciclo: IspCicloResumo }) {
  const contratoMes = ciclo.contratoAno / 12;
  const metaMes = contratoMes * (META_ISP_PCT / 100);
  const data: CicloPoint[] = ciclo.vol12.map((volume, indice) => ({
    mes: ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"][indice] ?? `M${indice + 1}`,
    indice,
    volume,
  }));

  return (
    <ChartCard
      id="metas-ciclo-chart"
      title={`Ciclo anterior (${ciclo.rotulo.replace(/^Ciclo anterior\s*\(?|\)$/g, "") || "RESUMO"})`}
      subtitle={`${ciclo.rotulo} · ISP ${formatPct(ciclo.ispPct)} · ${formatInteiro(ciclo.abaixoMeta)} de ${formatInteiro(ciclo.itens)} itens abaixo da meta`}
      aside={
        <>
          <span className="flex flex-wrap items-center gap-3">
            <LegendItem swatch={<SwatchBar color={COR_CICLO_BARRA} />}>Volume mensal</LegendItem>
            <LegendItem swatch={<SwatchLine color={COR_CONTRATO} dashed />}>
              Contrato mensal {formatVolumeCompacto(contratoMes, 2)}
            </LegendItem>
            <LegendItem swatch={<SwatchLine color={COR_META_LINE} dashed />}>
              Meta {formatInteiro(META_ISP_PCT)}% {formatVolumeCompacto(metaMes, 2)}
            </LegendItem>
          </span>
          <ChartPill>12 meses · mi m³/mês</ChartPill>
        </>
      }
      footnote={`Volumes mensais em m³ (eixo em mi m³) do ciclo anterior completo (RESUMO). Linhas tracejadas: demanda contratada mensal (contratoAno ÷ 12 = ${formatInteiro(contratoMes)} m³) e meta de ${formatInteiro(META_ISP_PCT)}% dessa demanda (${formatInteiro(metaMes)} m³).`}
    >
      <div className="h-[290px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 16, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="mes"
              tick={{ fontSize: 10, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tickMargin={8}
              interval={0}
            />
            <YAxis
              tickFormatter={(value) => `${formatInteiro(Number(value) / 1e6)} mi`}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={46}
              tickMargin={6}
              domain={[0, (dataMax: number) => Math.ceil((dataMax * 1.15) / 5e6) * 5e6]}
            />
            <Tooltip content={CicloTooltip} cursor={{ fill: "rgba(14, 116, 144, 0.06)" }} />
            <ReferenceLine
              y={contratoMes}
              stroke={COR_CONTRATO}
              strokeDasharray="5 4"
              strokeWidth={1.25}
              ifOverflow="extendDomain"
            />
            <ReferenceLine
              y={metaMes}
              stroke={COR_META_LINE}
              strokeDasharray="6 4"
              strokeWidth={1.5}
              ifOverflow="extendDomain"
            />
            <Bar
              dataKey="volume"
              name="Volume mensal (m³)"
              fill={COR_CICLO_BARRA}
              radius={[3, 3, 0, 0]}
              maxBarSize={34}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 6) Gauges (RadialBarChart): ISP global, integrado e isolado
// ---------------------------------------------------------------------------

function Gauge({
  label,
  pct,
  hint,
}: {
  label: string;
  pct: number;
  hint?: ReactNode;
}) {
  const ok = pct >= META_ISP_PCT;
  const color = ok ? COR_OK : COR_ABAIXO;
  const capped = Math.max(0, Math.min(pct, 200));
  return (
    <div className="flex min-w-0 flex-col items-center rounded-xl border border-slate-200/80 bg-slate-50/40 px-3 pb-3 pt-2">
      <div className="relative h-[132px] w-full max-w-[230px]">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%"
            cy="94%"
            innerRadius="78%"
            outerRadius="100%"
            data={[{ name: label, value: capped }]}
            startAngle={180}
            endAngle={0}
          >
            <PolarAngleAxis type="number" domain={[0, 200]} tick={false} />
            <RadialBar
              dataKey="value"
              fill={color}
              barSize={14}
              background={{ fill: "#e2e8f0" }}
              cornerRadius={7}
              isAnimationActive={false}
            />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center">
          <span className={`text-xl font-bold tabular-nums sm:text-2xl ${ok ? "text-emerald-700" : "text-rose-700"}`}>
            {formatPct(pct)}
          </span>
        </div>
      </div>
      <p className="mt-2 text-center text-xs font-bold uppercase tracking-[0.12em] text-slate-600">
        {label}
      </p>
      <MetaStatusPill status={ok ? "ok" : "abaixo"} className="mt-1.5">
        {ok ? "Acima da meta" : "Abaixo da meta"}
      </MetaStatusPill>
      {hint ? <p className="mt-1.5 text-center text-[11px] leading-snug text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function GaugesIspCard({ totais }: { totais: IspTotais }) {
  return (
    <ChartCard
      id="metas-gauges"
      title="Gauges de ISP"
      subtitle={`Escala 0–200% · arco verde quando atinge a meta de ${formatInteiro(META_ISP_PCT)}%; vermelho quando fica abaixo`}
      aside={<ChartPill>Global · Integrado · Isolado</ChartPill>}
      footnote={`ISP = demanda fornecida ÷ contratada. Global: ${formatPct(totais.ispPct)} · Integrado: ${formatPct(totais.integrado.ispPct)} (${formatInteiro(totais.integrado.itens)} itens) · Isolado: ${formatPct(totais.isolado.ispPct)} (${formatInteiro(totais.isolado.itens)} itens).`}
    >
      <div className="grid gap-3 px-2 pb-2 sm:grid-cols-3">
        <Gauge
          label="ISP Global"
          pct={totais.ispPct}
          hint={`${formatVolumeAno(totais.fornecidoAno)} fornecidos ÷ ${formatVolumeAno(totais.contratoAno)} contratados`}
        />
        <Gauge
          label="Integrado"
          pct={totais.integrado.ispPct}
          hint={`${formatInteiro(totais.abaixoMetaIntegrado)} de ${formatInteiro(totais.integrado.itens)} itens abaixo da meta`}
        />
        <Gauge
          label="Isolado"
          pct={totais.isolado.ispPct}
          hint={`${formatInteiro(totais.abaixoMetaIsolado)} de ${formatInteiro(totais.isolado.itens)} itens abaixo da meta`}
        />
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 7) Farol de itens (donut): abaixo da meta × na meta × acima de 150%
// ---------------------------------------------------------------------------

interface FarolPoint {
  key: IspFaixa;
  name: string;
  value: number;
  fill: string;
  pct: number;
}

function FarolTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as FarolPoint | undefined;
  if (!row) return null;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[200px]`}>
      <p className="flex items-center gap-1.5 font-semibold text-petrol-900">
        <span
          aria-hidden="true"
          className="inline-block h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: row.fill }}
        />
        {row.name}
      </p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow label="Itens" value={formatInteiro(row.value)} />
        <TooltipRow label="Participação" value={formatPct(row.pct, 1)} />
      </dl>
    </div>
  );
}

export function FarolItensCard({
  counts,
  total,
}: {
  counts: Record<IspFaixa, number>;
  total: number;
}) {
  const share = (value: number) => (total > 0 ? (value / total) * 100 : 0);
  const data: FarolPoint[] = [
    {
      key: "abaixo",
      name: ISP_FAIXA_LABEL.abaixo,
      value: counts.abaixo,
      fill: COR_ABAIXO,
      pct: share(counts.abaixo),
    },
    {
      key: "dentro",
      name: ISP_FAIXA_LABEL.dentro,
      value: counts.dentro,
      fill: COR_OK,
      pct: share(counts.dentro),
    },
    {
      key: "acima",
      name: ISP_FAIXA_LABEL.acima,
      value: counts.acima,
      fill: COR_FAROL_ACIMA,
      pct: share(counts.acima),
    },
  ];

  return (
    <ChartCard
      id="metas-farol"
      title="Farol de itens por faixa de ISP"
      subtitle={`Quantidade de itens em cada faixa em relação à meta de ${formatInteiro(META_ISP_PCT)}% e ao teto de ${formatInteiro(150)}%.`}
      aside={<ChartPill>Donut · {formatInteiro(total)} itens</ChartPill>}
      footnote={`Cada item entra uma única vez, pelo ISP de referência (fornecido ÷ contrato). ${formatInteiro(counts.abaixo)} itens (${formatPct(share(counts.abaixo), 1)}) estão abaixo da meta de ${formatInteiro(META_ISP_PCT)}%.`}
    >
      <div className="relative mx-auto h-[210px] w-full max-w-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip content={FarolTooltip} />
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="60%"
              outerRadius="86%"
              paddingAngle={2}
              stroke="#ffffff"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {data.map((entry) => (
                <Cell key={entry.key} fill={entry.fill} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tabular-nums text-petrol-900">{formatInteiro(total)}</span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">itens</span>
        </div>
      </div>
      <ul className="mt-2 space-y-1.5 px-2 pb-1">
        {data.map((entry) => (
          <li
            key={entry.key}
            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2 text-xs"
          >
            <span className="flex min-w-0 items-center gap-2 font-medium text-slate-700">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: entry.fill }}
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-petrol-900">
              {formatInteiro(entry.value)}{" "}
              <span className="font-normal text-slate-500">({formatPct(entry.pct, 1)})</span>
            </span>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 8) Histograma de distribuição do ISP
// ---------------------------------------------------------------------------

const HISTOGRAMA_CORES: Record<string, string> = {
  lt50: "#be123c", // rose-700
  "50-70": "#e11d48", // rose-600
  "70-98": "#fb7185", // rose-400
  "98-110": "#34d399", // emerald-400
  "110-150": "#16a34a", // emerald-600
  ge150: "#f59e0b", // amber-500
};

function HistogramaTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as IspHistogramaBin | undefined;
  if (!row) return null;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[180px]`}>
      <p className="font-semibold text-petrol-900">Faixa {row.rotulo}</p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow label="Itens" value={formatInteiro(row.quantidade)} />
        <TooltipRow label="Participação" value={formatPct(row.pct, 1)} />
      </dl>
    </div>
  );
}

export function HistogramaIspCard({
  bins,
  total,
}: {
  bins: IspHistogramaBin[];
  total: number;
}) {
  return (
    <ChartCard
      id="metas-histograma"
      title="Distribuição do ISP por faixa"
      subtitle={`Histograma dos ${formatInteiro(total)} itens nas faixas de ISP de referência (fornecido ÷ contrato).`}
      aside={<ChartPill>6 faixas · {formatInteiro(total)} itens</ChartPill>}
      footnote={`Faixas: <50%, 50–70% e 70–98% ficam abaixo da meta (vermelho) · 98–110% e 110–150% na meta (verde) · ≥150% acima (âmbar).`}
    >
      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={bins} margin={{ top: 22, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="rotulo"
              tick={{ fontSize: 10.5, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tickMargin={8}
              interval={0}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={(value) => formatInteiro(Number(value))}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={34}
              tickMargin={6}
              domain={[0, (dataMax: number) => Math.ceil(Math.max(dataMax * 1.18, 4))]}
            />
            <Tooltip content={HistogramaTooltip} cursor={{ fill: "rgba(14, 116, 144, 0.06)" }} />
            <Bar dataKey="quantidade" name="Itens" radius={[4, 4, 0, 0]} maxBarSize={54} isAnimationActive={false}>
              <LabelList
                dataKey="quantidade"
                position="top"
                offset={5}
                fill="#334155"
                fontSize={11}
                fontWeight={600}
              />
              {bins.map((bin) => (
                <Cell key={bin.id} fill={HISTOGRAMA_CORES[bin.id] ?? COR_VOLUME_MENSAL} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 9) Comparativo Integrado × Isolado
// ---------------------------------------------------------------------------

interface IntegradoPoint {
  grupo: string;
  contrato: number;
  fornecido: number;
  isp: number;
  itens: number;
  abaixoMeta: number;
}

function IntegradoTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as IntegradoPoint | undefined;
  if (!row) return null;
  const ok = row.isp >= META_ISP_PCT;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[240px]`}>
      <p className="font-semibold text-petrol-900">
        {row.grupo} · {formatInteiro(row.itens)} itens
      </p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow
          label={<LegendItem swatch={<SwatchBar color={COR_CONTRATO} />}>Contrato</LegendItem>}
          value={formatVolumeAno(row.contrato)}
        />
        <TooltipRow
          label={<LegendItem swatch={<SwatchBar color={ok ? COR_OK : COR_ABAIXO} />}>Fornecido</LegendItem>}
          value={formatVolumeAno(row.fornecido)}
        />
        <TooltipRow
          label={<LegendItem swatch={<SwatchLine color={COR_ISP_LINHA} />}>ISP</LegendItem>}
          value={formatPct(row.isp)}
          valueClassName={ok ? "text-emerald-700" : "text-rose-700"}
        />
        <TooltipRow
          label="Itens abaixo da meta"
          value={`${formatInteiro(row.abaixoMeta)} de ${formatInteiro(row.itens)}`}
        />
      </dl>
    </div>
  );
}

export function IntegradoIsoladoChart({ totais }: { totais: IspTotais }) {
  const data: IntegradoPoint[] = [
    {
      grupo: "Integrado",
      contrato: totais.integrado.contratoAno,
      fornecido: totais.integrado.fornecidoAno,
      isp: totais.integrado.ispPct,
      itens: totais.integrado.itens,
      abaixoMeta: totais.abaixoMetaIntegrado,
    },
    {
      grupo: "Isolado",
      contrato: totais.isolado.contratoAno,
      fornecido: totais.isolado.fornecidoAno,
      isp: totais.isolado.ispPct,
      itens: totais.isolado.itens,
      abaixoMeta: totais.abaixoMetaIsolado,
    },
  ];

  return (
    <ChartCard
      id="metas-integrado-isolado"
      title="Integrado × Isolado"
      subtitle="Contrato e fornecimento anual (mi m³, eixo esquerdo) e ISP % (linha, eixo direito)."
      aside={
        <>
          <ChartPill>2 grupos · mi m³/ano</ChartPill>
          <span className="flex flex-wrap items-center gap-3 pt-0.5">
            <LegendItem swatch={<SwatchBar color={COR_CONTRATO} />}>Contrato</LegendItem>
            <LegendItem swatch={<SwatchBar color={COR_ABAIXO} />}>Fornecido abaixo da meta</LegendItem>
            <LegendItem swatch={<SwatchLine color={COR_ISP_LINHA} />}>ISP (%)</LegendItem>
          </span>
        </>
      }
      footnote={`Integrado: ${formatInteiro(totais.integrado.itens)} itens, ${formatInteiro(totais.abaixoMetaIntegrado)} abaixo da meta. Isolado: ${formatInteiro(totais.isolado.itens)} itens, ${formatInteiro(totais.abaixoMetaIsolado)} abaixo da meta — ISP agregado ${formatPct(totais.isolado.ispPct)} (o mesmo valor da coluna M para as linhas ISO).`}
    >
      <div className="h-[290px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 24, right: 4, left: 0, bottom: 4 }} barGap={6}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="grupo"
              tick={{ fontSize: 12, fill: "#475569", fontWeight: 600 }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tickMargin={8}
            />
            <YAxis
              yAxisId="left"
              tickFormatter={(value) => `${formatInteiro(Number(value) / 1e6)} mi`}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={50}
              tickMargin={6}
              domain={[0, (dataMax: number) => Math.ceil((dataMax * 1.15) / 25e6) * 25e6]}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tickFormatter={(value) => `${formatInteiro(Number(value))}%`}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={42}
              tickMargin={6}
              domain={[0, 200]}
            />
            <Tooltip content={IntegradoTooltip} cursor={{ fill: "rgba(14, 116, 144, 0.06)" }} />
            <ReferenceLine
              yAxisId="right"
              y={META_ISP_PCT}
              stroke={COR_META_LINE}
              strokeDasharray="6 4"
              strokeWidth={1.5}
              label={{
                value: `Meta ${formatInteiro(META_ISP_PCT)}%`,
                position: "insideTopRight",
                fill: "#b45309",
                fontSize: 11,
                fontWeight: 600,
                background: META_LABEL_BG,
              }}
            />
            <Bar
              yAxisId="left"
              dataKey="contrato"
              name="Contrato (m³/ano)"
              fill={COR_CONTRATO}
              radius={[3, 3, 0, 0]}
              maxBarSize={44}
              isAnimationActive={false}
            />
            <Bar
              yAxisId="left"
              dataKey="fornecido"
              name="Fornecido (m³/ano)"
              radius={[3, 3, 0, 0]}
              maxBarSize={44}
              isAnimationActive={false}
            >
              {data.map((row) => (
                <Cell key={row.grupo} fill={row.isp >= META_ISP_PCT ? COR_OK : COR_ABAIXO} />
              ))}
            </Bar>
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="isp"
              name="ISP (%)"
              stroke={COR_ISP_LINHA}
              strokeWidth={2.2}
              dot={{ r: 4, fill: COR_ISP_LINHA, stroke: "#ffffff", strokeWidth: 1.5 }}
              activeDot={{ r: 5.5, fill: COR_ISP_LINHA, stroke: "#ffffff", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 10) Ranking horizontal: Top 10 déficits / superávits
// ---------------------------------------------------------------------------

interface RankingPoint {
  nome: string;
  sistema: string;
  item: number;
  regional: string;
  tipo: string;
  isp: number;
  valor: number;
  contratoAno: number;
  fornecidoAno: number;
}

function RankingTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as RankingPoint | undefined;
  if (!row) return null;
  const ehDeficit = row.fornecidoAno < row.contratoAno;
  const ok = row.isp >= META_ISP_PCT;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[250px] max-w-[300px]`}>
      <p className="font-semibold leading-snug text-petrol-900">{row.sistema}</p>
      <p className="mt-0.5 text-[11px] text-slate-500">
        #{row.item} · {row.regional} · {row.tipo === "INT" ? "Integrado" : "Isolado"}
      </p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow
          label={ehDeficit ? "Déficit" : "Superávit"}
          value={`${formatVolumeCompacto(row.valor, 2)}/ano`}
          valueClassName={ehDeficit ? "text-rose-700" : "text-emerald-700"}
        />
        <TooltipRow
          label="ISP"
          value={formatPct(row.isp)}
          valueClassName={ok ? "text-emerald-700" : "text-rose-700"}
        />
        <TooltipRow label="Contrato" value={formatVolumeAno(row.contratoAno)} />
        <TooltipRow label="Fornecido" value={formatVolumeAno(row.fornecidoAno)} />
      </dl>
    </div>
  );
}

export function RankingDesviosCard({
  tipo,
  entries,
}: {
  tipo: "deficit" | "superavit";
  entries: IspDesvioRanking[];
}) {
  const deficit = tipo === "deficit";
  const cor = deficit ? COR_ABAIXO : COR_OK;
  const titulo = deficit
    ? `Top ${entries.length} maiores déficits (itens abaixo da meta)`
    : `Top ${entries.length} maiores superávits`;
  const subtitulo = deficit
    ? "Itens abaixo da meta de 98% com maior diferença contratoAno − fornecidoAno (mi m³/ano)."
    : "Itens com maior diferença fornecidoAno − contratoAno (mi m³/ano).";
  const data: RankingPoint[] = entries.map(({ item, valor }) => ({
    nome: truncateLabel(item.sistema, 22),
    sistema: item.sistema,
    item: item.item,
    regional: item.regional,
    tipo: item.tipo,
    isp: item.ispRefPct,
    valor,
    contratoAno: item.contratoAno,
    fornecidoAno: item.fornecidoAno,
  }));
  const altura = Math.max(230, data.length * 31 + 34);

  return (
    <ChartCard
      id={deficit ? "metas-ranking-deficit" : "metas-ranking-superavit"}
      title={titulo}
      subtitle={subtitulo}
      aside={
        <ChartPill>
          {formatInteiro(data.length)} itens · mi m³/ano
        </ChartPill>
      }
      footnote={
        deficit
          ? "Déficit = contratoAno − fornecidoAno dos itens com ISP de referência abaixo de 98%. Passe o mouse para ver contrato, fornecido e ISP."
          : "Superávit = fornecidoAno − contratoAno dos itens com fornecimento acima do contrato. Passe o mouse para ver contrato, fornecido e ISP."
      }
    >
      {data.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-10 text-sm text-slate-500">
          <AlertTriangleIcon width={16} height={16} />
          Nenhum item encontrado para este ranking.
        </p>
      ) : (
        <div style={{ height: altura }} className="w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 44, left: 4, bottom: 4 }}
              barCategoryGap="24%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={(value) => `${formatInteiro(Number(value) / 1e6)} mi`}
                tick={{ fontSize: 10, fill: "#64748b" }}
                tickLine={false}
                axisLine={{ stroke: "#cbd5e1" }}
                tickMargin={6}
                domain={[0, (dataMax: number) => Math.ceil((dataMax * 1.3) / 1e6) * 1e6]}
              />
              <YAxis
                type="category"
                dataKey="nome"
                width={128}
                tick={{ fontSize: 10, fill: "#475569" }}
                tickLine={false}
                axisLine={false}
                interval={0}
              />
              <Tooltip
                content={RankingTooltip}
                cursor={{ fill: deficit ? "rgba(225, 29, 72, 0.06)" : "rgba(22, 163, 74, 0.07)" }}
              />
              <Bar
                dataKey="valor"
                name={deficit ? "Déficit (m³/ano)" : "Superávit (m³/ano)"}
                fill={cor}
                radius={[0, 3, 3, 0]}
                maxBarSize={16}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="valor"
                  position="right"
                  formatter={(value) => `${formatDecimal(Number(value) / 1e6, 1)} mi`}
                  fill="#475569"
                  fontSize={10}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 11) Heatmap mensal por item (JAN–NOV)
// ---------------------------------------------------------------------------

function heatmapCellClass(pct: number | null): string {
  if (pct === null) return "bg-slate-100 text-slate-400";
  if (pct >= 150) return "bg-emerald-700 text-white";
  if (pct >= 110) return "bg-emerald-200 text-emerald-900";
  if (pct >= META_ISP_PCT) return "bg-emerald-100 text-emerald-800";
  if (pct >= 70) return "bg-rose-100 text-rose-800";
  if (pct >= 50) return "bg-rose-300 text-rose-950";
  return "bg-rose-600 text-white";
}

const HEATMAP_GRID =
  "grid grid-cols-[minmax(190px,1.6fr)_repeat(11,minmax(34px,1fr))_70px] items-center gap-1";

const HEATMAP_LEGENDA: Array<{ rotulo: string; classe: string }> = [
  { rotulo: "<50%", classe: "bg-rose-600" },
  { rotulo: "50–70%", classe: "bg-rose-300" },
  { rotulo: "70–98%", classe: "bg-rose-100" },
  { rotulo: "98–110%", classe: "bg-emerald-100" },
  { rotulo: "110–150%", classe: "bg-emerald-200" },
  { rotulo: "≥150%", classe: "bg-emerald-700" },
  { rotulo: "Sem dado", classe: "bg-slate-100 ring-1 ring-inset ring-slate-200" },
];

export function HeatmapMensalCard({ heatmap }: { heatmap: IspHeatmapData }) {
  const { rows, totalComLeitura, meses } = heatmap;
  return (
    <ChartCard
      id="metas-heatmap"
      title="Heatmap mensal por item (JAN–NOV)"
      subtitle="ISP mensal de cada item = vazão média medida no mês ÷ demanda contratada (m³/h) × 100. Piores ISPs anuais primeiro."
      aside={
        <ChartPill>
          {formatInteiro(rows.length)} de {formatInteiro(totalComLeitura)} itens com leitura
        </ChartPill>
      }
      footnote={`Mostrando ${formatInteiro(rows.length)} de ${formatInteiro(totalComLeitura)} itens com ao menos uma leitura em JAN–NOV (DEZ/2026 é parcial e fica fora). Verde ≥ ${formatInteiro(META_ISP_PCT)}% (meta) · vermelho < ${formatInteiro(META_ISP_PCT)}% · cinza = sem leitura no mês. Passe o mouse na célula para ver vazão e ISP do mês.`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 text-[11px] text-slate-500">
        {HEATMAP_LEGENDA.map((item) => (
          <span key={item.rotulo} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`inline-block h-3 w-3 rounded-sm ${item.classe}`}
            />
            {item.rotulo}
          </span>
        ))}
      </div>
      <div className="overflow-x-auto px-2 pb-1 sm:px-3">
        <div className="min-w-[840px]">
          <div className={`${HEATMAP_GRID} pb-1`}>
            <span className="px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Item
            </span>
            {meses.map((mes) => (
              <span
                key={mes}
                className="text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500"
              >
                {mes}
              </span>
            ))}
            <span className="text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Anual
            </span>
          </div>
          <ul className="divide-y divide-slate-100 border-t border-slate-200">
            {rows.map(({ item, celulas }) => {
              const faixa = ispFaixa(item.ispRefPct);
              return (
                <li key={item.item} className={`${HEATMAP_GRID} py-1`}>
                  <div className="min-w-0 px-1">
                    <p
                      className="truncate text-[11px] font-semibold text-petrol-900"
                      title={`#${item.item} · ${item.sistema} · ${item.local} · ${item.regional}`}
                    >
                      <span className="font-normal text-slate-400">#{item.item}</span> {item.sistema}
                    </p>
                    <p className="truncate text-[10px] text-slate-400">
                      {item.regional} · {item.tipo === "INT" ? "Integrado" : "Isolado"}
                    </p>
                  </div>
                  {celulas.map((celula) => {
                    const pct = celula.pct;
                    const label =
                      pct === null
                        ? `${item.sistema} — ${celula.mes}: sem leitura`
                        : `${item.sistema} — ${celula.mes}: ISP ${formatPct(pct, 1)} (${formatM3h(celula.q ?? 0, 2)} ÷ contrato ${formatM3h(item.contratoH, 2)})`;
                    return (
                      <span
                        key={celula.mes}
                        role="img"
                        aria-label={label}
                        title={label}
                        className={`flex h-6 items-center justify-center rounded-md text-[10px] font-semibold tabular-nums ${heatmapCellClass(pct)}`}
                      >
                        {pct === null ? "–" : formatDecimal(pct, 0)}
                      </span>
                    );
                  })}
                  <span
                    className={`mx-auto inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ring-1 ring-inset ${FAIXA_BADGE[faixa]}`}
                    title={`ISP anual de referência: ${formatPct(item.ispRefPct)} (${ISP_FAIXA_LABEL[faixa]})`}
                  >
                    {formatPct(item.ispRefPct, 0)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// 12) Dispersão: contrato (m³/h) × fornecido (m³/h) por item
// ---------------------------------------------------------------------------

interface DispersaoPoint {
  item: number;
  sistema: string;
  regional: string;
  tipo: string;
  contratoH: number;
  fornecidoH: number;
  isp: number;
  fill: string;
}

function DispersaoTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as DispersaoPoint | undefined;
  if (!row) return null;
  const ok = row.isp >= META_ISP_PCT;
  return (
    <div className={`${TOOLTIP_BOX} min-w-[250px] max-w-[300px]`}>
      <p className="font-semibold leading-snug text-petrol-900">{row.sistema}</p>
      <p className="mt-0.5 text-[11px] text-slate-500">
        #{row.item} · {row.regional} · {row.tipo === "INT" ? "Integrado" : "Isolado"}
      </p>
      <dl className="mt-2 space-y-1.5">
        <TooltipRow label="Contrato" value={formatM3h(row.contratoH, 2)} />
        <TooltipRow label="Fornecido (média)" value={formatM3h(row.fornecidoH, 2)} />
        <TooltipRow
          label="ISP"
          value={formatPct(row.isp)}
          valueClassName={ok ? "text-emerald-700" : "text-rose-700"}
        />
      </dl>
    </div>
  );
}

export function ScatterDispersaoCard({ itens }: { itens: IspItem[] }) {
  const maxValue = itens.reduce(
    (max, item) => Math.max(max, item.contratoH, item.fornecidoH),
    0,
  );
  const dominio = Math.max(500, Math.ceil((maxValue * 1.06) / 500) * 500);
  const data: DispersaoPoint[] = itens.map((item) => {
    const faixa = ispFaixa(item.ispRefPct);
    return {
      item: item.item,
      sistema: item.sistema,
      regional: item.regional,
      tipo: item.tipo,
      contratoH: item.contratoH,
      fornecidoH: item.fornecidoH,
      isp: item.ispRefPct,
      fill: faixa === "abaixo" ? COR_ABAIXO : faixa === "acima" ? COR_FAROL_ACIMA : COR_OK,
    };
  });

  return (
    <ChartCard
      id="metas-dispersao"
      title="Dispersão: contrato × fornecido por item"
      subtitle="Cada ponto é um item: demanda contratada (m³/h, eixo X) × demanda fornecida média (m³/h, eixo Y)."
      aside={
        <>
          <ChartPill>{formatInteiro(data.length)} itens · m³/h</ChartPill>
          <span className="flex flex-wrap items-center gap-3 pt-0.5">
            <LegendItem swatch={<SwatchLine color={COR_CONTRATO} dashed />}>
              y = x (ISP 100%)
            </LegendItem>
            <LegendItem swatch={<SwatchLine color={COR_META_LINE} dashed />}>
              Meta {formatInteiro(META_ISP_PCT)}% (y = 0,98x)
            </LegendItem>
            <LegendItem swatch={<SwatchBar color={COR_ABAIXO} className="h-2.5 w-2.5 rounded-full" />}>
              Abaixo da meta
            </LegendItem>
            <LegendItem swatch={<SwatchBar color={COR_OK} className="h-2.5 w-2.5 rounded-full" />}>
              Na meta (98–150%)
            </LegendItem>
            <LegendItem
              swatch={<SwatchBar color={COR_FAROL_ACIMA} className="h-2.5 w-2.5 rounded-full" />}
            >
              Acima de 150%
            </LegendItem>
          </span>
        </>
      }
      footnote={`Pontos acima da linha tracejada âmbar (y = 0,98x) atingem a meta de ${formatInteiro(
        META_ISP_PCT,
      )}%; pontos acima da linha cinza (y = x) superam o contrato. Eixos com a mesma escala (0–${formatInteiro(
        dominio,
      )} m³/h), por isso as linhas de referência são diagonais. Passe o mouse para ver os valores do item.`}
    >
      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 12, right: 18, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              type="number"
              dataKey="contratoH"
              name="Contrato"
              domain={[0, dominio]}
              tickFormatter={(value) => formatInteiro(Number(value))}
              tick={{ fontSize: 10.5, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tickMargin={8}
            />
            <YAxis
              type="number"
              dataKey="fornecidoH"
              name="Fornecido"
              domain={[0, dominio]}
              tickFormatter={(value) => formatInteiro(Number(value))}
              tick={{ fontSize: 10.5, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={50}
              tickMargin={6}
            />
            <Tooltip content={DispersaoTooltip} cursor={{ strokeDasharray: "3 3" }} />
            <ReferenceLine
              segment={[
                { x: 0, y: 0 },
                { x: dominio, y: dominio },
              ]}
              stroke={COR_CONTRATO}
              strokeDasharray="5 4"
              strokeWidth={1.25}
              ifOverflow="extendDomain"
            />
            <ReferenceLine
              segment={[
                { x: 0, y: 0 },
                { x: dominio, y: dominio * (META_ISP_PCT / 100) },
              ]}
              stroke={COR_META_LINE}
              strokeDasharray="6 4"
              strokeWidth={1.5}
              ifOverflow="extendDomain"
            />
            <Scatter data={data} isAnimationActive={false} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
