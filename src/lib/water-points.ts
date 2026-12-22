import type { WaterPointType } from "./types";

/**
 * Constantes compartilhadas entre servidor e browser para os pontos hídricos do
 * Mapa Hídrico de Sergipe. Módulo puro: não importa o cliente Supabase.
 */

/** Ordem de exibição (controles do /mapa, legenda e listas). */
export const WATER_POINT_TYPES: readonly WaterPointType[] = [
  "ETA",
  "UD",
  "CAPTACAO_SUPERFICIAL",
  "CAPTACAO_SUBTERRANEA",
];

export const WATER_POINT_TYPE_LABEL: Record<WaterPointType, string> = {
  ETA: "ETA",
  UD: "UD",
  CAPTACAO_SUPERFICIAL: "Captação superficial",
  CAPTACAO_SUBTERRANEA: "Captação subterrânea",
};

/** Cores da camada do /mapa — distintas dos macromedidores (#0b3b4d) e dos pinos de pressão. */
export const WATER_POINT_TYPE_COLOR: Record<WaterPointType, string> = {
  ETA: "#7C3AED",
  UD: "#D97706",
  CAPTACAO_SUPERFICIAL: "#0284C7",
  CAPTACAO_SUBTERRANEA: "#EA580C",
};

/** Raio máximo (metros) para vincular um medidor/ponto de pressão a um ponto hídrico. */
export const WATER_POINT_LINK_MAX_METERS = 1500;

/** Raio máximo (metros) para aceitar um ponto de tipo oposto ao indicado no ref (tipo divergente entre as bases). */
export const WATER_POINT_TYPE_MISMATCH_MAX_METERS = 100;

export function normalizeWaterPointType(value: unknown): WaterPointType | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return (WATER_POINT_TYPES as readonly string[]).includes(normalized)
    ? (normalized as WaterPointType)
    : null;
}

export function waterPointTypeLabel(type: WaterPointType | null | undefined, fallback = "Tipo não informado"): string {
  if (!type) return fallback;
  return WATER_POINT_TYPE_LABEL[type] ?? fallback;
}
