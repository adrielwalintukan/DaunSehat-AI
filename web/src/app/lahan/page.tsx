import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { createClient, currentUser } from "@/features/auth/supabase-server";
import { deleteField } from "@/features/fields/actions";
import { EditFieldForm, NewFieldForm } from "@/features/fields/field-forms";
import { CROP_NAME, type Crop } from "@/features/scan/catalog";

export const metadata: Metadata = { title: "Lahan | DaunSehat AI" };

export default function FieldsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-4 py-8 md:px-8 md:py-12">
      <div className="space-y-3">
        <h1 className="text-4xl md:text-5xl">Lahan</h1>
        <p className="max-w-prose">
          Kelompokkan scan per lahan untuk memantau perkembangan penyakit dari
          waktu ke waktu.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted">Memuat lahan…</p>}>
        <FieldList />
      </Suspense>
    </main>
  );
}

type Row = {
  id: string;
  name: string;
  crop: Crop;
  scans: { count: number }[];
};

async function FieldList() {
  if (!(await currentUser())) redirect("/masuk");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fields")
    .select("id, name, crop, scans(count)")
    .order("created_at", { ascending: true })
    .returns<Row[]>();
  if (error)
    return (
      <p role="alert" className="rounded-card bg-clay p-4">
        Lahan gagal dimuat. Muat ulang halaman ini.
      </p>
    );

  return (
    <>
      {data.length === 0 ? (
        <p className="rounded-card bg-paper-2 p-4">
          Belum ada lahan. Tambahkan satu di bawah.
        </p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {data.map((f) => (
            <li key={f.id} className="space-y-3 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <h2 className="text-xl">{f.name}</h2>
                  <p className="text-sm text-muted">
                    {CROP_NAME[f.crop]},{" "}
                    <span className="num">{f.scans[0]?.count ?? 0}</span> scan
                  </p>
                </div>
                <Link href={`/riwayat?lahan=${f.id}`} className="text-sm">
                  Lihat riwayat
                </Link>
              </div>
              <details className="space-y-3">
                <summary className="cursor-pointer text-sm">
                  Ubah atau hapus
                </summary>
                <div className="space-y-4 pt-3">
                  <EditFieldForm id={f.id} name={f.name} crop={f.crop} />
                  <form action={deleteField}>
                    <input type="hidden" name="id" value={f.id} />
                    <p className="mb-2 text-sm text-muted">
                      Scan di lahan ini tetap tersimpan tanpa lahan.
                    </p>
                    <button type="submit" className="btn">
                      Hapus lahan
                    </button>
                  </form>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="new-field" className="space-y-4">
        <h2 id="new-field" className="text-2xl">
          Tambah lahan
        </h2>
        <NewFieldForm />
      </section>
    </>
  );
}
