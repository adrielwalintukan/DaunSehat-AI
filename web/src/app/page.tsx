import Link from "next/link";

import { HeroDemo } from "@/features/landing/hero-demo";
import { METRICS, pct } from "@/features/model/model-card";
import { SAMPLES } from "@/features/samples/samples";
import { CATALOG, CROP_NAME, type Crop } from "@/features/scan/catalog";

const CROPS = Object.keys(CROP_NAME) as Crop[];
const SAMPLES_RIGHT = SAMPLES.filter(
  (s) => s.top3[0].classId === s.expected,
).length;

const STEPS = [
  ["Potret satu daun", "Cahaya terang, daun memenuhi bingkai."],
  [
    "Dianalisis di HP",
    "Model berjalan di browser, jadi foto tidak dikirim ke server.",
  ],
  [
    "Baca hasilnya",
    "Tiga kemungkinan teratas, heatmap, dan langkah penanganan. Bila ragu, AI menjawab “Tidak yakin”.",
  ],
];

export default function Home() {
  return (
    <main className="flex-1">
      <section className="mx-auto grid w-full max-w-5xl items-start gap-10 px-4 pt-6 pb-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-14 md:px-8 md:pt-10">
        <div className="space-y-5 md:pt-16">
          <h1 className="text-5xl md:text-6xl">
            Foto satu daun, kenali penyakitnya
          </h1>
          <p className="max-w-prose text-lg">
            AI di HP Anda menebak penyakit daun padi, jagung, tomat, kentang,
            dan cabai, lalu menandai bagian daun yang paling ia perhatikan.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/scan" className="btn btn-primary no-underline">
              Coba scan
            </Link>
            <Link href="/scan#contoh" className="btn no-underline">
              Lihat contoh
            </Link>
          </div>
        </div>
        <HeroDemo />
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 py-12 md:px-8">
        <h2 className="text-3xl">Cara kerja</h2>
        <ol className="mt-6 divide-y divide-rule border-y border-rule">
          {STEPS.map(([title, text]) => (
            <li
              key={title}
              className="grid gap-1 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8"
            >
              <span className="font-medium text-ink">{title}</span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 py-12 md:px-8">
        <h2 className="text-3xl">Yang bisa dikenali</h2>
        <dl className="mt-6 divide-y divide-rule border-y border-rule">
          {CROPS.map((crop) => (
            <div
              key={crop}
              className="grid gap-1 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8"
            >
              <dt className="font-medium text-ink">{CROP_NAME[crop]}</dt>
              <dd>
                {CATALOG.filter((c) => c.crop === crop)
                  .map((c) => c.name.id)
                  .join(", ")}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-clay">
        <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-12 md:px-8">
          <h2 className="text-3xl">Seberapa bisa dipercaya</h2>
          <p className="max-w-prose">
            Pada foto lab PlantVillage, tebakan teratas benar{" "}
            <span className="num">{pct(METRICS.test_plantvillage.top1)}</span>.
            Pada foto lapangan PlantDoc hanya{" "}
            <span className="num">{pct(METRICS.test_plantdoc.top1)}</span>, dan
            dari <span className="num">{SAMPLES.length}</span> foto contoh
            Wikimedia Commons, <span className="num">{SAMPLES_RIGHT}</span> yang
            benar. Anggap hasilnya petunjuk awal, bukan diagnosis.
          </p>
          <p>
            <Link href="/tentang-model">Angka lengkap di Tentang model</Link>
          </p>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-5xl space-y-3 px-4 py-10 text-sm text-muted md:px-8">
        <p>
          Hasil DaunSehat AI bukan diagnosis pasti. Untuk serangan berat atau
          pemakaian pestisida, tanyakan penyuluh pertanian (PPL) setempat.
        </p>
        <p className="font-caption">
          Foto contoh dari Wikimedia Commons:{" "}
          {SAMPLES.map((s, i) => (
            <span key={s.id}>
              {i > 0 && "; "}
              {s.credit.author} (<a href={s.credit.page}>{s.credit.license}</a>)
            </span>
          ))}
          .
        </p>
      </footer>
    </main>
  );
}
