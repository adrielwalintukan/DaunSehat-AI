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
    return () => {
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
