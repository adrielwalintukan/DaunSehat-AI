import card from "./model-card.json";

/** Salinan model_card.json model yang dipakai web (dibuat oleh training/make_samples.py). Satu-satunya sumber angka akurasi di UI. */
export const MODEL_CARD = card;

type Metric = { n: number; top1: number; top3: number };
export const METRICS = card.metrics as unknown as Record<string, Metric>;

/** 0.6518 -> "65,2%" */
export function pct(x: number): string {
  return `${(x * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
}
