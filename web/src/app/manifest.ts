import type { MetadataRoute } from "next";

// Warna = token --color-paper dan --color-accent (Docs/design-system.md), dalam hex karena manifest tidak mengenal oklch.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DaunSehat AI",
    short_name: "DaunSehat",
    description:
      "Foto daun tanaman, lihat kemungkinan penyakitnya dan cara menanganinya, juga tanpa internet.",
    lang: "id",
    start_url: "/scan",
    scope: "/",
    display: "standalone",
    background_color: "#f3eedd",
    theme_color: "#f3eedd",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
