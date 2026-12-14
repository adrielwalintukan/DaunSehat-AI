import type { Metadata } from "next";

import { MapView } from "@/features/map/map-view";

export const metadata: Metadata = { title: "Peta sebaran | DaunSehat AI" };

export default function MapPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-8 md:px-8 md:py-12">
      <div className="max-w-prose space-y-3">
        <h1 className="text-4xl md:text-5xl">Peta sebaran</h1>
        <p>
          Penyakit yang dilaporkan pengguna dalam 90 hari terakhir. Lokasi
          dibulatkan ke kotak sekitar 5 km, dan satu penyakit baru tampil bila
          dilaporkan sedikitnya tiga orang berbeda di kotak yang sama.
        </p>
        <p className="font-caption text-sm text-muted">
          Laporan berasal dari tebakan AI dan bisa keliru. Gunakan sebagai tanda
          waspada, bukan kepastian.
        </p>
      </div>
      <MapView />
    </main>
  );
}
