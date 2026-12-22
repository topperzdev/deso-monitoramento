/**
 * Deriva uma "localidade" legível a partir do texto livre da referência do medidor.
 *
 * As referências da fonte seguem formatos variados:
 *   "ID 130 - UD Candeias"
 *   "ID 107 I UD Ribeirópolis"
 *   "ID 31 | ETA Propriá - Saída EEA p/ REL - Distrito Industrial Sede"
 *   "ID 169 - POVOADO - UD Estancinha"
 *   "Regional Norte - Poço Redondo / Chegada da Adutora de Curralinho"
 *   "ETA OVIÈDO JUSANTE 03"
 *
 * O objetivo é agrupar os medidores por localidade (município/sistema) para o filtro
 * da tabela, sem depender de um campo que não existe no banco.
 */

const SMALL_WORDS = new Set(["da", "de", "do", "das", "dos", "e", "na", "no", "em"]);

const GENERIC_CLAUSES = new Set([
  "sede",
  "povoado",
  "povoados",
  "pov",
  "pov.",
  "distrito",
  "distrito industrial",
  "rede",
  "localidade",
  "zona rural",
  "zona urbana",
]);

function stripAccents(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function titleCase(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      const lower = word.toLocaleLowerCase("pt-BR");
      const core = lower.replace(/[^\p{L}]/gu, "");
      if (index > 0 && SMALL_WORDS.has(core)) return lower;
      return lower.replace(
        /(^|[.\-/])(\p{L})/gu,
        (_match, prefix: string, letter: string) => prefix + letter.toLocaleUpperCase("pt-BR"),
      );
    })
    .join(" ");
}

function stripUnitPrefixes(value: string): string {
  let text = value.trim();
  let previous = "";
  while (text !== previous) {
    previous = text;
    text = text
      .replace(/^(?:ETA|UD|EEA|EE)\b[\s\-–—:|.]*/i, "")
      .replace(/^POV(?:OADO)?\b\.?[\s\-–—:|.]*/i, "")
      .replace(/^[-–—|:.\s]+/, "")
      .trim();
  }
  return text.replace(/[-–—|:.\s]+$/, "").trim();
}

function canonicalSpelling(text: string): string {
  return text
    .replace(/OVI[ÊÈÉ]DO/giu, "Oviedo")
    .replace(/\bS[ÃA]O\s+CRIST[ÓO]?V[ÃA]O\b/giu, "São Cristóvão")
    .replace(/\bJO[ÃA]O\s+EDNALDO\b/giu, "João Ednaldo")
    .replace(/\bBRASILIA\b/giu, "Brasília")
    .replace(/\bINTANHY\b/giu, "Itanhy")
    .replace(/\bSANTANA\s+DE\s+S[ÃA]O\s+FRANCISCO\b/giu, "Santana do São Francisco")
    .replace(/\bNOSSA\s+SENHORA\s+DE\s+SOCORRO\b/giu, "Nossa Senhora do Socorro")
    .replace(/\bSEMI\s+[ÁA]RIDO\b/giu, "Semiárido")
    .replace(/\bCASA\s+CAIDA\b/giu, "Casa Caída")
    .replace(/\bN\.?\s*SRA\.?\s+DA\s+DORES\b/giu, "Nossa Senhora das Dores");
}

export function deriveLocality(
  ref: string | null | undefined,
  deviceName?: string | null,
): string {
  let text = (ref ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "Sem localidade";

  // Região Metropolitana é um agrupamento próprio (não tem município explícito na ref).
  if (/^Regi[aã]o\s+Metropolitana\b/i.test(text)) return "Região Metropolitana";

  // Remove o prefixo "ID <n>", com separadores "|", "-", ":" ou o "I" romano.
  text = text.replace(/^ID\s*\d+[A-Za-z]?\s*(?:[|:.\-–—]\s*|I\s+)?/i, "").trim();
  if (!text) return "Sem localidade";

  // "Regional Norte - Poço Redondo / Chegada da Adutora..." -> usa o primeiro
  // trecho depois do hífen ("Poço Redondo").
  const regional = /^Regional\s+([\p{L}]+)\s*[-–—]\s*(.+)$/iu.exec(text);
  if (regional) {
    text = regional[2].trim();
  } else if (/^Regional\s+[\p{L}]+$/iu.test(text)) {
    return titleCase(text);
  }

  text = canonicalSpelling(text.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim());
  if (!text) return "Sem localidade";

  const clauses = text
    .split(/\s+[-–—]\s+|\s+\/\s+/)
    .map((clause) => stripUnitPrefixes(clause))
    .filter(Boolean);

  const picked = clauses.find((clause) => !GENERIC_CLAUSES.has(stripAccents(clause)));
  if (!picked) return "Sem localidade";

  if (/^(rua|avenida|av\.?|rodovia|pra[cç]a|travessa)\b/i.test(picked)) {
    return /^EPMAJU/i.test(deviceName ?? "") ? "Aracaju" : "Sem localidade";
  }

  // Agrupa Oviedo Teixeira / Oviedo Jusante / Oviedo Montante como "Oviedo".
  if (/^Oviedo\b/i.test(picked)) return "Oviedo";
  if (/^Nossa Senhora das Dores\b/i.test(picked)) return "Nossa Senhora das Dores";
  if (/^Regi[aã]o Metropolitana\b/i.test(picked)) return "Região Metropolitana";

  let cleaned = picked;
  let previous = "";
  while (cleaned !== previous) {
    previous = cleaned;
    cleaned = cleaned.replace(/\s+(?:\d+|[IVX]+)$/i, "").trim();
  }
  if (!cleaned) return "Sem localidade";

  return titleCase(cleaned);
}
