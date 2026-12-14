"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { Prediction } from "@/features/scan/use-classifier";

import { CROP_NAME, type Crop } from "../scan/catalog";

type Field = { id: string; name: string; crop: Crop };

type Status =
  | { kind: "loading" }
  | { kind: "guest" }
  | { kind: "unavailable" }
  | { kind: "ready" }
  | { kind: "saving" }
  | { kind: "saved"; id: string }
  | { kind: "error"; message: string };

export type SaveInput = {
  id: string;
  prediction: Pick<Prediction, "top3" | "unsure" | "modelVersion">;
  photo: Blob;
  fieldId: string | null;
  capturedAt: string;
};

/** Kirim satu scan ke /api/scans. Dipakai panel ini dan (nanti) antrean offline. */
export async function postScan(input: SaveInput): Promise<Response> {
  const form = new FormData();
  form.set("id", input.id);
  form.set("photo", input.photo, `${input.id}.jpg`);
  form.set(
    "result",
    JSON.stringify({
      top3: input.prediction.top3,
      unsure: input.prediction.unsure,
      modelVersion: input.prediction.modelVersion,
    }),
  );
  form.set("fieldId", input.fieldId ?? "");
  form.set("capturedAt", input.capturedAt);
  form.set("shareToMap", "false");
  return fetch("/api/scans", { method: "POST", body: form });
}

/** "Simpan ke riwayat" di bawah hasil scan (F9). Tamu diarahkan ke Masuk; scan tetap bisa dipakai tanpa akun. */
export function SavePanel({
  prediction,
  photoUrl,
}: {
  prediction: Prediction;
  photoUrl: string;
}) {
  const [status, setStatus] = useState<Status>({ kind: "loading" });
  const [fields, setFields] = useState<Field[]>([]);
  const [fieldId, setFieldId] = useState("");
  // id dan waktu dibuat sekali per hasil, supaya tombol yang ditekan dua kali tidak membuat dua scan.
  const [id] = useState(() => crypto.randomUUID());
  const [capturedAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    let alive = true;
    fetch("/api/fields")
      .then(async (res) => {
        if (!alive) return;
        if (res.status === 401) return setStatus({ kind: "guest" });
        if (!res.ok) return setStatus({ kind: "unavailable" });
        const body = (await res.json()) as { fields: Field[] };
        if (!alive) return;
        setFields(body.fields);
        setStatus({ kind: "ready" });
      })
      .catch(() => alive && setStatus({ kind: "unavailable" }));
    return () => {
      alive = false;
    };
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus({ kind: "saving" });
    try {
      const photo = await (await fetch(photoUrl)).blob();
      const res = await postScan({
        id,
        prediction,
        photo,
        fieldId: fieldId || null,
        capturedAt,
      });
      if (res.ok) return setStatus({ kind: "saved", id });
      const body = (await res.json().catch(() => ({}))) as {
        message?: string;
      };
      setStatus({
        kind: "error",
        message: body.message ?? "Scan gagal disimpan. Coba lagi.",
      });
    } catch {
      setStatus({
        kind: "error",
        message: navigator.onLine
          ? "Scan gagal disimpan. Coba lagi."
          : "Menyimpan butuh koneksi internet.",
      });
    }
  }

  if (status.kind === "loading" || status.kind === "unavailable") return null;

  return (
    <section
      aria-labelledby="save-title"
      className="space-y-3 border-t border-rule pt-6"
    >
      <h2 id="save-title" className="text-2xl">
        Simpan ke riwayat
      </h2>
      {status.kind === "guest" && (
        <p className="text-sm">
          <Link href="/masuk">Masuk</Link> untuk mencatat scan per lahan dan
          memantau perkembangannya.
        </p>
      )}
      {status.kind === "saved" && (
        <p role="status" className="rounded-card bg-paper-2 p-4 text-sm">
          Tersimpan. <Link href={`/riwayat/${status.id}`}>Buka di riwayat</Link>
        </p>
      )}
      {(status.kind === "ready" ||
        status.kind === "saving" ||
        status.kind === "error") && (
        <form onSubmit={save} className="space-y-3">
          <p className="text-sm text-muted">
            Foto 512 px dan hasil ini disimpan di akun Anda. Sebelum disimpan,
            Gemini memeriksa bahwa foto memang daun.
          </p>
          <label htmlFor="save-field" className="block font-medium text-ink">
            Lahan
          </label>
          <select
            id="save-field"
            value={fieldId}
            onChange={(e) => setFieldId(e.target.value)}
            className="min-h-11 w-full rounded-card border border-rule-2 bg-paper px-3 text-ink"
          >
            <option value="">Tanpa lahan</option>
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({CROP_NAME[f.crop]})
              </option>
            ))}
          </select>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="btn"
              disabled={status.kind === "saving"}
            >
              {status.kind === "saving" ? "Menyimpan…" : "Simpan scan"}
            </button>
            <Link href="/lahan" className="text-sm">
              Kelola lahan
            </Link>
          </div>
          {status.kind === "error" && (
            <p role="alert" className="rounded-card bg-clay p-4 text-sm">
              {status.message}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
