"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import type { CommLevel, MacroTableRow } from "@/lib/types";

type FilterValue = "all" | CommLevel;
type SortKey = "name" | "lps" | "m3h" | "pressure" | "last_com";
type SortDir = "asc" | "desc";

const FILTERS: { value: FilterValue; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "ok", label: "Comunicando" },
  { value: "warn", label: "Atenção" },
  { value: "off", label: "Sem comunicação" },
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

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function emptyLast(a: number | null, b: number | null, dir: SortDir): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1; // nulos sempre ao final, independentemente da direção
  if (b === null) return -1;
  return dir === "asc" ? a - b : b - a;
}

export function MacroTable({ rows }: { rows: MacroTableRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterValue>("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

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

  const visibleRows = useMemo(() => {
    const tokens = normalizeSearch(search).split(/\s+/).filter(Boolean);

    const filtered = rows.filter((row) => {
      if (filter !== "all" && row.comm !== filter) return false;
      if (tokens.length === 0) return true;
      const haystack = normalizeSearch(row.search);
      return tokens.every((token) => haystack.includes(token));
    });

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
        case "pressure":
          diff = emptyLast(a.pressure_mca, b.pressure_mca, sortDir);
          break;
        case "last_com":
          diff = emptyLast(a.last_com_ts, b.last_com_ts, sortDir);
          break;
        case "name":
        default:
          diff = collator.compare(a.device_name, b.device_name) * (sortDir === "asc" ? 1 : -1);
          break;
      }
      if (diff !== 0) return diff;
      return collator.compare(a.device_name, b.device_name);
    });

    return sorted;
  }, [rows, search, filter, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function clearFilters() {
    setSearch("");
    setFilter("all");
  }

  function sortHeader(key: SortKey, label: string, align: "left" | "right") {
    const active = sortKey === key;
    const ariaSort = active ? (sortDir === "asc" ? "ascending" : "descending") : "none";
    return (
      <th
        scope="col"
        aria-sort={ariaSort}
        className={[
          "whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500",
          align === "right" ? "text-right" : "text-left",
        ].join(" ")}
      >
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={[
            "inline-flex items-center gap-1 rounded transition-colors hover:text-petrol-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600",
            align === "right" ? "flex-row-reverse" : "",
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
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Clique em um medidor para abrir o histórico de vazão e a meta.
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <label htmlFor="macro-search" className="sr-only">
              Buscar medidor por código, referência ou ponto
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
              placeholder="Buscar código, referência ou ponto…"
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

          <p className="text-xs text-slate-500" aria-live="polite">
            Exibindo <strong className="font-semibold text-slate-700">{visibleRows.length}</strong> de{" "}
            <strong className="font-semibold text-slate-700">{rows.length}</strong> medidores
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-left text-sm">
          <thead className="bg-slate-50/80">
            <tr>
              {sortHeader("name", "Medidor", "left")}
              {sortHeader("lps", "Vazão (l/s)", "right")}
              {sortHeader("m3h", "Vazão (m³/h)", "right")}
              {sortHeader("pressure", "Pressão (mca)", "right")}
              {sortHeader("last_com", "Última comunicação", "left")}
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Situação
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                Geo
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-14 text-center">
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
                      <Link
                        href={row.href}
                        onClick={(event) => event.stopPropagation()}
                        className="font-semibold text-petrol-900 underline-offset-4 transition-colors hover:text-petrol-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
                      >
                        {row.device_name}
                      </Link>
                      <p className="mt-0.5 max-w-[330px] text-xs leading-snug text-slate-500">
                        {row.ref || "—"}
                      </p>
                      {row.point_name ? (
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                          Ponto: {row.point_name}
                        </p>
                      ) : null}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                      <span
                        className={
                          row.flow_lps === null
                            ? "text-slate-400"
                            : "font-medium text-slate-800"
                        }
                      >
                        {row.flow_lps_label}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                      <span
                        className={
                          row.flow_m3h === null
                            ? "text-slate-400"
                            : "font-medium text-slate-800"
                        }
                      >
                        {row.flow_m3h_label}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                      <span
                        className={
                          row.pressure_mca === null
                            ? "text-slate-400"
                            : "font-medium text-slate-800"
                        }
                      >
                        {row.pressure_label}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        title={row.last_com_title}
                        className={[
                          "whitespace-nowrap font-medium",
                          row.comm_note
                            ? "text-sky-700"
                            : row.last_com_ts === null
                              ? "text-slate-400"
                              : "text-slate-700",
                        ].join(" ")}
                      >
                        {row.last_com_label}
                      </span>
                      {row.comm_note ? (
                        <span className="mt-1 block whitespace-nowrap text-[11px] font-medium text-sky-700">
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

                    <td className="px-4 py-3.5">
                      {isAdjusted || isMissing ? (
                        <span
                          title={row.geo_title}
                          className={[
                            "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
                            isAdjusted
                              ? "bg-amber-50 text-amber-800 ring-amber-600/25"
                              : "bg-rose-50 text-rose-700 ring-rose-600/20",
                          ].join(" ")}
                        >
                          {row.geo_label}
                        </span>
                      ) : (
                        <span
                          title={row.geo_title}
                          className="text-[11px] font-semibold uppercase tracking-wide text-slate-400"
                        >
                          OK
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3.5 text-xs leading-relaxed text-slate-500 sm:px-6">
        As vazões são normalizadas a partir de <code className="font-mono text-[0.92em] text-slate-600">flow_rate</code>{" "}
        (valor + unidade originais; a fonte mistura l/s, m³/h e m3/h). O campo bruto{" "}
        <code className="font-mono text-[0.92em] text-slate-600">flow_rate_lps</code> do metadata não é
        utilizado. Valores ausentes aparecem como “—”. Datas em America/Sao_Paulo.
      </div>
    </section>
  );
}
