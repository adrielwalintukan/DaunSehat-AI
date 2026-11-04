import type { Metadata } from "next";

import { METRICS, MODEL_CARD, pct } from "@/features/model/model-card";

export const metadata: Metadata = { title: "Tentang model | DaunSehat AI" };

// Sama dengan commit di MODEL_BASE (src/features/scan/inference.worker.ts).
const HF_COMMIT = "e90fea70fecf90e61f5c0066c75cf6a4ffccdef3";

const ROWS: [key: string, label: string][] = [
  ["test_plantvillage", "PlantVillage (foto lab)"],
  ["test_plantdoc", "PlantDoc (foto lapangan)"],
  ["test_rice_sethy", "Padi, Sethy"],
  ["test_rice_bd5", "Padi, BD5"],
  ["test_lab", "Gabungan uji lab"],
  ["test_field", "Gabungan uji lapangan"],
];

export default function AboutModelPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-10 px-4 py-8 md:px-8 md:py-12">
      <div className="space-y-3">
        <h1 className="text-4xl md:text-5xl">Tentang model</h1>
        <p>
          EfficientNet-B0 yang dilatih ulang untuk {MODEL_CARD.classes.length}{" "}
          kelas daun dan berjalan langsung di browser. Ukuran berkasnya{" "}
          <span className="num">
            {(MODEL_CARD.size_bytes / 1e6).toLocaleString("id-ID", {
              maximumFractionDigits: 1,
            })}{" "}
            MB
          </span>
          , diunduh saat scan pertama.
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="text-2xl">Akurasi pada set uji</h2>
        <p>
          Top-1: tebakan pertama benar. Top-3: jawaban benar ada di antara tiga
          kandidat.
        </p>
        <table className="w-full border-y border-rule text-left">
          <thead className="text-sm text-muted">
            <tr className="border-b border-rule">
              <th className="py-2 pr-4 font-medium">Set</th>
              <th className="py-2 pr-4 text-right font-medium">Foto</th>
              <th className="py-2 pr-4 text-right font-medium">Top-1</th>
              <th className="py-2 text-right font-medium">Top-3</th>
            </tr>
          </thead>
          <tbody className="num divide-y divide-rule">
            {ROWS.map(([key, label]) => (
              <tr key={key}>
                <td className="py-2 pr-4">{label}</td>
                <td className="py-2 pr-4 text-right">
                  {METRICS[key].n.toLocaleString("id-ID")}
                </td>
                <td className="py-2 pr-4 text-right">
                  {pct(METRICS[key].top1)}
                </td>
                <td className="py-2 text-right">{pct(METRICS[key].top3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl">Yang perlu diketahui</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Angka lapangan yang paling bisa dipegang adalah PlantDoc. Gabungan
            uji lapangan terangkat oleh BD5, yang fotonya sangat mirip dengan
            data latih.
          </li>
          <li>
            Model jauh lebih kuat di foto berlatar polos daripada di foto kebun.
            Versi berikutnya dilatih khusus untuk foto lapangan.
          </li>
          <li>
            Bila keyakinan teratas di bawah 50%, aplikasi menjawab &ldquo;Tidak
            yakin&rdquo; dan tidak menyebut nama penyakit.
          </li>
          <li>
            Heatmap menandai area yang paling memengaruhi tebakan, bukan batas
            bercak.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl">Data latih</h2>
        <ul className="divide-y divide-rule border-y border-rule">
          {MODEL_CARD.datasets.map((d) => (
            <li
              key={d.name}
              className="flex flex-wrap justify-between gap-x-4 py-2"
            >
              <a href={d.url}>{d.name}</a>
              <span className="text-sm text-muted">{d.license}</span>
            </li>
          ))}
        </ul>
        <p className="font-caption text-sm text-muted">
          Versi <span className="num">{MODEL_CARD.version}</span>, lisensi model{" "}
          {MODEL_CARD.license}.{" "}
          <a
            href={`https://huggingface.co/adrielwalintukan/daunsehat-effnetb0/tree/${HF_COMMIT}`}
          >
            Berkas model di Hugging Face
          </a>
        </p>
      </section>
    </main>
  );
}
