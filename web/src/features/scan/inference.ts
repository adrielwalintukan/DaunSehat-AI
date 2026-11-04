// Perhitungan murni di sekitar model (Docs/architecture.md §4). Sama dengan training/daunsehat_train/model.py.

export const INPUT_SIZE = 224;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

export type Candidate = { classId: number; prob: number };

/** Piksel RGBA (224x224 dari canvas) -> tensor NCHW float32 ternormalisasi ImageNet. */
export function toTensor(
  rgba: Uint8ClampedArray,
  size = INPUT_SIZE,
): Float32Array {
  const plane = size * size;
  const out = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) {
      out[c * plane + i] = (rgba[i * 4 + c] / 255 - MEAN[c]) / STD[c];
    }
  }
  return out;
}

export function softmax(logits: ArrayLike<number>): Float32Array {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) max = Math.max(max, logits[i]);
  const out = new Float32Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++)
    sum += out[i] = Math.exp(logits[i] - max);
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

export function topK(probs: ArrayLike<number>, k = 3): Candidate[] {
  return Array.from(probs, (prob, classId) => ({ classId, prob }))
    .sort((a, b) => b.prob - a.prob)
    .slice(0, k);
}

/**
 * CAM satu kelas: Σ_k w[c,k]·features[k], ReLU, dinormalisasi 0..1.
 * `features` = [C, h, w] datar; `weight` = [N, C] datar.
 */
export function cam(
  features: Float32Array,
  weight: Float32Array,
  channels: number,
  classId: number,
): Float32Array {
  const cells = features.length / channels;
  const out = new Float32Array(cells);
  const w = weight.subarray(classId * channels, (classId + 1) * channels);
  for (let k = 0; k < channels; k++) {
    const wk = w[k];
    const base = k * cells;
    for (let i = 0; i < cells; i++) out[i] += wk * features[base + i];
  }
  let max = 0;
  for (let i = 0; i < cells; i++)
    max = Math.max(max, (out[i] = Math.max(out[i], 0)));
  if (max > 0) for (let i = 0; i < cells; i++) out[i] /= max;
  return out;
}

/** Sel CAM terpanas sebagai titik 0..1, untuk transform-origin animasi heatmap. */
export function hottest(
  map: Float32Array,
  side: number,
): { x: number; y: number } {
  let best = 0;
  for (let i = 1; i < map.length; i++) if (map[i] > map[best]) best = i;
  return {
    x: ((best % side) + 0.5) / side,
    y: (Math.floor(best / side) + 0.5) / side,
  };
}
