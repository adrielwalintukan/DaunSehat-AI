"use client";

import { useCallback, useEffect, useRef } from "react";

import type { WorkerRequest, WorkerResponse } from "./inference.worker";

export type Prediction = Extract<WorkerResponse, { ok: true }>;

/** Satu worker per halaman; model dimuat saat permintaan pertama dan dipakai ulang. */
export function useClassifier() {
  const worker = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, (r: WorkerResponse) => void>());
  const nextId = useRef(0);

  useEffect(() => {
    const w = new Worker(new URL("./inference.worker.ts", import.meta.url), {
      type: "module",
    });
    const waiting = pending.current;
    w.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    };
    worker.current = w;
    // Unduh model saat browser senggang, supaya scan berikutnya (juga offline, US-5) tidak menunggu.
    // Dilewati bila pengguna memilih hemat data.
    const conn = (navigator as { connection?: { saveData?: boolean } })
      .connection;
    const idle = window.requestIdleCallback ?? ((cb) => setTimeout(cb, 1500));
    const handle = idle(() => {
      if (navigator.onLine && !conn?.saveData)
        w.postMessage({ id: -1, warm: true } satisfies WorkerRequest);
    });
    return () => {
      (window.cancelIdleCallback ?? clearTimeout)(handle);
      w.terminate();
      waiting.clear();
    };
  }, []);

  return useCallback((pixels: Uint8ClampedArray): Promise<Prediction> => {
    const id = nextId.current++;
    return new Promise((resolve, reject) => {
      pending.current.set(id, (r) =>
        r.ok ? resolve(r) : reject(new Error(r.error)),
      );
      worker.current!.postMessage({ id, pixels } satisfies WorkerRequest, [
        pixels.buffer,
      ]);
    });
  }, []);
}
