"use client";

import "leaflet/dist/leaflet.css";

import L from "leaflet";
import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";

import type { MapDevicePoint, MapPressurePoint, MapWaterPoint, WaterPointType } from "@/lib/types";
import {
  WATER_POINT_TYPE_COLOR,
  WATER_POINT_TYPE_LABEL,
  WATER_POINT_TYPES,
} from "@/lib/water-points";

const DEFAULT_CENTER: [number, number] = [-10.6, -37.3];
const DEFAULT_ZOOM = 8;
const OSM_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const DEVICE_COLOR = "#0b3b4d";

/** Camadas do Mapa Hídrico visíveis por padrão: ETA e UD ligados; captações desligadas. */
const DEFAULT_WATER_POINT_VISIBILITY: Record<WaterPointType, boolean> = {
  ETA: true,
  UD: true,
  CAPTACAO_SUPERFICIAL: false,
  CAPTACAO_SUBTERRANEA: false,
};

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 11);
      return;
    }
    map.fitBounds(points, { padding: [40, 40], maxZoom: 12 });
  }, [map, points]);

  return null;
}

function toneFromMarkerColor(color: string): "green" | "amber" | "red" | "slate" {
  if (color === "#16a34a") return "green";
  if (color === "#d97706") return "amber";
  if (color === "#dc2626") return "red";
  return "slate";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Pino colorido com o rótulo de pressão sempre visível (ex.: "5.3 mca"),
 * âncora no centro do ponto colorido.
 */
function pressureIcon(color: string, label: string): L.DivIcon {
  return L.divIcon({
    className: "pressure-marker",
    html: `<span class="pressure-pin" style="--pin-color:${escapeHtml(color)}"><span class="pressure-pin-dot"></span><span class="pressure-pin-label">${escapeHtml(label)}</span></span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -12],
  });
}

const DETAIL_LINK_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  marginTop: 8,
  marginRight: 6,
  padding: "6px 10px",
  borderRadius: 8,
  backgroundColor: "#0b3b4d",
  color: "#ffffff",
  fontSize: 11,
  fontWeight: 600,
  textDecoration: "none",
  lineHeight: 1.2,
};

const POPUP_LINK_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  marginTop: 8,
  padding: "6px 10px",
  borderRadius: 8,
  border: "1px solid #cbd5e1",
  backgroundColor: "#ffffff",
  color: "#0b3b4d",
  fontSize: 11,
  fontWeight: 600,
  textDecoration: "none",
  lineHeight: 1.2,
};

export function MapView({
  devices,
  pressures,
  waterPoints = [],
}: {
  devices: MapDevicePoint[];
  pressures: MapPressurePoint[];
  waterPoints?: MapWaterPoint[];
}) {
  const [visibleTypes, setVisibleTypes] = useState<Record<WaterPointType, boolean>>(
    DEFAULT_WATER_POINT_VISIBILITY,
  );

  // Limites do mapa: pontos do RUN Iguá; se não houver, usa os pontos hídricos.
  const boundsPoints = useMemo<[number, number][]>(() => {
    const base: [number, number][] = [
      ...devices.map((device): [number, number] => [device.latitude, device.longitude]),
      ...pressures.map((pressure): [number, number] => [pressure.latitude, pressure.longitude]),
    ];
    if (base.length > 0) return base;
    return waterPoints.map((point): [number, number] => [point.latitude, point.longitude]);
  }, [devices, pressures, waterPoints]);

  const waterPointCounts = useMemo(() => {
    const counts: Record<WaterPointType, number> = {
      ETA: 0,
      UD: 0,
      CAPTACAO_SUPERFICIAL: 0,
      CAPTACAO_SUBTERRANEA: 0,
    };
    for (const point of waterPoints) counts[point.type] += 1;
    return counts;
  }, [waterPoints]);

  const visibleWaterPoints = useMemo(
    () => waterPoints.filter((point) => visibleTypes[point.type]),
    [waterPoints, visibleTypes],
  );

  const hasWaterPoints = waterPoints.length > 0;

  function toggleWaterPointType(type: WaterPointType) {
    setVisibleTypes((current) => ({ ...current, [type]: !current[type] }));
  }

  const toneCounts = { green: 0, amber: 0, red: 0, slate: 0 };
  for (const pressure of pressures) {
    toneCounts[toneFromMarkerColor(pressure.marker_color)] += 1;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(8,51,68,0.35)]">
      {hasWaterPoints ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-100 bg-white px-3 py-2.5 sm:px-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-petrol-700">
            Pontos hídricos · Mapa Hídrico
          </p>
          <div
            role="group"
            aria-label="Camadas de pontos hídricos do Mapa Hídrico"
            className="flex flex-wrap items-center gap-1.5"
          >
            {WATER_POINT_TYPES.map((type) => {
              const active = visibleTypes[type];
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleWaterPointType(type)}
                  title={`${active ? "Ocultar" : "Mostrar"} ${WATER_POINT_TYPE_LABEL[type]} no mapa`}
                  className={[
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600",
                    active
                      ? "border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300"
                      : "border-transparent bg-slate-100 text-slate-400 hover:bg-slate-200/70 hover:text-slate-500",
                  ].join(" ")}
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full ring-1 ring-white/80"
                    style={{
                      backgroundColor: active ? WATER_POINT_TYPE_COLOR[type] : "#cbd5e1",
                    }}
                  />
                  <span>{WATER_POINT_TYPE_LABEL[type]}</span>
                  <span
                    className={[
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
                      active ? "bg-slate-100 text-slate-600" : "bg-white/70 text-slate-400",
                    ].join(" ")}
                  >
                    {waterPointCounts[type]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="relative h-[560px] w-full bg-slate-100">
        <MapContainer
          center={DEFAULT_CENTER}
          zoom={DEFAULT_ZOOM}
          scrollWheelZoom
          className="h-full w-full"
        >
          <TileLayer url={OSM_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
          <FitBounds points={boundsPoints} />

          {visibleWaterPoints.map((point) => (
            <CircleMarker
              key={`water-${point.id}`}
              center={[point.latitude, point.longitude]}
              radius={5.5}
              pathOptions={{
                color: "#ffffff",
                weight: 1.25,
                fillColor: WATER_POINT_TYPE_COLOR[point.type],
                fillOpacity: 0.9,
              }}
            >
              <Popup minWidth={220} maxWidth={270}>
                <div style={{ fontFamily: "inherit", color: "#1e293b" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span
                      style={{
                        display: "inline-block",
                        width: 8,
                        height: 8,
                        borderRadius: 9999,
                        backgroundColor: WATER_POINT_TYPE_COLOR[point.type],
                      }}
                    />
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.08em",
                        color: "#64748b",
                      }}
                    >
                      {point.typeLabel}
                    </span>
                  </div>
                  <p style={{ margin: "4px 0 0", fontSize: 14, fontWeight: 700, color: "#083344" }}>
                    {point.name}
                  </p>
                  {point.code && point.code !== point.name ? (
                    <p
                      style={{
                        margin: "2px 0 0",
                        fontSize: 10.5,
                        color: "#64748b",
                        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                      }}
                    >
                      {point.code}
                    </p>
                  ) : null}

                  <div
                    style={{
                      marginTop: 8,
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "4px 12px",
                      fontSize: 11,
                    }}
                  >
                    <div>
                      <span style={{ color: "#64748b" }}>Status</span>
                      <br />
                      <span>{point.status}</span>
                    </div>
                    <div>
                      <span style={{ color: "#64748b" }}>Vazão nominal</span>
                      <br />
                      <span>{point.flowLabel ?? "—"}</span>
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <span style={{ color: "#64748b" }}>Município (Mapa Hídrico)</span>
                      <br />
                      <span>{point.municipalityName ?? "Não informado"}</span>
                    </div>
                  </div>

                  {point.municipalityId ? (
                    <Link
                      href={`/municipios#municipio-${point.municipalityId}`}
                      style={POPUP_LINK_STYLE}
                    >
                      Ver município
                    </Link>
                  ) : null}
                </div>
              </Popup>
            </CircleMarker>
          ))}

          {devices.map((device) => (
            <CircleMarker
              key={`device-${device.device_id}`}
              center={[device.latitude, device.longitude]}
              radius={7}
              pathOptions={{
                color: "#ffffff",
                weight: 1.5,
                fillColor: DEVICE_COLOR,
                fillOpacity: 0.92,
              }}
            >
              <Popup minWidth={220} maxWidth={270}>
                <div style={{ fontFamily: "inherit", color: "#1e293b" }}>
                  <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#083344" }}>
                    {device.device_name}
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: 11, lineHeight: 1.35, color: "#64748b" }}>
                    {device.ref || "—"}
                  </p>
                  {device.point_name ? (
                    <p style={{ margin: "2px 0 0", fontSize: 11, color: "#94a3b8" }}>
                      Ponto: {device.point_name}
                    </p>
                  ) : null}

                  <div
                    style={{
                      marginTop: 8,
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "4px 12px",
                      fontSize: 11,
                    }}
                  >
                    <div>
                      <span style={{ color: "#64748b" }}>Vazão</span>
                      <br />
                      <strong style={{ color: "#083344" }}>{device.flow_lps_label} l/s</strong>
                    </div>
                    <div>
                      <span style={{ color: "#64748b" }}>Equivalente</span>
                      <br />
                      <span>{device.flow_m3h_label} m³/h</span>
                    </div>
                    <div>
                      <span style={{ color: "#64748b" }}>Pressão</span>
                      <br />
                      <span>{device.pressure_label} mca</span>
                    </div>
                    <div>
                      <span style={{ color: "#64748b" }}>Geo</span>
                      <br />
                      <span>{device.geo_status === "adjusted" ? "ajustada" : "ok"}</span>
                    </div>
                  </div>

                  <Link href={device.href} style={DETAIL_LINK_STYLE}>
                    Ver detalhes do medidor
                  </Link>
                </div>
              </Popup>
            </CircleMarker>
          ))}

          {pressures.map((pressure) => (
            <Marker
              key={`pressure-${pressure.device_id}`}
              position={[pressure.latitude, pressure.longitude]}
              icon={pressureIcon(pressure.marker_color, pressure.pressure_short_label)}
              zIndexOffset={500}
            >
              <Popup minWidth={220} maxWidth={270}>
                <div style={{ fontFamily: "inherit", color: "#1e293b" }}>
                  <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#083344" }}>
                    {pressure.name}
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: 11, lineHeight: 1.35, color: "#64748b" }}>
                    {pressure.ref || "—"}
                  </p>

                  <div
                    style={{
                      marginTop: 8,
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "4px 12px",
                      fontSize: 11,
                    }}
                  >
                    <div>
                      <span style={{ color: "#64748b" }}>Pressão</span>
                      <br />
                      <strong style={{ color: "#083344" }}>{pressure.pressure_label} mca</strong>
                    </div>
                    <div>
                      <span style={{ color: "#64748b" }}>Mín. alarme</span>
                      <br />
                      <span>{pressure.min_label} mca</span>
                    </div>
                    <div>
                      <span style={{ color: "#64748b" }}>Estado</span>
                      <br />
                      <span>{pressure.pressure_state_label}</span>
                    </div>
                    <div>
                      <span style={{ color: "#64748b" }}>Comunicação</span>
                      <br />
                      <span>{pressure.com_status_label}</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center" }}>
                    <Link href={pressure.href} style={DETAIL_LINK_STYLE}>
                      Ver detalhes
                    </Link>
                    {pressure.link_dashboard ? (
                      <a
                        href={pressure.link_dashboard}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={POPUP_LINK_STYLE}
                      >
                        Abrir no RUN Iguá
                      </a>
                    ) : null}
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>

        <div className="pointer-events-none absolute right-3 top-3 z-[1000] w-[200px] rounded-xl border border-slate-200/80 bg-white/95 p-3 text-[11px] text-slate-600 shadow-[0_12px_32px_-16px_rgba(8,51,68,0.45)] backdrop-blur">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-petrol-700">
            Legenda
          </p>
          <ul className="mt-2 space-y-1.5">
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-petrol-800 ring-1 ring-white" />
                Macromedidores
              </span>
              <strong className="tabular-nums text-petrol-900">{devices.length}</strong>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#16a34a] ring-1 ring-white" />
                Pressão normal
              </span>
              <strong className="tabular-nums text-petrol-900">{toneCounts.green}</strong>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#d97706] ring-1 ring-white" />
                Pressão atenção
              </span>
              <strong className="tabular-nums text-petrol-900">{toneCounts.amber}</strong>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#dc2626] ring-1 ring-white" />
                Pressão alerta
              </span>
              <strong className="tabular-nums text-petrol-900">{toneCounts.red}</strong>
            </li>
            {toneCounts.slate > 0 ? (
              <li className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#64748b] ring-1 ring-white" />
                  Pressão sem estado
                </span>
                <strong className="tabular-nums text-petrol-900">{toneCounts.slate}</strong>
              </li>
            ) : null}
          </ul>
          {hasWaterPoints ? (
            <>
              <p className="mt-2.5 border-t border-slate-100 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-petrol-700">
                Mapa Hídrico
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {WATER_POINT_TYPES.filter((type) => waterPointCounts[type] > 0).map((type) => (
                  <li
                    key={`legend-${type}`}
                    className={[
                      "flex items-center justify-between gap-2",
                      visibleTypes[type] ? "" : "text-slate-400",
                    ].join(" ")}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-white"
                        style={{
                          backgroundColor: WATER_POINT_TYPE_COLOR[type],
                          opacity: visibleTypes[type] ? 1 : 0.35,
                        }}
                      />
                      {WATER_POINT_TYPE_LABEL[type]}
                    </span>
                    <strong className="tabular-nums text-petrol-900">
                      {waterPointCounts[type]}
                    </strong>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <p className="mt-2.5 border-t border-slate-100 pt-2 text-[10px] leading-snug text-slate-400">
            Clique nos pontos para ver os detalhes. Medidores sem geo válida não aparecem. Pinos de
            pressão mostram a leitura em mca.
            {hasWaterPoints
              ? " Pontos hídricos: use os filtros acima do mapa para exibir ou ocultar cada tipo (captações começam ocultas)."
              : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
