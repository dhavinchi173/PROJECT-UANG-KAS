# UANG KAS V4.0 — Changelog & Matriks Verifikasi

**Tanggal Rilis:** 2026-12-23  
**Versi:** 4.0.0  
**Pemilik Produk:** ABI  
**Zona Waktu:** Asia/Jakarta · **Mata Uang Utama:** IDR (tampilan/konversi JPY & USD)

---

## Ringkasan Perubahan per Tahap

### 1. Identitas Visual & Design System V4
- Menerapkan token warna Editorial Brutalist × Institutional Fintech: Paper (`#F1E8D5`), Background (`#F7F3EA`), Ink (`#171614`), Orange (`#F06432`), Success (`#287A52`), Danger (`#B9382A`).
- Menambahkan tipografi `Archivo Black` + `Inter` (`archivo_inter`) tanpa menghapus preset font/tema V2.0 sebelumnya.
- Menambahkan animasi scanline berbasis GPU (`.uk-scanline`) yang tetap menghormati `prefers-reduced-motion` dan pengaturan kualitas animasi 5 tingkat.
- Menambahkan template `Command Center Dark (V4)` pada Marketplace Tema di Studio.

### 2. Creative Design Agent (Terisolasi)
- Backend baru `POST /api/ai/design-proposal` (terautentikasi Bearer Firebase, rate-limit 15/menit, validasi Zod, `store: false`).
- Tab baru **Design Agent AI** pada `UANG KAS Studio` (`src/components/studio/StudioView.tsx`).
- Proposal divalidasi dengan `CustomThemeSchema`, ditampilkan pada area pratinjau terisolasi lengkap dengan indikator rasio kontras, dan hanya diterapkan setelah persetujuan eksplisit pengguna.
- Menyimpan snapshot otomatis ke `localStorage` (`uang_kas_design_versions_v4`) untuk **Rollback 1 klik**.

### 3. Camera Scan Intelligence (Hybrid OCR + AI Terstruktur)
- Halaman baru **Scan Struk AI** (`#scanner`, `src/components/scanner/CameraScanIntelligenceView.tsx`) dengan izin kamera `metadata.json` (`camera`), `getUserMedia`, switch kamera depan/belakang, kontrol torch (bila didukung perangkat), antrean multi-halaman (maks. 6), dan praproses gambar (rotasi, grayscale, kontras).
- Parser deterministik murni `src/lib/receiptParser.ts`: mengekstrak nominal, tanggal, waktu, nomor referensi, metode pembayaran, serta mendukung format bukti transfer bank (`Jumlah` / `Nominal` / `Nilai Transfer`). Field yang tidak terbaca **dikembalikan `null`** dan ditandai di `uncertainFields` tanpa mengarang data.
- Deteksi duplikat otomatis berbasis sidik jari SHA-256 gambar, nomor referensi, serta kombinasi nominal + tanggal + merchant.
- Pipeline 3 tahap: **OCR lokal (`tesseract.js`)** → **Klasifikasi teks saja (`POST /api/ai/classify-receipt`, auth Bearer, rate-limit 20/menit)** → opsi **Vision Assist (`POST /api/ai/scan-receipt`)** dengan pemberitahuan privasi eksplisit.
- Arsip metadata-only di `users/{uid}/receipt_evidence` (tanpa mengunggah gambar base64 mentah ke Firestore).

### 4. Tabungan Keluarga & Izin Privasi Granular
- Mempertahankan seluruh grup, undangan, kontribusi, persetujuan, dan audit log lama tanpa mengubah struktur data pengguna yang ada.
- Pemisahan kepemilikan dana secara tegas: saldo pribadi anggota **tidak pernah digabungkan otomatis** ke saldo grup keluarga.
- Layanan baru `src/services/familyV4Store.ts` untuk `member_permissions` (8 izin granular + `privacyScope` + default `sharePersonalBalanceSummary: false` + pencabutan akses segera) dan feed privat `family_posts`.
- Label navigasi diperbarui menjadi **Tabungan Keluarga** (ID rute `#shared_savings` tetap kompatibel).

### 5. Download & Data Center (Honest Platform Matrix)
- Menambahkan panel **Ketersediaan Platform & Build Resmi V4.0.0** di `src/components/DataCenterView.tsx`.
- Status jujur: Web Application (`TERSEDIA`), PWA (`SIAP INSTAL`), Android APK/AAB & iOS (`BELUM TERSEDIA` — menunggu build native/CI), Desktop (`BELUM TERSEDIA` — menunggu pipeline Tauri/Rust). Tidak ada tombol unduhan palsu.

### 6. Keamanan & Aturan Firestore
- Blueprint `firebase-blueprint.json` dan `firestore.rules` diperbarui untuk:
  - `/users/{userId}/receipt_evidence/{evidenceId}` (isolasi pemilik ketat + `where('ownerId', '==', uid)`, `update: if false`, tanpa gambar mentah).
  - `/savings_groups/{groupId}/member_permissions/{memberUid}` (kelola oleh pemilik izin sendiri, admin hanya diizinkan melakukan pencabutan akses penuh ke `'private'`).
  - `/savings_groups/{groupId}/family_posts/{postId}` (anggota grup terisolasi, update hanya `likesCount + 1`, hapus oleh penulis atau admin).
- Lulus validasi `npx eslint firestore.rules` (exit `0`) dan telah di-deploy ke Firebase DB proyek.

---

## Matriks Penerimaan (Jujur & Terverifikasi)

| Area | Status | Catatan |
|---|---|---|
| Build Frontend & Backend (`compile_applet`) | PASS | Kompilasi sukses tanpa error. |
| Type Checking (`tsc --noEmit`) | PASS | Lulus tanpa error tipe. |
| Unit Check `receiptParser` + `detectDuplicateReceipt` + `CustomThemeSchema` | PASS | Bug label transfer `Jumlah Rp ...` ditemukan & diperbaiki. |
| ESLint & Deploy `firestore.rules` | PASS | Exit `0` dan deploy selesai. |
| Auth Gate Endpoint AI Baru (`/api/ai/classify-receipt`, `/api/ai/design-proposal`) | PASS | Keduanya menolak request tanpa token (`401`). |
| Endpoint Live (`/api/health`, `/api/providers/status`, `/api/fx/rates`, `/api/macro/feeds`) | PASS | Semua mengembalikan HTTP `200`. |
| Uji Kamera / OCR Langsung di Perangkat Fisik | NOT VERIFIED | Membutuhkan izin kamera & gambar struk nyata pada browser pengguna. |
| Uji Interaktif Firebase Login / CRUD Lintas Akun Keluarga | NOT VERIFIED | Membutuhkan sesi login Google nyata pada browser pengguna. |
| Build Native Android APK/AAB, iOS, Desktop Tauri | BLOCKED | Toolchain native (`gradle`, `xcodebuild`, `cargo`/`tauri`) tidak tersedia di sandbox web. |
| Integrasi Kunci Eksternal Opsional (Anthropic, ElevenLabs, Supabase, dll.) | BLOCKED | Hanya `GEMINI_API_KEY` yang aktif di server; layanan pihak ketiga lain belum dikonfigurasi. |
