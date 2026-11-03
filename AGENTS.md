# AGENTS.md — Panduan Kerja Agent DaunSehat AI

## 1. Tujuan

Entry point untuk agent (Claude Code, Codex, dan sejenisnya) di repo **DaunSehat AI**: web PWA tempat pengguna memotret daun tanaman, lalu mendapat klasifikasi penyakit di browser (EfficientNet-B0 ONNX), heatmap CAM, penjelasan dan chat dari Gemini, riwayat per lahan, serta peta sebaran penyakit. Tujuannya portofolio dengan biaya Rp0.

Urutan prioritas instruksi: sistem/developer → instruksi eksplisit pengguna terbaru → `AGENTS.md` → dokumen `Docs/` → kebiasaan umum agent.

Gunakan **Bahasa Indonesia** untuk komunikasi, dokumentasi, commit, dan body PR. Identifier kode memakai bahasa Inggris.

## 2. Alur kerja

```text
Task → cek branch & sinkron dengan development → cari milestone + Issue + US-*/F*
→ baca Docs/ terkait → baca kode + test → implementasi di branch baru
→ verifikasi (§5) → sinkronkan Docs/ → commit → PR ke development → CI hijau
```

## 3. Dokumen

| Dokumen | Untuk |
|---|---|
| `Docs/PRD.md` | Fitur F1 sampai F12, user stories US-1 sampai US-5, aturan bisnis, risiko |
| `Docs/architecture.md` | Keputusan utama, struktur repo, kontrak model, Route Handler, skema DB, RLS, offline, testing |
| `Docs/model-training.md` | Dataset, kelas, pipeline Colab, target metrik |
| `Docs/ai-design.md` | Prompt Gemini, guardrail pestisida, kuota |
| `Docs/design-system.md` | Aturan anti-AI-slop, token, tipografi, komponen, gerak. Wajib dibaca sebelum pekerjaan UI |
| `Docs/security-privacy.md` | Data, privasi lokasi, ancaman |
| `Docs/roadmap.md` | Milestone, keputusan terbuka |

Bila kode dan dokumen berbeda, tanyakan pemilik repo mana yang benar; jangan diam-diam mengikuti salah satunya.

## 4. Aturan keras

- Jangan commit secret, `.env*` selain `.env.example`, file model (`*.onnx`, `*.pt`), atau dataset.
- Setiap tabel baru wajib punya RLS dan test pgTAP.
- Browser tidak boleh memanggil Gemini langsung atau memegang service role Supabase.
- Koordinat GPS asli tidak boleh dikirim ke server (hanya grid, lihat `Docs/security-privacy.md`).
- Urutan kelas hanya ditentukan `training/class_catalog.json`.
- Jangan push langsung ke `main` atau `development`; jangan force push.

## 5. Definition of Done

- Kriteria penerimaan US terkait lulus dan dibuktikan (output test, screenshot, atau langkah manual yang dicatat di PR).
- `npm run lint`, `npm run typecheck`, `npm test`, dan test pgTAP lulus secara lokal; CI hijau.
- Dokumen di `Docs/` yang terdampak sudah diperbarui di PR yang sama.
- Body PR memuat: Issue, ringkasan, cara uji, hasil uji, risiko/yang belum dicek.
