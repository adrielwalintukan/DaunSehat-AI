// Antrean scan offline (Docs/architecture.md §7). Logika murni di sini supaya bisa diuji tanpa IndexedDB.

import type { Grid } from "../../lib/grid";
import type { Candidate } from "../scan/inference";

export type QueuedScan = {
  id: string;
  photo: Blob;
  prediction: { top3: Candidate[]; unsure: boolean; modelVersion: string };
  fieldId: string | null;
  grid: Grid | null;
  capturedAt: string;
};

/** Penyimpanan kunci-nilai; di browser memakai idb-keyval, di test memakai Map. */
export type Store = {
  values(): Promise<QueuedScan[]>;
  set(item: QueuedScan): Promise<void>;
  del(id: string): Promise<void>;
};

export type SyncOutcome = {
  sent: string[];
  /** Ditolak server secara permanen (bukan daun, data tidak valid); sudah dibuang dari antrean. */
  rejected: { id: string; message: string }[];
  /** Alasan berhenti sebelum antrean habis; item sisanya tetap disimpan. */
  stopped?: "offline" | "unauthorized" | "rate_limited" | "server_error";
};

/** Hasil satu kiriman: status HTTP dan pesan server, atau null bila jaringan gagal. */
export type Send = (
  item: QueuedScan,
) => Promise<{ status: number; message?: string } | null>;

/**
 * Kirim antrean satu per satu, dari foto terlama. id sama dibalas 200 oleh server (idempoten), jadi
 * sinkron yang terputus di tengah aman diulang tanpa duplikat.
 */
export async function syncQueue(
  store: Store,
  send: Send,
): Promise<SyncOutcome> {
  const items = (await store.values()).sort((a, b) =>
    a.capturedAt.localeCompare(b.capturedAt),
  );
  const out: SyncOutcome = { sent: [], rejected: [] };
  for (const item of items) {
    const res = await send(item);
    if (!res) return { ...out, stopped: "offline" };
    if (res.status >= 200 && res.status < 300) {
      await store.del(item.id);
      out.sent.push(item.id);
    } else if (res.status === 401) {
      return { ...out, stopped: "unauthorized" };
    } else if (res.status === 429) {
      return { ...out, stopped: "rate_limited" };
    } else if (res.status >= 400 && res.status < 500) {
      // 400 data tidak valid, 422 bukan daun: kirim ulang tidak akan berhasil.
      await store.del(item.id);
      out.rejected.push({
        id: item.id,
        message: res.message ?? "Scan ditolak server.",
      });
    } else {
      return { ...out, stopped: "server_error" };
    }
  }
  return out;
}
