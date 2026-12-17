import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Samakan alias "@/" dengan tsconfig.json supaya test bisa mengimpor modul aplikasi.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
