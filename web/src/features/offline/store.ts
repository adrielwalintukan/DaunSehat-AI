"use client";

import { clear, createStore, del, get, set, values } from "idb-keyval";

import type { QueuedScan, Store } from "./queue";

// Dua database kecil: antrean scan dan cache daftar lahan (untuk memilih lahan saat offline).
const queueDb = () => createStore("daunsehat-queue", "scans");
const metaDb = () => createStore("daunsehat-meta", "kv");

export const QUEUE_EVENT = "daunsehat:queue";
const changed = () => window.dispatchEvent(new Event(QUEUE_EVENT));

export const queueStore: Store = {
  values: () => values<QueuedScan>(queueDb()),
  set: async (item) => {
    await set(item.id, item, queueDb());
    changed();
  },
  del: async (id) => {
    await del(id, queueDb());
    changed();
  },
};

export type CachedField = { id: string; name: string; crop: string };

export const cacheFields = (fields: CachedField[]) =>
  set("fields", fields, metaDb());
export const cachedFields = () =>
  get<CachedField[]>("fields", metaDb()).then((f) => f ?? null);

/** Dipanggil saat Keluar dan hapus akun: tidak ada foto atau lahan yang tertinggal di HP (Docs/security-privacy.md §4). */
export async function clearLocalData() {
  await Promise.all([clear(queueDb()), clear(metaDb())]);
  changed();
}
