// Service worker DaunSehat AI, ditulis tangan (Docs/architecture.md §2, §7).
// - Halaman publik (/, /scan, /tentang-model): stale-while-revalidate, supaya scan terbuka di mode pesawat.
// - Aset build (/_next/static), runtime ONNX (/ort), contoh, ikon: cache-first; nama berkasnya sudah memuat hash.
// - Model dari HF Hub: cache-first. URL memuat hash commit, jadi URL baru = model baru.
// - /api/* dan halaman pribadi (riwayat, lahan, akun): tidak pernah disimpan di cache.
// Naikkan VERSION bila daftar di bawah berubah.

const VERSION = "v2";
const PAGES_CACHE = `pages-${VERSION}`;
const STATIC_CACHE = `static-${VERSION}`;
const MODEL_CACHE = "model";
const PAGES = ["/", "/scan", "/tentang-model"];
const STATIC_PREFIXES = ["/_next/static/", "/ort/", "/samples/", "/icons/"];
const MODEL_FILES = /\/(model\.onnx|classifier\.json|model_card\.json)$/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const pages = await caches.open(PAGES_CACHE);
      const statics = await caches.open(STATIC_CACHE);
      for (const page of PAGES) {
        try {
          const res = await fetch(page, { credentials: "same-origin" });
          if (!res.ok) continue;
          await pages.put(page, res.clone());
          // Ambil JS/CSS yang dirujuk halaman, supaya halaman bisa hidup tanpa jaringan.
          // "\" dikecualikan: payload RSC menulis \"/_next/...\", dan tanpa itu tiap aset tersimpan dua kali (".../x.js/").
          const html = await res.text();
          const assets = new Set(
            [...html.matchAll(/["'](\/_next\/static\/[^"'\\\s?#]+)/g)].map(
              (m) => m[1],
            ),
          );
          await Promise.all(
            [...assets].map((a) => statics.add(a).catch(() => {})),
          );
        } catch {
          // Pemasangan tetap lanjut; halaman ini akan tersimpan saat dikunjungi.
        }
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES_CACHE, STATIC_CACHE, MODEL_CACHE]);
      for (const key of await caches.keys())
        if (!keep.has(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (MODEL_FILES.test(url.pathname) && isModelHost(url)) {
    event.respondWith(modelFirst(request));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (STATIC_PREFIXES.some((p) => url.pathname.startsWith(p))) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }
  if (request.mode === "navigate") {
    if (PAGES.includes(url.pathname) && !url.search) {
      event.respondWith(staleWhileRevalidate(event, url.pathname));
    } else {
      event.respondWith(networkOrOffline(request));
    }
  }
});

function isModelHost(url) {
  return (
    url.hostname === "huggingface.co" ||
    (url.origin === self.location.origin && url.pathname.startsWith("/model/"))
  );
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

/** Model besar: simpan sekali, lalu buang versi lama berkas yang sama (commit HF berbeda). */
async function modelFirst(request) {
  const cache = await caches.open(MODEL_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) {
    const name = new URL(request.url).pathname.split("/").pop();
    for (const old of await cache.keys())
      if (old.url !== request.url && old.url.endsWith(`/${name}`))
        await cache.delete(old);
    await cache.put(request, res.clone());
  }
  return res;
}

async function staleWhileRevalidate(event, path) {
  const cache = await caches.open(PAGES_CACHE);
  const hit = await cache.match(path);
  const update = fetch(event.request)
    .then(async (res) => {
      if (res.ok && res.type === "basic" && !res.redirected)
        await cache.put(path, res.clone());
      return res;
    })
    .catch(() => undefined);
  if (hit) {
    event.waitUntil(update);
    return hit;
  }
  return (await update) ?? offlinePage();
}

async function networkOrOffline(request) {
  try {
    return await fetch(request);
  } catch {
    return offlinePage();
  }
}

function offlinePage() {
  const html = `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Offline | DaunSehat AI</title>
<body style="font-family: system-ui, sans-serif; max-width: 32rem; margin: 3rem auto; padding: 0 1rem; line-height: 1.5">
<h1>Tidak ada internet</h1><p>Halaman ini butuh koneksi. Scan daun tetap bisa dipakai tanpa internet.</p><p><a href="/scan">Buka Scan</a></p></body></html>`;
  return new Response(html, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
