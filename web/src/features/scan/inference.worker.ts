// Web Worker: memuat model ONNX sekali, lalu menjalankan klasifikasi + CAM di luar thread UI.
import * as ort from "onnxruntime-web/wasm";

import {
  cam,
  softmax,
  toTensor,
  topK,
  INPUT_SIZE,
  type Candidate,
} from "./inference";

export type WorkerRequest =
  | { id: number; pixels: Uint8ClampedArray }
  /** Muat model lebih awal (dan biarkan service worker menyimpannya) tanpa menjalankan inferensi. */
  | { id: number; warm: true };
export type WorkerResponse =
  | {
      id: number;
      ok: true;
      top3: Candidate[];
      unsure: boolean;
      cam: Float32Array;
      camSide: number;
      modelVersion: string;
      placeholder: boolean;
      ms: number;
    }
  | { id: number; ok: false; error: string };

type ModelCard = {
  version: string;
  unsure_threshold: number;
  classes: string[];
  placeholder?: boolean;
};

// URL HF Hub dengan hash commit, supaya isi model tak berubah diam-diam (Docs/architecture.md §4.3).
const MODEL_BASE =
  process.env.NEXT_PUBLIC_MODEL_BASE_URL ||
  "https://huggingface.co/adrielwalintukan/daunsehat-effnetb0/resolve/e90fea70fecf90e61f5c0066c75cf6a4ffccdef3";
// Aturan bisnis PRD: di bawah 50% selalu "Tidak yakin", walau ambang kalibrasi model lebih rendah.
const MIN_CONFIDENCE = 0.5;

ort.env.wasm.wasmPaths = "/ort/";
// shortcut: satu thread WASM (tanpa COOP/COEP); coba WebGPU/multithread bila inferensi > 1 detik di HP.
ort.env.wasm.numThreads = 1;

type Loaded = {
  session: ort.InferenceSession;
  weight: Float32Array;
  channels: number;
  card: ModelCard;
};
let loading: Promise<Loaded> | undefined;

async function sha256Prefix(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest.slice(0, 4), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

async function fetchOk(url: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal memuat ${url} (${res.status})`);
  return res;
}

function load(): Promise<Loaded> {
  loading ??= (async () => {
    const [card, head, bytes] = await Promise.all([
      fetchOk(`${MODEL_BASE}/model_card.json`).then(
        (r) => r.json() as Promise<ModelCard>,
      ),
      fetchOk(`${MODEL_BASE}/classifier.json`).then(
        (r) => r.json() as Promise<{ weight: number[][] }>,
      ),
      fetchOk(`${MODEL_BASE}/model.onnx`).then((r) => r.arrayBuffer()),
    ]);
    // Model yang tertukar atau rusak ditolak (Docs/security-privacy.md §3).
    const expected = card.version.split("@")[1];
    if (expected !== (await sha256Prefix(bytes)))
      throw new Error("Berkas model tidak cocok dengan model card");
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: ["wasm"],
    });
    const channels = head.weight[0].length;
    return {
      session,
      weight: Float32Array.from(head.weight.flat()),
      channels,
      card,
    };
  })();
  loading.catch(() => (loading = undefined)); // gagal muat (mis. offline) boleh dicoba lagi
  return loading;
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  if ("warm" in data) {
    load().catch(() => {}); // gagal (mis. offline) dicoba lagi saat scan pertama
    return;
  }
  try {
    const started = performance.now();
    const { session, weight, channels, card } = await load();
    const image = new ort.Tensor("float32", toTensor(data.pixels), [
      1,
      3,
      INPUT_SIZE,
      INPUT_SIZE,
    ]);
    const out = await session.run({ image });
    const probs = softmax(out.logits.data as Float32Array);
    const top3 = topK(probs, 3);
    const features = out.features.data as Float32Array;
    const camSide = Math.round(Math.sqrt(features.length / channels));
    const response: WorkerResponse = {
      id: data.id,
      ok: true,
      top3,
      unsure:
        top3[0].prob <
        (card.placeholder
          ? card.unsure_threshold
          : Math.max(card.unsure_threshold, MIN_CONFIDENCE)),
      cam: cam(features, weight, channels, top3[0].classId),
      camSide,
      modelVersion: card.version,
      placeholder: Boolean(card.placeholder),
      ms: Math.round(performance.now() - started),
    };
    self.postMessage(response);
  } catch (e) {
    self.postMessage({
      id: data.id,
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    } satisfies WorkerResponse);
  }
};
