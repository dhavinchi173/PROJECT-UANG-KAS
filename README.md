# UANG KAS

Platform manajemen keuangan pribadi, arus kas, anggaran, tabungan cerdas, dan kecerdasan finansial berbasis AI dalam Bahasa Indonesia.

**Dikembangkan oleh ABI**

## Arsitektur Aktual
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Lucide Icons.
- **PWA**: `vite-plugin-pwa` dengan manifest lengkap, ikon 192/512/maskable, `apple-touch-icon.png`, service worker, dan tombol pasang aplikasi di dalam UI.
- **Autentikasi & Basis Data**: Firebase Authentication (Google Sign-In popup) dan Cloud Firestore dengan isolasi data per pengguna (`/users/{userId}/...`) serta aturan keamanan `firestore.rules` yang telah diverifikasi ESLint dan diterapkan.
- **Backend API & AI**: Express (`server.ts`) dengan endpoint server-side menggunakan `@google/genai` Interactions API (`gemini-helium`) untuk:
  - `POST /api/ai/parse-transaction` — Parser transaksi bahasa alami Indonesia dengan konfirmasi wajib sebelum simpan.
  - `POST /api/ai/scan-receipt` — Ekstraksi struk belanja OCR/vision dengan deteksi duplikasi dan konfirmasi wajib.
  - `POST /api/ai/analyze` — Asisten keuangan kontekstual berbasis snapshot data aktual.
  - `POST /api/ai/recommendations` — Rekomendasi tabungan & pengelolaan arus kas terstruktur.

## Prinsip Integritas Keuangan
- Saldo awal pengguna dan dompet baru dimulai dari **Rp0** tanpa transaksi fiktif.
- Seluruh nilai moneter IDR disimpan dan dihitung sebagai bilangan bulat (*integer*).
- Saldo awal (`opening_balance`) dan transfer internal (`transfer`) dipisahkan dari pemasukan/pengeluaran konsolidasi.
- Transaksi yang telah diposting bersifat *immutable* dan hanya dapat dibatalkan secara terlacak (*reversal*).
- Kalkulasi analitik, batas harian aman, strategi tabungan, dana darurat, dan proyeksi berjalan secara deterministik di sisi kode (`src/lib/financialEngine.ts`).

## Menjalankan Aplikasi
- `npm run dev` — Menjalankan server Express + Vite middleware pada port `3000`.
- `npm run build` — Membangun bundel produksi ke `dist/`.
- `npm run lint` — Pemeriksaan tipe TypeScript (`tsc --noEmit`).
- `npx eslint firestore.rules` — Pemeriksaan keamanan aturan Firestore.
