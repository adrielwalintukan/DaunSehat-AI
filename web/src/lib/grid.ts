// Grid lokasi peta (Docs/security-privacy.md): koordinat GPS asli dibulatkan di browser dan tidak pernah dikirim.

export const GRID_STEP = 0.05; // derajat, sekitar 5,5 km

/** Batas kasar wilayah Indonesia, sama dengan check constraint di tabel scans. */
export const INDONESIA = { minLat: -11, maxLat: 6, minLng: 95, maxLng: 141 };

export type Grid = { lat: number; lng: number };

/** Bulatkan ke titik grid terdekat, dua angka desimal (kelipatan 0,05). */
export function snapToGrid(lat: number, lng: number): Grid {
  const snap = (x: number) =>
    Number((Math.round(x / GRID_STEP) * GRID_STEP).toFixed(2));
  return { lat: snap(lat), lng: snap(lng) };
}

/** Server memeriksa ulang: kelipatan 0,05 persis dan di dalam Indonesia. */
export function isValidGrid(g: { lat: unknown; lng: unknown }): g is Grid {
  const ok = (x: unknown) =>
    typeof x === "number" &&
    Number.isFinite(x) &&
    Math.abs(Math.round(x * 100) - x * 100) < 1e-6 &&
    Math.round(x * 100) % 5 === 0;
  if (!ok(g.lat) || !ok(g.lng)) return false;
  const { lat, lng } = g as Grid;
  return (
    lat >= INDONESIA.minLat &&
    lat <= INDONESIA.maxLat &&
    lng >= INDONESIA.minLng &&
    lng <= INDONESIA.maxLng
  );
}
