import { CATALOG } from "../scan/catalog";

export type MapRow = {
  grid_lat: number;
  grid_lng: number;
  class_key: string;
  reports: number;
  users: number;
};

export type MapCell = {
  lat: number;
  lng: number;
  reports: number;
  diseases: { key: string; name: string; reports: number }[];
};

const NAME = new Map(CATALOG.map((e) => [e.key, e.name.id]));

/** Satu titik per sel grid; penyakit di dalamnya diurutkan dari laporan terbanyak. */
export function toCells(rows: MapRow[]): MapCell[] {
  const cells = new Map<string, MapCell>();
  for (const r of rows) {
    const lat = Number(r.grid_lat);
    const lng = Number(r.grid_lng);
    const id = `${lat},${lng}`;
    let cell = cells.get(id);
    if (!cell) cells.set(id, (cell = { lat, lng, reports: 0, diseases: [] }));
    cell.reports += r.reports;
    cell.diseases.push({
      key: r.class_key,
      name: NAME.get(r.class_key) ?? r.class_key,
      reports: r.reports,
    });
  }
  const out = [...cells.values()];
  for (const c of out) c.diseases.sort((a, b) => b.reports - a.reports);
  return out.sort((a, b) => b.reports - a.reports);
}

/** GeoJSON titik untuk MapLibre; properti hanya agregat. */
export function toGeoJson(cells: MapCell[]) {
  return {
    type: "FeatureCollection" as const,
    features: cells.map((c) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [c.lng, c.lat] },
      properties: {
        reports: c.reports,
        top: c.diseases[0]?.name ?? "",
      },
    })),
  };
}
