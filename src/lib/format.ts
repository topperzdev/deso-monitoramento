import type { CommLevel } from "./types";

export const TIME_ZONE = "America/Sao_Paulo";

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const axisFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Data/hora absoluta em America/Sao_Paulo: "21/12/2026 às 09:43". */
export function formatDateTime(value: string | Date | null | undefined): string {
  const date = toDate(value);
  if (!date) return "—";
  const parts = dateTimeFormatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} às ${get("hour")}:${get("minute")}`;
}

/** Rótulo curto para eixos de gráfico em America/Sao_Paulo: "21/12 09:43". */
export function formatAxisDateTime(ts: number): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";
  const parts = axisFormatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")} ${get("hour")}:${get("minute")}`;
}

/** Rótulo de hora em America/Sao_Paulo: "22/12 07h". */
export function formatHourLabel(ts: number): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";
  const parts = axisFormatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")} ${get("hour")}h`;
}

/** Data de calendário (YYYY-MM-DD) em America/Sao_Paulo. */
export function dateKeySaoPaulo(now: Date = new Date()): string {
  return dateKeyFormatter.format(now);
}

/** Número no padrão pt-BR; null/inválido vira "—". */
export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const safe = Object.is(value, -0) ? 0 : value;
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(safe);
}

/** Tempo relativo: "há 4 min", "há 2 h", "em 2 h" (para datas futuras). */
export function formatRelative(value: string | Date | null | undefined, now: Date = new Date()): string {
  const date = toDate(value);
  if (!date) return "—";

  const diffMs = now.getTime() - date.getTime();
  const future = diffMs < 0;
  const absMs = Math.abs(diffMs);
  const prefix = future ? "em" : "há";

  const minutes = Math.floor(absMs / 60000);
  if (minutes < 1) return future ? "em menos de 1 min" : "há menos de 1 min";
  if (minutes < 60) return `${prefix} ${minutes} min`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const remainingMinutes = minutes % 60;
    return future
      ? `${prefix} ${hours} h${remainingMinutes ? ` ${remainingMinutes} min` : ""}`
      : `${prefix} ${hours} h${remainingMinutes ? ` ${remainingMinutes} min` : ""}`;
  }

  const days = Math.floor(hours / 24);
  if (days < 365) return `${prefix} ${days} ${days === 1 ? "dia" : "dias"}`;

  const years = Math.floor(days / 365);
  return `${prefix} ${years} ${years === 1 ? "ano" : "anos"}`;
}

export type FlowStatus = "missing" | "zero" | "positive";

/**
 * Classifica a vazão normalizada (l/s):
 * - missing: null/NaN (fonte vazia)
 * - zero: zero exato (medidor sem vazão, não é ausência de dado)
 * - positive: acima de zero
 */
export function flowStatus(flowLps: number | null | undefined): FlowStatus {
  if (flowLps === null || flowLps === undefined || !Number.isFinite(flowLps)) return "missing";
  return flowLps === 0 ? "zero" : "positive";
}

export interface CommStatusInfo {
  level: CommLevel;
  label: string;
  isFuture: boolean;
  diffMs: number | null;
}

/**
 * Comunicação por last_com_at:
 * ok: <= 6h ou data no futuro; warn: 6–24h; off: > 24h ou null.
 */
export function commStatus(lastComAt: string | null | undefined, now: Date = new Date()): CommStatusInfo {
  const date = toDate(lastComAt);
  if (!date) return { level: "off", label: "Sem comunicação", isFuture: false, diffMs: null };

  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 0) return { level: "ok", label: "Comunicando", isFuture: true, diffMs };

  const hours = diffMs / 3600000;
  if (hours <= 6) return { level: "ok", label: "Comunicando", isFuture: false, diffMs };
  if (hours <= 24) return { level: "warn", label: "Atenção", isFuture: false, diffMs };
  return { level: "off", label: "Sem comunicação", isFuture: false, diffMs };
}

export interface LastCommPresentation {
  label: string;
  title: string;
  isFuture: boolean;
  note: string | null;
  comm: CommStatusInfo;
}

/**
 * Texto de "última comunicação" para tabelas/cards.
 * - null + raw com "Nunca" -> "Nunca comunicou"
 * - futuro -> label relativo normal + nota "horário à frente na fonte"
 */
export function lastCommPresentation(
  lastComAt: string | null | undefined,
  raw: string | null | undefined,
  now: Date = new Date(),
): LastCommPresentation {
  const comm = commStatus(lastComAt, now);
  const date = toDate(lastComAt);

  if (!date) {
    const rawText = raw?.trim();
    const never = Boolean(rawText && /nunca/i.test(rawText));
    const label = never ? "Nunca comunicou" : "Sem registro de comunicação";
    return {
      label,
      title: rawText || "Sem registro de comunicação",
      isFuture: false,
      note: null,
      comm,
    };
  }

  const note = comm.isFuture ? "horário à frente na fonte" : null;
  const absolute = formatDateTime(date);
  return {
    label: formatRelative(date, now),
    title: comm.isFuture ? `${absolute} — horário à frente na fonte` : absolute,
    isFuture: comm.isFuture,
    note,
    comm,
  };
}

export interface ToneInfo {
  label: string;
  badge: string;
  dot: string;
  marker: string;
  accent: string;
}

const TONES: Record<"green" | "amber" | "red" | "slate" | "cyan", ToneInfo> = {
  green: {
    label: "Normal",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dot: "bg-emerald-500",
    marker: "#16a34a",
    accent: "from-emerald-500 to-teal-500",
  },
  amber: {
    label: "Atenção",
    badge: "bg-amber-50 text-amber-800 ring-amber-600/25",
    dot: "bg-amber-500",
    marker: "#d97706",
    accent: "from-amber-500 to-orange-500",
  },
  red: {
    label: "Alerta",
    badge: "bg-rose-50 text-rose-700 ring-rose-600/20",
    dot: "bg-rose-500",
    marker: "#dc2626",
    accent: "from-rose-500 to-red-500",
  },
  slate: {
    label: "Sem estado",
    badge: "bg-slate-100 text-slate-600 ring-slate-500/20",
    dot: "bg-slate-400",
    marker: "#64748b",
    accent: "from-slate-400 to-slate-500",
  },
  cyan: {
    label: "Comunicando",
    badge: "bg-cyan-50 text-cyan-800 ring-cyan-600/20",
    dot: "bg-cyan-500",
    marker: "#0e7490",
    accent: "from-cyan-500 to-teal-500",
  },
};

function norm(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/** Estado de pressão (pressure_state): green, yellow, red. */
export function pressureStateInfo(state: string | null | undefined): ToneInfo {
  const value = norm(state);
  if (value === "green") return { ...TONES.green, label: "Normal" };
  if (value === "yellow" || value === "amber") return { ...TONES.amber, label: "Atenção" };
  if (value === "red") return { ...TONES.red, label: "Alerta" };
  return TONES.slate;
}

/** Status de comunicação dos pontos de pressão (com_status). */
export function comStatusInfo(status: string | null | undefined): ToneInfo {
  const value = norm(status);
  if (value === "green") return { ...TONES.green, label: "Comunicando" };
  if (value === "yellow" || value === "amber") return { ...TONES.amber, label: "Atenção" };
  if (value === "red") return { ...TONES.red, label: "Sem comunicação" };
  return { ...TONES.slate, label: "Comunicação não informada" };
}

/** Cor do marcador de pressão no mapa (pressure_color com fallback pressure_state). */
export function pressureMarkerColor(
  color: string | null | undefined,
  state: string | null | undefined,
): string {
  const byColor = norm(color);
  if (byColor === "green") return TONES.green.marker;
  if (byColor === "red") return TONES.red.marker;
  if (byColor === "yellow" || byColor === "amber") return TONES.amber.marker;
  return pressureStateInfo(state).marker;
}

export interface GeoInfo {
  label: string;
  badge: string | null;
  title: string;
}

export function geoStatusInfo(status: string | null | undefined): GeoInfo {
  const value = norm(status);
  if (value === "adjusted") {
    return {
      label: "Geo ajustada",
      badge: "bg-amber-50 text-amber-800 ring-amber-600/25",
      title: "Coordenadas positivas na fonte foram ajustadas para uso (-|lat|, -|lon|).",
    };
  }
  if (value === "missing") {
    return {
      label: "Sem geo",
      badge: "bg-rose-50 text-rose-700 ring-rose-600/20",
      title: "Coordenada ausente, inválida ou [0,0] na fonte.",
    };
  }
  return {
    label: "Geo OK",
    badge: null,
    title: "Coordenadas válidas na fonte.",
  };
}

export function truncateText(value: string | null | undefined, max = 240): string {
  const str = (value ?? "").trim();
  if (str.length <= max) return str;
  return `${str.slice(0, Math.max(0, max - 1))}…`;
}
