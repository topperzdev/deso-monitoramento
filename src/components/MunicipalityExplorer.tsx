"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import type {
  CommLevel,
  MunicipalityDeviceSummary,
  MunicipalityGroupSummary,
  MunicipalityGroupsData,
  MunicipalityPressureSummary,
  MunicipalityWaterPointSummary,
  WaterPointType,
} from "@/lib/types";
import {
  WATER_POINT_TYPES,
  WATER_POINT_TYPE_COLOR,
  WATER_POINT_TYPE_LABEL,
} from "@/lib/water-points";

type GroupFilter = "todos" | "com-medidores" | "com-pressao" | "com-pontos-hidricos" | "sem-municipio";

const FILTER_OPTIONS: { value: GroupFilter; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "com-medidores", label: "Com medidores" },
  { value: "com-pressao", label: "Com pressão" },
  { value: "com-pontos-hidricos", label: "Com pontos hídricos" },
  { value: "sem-municipio", label: "Sem município" },
];

const COMM_CHIP: Record<CommLevel, { dot: string; text: string; label: string }> = {
  ok: { dot: "bg-emerald-500", text: "text-emerald-700", label: "Comunicando" },
  warn: { dot: "bg-amber-500", text: "text-amber-700", label: "Atenção" },
  off: { dot: "bg-rose-500", text: "text-rose-700", label: "Sem comunicação" },
};

const COMM_ORDER: CommLevel[] = ["ok", "warn", "off"];

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function countWaterPointTypes(points: MunicipalityWaterPointSummary[]): Record<WaterPointType, number> {
  const counts: Record<WaterPointType, number> = {
    ETA: 0,
    UD: 0,
    CAPTACAO_SUPERFICIAL: 0,
    CAPTACAO_SUBTERRANEA: 0,
  };
  for (const point of points) counts[point.type] += 1;
  return counts;
}

function matchesFilter(group: MunicipalityGroupSummary, filter: GroupFilter): boolean {
  switch (filter) {
    case "com-medidores":
      return group.devices.length > 0;
    case "com-pressao":
      return group.pressures.length > 0;
    case "com-pontos-hidricos":
      return group.waterPoints.length > 0;
    case "sem-municipio":
      return group.municipalityId === null;
    default:
      return true;
  }
}

function DeviceRow({ device }: { device: MunicipalityDeviceSummary }) {
  const chip = COMM_CHIP[device.comm];
  return (
    <li>
      <Link
        href={device.href}
        className="flex flex-col gap-1.5 px-3 py-2.5 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-petrol-600 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
      >
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-petrol-800">{device.display_name}</span>
          <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{device.ref}</span>
        </span>
        <span className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1" title={device.comm_title}>
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${chip.dot}`} />
            <span className={`font-semibold ${chip.text}`}>{device.comm_label}</span>
          </span>
          <span title="Última comunicação">{device.last_com_label}</span>
          <span className="tabular-nums text-slate-600">
            <strong className="font-semibold text-petrol-900">{device.flow_lps_label}</strong> l/s
            <span className="text-slate-400"> · </span>
            {device.flow_m3h_label} m³/h
          </span>
        </span>
      </Link>
    </li>
  );
}

function PressureRow({ pressure }: { pressure: MunicipalityPressureSummary }) {
  return (
    <li>
      <Link
        href={pressure.href}
        className="flex flex-col gap-1.5 px-3 py-2.5 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-petrol-600 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
      >
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-petrol-800">{pressure.name}</span>
          <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{pressure.ref}</span>
        </span>
        <span className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full ring-1 ring-white"
              style={{ backgroundColor: pressure.marker_color }}
            />
            <strong className="tabular-nums font-semibold text-petrol-900">
              {pressure.pressure_label} mca
            </strong>
          </span>
          <span>{pressure.pressure_state_label}</span>
          <span title="Comunicação">{pressure.com_status_label}</span>
        </span>
      </Link>
    </li>
  );
}

function WaterPointRow({ waterPoint }: { waterPoint: MunicipalityWaterPointSummary }) {
  const color = WATER_POINT_TYPE_COLOR[waterPoint.type];
  const flowTitle =
    waterPoint.flowNominalSource === "design"
      ? "Capacidade de projeto (design_capacity_m3h)"
      : waterPoint.flowNominalSource === "flow"
        ? "Vazão informada (flow_rate_m3h)"
        : undefined;
  const flowSourceHint =
    waterPoint.flowNominalSource === "design"
      ? "projeto"
      : waterPoint.flowNominalSource === "flow"
        ? "informada"
        : null;

  return (
    <li className="flex items-start justify-between gap-3 bg-white px-3 py-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full ring-1 ring-white"
            style={{ backgroundColor: color }}
          />
          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            {waterPoint.typeLabel}
          </span>
          {!waterPoint.hasCoordinates ? (
            <span
              title="Este ponto não tem latitude/longitude válida no Mapa Hídrico e não aparece no mapa."
              className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500"
            >
              sem coordenadas no mapa
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 break-words text-xs font-medium leading-snug text-slate-800">
          {waterPoint.name}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
          {waterPoint.code && waterPoint.code !== waterPoint.name ? (
            <span className="font-mono text-[10px] text-slate-400">{waterPoint.code}</span>
          ) : null}
          <span>{waterPoint.status}</span>
        </p>
      </div>
      <div className="shrink-0 text-right">
        {waterPoint.flowNominalLabel ? (
          <>
            <span
              title={flowTitle}
              className="block whitespace-nowrap text-[11px] font-semibold tabular-nums text-petrol-900"
            >
              {waterPoint.flowNominalLabel} m³/h
            </span>
            <span className="block text-[10px] text-slate-400">vazão {flowSourceHint}</span>
          </>
        ) : (
          <span className="block whitespace-nowrap text-[11px] text-slate-400">
            Vazão não informada
          </span>
        )}
      </div>
    </li>
  );
}

function SectionTitle({ title, count }: { title: string; count: number }) {
  return (
    <h3 className="flex items-baseline gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
      {title}
      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none text-slate-600">
        {count}
      </span>
    </h3>
  );
}

export function MunicipalityExplorer({ data }: { data: MunicipalityGroupsData }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<GroupFilter>("todos");
  const [openKeys, setOpenKeys] = useState<Set<string>>(() => new Set());

  const indexed = useMemo(
    () =>
      data.groups.map((group) => ({
        group,
        haystack: normalizeSearch(
          [
            group.name,
            group.municipalityId ?? "",
            group.mesorregiao ?? "",
            group.microrregiao ?? "",
            ...group.devices.flatMap((device) => [device.display_name, device.ref]),
            ...group.pressures.flatMap((pressure) => [pressure.name, pressure.ref]),
            ...group.waterPoints.flatMap((point) => [point.name, point.code, point.typeLabel]),
          ].join(" "),
        ),
      })),
    [data.groups],
  );

  const tokens = useMemo(() => normalizeSearch(query).split(/\s+/).filter(Boolean), [query]);

  const filtered = useMemo(
    () =>
      indexed.filter(({ group, haystack }) => {
        if (!matchesFilter(group, filter)) return false;
        if (tokens.length === 0) return true;
        return tokens.every((token) => haystack.includes(token));
      }),
    [indexed, filter, tokens],
  );

  // Ao filtrar/buscar, abre automaticamente os grupos quando o resultado é curto.
  function syncAutoOpen(nextTokens: string[], nextFilter: GroupFilter) {
    if (nextTokens.length === 0 && nextFilter === "todos") return;
    const matches = indexed.filter(({ group, haystack }) => {
      if (!matchesFilter(group, nextFilter)) return false;
      return nextTokens.every((token) => haystack.includes(token));
    });
    if (matches.length === 0 || matches.length > 8) return;
    setOpenKeys((previous) => {
      const next = new Set(previous);
      let changed = false;
      for (const { group } of matches) {
        if (!next.has(group.key)) {
          next.add(group.key);
          changed = true;
        }
      }
      return changed ? next : previous;
    });
  }

  function handleQueryChange(nextQuery: string) {
    setQuery(nextQuery);
    syncAutoOpen(normalizeSearch(nextQuery).split(/\s+/).filter(Boolean), filter);
  }

  function handleFilterChange(nextFilter: GroupFilter) {
    setFilter(nextFilter);
    syncAutoOpen(tokens, nextFilter);
  }

  // Âncoras (#municipio-<id IBGE>) vindas das páginas de medidor, pressão e do mapa.
  useEffect(() => {
    function applyHash() {
      const raw = window.location.hash.replace(/^#/, "");
      if (!raw.startsWith("municipio-")) return;
      let target = raw.slice("municipio-".length);
      try {
        target = decodeURIComponent(target);
      } catch {
        // mantém o valor bruto
      }
      const match = data.groups.find(
        (group) => group.key === target || group.municipalityId === target,
      );
      if (!match) return;
      setQuery("");
      setFilter("todos");
      setOpenKeys((previous) => {
        if (previous.has(match.key)) return previous;
        const next = new Set(previous);
        next.add(match.key);
        return next;
      });
      window.requestAnimationFrame(() => {
        document
          .getElementById(`municipio-${match.key}`)
          ?.scrollIntoView({ block: "start", behavior: "smooth" });
      });
    }

    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [data.groups]);

  function toggleGroup(key: string, open: boolean) {
    setOpenKeys((previous) => {
      if (previous.has(key) === open) return previous;
      const next = new Set(previous);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  const groupsWithMunicipality = data.groups.filter((group) => group.municipalityId !== null).length;
  const resultIsSemMunicipioOnly =
    filtered.length > 0 && filtered.every(({ group }) => group.municipalityId === null);

  return (
    <div>
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)] sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="municipio-search"
              className="text-[10px] font-semibold uppercase tracking-[0.14em] text-petrol-700"
            >
              Buscar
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
                id="municipio-search"
                type="search"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                placeholder="Município, medidor, referência, ponto hídrico…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-petrol-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-petrol-200"
              />
            </div>
          </div>

          <div
            role="group"
            aria-label="Filtrar municípios"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FILTER_OPTIONS.map((option) => {
              const active = filter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleFilterChange(option.value)}
                  className={[
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600",
                    active
                      ? "border-petrol-800 bg-petrol-800 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-petrol-800",
                  ].join(" ")}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-slate-500" aria-live="polite">
          {filtered.length === 0 ? (
            "Nenhum município corresponde à busca."
          ) : (
            <>
              Exibindo{" "}
              <strong className="font-semibold text-petrol-900">{filtered.length}</strong>{" "}
              {filtered.length === 1 ? "grupo" : "grupos"}
              {resultIsSemMunicipioOnly
                ? ""
                : ` (${groupsWithMunicipality} ${groupsWithMunicipality === 1 ? "município" : "municípios"} de Sergipe e ${plural(data.groups.length - groupsWithMunicipality, "grupo", "grupos")} sem município)`}
              . Clique em um município para ver medidores, pontos de pressão e pontos hídricos.
            </>
          )}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-700">Nada encontrado</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            Tente outro nome de município, código de medidor ou nome de ponto hídrico, ou limpe os
            filtros.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("todos");
            }}
            className="mt-3 inline-flex items-center rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-petrol-800 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            Limpar busca e filtros
          </button>
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {filtered.map(({ group }) => {
            const open = openKeys.has(group.key);
            const typeCounts = countWaterPointTypes(group.waterPoints);
            const hasDevices = group.devices.length > 0;
            const hasPressures = group.pressures.length > 0;
            const hasWaterPoints = group.waterPoints.length > 0;
            const groupId = `municipio-${group.key}`;

            return (
              <li key={group.key}>
                <details
                  id={groupId}
                  open={open}
                  onToggle={(event) => toggleGroup(group.key, event.currentTarget.open)}
                  className="group scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)] open:border-petrol-200"
                >
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600 sm:px-5 [&::-webkit-details-marker]:hidden">
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition-colors group-open:bg-petrol-800 group-open:text-white"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="transition-transform group-open:rotate-90"
                      >
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-bold tracking-tight text-petrol-900">
                          {group.name}
                        </span>
                        {group.municipalityId ? (
                          <span className="font-mono text-[10px] text-slate-400">
                            IBGE {group.municipalityId}
                          </span>
                        ) : null}
                        {group.mesorregiao ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                            {group.mesorregiao}
                          </span>
                        ) : null}
                        {group.microrregiao ? (
                          <span className="hidden rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-400 ring-1 ring-inset ring-slate-200 md:inline">
                            {group.microrregiao}
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span>
                          {plural(group.devices.length, "medidor", "medidores")}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>
                          {plural(group.pressures.length, "ponto de pressão", "pontos de pressão")}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {hasWaterPoints ? (
                            WATER_POINT_TYPES.filter((type) => typeCounts[type] > 0).map((type) => (
                              <span key={type} className="inline-flex items-center gap-1">
                                <span
                                  aria-hidden="true"
                                  className="h-2 w-2 rounded-full ring-1 ring-white"
                                  style={{ backgroundColor: WATER_POINT_TYPE_COLOR[type] }}
                                />
                                {typeCounts[type]} {WATER_POINT_TYPE_LABEL[type]}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400">sem pontos hídricos</span>
                          )}
                        </span>
                      </span>
                    </span>

                    {hasDevices ? (
                      <span className="hidden shrink-0 items-center gap-2 sm:flex">
                        {COMM_ORDER.filter((level) => group.commCounts[level] > 0).map((level) => (
                          <span
                            key={level}
                            title={`${COMM_CHIP[level].label}: ${group.commCounts[level]}`}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-slate-500"
                          >
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 rounded-full ${COMM_CHIP[level].dot}`}
                            />
                            {group.commCounts[level]}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </summary>

                  <div className="space-y-4 border-t border-slate-100 px-4 py-4 sm:px-5">
                    {hasDevices ? (
                      <section aria-label={`Medidores em ${group.name}`}>
                        <SectionTitle title="Medidores" count={group.devices.length} />
                        <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80">
                          {group.devices.map((device) => (
                            <DeviceRow key={device.device_id} device={device} />
                          ))}
                        </ul>
                      </section>
                    ) : null}

                    {hasPressures ? (
                      <section aria-label={`Pontos de pressão em ${group.name}`}>
                        <SectionTitle title="Pontos de pressão" count={group.pressures.length} />
                        <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80">
                          {group.pressures.map((pressure) => (
                            <PressureRow key={pressure.device_id} pressure={pressure} />
                          ))}
                        </ul>
                      </section>
                    ) : null}

                    {hasWaterPoints ? (
                      <section aria-label={`Pontos hídricos em ${group.name}`}>
                        <SectionTitle
                          title="Pontos hídricos · Mapa Hídrico"
                          count={group.waterPoints.length}
                        />
                        <ul className="mt-2 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 sm:grid-cols-2">
                          {group.waterPoints.map((point) => (
                            <WaterPointRow key={point.id} waterPoint={point} />
                          ))}
                        </ul>
                      </section>
                    ) : null}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
