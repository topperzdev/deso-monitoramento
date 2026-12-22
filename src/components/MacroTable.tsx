"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import type { CommLevel, MacroTableRow } from "@/lib/types";

type FilterValue = "all" | CommLevel;
type SortKey =
  | "name"
  | "locality"
  | "municipality"
  | "ref"
  | "m3h"
  | "lps"
  | "mean_lps"
  | "mean_volume"
  | "last_com";
type SortDir = "asc" | "desc";
type ColumnKey =
  | "name"
  | "locality"
  | "municipality"
  | "ref"
  | "m3h"
  | "lps"
  | "mean_lps"
  | "mean_volume"
  | "last_com"
  | "comm"
  | "dashboard";
type ColumnFilters = Record<ColumnKey, string>;

const FILTERS: { value: FilterValue; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "ok", label: "Comunicando" },
  { value: "warn", label: "Atenção" },
  { value: "off", label: "Sem comunicação" },
];

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "m3h", label: "Vazão (m³/h)" },
  { value: "lps", label: "Vazão (l/s)" },
  { value: "mean_lps", label: "Média vazão 7d (l/s)" },
  { value: "mean_volume", label: "Média volume diária 7d (m³)" },
  { value: "last_com", label: "Última comunicação" },
  { value: "name", label: "Nome - Device" },
  { value: "locality", label: "Localidade" },
  { value: "municipality", label: "Município" },
  { value: "ref", label: "Referência" },
];

const COMM_BADGE: Record<CommLevel, { badge: string; dot: string }> = {
  ok: {
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dot: "bg-emerald-500",
  },
  warn: {
    badge: "bg-amber-50 text-amber-800 ring-amber-600/25",
    dot: "bg-amber-500",
  },
  off: {
    badge: "bg-rose-50 text-rose-700 ring-rose-600/20",
    dot: "bg-rose-500",
  },
};

const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

function createEmptyColumnFilters(): ColumnFilters {
  return {
    name: "",
    locality: "",
    municipality: "",
    ref: "",
    m3h: "",
    lps: "",
    mean_lps: "",
    mean_volume: "",
    last_com: "",
    comm: "",
    dashboard: "",
  };
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Quebra a busca em tokens e aplica as regras de "como as pessoas pesquisam":
 * - "ID 130" e "ID130" são tratados como "130" (o prefixo "ID" é um rótulo comum
 *   nas referências e não deve excluir medidores onde o número aparece no código,
 *   no nome do ponto ou no device_id — ex.: EPMSE167 / Macro_FTP_281303).
 * - Pontuação isolada ("-", ",", ";") é descartada.
 * - Se a busca for só "id", mantém o token para filtrar referências com "ID".
 */
export function tokenizeSearch(query: string): string[] {
  const raw = normalizeSearch(query)
    .split(/\s+/)
    .map((token) => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);

  const expanded: string[] = [];
  for (const token of raw) {
    const glued = /^id[:.-]?(\d+)$/.exec(token);
    if (glued) {
      expanded.push(glued[1]);
    } else {
      expanded.push(token);
    }
  }

  const withoutId = expanded.filter((token) => token !== "id");
  return withoutId.length > 0 ? withoutId : expanded;
}

function emptyLast(a: number | null, b: number | null, dir: SortDir): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1; // nulos sempre ao final, independentemente da direção
  if (b === null) return -1;
  return dir === "asc" ? a - b : b - a;
}

function defaultDirFor(key: SortKey): SortDir {
  return key === "name" || key === "locality" || key === "municipality" || key === "ref"
    ? "asc"
    : "desc";
}

function directionLabel(key: SortKey, dir: SortDir): string {
  if (key === "name" || key === "locality" || key === "municipality" || key === "ref") {
    return dir === "asc" ? "A → Z" : "Z → A";
  }
  if (key === "last_com") {
    return dir === "desc" ? "Mais recente" : "Mais antiga";
  }
  return dir === "desc" ? "Maior → menor" : "Menor → maior";
}

/** Texto normalizado de cada coluna para a busca individual (TagoIO style). */
function buildColumnHaystack(row: MacroTableRow): Record<ColumnKey, string> {
  return {
    name: normalizeSearch([row.display_name, row.device_id].join(" ")),
    locality: normalizeSearch(row.locality),
    municipality: normalizeSearch(row.municipality),
    ref: normalizeSearch(row.ref),
    m3h: normalizeSearch(`${row.flow_m3h_label} ${row.flow_m3h ?? ""}`),
    lps: normalizeSearch(`${row.flow_lps_label} ${row.flow_lps ?? ""}`),
    mean_lps: normalizeSearch(`${row.mean_lps_label} ${row.mean_lps ?? ""}`),
    mean_volume: normalizeSearch(`${row.mean_volume_label} ${row.mean_volume_m3 ?? ""}`),
    last_com: normalizeSearch(
      [
        row.last_com_abs_label,
        row.last_com_label,
        row.comm_note ?? "",
        row.last_com_title,
      ].join(" "),
    ),
    comm: normalizeSearch(row.comm_label),
    dashboard: normalizeSearch(row.dashboard_url ?? ""),
  };
}

export function MacroTable({ rows }: { rows: MacroTableRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterValue>("all");
  const [localityFilter, setLocalityFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("m3h");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [columnFilters, setColumnFilters] = useState<ColumnFilters>(() =>
    createEmptyColumnFilters(),
  );

  const filterCounts = useMemo(() => {
    const counts: Record<FilterValue, number> = {
      all: rows.length,
      ok: 0,
      warn: 0,
      off: 0,
    };
    for (const row of rows) counts[row.comm] += 1;
    return counts;
  }, [rows]);

  const localityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      counts.set(row.locality, (counts.get(row.locality) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([locality, count]) => ({ locality, count }))
      .sort((a, b) => collator.compare(a.locality, b.locality));
  }, [rows]);

  const visibleRows = useMemo(() => {
    const globalTokens = tokenizeSearch(search);
    const activeColumnFilters = (Object.keys(columnFilters) as ColumnKey[])
      .map((key) => ({
        key,
        tokens: normalizeSearch(columnFilters[key]).split(/\s+/).filter(Boolean),
      }))
      .filter((entry) => entry.tokens.length > 0);

    const filtered = rows.filter((row) => {
      if (filter !== "all" && row.comm !== filter) return false;
      if (localityFilter !== "all" && row.locality !== localityFilter) return false;

      if (globalTokens.length > 0) {
        const haystack = normalizeSearch(row.search);
        if (!globalTokens.every((token) => haystack.includes(token))) return false;
      }

      if (activeColumnFilters.length > 0) {
        const haystacks = buildColumnHaystack(row);
        for (const { key, tokens } of activeColumnFilters) {
          const haystack = haystacks[key];
          if (!tokens.every((token) => haystack.includes(token))) return false;
        }
      }

      return true;
    });

    const direction = sortDir === "asc" ? 1 : -1;
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      let diff = 0;
      switch (sortKey) {
        case "lps":
          diff = emptyLast(a.flow_lps, b.flow_lps, sortDir);
          break;
        case "m3h":
          diff = emptyLast(a.flow_m3h, b.flow_m3h, sortDir);
          break;
        case "mean_lps":
          diff = emptyLast(a.mean_lps, b.mean_lps, sortDir);
          break;
        case "mean_volume":
          diff = emptyLast(a.mean_volume_m3, b.mean_volume_m3, sortDir);
          break;
        case "last_com":
          diff = emptyLast(a.last_com_ts, b.last_com_ts, sortDir);
          break;
        case "locality":
          diff = collator.compare(a.locality, b.locality) * direction;
          break;
        case "municipality":
          diff = collator.compare(a.municipality, b.municipality) * direction;
          break;
        case "ref":
          diff = collator.compare(a.ref, b.ref) * direction;
          break;
        case "name":
        default:
          diff = collator.compare(a.display_name, b.display_name) * direction;
          break;
      }
      if (diff !== 0) return diff;
      const tie = collator.compare(a.display_name, b.display_name);
      if (tie !== 0) return tie;
      return a.device_id.localeCompare(b.device_id);
    });

    return sorted;
  }, [rows, search, filter, localityFilter, columnFilters, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(defaultDirFor(key));
    }
  }

  function toggleSortDirection() {
    setSortDir((current) => (current === "asc" ? "desc" : "asc"));
  }

  function handleSortKeyChange(next: SortKey) {
    setSortKey(next);
    setSortDir(defaultDirFor(next));
  }

  function setColumnFilter(key: ColumnKey, value: string) {
    setColumnFilters((current) => ({ ...current, [key]: value }));
  }

  function clearFilters() {
    setSearch("");
    setFilter("all");
    setLocalityFilter("all");
    setColumnFilters(createEmptyColumnFilters());
  }

  const hasActiveFilters =
    search.trim() !== "" ||
    filter !== "all" ||
    localityFilter !== "all" ||
    Object.values(columnFilters).some((value) => value.trim() !== "");

  const headerCellClass =
    "whitespace-nowrap px-3 py-2.5 align-top text-[11px] font-semibold uppercase tracking-wider text-slate-500";

  function columnSearchInput(filterKey: ColumnKey, filterLabel: string) {
    return (
      <input
        type="search"
        value={columnFilters[filterKey]}
        onChange={(event) => setColumnFilter(filterKey, event.target.value)}
        placeholder="Buscar"
        aria-label={filterLabel}
        autoComplete="off"
        spellCheck={false}
        className="mt-2 h-7 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 text-left text-[11px] font-normal normal-case tracking-normal text-slate-700 placeholder:text-slate-400 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
      />
    );
  }

  function sortHeader(
    key: SortKey,
    label: string,
    align: "left" | "right",
    filterKey: ColumnKey,
    filterLabel: string,
  ) {
    const active = sortKey === key;
    const ariaSort = active ? (sortDir === "asc" ? "ascending" : "descending") : "none";
    return (
      <th scope="col" aria-sort={ariaSort} className={headerCellClass}>
        <div className={align === "right" ? "flex justify-end" : "flex justify-start"}>
          <button
            type="button"
            onClick={() => toggleSort(key)}
            className={[
              "inline-flex items-center gap-1 rounded transition-colors hover:text-petrol-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600",
              active ? "text-petrol-800" : "",
            ].join(" ")}
          >
            <span>{label}</span>
            <span
              aria-hidden="true"
              className={[
                "text-xs leading-none",
                active ? "text-petrol-600" : "text-slate-300",
              ].join(" ")}
            >
              {active ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
            </span>
          </button>
        </div>
        {columnSearchInput(filterKey, filterLabel)}
      </th>
    );
  }

  function plainHeader(
    label: string,
    align: "left" | "right",
    filterKey: ColumnKey,
    filterLabel: string,
  ) {
    return (
      <th scope="col" className={headerCellClass}>
        <div className={align === "right" ? "flex justify-end" : "flex justify-start"}>
          <span className="inline-block py-1">{label}</span>
        </div>
        {columnSearchInput(filterKey, filterLabel)}
      </th>
    );
  }

  return (
    <section
      aria-labelledby="macro-table-title"
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]"
    >
      <div className="border-b border-slate-100 px-4 pb-4 pt-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 id="macro-table-title" className="text-base font-bold tracking-tight text-petrol-900 sm:text-lg">
              Macromedidores
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs text-slate-500 sm:text-sm">
              Clique em um medidor para abrir os gráficos. Filtre por localidade e situação, use a
              busca geral ou a busca de cada coluna e ordene como preferir.
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <label htmlFor="macro-search" className="sr-only">
              Buscar medidor por ID, código, referência, ponto ou município
            </label>
            <svg
              aria-hidden="true"
              width="16"
              height="16"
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
              id="macro-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por ID, código, referência, ponto ou município…"
              autoComplete="off"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-9 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
              >
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex min-w-0 flex-1 flex-col gap-1 sm:max-w-[320px]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Localidade
            </span>
            <select
              value={localityFilter}
              onChange={(event) => setLocalityFilter(event.target.value)}
              aria-label="Filtrar por localidade"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-800 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
            >
              <option value="all">Todas as localidades ({rows.length})</option>
              {localityOptions.map((option) => (
                <option key={option.locality} value={option.locality}>
                  {option.locality} ({option.count})
                </option>
              ))}
            </select>
          </label>

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Ordenar por
            </span>
            <div className="flex gap-2">
              <label htmlFor="macro-sort" className="sr-only">
                Ordenar os medidores por
              </label>
              <select
                id="macro-sort"
                value={sortKey}
                onChange={(event) => handleSortKeyChange(event.target.value as SortKey)}
                className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-800 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={toggleSortDirection}
                title="Inverter direção da ordenação"
                aria-label={`Inverter direção da ordenação (${directionLabel(sortKey, sortDir)})`}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-petrol-800 transition hover:border-cyan-300 hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
              >
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M8 4v16" />
                  <path d="m4 8 4-4 4 4" />
                  <path d="M16 20V4" />
                  <path d="m12 16 4 4 4-4" />
                </svg>
                <span>{directionLabel(sortKey, sortDir)}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filtrar por situação de comunicação"
            className="flex flex-wrap items-center gap-2"
          >
            {FILTERS.map((item) => {
              const active = filter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(item.value)}
                  className={[
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600",
                    active
                      ? "bg-petrol-800 text-white shadow-sm ring-1 ring-petrol-800"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-petrol-800",
                  ].join(" ")}
                >
                  <span>{item.label}</span>
                  <span
                    className={[
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
                      active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500",
                    ].join(" ")}
                  >
                    {filterCounts[item.value]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 lg:justify-end">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-petrol-700 underline-offset-4 transition hover:bg-slate-100 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
              >
                Limpar filtros
              </button>
            ) : null}
            <p className="text-xs text-slate-500" aria-live="polite">
              Exibindo <strong className="font-semibold text-slate-700">{visibleRows.length}</strong> de{" "}
              <strong className="font-semibold text-slate-700">{rows.length}</strong> medidores
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1740px] border-collapse text-left text-sm">
          <thead className="bg-slate-50/80">
            <tr>
              {sortHeader("name", "Nome - Device", "left", "name", "Buscar por nome, código ou ponto")}
              {sortHeader("locality", "Localidade", "left", "locality", "Buscar por localidade")}
              {sortHeader(
                "municipality",
                "Município",
                "left",
                "municipality",
                "Buscar por município",
              )}
              {sortHeader("ref", "Referência", "left", "ref", "Buscar por referência")}
              {sortHeader("m3h", "Vazão (m³/h)", "right", "m3h", "Buscar por vazão em m³/h")}
              {sortHeader("lps", "Vazão (l/s)", "right", "lps", "Buscar por vazão em l/s")}
              {sortHeader(
                "mean_lps",
                "Média vazão 7d (l/s)",
                "right",
                "mean_lps",
                "Buscar por média de vazão dos últimos 7 dias",
              )}
              {sortHeader(
                "mean_volume",
                "Média volume diária 7d (m³)",
                "right",
                "mean_volume",
                "Buscar por média de volume diária dos últimos 7 dias",
              )}
              {sortHeader("last_com", "Última Comunicação", "left", "last_com", "Buscar por última comunicação")}
              {plainHeader("Situação", "left", "comm", "Buscar por situação de comunicação")}
              {plainHeader("Dashboard", "right", "dashboard", "Buscar por link do dashboard")}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-14 text-center">
                  <p className="text-sm font-semibold text-slate-700">
                    {rows.length === 0
                      ? "Nenhum medidor encontrado no banco."
                      : "Nenhum medidor corresponde à busca e aos filtros atuais."}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {rows.length === 0
                      ? "Execute o workflow “Ingest Iguá → Supabase” para popular os dados."
                      : "Tente outro termo ou limpe os filtros."}
                  </p>
                  {rows.length > 0 ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-4 inline-flex items-center rounded-lg bg-petrol-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-petrol-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
                    >
                      Limpar filtros
                    </button>
                  ) : null}
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => {
                const badge = COMM_BADGE[row.comm];
                const isAdjusted = row.geo_status === "adjusted";
                const isMissing = row.geo_status === "missing";

                return (
                  <tr
                    key={row.device_id}
                    tabIndex={0}
                    onClick={() => router.push(row.href)}
                    onKeyDown={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        (event.key === "Enter" || event.key === " ")
                      ) {
                        event.preventDefault();
                        router.push(row.href);
                      }
                    }}
                    className="cursor-pointer border-t border-slate-100 align-top transition-colors hover:bg-cyan-50/50 focus-visible:bg-cyan-50/60 focus-visible:outline-none"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={row.href}
                          onClick={(event) => event.stopPropagation()}
                          className="font-semibold text-petrol-900 underline-offset-4 transition-colors hover:text-petrol-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
                        >
                          {row.display_name}
                        </Link>
                        {isAdjusted || isMissing ? (
                          <span
                            title={row.geo_title}
                            className={[
                              "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset",
                              isAdjusted
                                ? "bg-amber-50 text-amber-800 ring-amber-600/25"
                                : "bg-rose-50 text-rose-700 ring-rose-600/20",
                            ].join(" ")}
                          >
                            {row.geo_label}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-400">{row.device_id}</p>
                    </td>

                    <td className="px-4 py-3.5">
                      <span className="block max-w-[170px] text-xs font-medium leading-snug text-slate-700">
                        {row.locality}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={[
                          "block max-w-[150px] text-xs font-medium leading-snug",
                          row.municipality === "Sem município" ? "text-slate-400" : "text-slate-700",
                        ].join(" ")}
                      >
                        {row.municipality}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="max-w-[260px] text-xs leading-snug text-slate-600">
                        {row.ref || "—"}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                      <span
                        className={
                          row.flow_m3h === null ? "text-slate-400" : "font-semibold text-slate-800"
                        }
                      >
                        {row.flow_m3h_label}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-800">
                      {row.flow_lps_label}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {row.mean_lps_label}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-700">
                      {row.mean_volume_label}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        title={row.last_com_title}
                        className={[
                          "block whitespace-nowrap text-xs font-medium",
                          row.comm_note
                            ? "text-sky-700"
                            : row.last_com_ts === null
                              ? "text-slate-400"
                              : "text-slate-700",
                        ].join(" ")}
                      >
                        {row.last_com_abs_label}
                      </span>
                      {row.last_com_ts !== null ? (
                        <span className="mt-0.5 block whitespace-nowrap text-[11px] text-slate-400">
                          {row.last_com_label}
                        </span>
                      ) : null}
                      {row.comm_note ? (
                        <span className="mt-0.5 block whitespace-nowrap text-[11px] font-medium text-sky-700">
                          {row.comm_note}
                        </span>
                      ) : null}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        title={row.comm_title}
                        className={[
                          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
                          badge.badge,
                        ].join(" ")}
                      >
                        <span className={["h-1.5 w-1.5 rounded-full", badge.dot].join(" ")} />
                        {row.comm_label}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      {row.dashboard_url ? (
                        <a
                          href={row.dashboard_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(event) => event.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-petrol-800 transition-colors hover:border-cyan-300 hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
                        >
                          Abrir
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M7 17 17 7" />
                            <path d="M8 7h9v9" />
                          </svg>
                        </a>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="space-y-1.5 border-t border-slate-100 bg-slate-50/60 px-4 py-3.5 text-xs leading-relaxed text-slate-500 sm:px-6">
        <p>
          <strong className="font-semibold text-slate-600">Filtros e ordenação:</strong> a busca geral
          pesquisa em todas as colunas (ID, código, referência, ponto, device_id, localidade e
          município) e se combina com o filtro de localidade, com os chips de situação e com a busca
          individual de cada coluna. A ordenação inicial é da maior para a menor vazão (m³/h); clique
          nos títulos ou use “Ordenar por” para mudar.
        </p>
        <p>
          <strong className="font-semibold text-slate-600">Município:</strong> resolvido pelo polígono
          oficial do IBGE (base do Mapa Hídrico de Sergipe) a partir das coordenadas em uso;
          medidores sem coordenadas válidas aparecem como “Sem município”.
        </p>
        <p>
          <strong className="font-semibold text-slate-600">Como os valores são calculados:</strong>{" "}
          <code className="font-mono text-[0.92em] text-slate-600">flow_rate.value</code> é sempre m³/h
          (o rótulo de unidade da fonte é inconsistente em parte dos registros); l/s = m³/h ÷ 3,6. A{" "}
          <em>Média vazão 7d (l/s)</em> é a média de 7 dias da fonte convertida para l/s (valor ÷ 3,6) e a{" "}
          <em>Média volume diária 7d</em> é o volume médio diário em m³. “—” indica valor ausente na
          fonte. Horários em America/Sao_Paulo.
        </p>
      </div>
    </section>
  );
}
