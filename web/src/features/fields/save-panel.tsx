"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { Prediction } from "@/features/scan/use-classifier";
import { isValidGrid, snapToGrid, type Grid } from "@/lib/grid";

import type { QueuedScan } from "../offline/queue";
import { postScan } from "../offline/send";
import { cacheFields, cachedFields, queueStore } from "../offline/store";
import { CROP_NAME, type Crop } from "../scan/catalog";

type Field = { id: string; name: string; crop: Crop };

type Status =
  | { kind: "loading" }
  | { kind: "guest" }
  | { kind: "unavailable" }
  | { kind: "ready" }
  | { kind: "saving" }
  | { kind: "saved"; id: string }
  | { kind: "queued" }
  | { kind: "error"; message: string };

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
  const [grid, setGrid] = useState<Grid | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string>();

  /** Lokasi diminta hanya saat pengguna mencentang, lalu langsung dibulatkan; hanya grid yang disimpan di state. */
  function toggleShare(checked: boolean) {
    setLocError(undefined);
    if (!checked) return setGrid(null);
    if (!("geolocation" in navigator))
      return setLocError("Browser ini tidak bisa membaca lokasi.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        const g = snapToGrid(coords.latitude, coords.longitude);
        if (isValidGrid(g)) setGrid(g);
        else setLocError("Peta hanya mencakup wilayah Indonesia.");
      },
      () => {
        setLocating(false);
        setLocError(
          "Lokasi tidak didapat. Izinkan akses lokasi lalu coba lagi.",
        );
      },
      { enableHighAccuracy: false, maximumAge: 10 * 60_000, timeout: 15_000 },
    );
  }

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
        cacheFields(body.fields).catch(() => {});
      })
      .catch(async () => {
        // Offline: pakai daftar lahan terakhir. Ada cache = pernah login di HP ini, jadi scan boleh diantrekan.
        const cached = await cachedFields().catch(() => null);
        if (!alive) return;
        if (!cached) return setStatus({ kind: "unavailable" });
        setFields(cached as Field[]);
        setStatus({ kind: "ready" });
      });
    return () => {
      alive = false;
    };
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus({ kind: "saving" });
    const photo = await (await fetch(photoUrl)).blob();
    const item: QueuedScan = {
      id,
      prediction: {
        top3: prediction.top3,
        unsure: prediction.unsure,
        modelVersion: prediction.modelVersion,
      },
      photo,
      fieldId: fieldId || null,
      capturedAt,
      grid,
    };
    // Tanpa sinyal: simpan di antrean HP, dikirim otomatis saat online (US-5).
    const queue = async () => {
      await queueStore.set(item);
      setStatus({ kind: "queued" });
    };
    if (!navigator.onLine) return queue();
    try {
      const res = await postScan(item);
      if (res.ok) return setStatus({ kind: "saved", id });
      const body = (await res.json().catch(() => ({}))) as {
        message?: string;
      };
      setStatus({
        kind: "error",
        message: body.message ?? "Scan gagal disimpan. Coba lagi.",
      });
    } catch {
      // Jaringan putus di tengah jalan: id sama, jadi aman dikirim ulang dari antrean.
      await queue();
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
      {status.kind === "queued" && (
        <p role="status" className="rounded-card bg-paper-2 p-4 text-sm">
          Disimpan di HP ini. Scan akan dikirim otomatis saat ada internet.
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
          <div className="space-y-1">
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={grid !== null}
                onChange={(e) => toggleShare(e.target.checked)}
                disabled={locating}
                className="size-5 accent-accent"
              />
              <span>Bagikan ke peta sebaran</span>
            </label>
            <p className="text-sm text-muted" aria-live="polite">
              {locating
                ? "Membaca lokasi…"
                : grid
                  ? `Lokasi dibulatkan ke kotak sekitar 5 km (${grid.lat.toLocaleString("id-ID")}; ${grid.lng.toLocaleString("id-ID")}). Koordinat asli tidak dikirim.`
                  : "Opsional. Lokasi dibulatkan ke sekitar 5 km di HP Anda sebelum dikirim, dan hanya tampil di peta sebagai jumlah gabungan."}
            </p>
            {locError && (
              <p role="alert" className="text-sm">
                {locError}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="btn"
              disabled={status.kind === "saving" || locating}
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
