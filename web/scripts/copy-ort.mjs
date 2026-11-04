// Salin runtime WASM onnxruntime-web ke public/ort/ supaya model berjalan tanpa CDN (dan nanti offline, M6).
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dist = join("node_modules", "onnxruntime-web", "dist");
const out = join("public", "ort");
mkdirSync(out, { recursive: true });
const files = readdirSync(dist).filter((f) =>
  /^ort-wasm-simd-threaded\.(mjs|wasm)$/.test(f),
);
if (files.length !== 2)
  throw new Error(`runtime ort tidak lengkap di ${dist}: ${files}`);
for (const f of files) cpSync(join(dist, f), join(out, f));
console.log("ort ->", out, files.join(", "));
