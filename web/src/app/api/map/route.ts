import { connection } from "next/server";

import { toCells } from "@/features/map/map-data";
import { loadMapRows } from "@/features/map/load";

/** Agregat peta publik (Docs/architecture.md §5), di-cache 10 menit di CDN. */
export async function GET() {
  await connection(); // data hidup, bukan hasil prerender saat build
  const rows = await loadMapRows();
  if (!rows)
    return Response.json(
      { code: "map_unavailable", message: "Peta belum tersedia." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  return Response.json(
    { cells: toCells(rows), updatedAt: new Date().toISOString() },
    {
      headers: {
        "Cache-Control":
          "public, max-age=60, s-maxage=600, stale-while-revalidate=600",
      },
    },
  );
}
