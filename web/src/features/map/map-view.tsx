"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import type { Map as MapLibre } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { toGeoJson, type MapCell } from "./map-data";

// Tile gratis tanpa API key (Docs/architecture.md §2). Bila gagal dimuat, daftar di bawah peta tetap ada.
const STYLE = "https://tiles.openfreemap.org/styles/positron";
const STYLE_DARK = "https://tiles.openfreemap.org/styles/dark";
const INDONESIA_CENTER: [number, number] = [118, -2];

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; cells: MapCell[] };

/** Token warna (oklch) -> rgb() lewat canvas, karena parser warna MapLibre belum tentu mengenal oklch. */
function tokenRgb(name: string): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
}

const fmt = (x: number) =>
  x.toLocaleString("id-ID", { minimumFractionDigits: 2 });

/** Peta sebaran (F10): titik per sel grid 0,05°, ukurannya mengikuti jumlah laporan. */
export function MapView() {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [mapFailed, setMapFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/map")
      .then(async (res) => {
        const body = await res.json();
        if (!alive) return;
        if (!res.ok)
          return setState({
            kind: "error",
            message: body.message ?? "Peta gagal dimuat.",
          });
        setState({ kind: "ready", cells: body.cells });
      })
      .catch(
        () =>
          alive &&
          setState({
            kind: "error",
            message: navigator.onLine
              ? "Peta gagal dimuat. Coba lagi sebentar lagi."
              : "Peta butuh koneksi internet.",
          }),
      );
    return () => {
      alive = false;
    };
  }, []);

  const cells = state.kind === "ready" ? state.cells : undefined;
  const empty = cells?.length === 0;

  useEffect(() => {
    // Tanpa sel, MapLibre (~800 KB JS) tidak dimuat sama sekali: peta kosong tidak memberi informasi.
    if (!cells?.length || !box.current) return;
    let map: MapLibre | undefined;
    let cancelled = false;
    import("maplibre-gl")
      .then(({ default: maplibre }) => {
        if (cancelled || !box.current) return;
        map = new maplibre.Map({
          container: box.current,
          style: matchMedia("(prefers-color-scheme: dark)").matches
            ? STYLE_DARK
            : STYLE,
          center: INDONESIA_CENTER,
          zoom: 3.6,
          attributionControl: { compact: true },
          cooperativeGestures: true,
        });
        map.addControl(
          new maplibre.NavigationControl({ showCompass: false }),
          "top-right",
        );
        map.on("error", (e) => {
          // Tile gagal (mis. offline) tidak menghentikan halaman; daftar tetap tampil.
          if (!map?.loaded()) setMapFailed(true);
          console.warn("maplibre", e.error?.message);
        });
        map.on("load", () => {
          if (!map) return;
          map.addSource("cells", { type: "geojson", data: toGeoJson(cells) });
          map.addLayer({
            id: "cells",
            type: "circle",
            source: "cells",
            paint: {
              "circle-color": tokenRgb("--color-unsure"),
              "circle-opacity": 0.7,
              "circle-stroke-color": tokenRgb("--color-paper"),
              "circle-stroke-width": 1.5,
              "circle-radius": [
                "interpolate",
                ["linear"],
                ["get", "reports"],
                3,
                7,
                50,
                22,
              ],
            },
          });
          const popup = new maplibre.Popup({ closeButton: false });
          map.on("click", "cells", (e) => {
            const f = e.features?.[0];
            if (!f || f.geometry.type !== "Point") return;
            const [lng, lat] = f.geometry.coordinates;
            popup
              .setLngLat([lng, lat])
              .setText(
                `${f.properties.top}: ${f.properties.reports} laporan di sekitar ${fmt(lat)}; ${fmt(lng)}`,
              )
              .addTo(map!);
          });
        });
      })
      .catch(() => setMapFailed(true));
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [cells]);

  return (
    <div className="space-y-6">
      {/* Ukuran kotak tetap sejak awal, jadi hasil fetch tidak menggeser halaman. */}
      <div
        ref={box}
        role={empty ? undefined : "img"}
        aria-label={
          empty
            ? undefined
            : "Peta sebaran penyakit daun di Indonesia. Rincian yang sama ada di daftar di bawah peta."
        }
        className={`grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-card bg-paper-2 md:aspect-[16/9] ${mapFailed ? "hidden" : ""}`}
      >
        {state.kind === "loading" && (
          <p className="text-muted">Memuat data peta…</p>
        )}
        {empty && (
          <p className="max-w-prose p-4 text-center">
            Belum ada wilayah dengan laporan dari sedikitnya tiga pengguna dalam
            90 hari terakhir.
          </p>
        )}
      </div>
      {mapFailed && (
        <p className="text-sm text-muted">
          Gambar peta tidak bisa dimuat. Daftar di bawah tetap berisi data yang
          sama.
        </p>
      )}
      {state.kind === "error" && (
        <p role="alert" className="rounded-card bg-clay p-4">
          {state.message}
        </p>
      )}
      {cells && cells.length > 0 && (
        <section aria-labelledby="cells-title" className="space-y-3">
          <h2 id="cells-title" className="text-2xl">
            Wilayah dengan laporan terbanyak
          </h2>
          <ol className="divide-y divide-rule border-y border-rule">
            {cells.slice(0, 20).map((c) => (
              <li key={`${c.lat},${c.lng}`} className="py-3">
                <p className="font-medium text-ink">
                  Sekitar <span className="num">{fmt(c.lat)}</span>;{" "}
                  <span className="num">{fmt(c.lng)}</span>
                </p>
                <p className="text-sm text-muted">
                  {c.diseases.map((d) => `${d.name} (${d.reports})`).join(", ")}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
