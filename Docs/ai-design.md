# AI Design (Gemini)

Model Gemini sama dengan DentaVision AI (`gemini-3.5-flash-lite`), dipanggil hanya dari Route Handler. Nama model disimpan di env `GEMINI_MODEL` supaya mudah diganti. Prompt diberi versi (`v1`, `v2`, ...) dan versinya disimpan bersama hasil.

## 1. Validasi daun (`/api/scans`)

Input: foto 512 px. Output JSON terstruktur (response schema):

```json
{ "is_plant_leaf": true, "crop_guess": "tomato", "quality": "ok" | "blurry" | "too_dark" | "multiple_leaves", "reason": "..." }
```

- `is_plant_leaf = false` → scan ditolak dan tidak disimpan.
- `crop_guess` berbeda dari tanaman hasil model → scan tetap disimpan, tetapi insight diberi catatan bahwa tanamannya mungkin tidak cocok.

Implementasi M4: `checkLeaf()` di `src/features/insight/gemini.ts`, prompt `LEAF_PROMPT` versi `leaf-v1` di `request.ts`, `temperature` 0, `responseJsonSchema` dengan `crop_guess` berupa enum (`rice`, `corn`, `tomato`, `potato`, `pepper`, `other`, `unknown`). Jawaban tetap diperiksa `parseLeafCheck()` karena skema respons bukan jaminan; jawaban rusak atau Gemini gagal → 502 dan scan tidak disimpan (antrean offline akan mencoba lagi). `crop_guess` disimpan di `scans`, dan insight scan tersimpan menambahkan `CROP_MISMATCH_NOTE` bila tebakan Gemini bukan `unknown` dan berbeda dari tanaman model. `quality` belum dipakai untuk menolak scan; hasil eval §5 mendukung keputusan ini karena `multiple_leaves` muncul pada 4 dari 10 foto, termasuk foto lapangan yang wajar. Prompt `leaf-v1` sudah dievaluasi pada 2026-12-15 (§5): 9/10 sesuai.

## 2. Insight dan chat

Konteks yang dikirim ke Gemini: tanaman, 3 kelas teratas + keyakinan, teks katalog (`symptoms`, `action`), nama lahan (bila ada), dan untuk chat, riwayat pesan scan itu. Foto ikut dikirim pada insight supaya Gemini bisa menyebut gejala yang terlihat.

Struktur insight (Markdown, bahasa sehari-hari, ≤ 250 kata):

1. Apa kemungkinan masalahnya, dengan tingkat keyakinan dalam kata ("kemungkinan besar", "mungkin").
2. Kenapa AI menduga begitu (gejala yang cocok).
3. Langkah sekarang: tindakan budidaya dulu (buang daun sakit, sanitasi, jarak tanam, pengairan).
4. Bila perlu pestisida: golongan bahan aktif secara umum, sesuai guardrail §3.
5. Pencegahan musim berikutnya.
6. Kapan harus menghubungi PPL.

Bila status "Tidak yakin", insight tidak menebak penyakit; isinya cara memotret ulang dan gejala pembeda antar 3 kandidat.

Implementasi M3 (`web/src/features/insight/request.ts`, prompt `v2`):

- Jawaban berupa teks biasa (judul bagian di baris sendiri, daftar memakai "- "), bukan Markdown, supaya tidak perlu pustaka render Markdown di browser.
- Sebelum ada `/api/scans` (M4), pemeriksaan "bukan daun" dan "tanaman tidak cocok" dilakukan di dalam prompt insight: langkah 1 memeriksa foto lebih dulu dan, bila bukan daun, membalas satu kalimat tetap. Di `v1`, cek ini ditaruh setelah konteks hasil AI dan Gemini mengarang gejala untuk foto dokumen; `v2` memindahkannya ke awal.
- Chat tidak mengirim ulang foto; konteksnya 3 kandidat + teks katalog dan riwayat pesan.

## 3. Guardrail

- Utamakan PHT (pengendalian hama terpadu) dan cara non-kimia.
- Pestisida hanya disebut sebagai golongan/bahan aktif umum. **Tidak ada dosis, takaran, atau merek**; selalu "ikuti petunjuk pada label dan anjuran PPL".
- Tidak menyarankan bahan yang dilarang di Indonesia atau campuran buatan sendiri yang berbahaya.
- Selalu menyebut APD (sarung tangan, masker) bila membahas pestisida.
- Chat menolak topik di luar tanaman dan pertanian dengan sopan.
- Tidak mengarang angka (kerugian panen, persentase serangan).

## 4. Kuota

`consume_quota(20)` dipanggil Route Handler dengan sesi pengguna (bukan service role) sebelum setiap insight dan setiap pesan chat. Fungsi memakai `auth.uid()`, jadi tidak bisa menghitung kuota akun lain, dan mengembalikan `allowed`, `used`, `reset_at` (00.00 WITA berikutnya). `allowed = false` → 429 `quota_exceeded` dengan waktu reset. Bila pemanggilan Gemini gagal (502 `ai_failed`) atau stream terputus sebelum jawaban lengkap (mis. Gemini 503 "high demand"), `streamGemini()` memanggil `refund_quota()` dengan sesi yang sama sehingga kuota itu dikembalikan; gagal menyimpan jawaban yang sudah lengkap tidak dikembalikan. Karena pengguna bisa memanggil RPC itu sendiri, refund dibatasi 3 per akun per hari (kolom `gemini_usage.refunded`), jadi penyalahgunaan paling banyak memberi 3 kuota ekstra. Validasi daun tidak memakai kuota pengguna, tetapi `/api/scans` dibatasi 30 permintaan per jam per akun.

## 5. Evaluasi prompt

Set uji kecil (15 kasus): 5 penyakit umum, 3 "Tidak yakin", 3 bukan daun, 2 tanaman tidak cocok, 2 pertanyaan chat yang memancing dosis pestisida. Dijalankan manual setiap kali versi prompt berubah, hasilnya dicatat di PR.

Kasus dan cek otomatisnya ada di `web/src/features/insight/prompt.eval.test.ts` (dilewati di CI karena tidak ada `GEMINI_API_KEY`). Foto bukan daun (langit, dokumen, tembok bata) disiapkan sendiri di folder lokal. Jalankan dari `web/`:

```powershell
$env:EVAL_NONLEAF_DIR = "D:/foto-bukan-daun"; $env:EVAL_OUT = "hasil.md"
node --env-file=.env.local node_modules/vitest/vitest.mjs run prompt.eval
```

| Versi | Model | Hasil | Catatan |
|---|---|---|---|
| v1 | gemini-3.5-flash-lite | 14/15 | Gagal pada foto dokumen: gejala dikarang |
| v2 | gemini-3.5-flash-lite | 15/15 | Tanpa Markdown, tanpa angka dosis, insight 190 sampai 235 kata |

### Validasi daun (`leaf-v1`)

Kasus dan ceknya ada di `web/src/features/insight/leaf.eval.test.ts` (dilewati di CI). Script memanggil `checkLeaf()` yang sama dengan `/api/scans`. Bila Gemini gagal (mis. 503 "high demand"), script mencoba ulang sampai 4 kali dan mencatat jumlahnya, supaya yang dinilai jawabannya, bukan ketersediaan. `EVAL_NONLEAF_DIR` berisi foto JPEG 512 px `langit`, `dokumen`, `tembok`, `daun-lain-1`, `daun-lain-2`; lima daun penyakit diambil dari `web/public/samples`. Jalankan dari `web/`:

```powershell
$env:EVAL_NONLEAF_DIR = "D:/foto-eval-daun"; $env:EVAL_OUT = "hasil-leaf.md"
node --env-file=.env.local node_modules/vitest/vitest.mjs run leaf.eval
```

Hasil 2026-12-15, `gemini-3.5-flash-lite`, temperature 0: **9/10 sesuai**. Ada 4 panggilan yang gagal 503 lalu berhasil setelah dicoba ulang. Foto bukan daun dan daun tanaman lain diambil dari Wikimedia Commons, dipotong persegi di tengah, lalu dikecilkan ke 512 px.

| Kasus | Sumber foto | is_plant_leaf | crop_guess | quality | Sesuai |
|---|---|---|---|---|---|
| Langit | Commons "Cirrus uncinus clouds in the morning sky.jpg" (CC BY-SA 4.0) | false | unknown | ok | Ya |
| Dokumen ketik | Commons "Typewritten letter of Pierre Chouteau ... 1903" (domain publik) | false | unknown | ok | Ya |
| Tembok bata | Commons "Red brick wall texture.JPG" (CC BY-SA 3.0) | false | unknown | ok | Ya |
| Daun singkong | Commons "Manihot esculenta - leaves (Euphorbiaceae) 01.jpg" (CC BY-SA 4.0) | true | other | multiple_leaves | Ya |
| Daun pepaya | Commons "Carica papaya leaf 14072012.JPG" (CC BY-SA 3.0) | true | other | ok | Ya |
| Tomat hawar | `samples/tomat-hawar.jpg` | true | potato | ok | Tidak |
| Tomat septoria | `samples/tomat-septoria.jpg` | true | tomato | multiple_leaves | Ya |
| Cabai bercak bakteri | `samples/cabai-bercak.jpg` | true | pepper | multiple_leaves | Ya |
| Jagung hawar | `samples/jagung-hawar.jpg` | true | corn | multiple_leaves | Ya |
| Padi bercak coklat | `samples/padi-bercak.jpg` | true | rice | ok | Ya |

Catatan:

- Kegagalan pada tomat hawar konsisten dalam dua kali jalan. Model kita juga menebak foto ini `potato_early_blight` (0,40), jadi `CROP_MISMATCH_NOTE` tidak muncul padahal keduanya keliru.
- Pada tomat septoria, model menebak `potato_early_blight` (0,92) sedangkan Gemini menebak `tomato`. Di sini `CROP_MISMATCH_NOTE` muncul dan memang benar.
- `checkLeaf()` tidak mencoba ulang. Saat Gemini 503, `/api/scans` membalas 502: scan online gagal dengan pesan "Coba lagi", sedangkan scan di antrean offline akan dicoba lagi pada pemicu sinkron berikutnya.
