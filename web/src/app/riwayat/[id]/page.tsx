import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { createClient, currentUser } from "@/features/auth/supabase-server";
import { deleteScan, moveScan } from "@/features/fields/actions";
import { formatDate, signedUrls } from "@/features/fields/history";
import { isUuid } from "@/features/fields/save-request";
import { loadMessages } from "@/features/fields/saved-scan";
import { AiPanel } from "@/features/insight/ai-panel";
import type { Candidate } from "@/features/scan/inference";
import { CATALOG, CROP_NAME, confidenceWords } from "@/features/scan/catalog";
import { CandidateList } from "@/features/scan/result-panel";

export const metadata: Metadata = { title: "Detail scan | DaunSehat AI" };

export default function ScanDetailPage({ params }: PageProps<"/riwayat/[id]">) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-8 md:py-12">
      <p className="mb-6 text-sm">
        <Link href="/riwayat">Kembali ke riwayat</Link>
      </p>
      <Suspense fallback={<p className="text-muted">Memuat scan…</p>}>
        <ScanDetail params={params} />
      </Suspense>
    </main>
  );
}

type Row = {
  id: string;
  image_path: string;
  top3: Candidate[];
  unsure: boolean;
  model_version: string;
  captured_at: string;
  field_id: string | null;
  share_to_map: boolean;
};

async function ScanDetail({
  params,
}: Pick<PageProps<"/riwayat/[id]">, "params">) {
  if (!(await currentUser())) redirect("/masuk");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const [scan, fields] = await Promise.all([
    supabase
      .from("scans")
      .select(
        "id, image_path, top3, unsure, model_version, captured_at, field_id, share_to_map",
      )
      .eq("id", id)
      .maybeSingle<Row>(),
    supabase.from("fields").select("id, name, crop").order("created_at"),
  ]);
  if (!scan.data) notFound();
  const s = scan.data;
  const [urls, messages] = await Promise.all([
    signedUrls([s.image_path]),
    loadMessages(s.id),
  ]);
  const url = urls.get(s.image_path);
  const top = CATALOG[s.top3[0].classId];

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
      <div className="space-y-4">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed URL Supabase, berumur pendek
          <img
            src={url}
            alt={`Foto daun yang di-scan pada ${formatDate(s.captured_at)}`}
            width={512}
            height={512}
            className="aspect-square w-full rounded-card object-cover"
          />
        ) : (
          <div className="grid aspect-square w-full place-items-center rounded-card bg-paper-2 text-muted">
            Foto tidak tersedia.
          </div>
        )}
        <p className="text-sm text-muted">
          Difoto {formatDate(s.captured_at)}. Model{" "}
          <span className="num">{s.model_version}</span>.
          {s.share_to_map && " Dibagikan ke peta sebagai lokasi kasar."}
        </p>

        <form action={moveScan} className="space-y-2">
          <input type="hidden" name="id" value={s.id} />
          <label htmlFor="move-field" className="block font-medium text-ink">
            Lahan
          </label>
          <div className="flex flex-wrap gap-3">
            <select
              id="move-field"
              name="fieldId"
              defaultValue={s.field_id ?? ""}
              className="min-h-11 min-w-0 flex-1 rounded-card border border-rule-2 bg-paper px-3 text-ink"
            >
              <option value="">Tanpa lahan</option>
              {(fields.data ?? []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <button type="submit" className="btn">
              Pindahkan
            </button>
          </div>
        </form>

        <details>
          <summary className="cursor-pointer text-sm">Hapus scan ini</summary>
          <form action={deleteScan} className="space-y-2 pt-3">
            <input type="hidden" name="id" value={s.id} />
            <p className="text-sm text-muted">
              Foto, hasil, dan chat scan ini dihapus permanen.
            </p>
            <button type="submit" className="btn">
              Hapus permanen
            </button>
          </form>
        </details>
      </div>

      <div className="space-y-6">
        {s.unsure ? (
          <section className="rounded-card bg-clay p-5">
            <h1 className="text-3xl">Tidak yakin</h1>
            <p className="mt-2">
              AI tidak cukup yakin pada foto ini. Kandidatnya:
            </p>
          </section>
        ) : (
          <div>
            <p className="text-sm text-muted">
              {CROP_NAME[top.crop]},{" "}
              {confidenceWords(s.top3[0].prob).toLowerCase()}
            </p>
            <h1 className="mt-1 text-4xl">{top.name.id}</h1>
          </div>
        )}
        <CandidateList top3={s.top3} />
        {!s.unsure && (
          <article className="space-y-3">
            <h2 className="text-xl">Gejala</h2>
            <p>{top.symptoms.id}</p>
            <h2 className="text-xl">Yang bisa dilakukan</h2>
            <p>{top.action.id}</p>
          </article>
        )}
        <AiPanel source={{ kind: "saved", scanId: s.id, messages }} />
      </div>
    </div>
  );
}
