import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Aset hasil salinan/export, bukan kode kita (scripts/copy-ort.mjs, training/export_placeholder.py).
    "public/ort/**",
    "public/model/**",
  ]),
]);

export default eslintConfig;
