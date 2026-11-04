import data from "./samples.json";

/** Foto Wikimedia Commons beserta hasil model asli (dibuat oleh training/make_samples.py, tidak diedit tangan). */
export type Sample = (typeof data.samples)[number];

export const SAMPLES: Sample[] = data.samples;
export const SAMPLES_MODEL_VERSION = data.modelVersion;
