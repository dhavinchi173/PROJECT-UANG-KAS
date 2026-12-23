# UANG KAS — Phase 1: Technical Audit, Architecture Map & Upgrade Blueprint

**Tanggal Audit:** 23 Desember 2026  
**Project Owner:** ABI  
**Status Fase 1:** COMPLETED (Read-Only Inspection — Zero Existing Code/Data Modified)  
**Prinsip Utama:** Mempertahankan seluruh data pengguna valid dan fitur berjalan. Tidak ada klaim integrasi aktif tanpa verifikasi runtime.

---

## 1. Existing System Audit (Verified Codebase Inspection)

Total kode sumber aktual: **~7.211 baris** (`src/`, `server.ts`, `firestore.rules`).

| Layer | File / Lokasi | Status Aktual | Catatan Verifikasi |
|---|---|---|---|
| Entry & Build | `package.json`, `vite.config.ts`, `tsconfig.json` | OPERATIONAL | React 19, Vite 8.3, TypeScript 7.0.2, Tailwind v4.3.3, `vite-plugin-pwa` 2.0.0. `npm run build` & `tsc --noEmit` lulus. |
| Server Runtime | `server.ts` (378 baris) | OPERATIONAL | Express 4.21 + Vite middleware di port `3000`. Endpoint: `GET /api/health`, `POST /api/ai/parse-transaction`, `POST /api/ai/scan-receipt`, `POST /api/ai/analyze`, `POST /api/ai/recommendations`. |
| Authentication | `src/lib/firebase.ts`, `src/App.tsx` | OPERATIONAL | Firebase Auth **Google Sign-In popup** (`signInWithPopup`). Belum ada email/password atau username publik. |
| Database | `firebase-applet-config.json` + Cloud Firestore | OPERATIONAL | Database Enterprise: `ai-studio-aae19aad-cb81-4c32-9eae-883aa3d40934` (project `gen-lang-client-0547217852`). Seluruh data privat terisolasi di `/users/{userId}/...`. |
| Security Rules | `firestore.rules` (344 baris) | OPERATIONAL | Lulus `npx eslint firestore.rules` (0 error) dan sudah di-deploy. Wajib `email_verified == true` untuk write, integer bounds, immutable posted tx, `existsAfter` atomicity. |
| Routing | `src/App.tsx` (529 baris) | PARTIAL | Navigasi menggunakan state React (`useState<AppView>`), **belum menggunakan URL routing** (tidak ada deep link / back-forward browser). |
| Financial Core | `src/lib/financialEngine.ts` (776 baris) | OPERATIONAL | Integer IDR, parser `1,5jt`/`500rb`/`2M`/`25 rebu`, isolasi `opening_balance` & `transfer`, Smart Daily Limit, 4 strategi tabungan, Dana Darurat, Health Assessment, Forecast 6 bulan, Deteksi Anomali, ekspor CSV aman (anti formula injection). |
| Data Store | `src/services/financeStore.ts` (656 baris) | OPERATIONAL | Operasi `writeBatch` atomik untuk dompet/transaksi/transfer/tabungan/reversal. |
| UI Components | 13 file di `src/components/` | OPERATIONAL | Beranda, Transaksi (+AI text +OCR struk +CSV import/export), Dompet, Anggaran (+recurring), Tabungan, Analisis, AI Assistant, Profil/Pengaturan, WelcomeScreen, Modal, ErrorBoundary, PWAInstallButton. |
| Typography & Tokens | `index.html`, `src/index.css` | PARTIAL | Memakai `Plus Jakarta Sans` + `JetBrains Mono`, Burgundy `#6D001A`, Charcoal `#111111`, Off-white `#F8F9FA`. Belum ada `Inter`, `IBM Plex Mono`, `Noto Sans JP`, dan Paper `#F1E8D5` / Charcoal `#171614`. |
| PWA | `vite.config.ts`, `public/` | OPERATIONAL | Manifest lengkap, ikon PNG 192/512/maskable + `apple-touch-icon.png` + `PWAInstallButton` + `OfflineIndicator`. |
| External FX / Market | — | NOT IMPLEMENTED | Belum ada FX API (IDR/JPY/USD), TradingView embed, atau berita pasar. |
| Social & Shared Savings | — | NOT IMPLEMENTED | Belum ada profil publik, pertemanan, pesan realtime, posting/komentar, atau tabungan bersama. |
| Android APK / AAB | — | BLOCKED | Tidak ada toolchain Android/Capacitor di lingkungan web ini. |
| Supabase / PostgreSQL | — | BLOCKED | Kredensial `SUPABASE_URL`/`SUPABASE_ANON_KEY` dan project PostgreSQL Cloud SQL belum tersedia di environment ini. |

### Temuan Teknis Penting pada Kode Saat Ini
1. **Batas `limit(250)` pada transaksi** (`src/App.tsx:185`, `src/services/financeStore.ts:622`): Untuk pengguna dengan >250 transaksi, agregasi historis & grafik 6 bulan dapat terpotong diam-diam tanpa paginasi cursor.
2. **Parser CSV sederhana** (`src/lib/financialEngine.ts:759`): `lines[i].split(',')` dapat rusak jika deskripsi mengandung koma di dalam tanda kutip.
3. **Idempotency key belum divalidasi ulang** (`src/services/financeStore.ts:293`): Field `idempotencyKey` disimpan tetapi belum dicek keunikan sebelum posting batch.
4. **Endpoint `/api/ai/*` belum memverifikasi token Firebase** (`server.ts`): Saat ini dilindungi Zod + IP rate limiter, namun belum memverifikasi `Authorization: Bearer <idToken>`.
5. **Belum ada JSON Restore & ekspor PDF/XLSX**: `SettingsView.tsx` baru mendukung unduh cadangan JSON, belum ada fitur restore/validasi/pratinjau maupun ekspor PDF/XLSX.
6. **Belum ada kotak masuk notifikasi persisten** untuk peringatan anggaran, jatuh tempo, undangan teman, dan aktivitas tabungan bersama.

---

## 2. Current Architecture Map

```text
Browser (React 19 + TypeScript + Tailwind v4 + Recharts + VitePWA)
│
├── State-driven Shell (src/App.tsx) [No URL Router]
│   ├── Auth Gate (Firebase Google Sign-In Popup)
│   ├── 8x onSnapshot Listeners (scoped to /users/{uid}/..., bounded with limit)
│   └── Views: Dashboard · Transactions · Wallets · Budgets · Savings · Analytics · AI · Settings
│
├── Pure Domain Engine (src/lib/financialEngine.ts)
│   └── Deterministic Integer IDR Math (no floats, no AI dependency)
│
├── Firestore Repository (src/services/financeStore.ts)
│   └── Atomic writeBatch mutations -> Cloud Firestore Enterprise
│       └── /users/{uid}/{wallets, categories, transactions, budgets, goals, recurring, ai_messages}
│
└── Express Backend (server.ts, port 3000)
    ├── /api/health
    ├── /api/ai/parse-transaction  ─┐
    ├── /api/ai/scan-receipt       ─┼─> @google/genai (gemini-helium, store: false)
    ├── /api/ai/analyze            ─┤
    └── /api/ai/recommendations    ─┘
```

---

## 3. Feature Gap Analysis (Current vs. Master Upgrade Directive)

| Pilar / Modul | Kondisi Saat Ini | Target Upgrade | Gap Utama | Status |
|---|---|---|---|---|
| **A. Personal Finance OS** | Berjalan (Dompet, Transaksi, Anggaran, Tabungan, Analisis, Reversal) | Stabil + Multi-currency display + Cursor pagination + RFC 4180 CSV + Idempotency | Paginasi, parser CSV, restore JSON, notifikasi persisten, URL routing | PARTIAL |
| **B. Social Finance Network** | Belum ada | Profil publik, username, teman, blokir/lapor, pesan realtime 1:1 & grup, feed komunitas, komentar, reaksi | Seluruh skema, rules/permissions, UI & moderasi | GAP (HIGH) |
| **C. Shared Savings (UANG KAS Shared Savings)** | Belum ada | Grup tabungan, undangan, role (Owner/Admin/Treasurer/Member/Viewer), komitmen vs setoran terverifikasi, approval, reversal, sinkronisasi realtime | Koleksi grup, state approval, isolasi akses anggota, laporan grup | GAP (HIGH) |
| **D. Global Financial Intelligence** | Belum ada | Konverter IDR/JPY/USD, FX API terverifikasi + label Live/Delayed/Stale/Offline, histori kurs, TradingView official embed, watchlist | Backend proxy FX API, cache snapshot kurs, komponen TradingView resmi, status pasar | GAP (MED-HIGH) |
| **E. Advanced AI Financial Advisor** | Berjalan (4 endpoint `gemini-helium`) | Multi-specialist orchestrator (Cash Flow, Savings, Budget, Forecast, FX, Market, Education), format 7 bagian, skenario Conservative/Balanced/Goal-oriented | Orchestrator backend, integrasi konteks FX & Shared Savings, verifikasi auth Bearer | PARTIAL |
| **F. Financial Data & Report Center** | CSV export/import + JSON backup | PDF cetak profesional, XLSX, CSV, JSON backup + **Restore dengan preview & deteksi konflik**, laporan grup, audit riwayat ekspor | Library `xlsx` / template print PDF, workflow restore, koleksi `export_history` | GAP (MED) |
| **G. Design System** | Burgundy + Off-White + Dark mode | Editorial Brutalism × Modern Financial Terminal (`#171614`, `#F1E8D5`, `#6D001A`), `Plus Jakarta Sans` + `Inter` + `IBM Plex Mono` + `Noto Sans JP`, global search, currency selector, notifikasi, modular dashboard reorder | Font & token update, header command center, widget ordering, skeleton loading | PARTIAL |
| **H. Backend Platform** | Firebase Firestore + Express | Supabase PostgreSQL + Realtime + Edge Functions | Membutuhkan kredensial/project Supabase eksternal (tidak tersedia di runtime ini) | BLOCKED (Supabase) |

---

## 4. Proposed New Architecture (Modular Monolith)

Mempertahankan **dual-readiness**: aplikasi tetap berjalan **real-time & terpersistensi penuh hari ini** menggunakan infrastruktur aktif (**Firebase Firestore + Google Auth + Express `server.ts` + `@google/genai`**), sambil memisahkan antarmuka domain agar siap dipindahkan ke **Supabase / PostgreSQL** ketika kredensial tersedia.

```text
src/
├── app/                     # Shell, Hash/URL Router, Theme & Currency Providers, Feature Flags
├── modules/
│   ├── authentication/      # Firebase Auth + token helper (authFetch)
│   ├── profiles/            # Private profile + Public social profile split
│   ├── wallets/             # Personal accounts & atomic transfers
│   ├── transactions/        # Immutable ledger, cursor pagination, RFC4180 CSV, idempotency
│   ├── budgets/             # Budgets, alerts, recurring rules
│   ├── savings/             # Personal goals, emergency fund, 4 strategies, simulator
│   ├── shared-savings/      # Group savings, roles, invitations, approvals, realtime sync
│   ├── social/              # Friends, requests, block/report, privacy settings
│   ├── messaging/           # Realtime 1:1 & group chat, read receipts, replies, reactions
│   ├── community/           # Posts, comments, reactions, bookmarks, hashtags, reports
│   ├── notifications/       # Persistent inbox (budget, recurring, social, shared savings)
│   ├── currency/            # IDR/JPY/USD precision engine + FX snapshot client
│   ├── global-finance/      # TradingView official widgets, watchlists, market status
│   ├── analytics/           # Deterministic metrics, health score, forecast, anomalies
│   ├── ai-advisor/          # Orchestrated specialist advisor + 3-scenario simulator
│   ├── data-center/         # PDF (print layout), XLSX, CSV, JSON backup & restore
│   └── settings/            # Preferences, privacy, widget order, security, PWA
├── components/              # Shared UI primitives (Modal, Skeleton, Toast, EmptyState, Charts)
├── lib/                     # firebase.ts, financialEngine.ts, currencyMath.ts, csvParser.ts
└── server/                  # server.ts + middleware/authVerify.ts + routes/{ai,fx,market}.ts
```

> **Catatan Arsitektur Penting:** Tidak ada dual source of truth. Seluruh saldo pribadi tetap berasal dari koleksi `transactions`/`wallets` di database aktif, dan Shared Savings mencatat *pencatatan & koordinasi kontribusi* secara eksplisit (tidak mengklaim transfer uang nyata antar bank tanpa payment gateway berlisensi).

---

## 5. Database Migration Plan (Safe, Non-Destructive)

### A. Evolusi Langsung di Cloud Firestore (Zero Data Loss)
Seluruh path lama `/users/{userId}/{wallets,categories,transactions,budgets,goals,recurring,ai_messages}` **dipertahankan 100% tanpa mengubah struktur wajib dokumen lama**. Penambahan bersifat *additive*:
- `/public_profiles/{userId}` — **Split Collection (PII Isolation)**: `uid`, `username`, `displayName`, `bio`, `photoUrl`, `interests[]`, `joinDate`, `showOnlineStatus`. **TIDAK PERNAH** memuat email, saldo, atau transaksi!
- `/users/{userId}/notifications/{notifId}` — Notifikasi anggaran, tagihan, pertemanan, undangan grup, dan kontribusi.
- `/users/{userId}/exports/{exportId}` — Audit riwayat ekspor laporan & backup.
- `/users/{userId}/watchlists/{symbolId}` — Watchlist simbol Global Finance Terminal.
- `/friend_requests/{reqId}` — Permintaan pertemanan (`fromUid`, `toUid`, `status`, timestamps).
- `/friendships/{pairId}` — Relasi pertemanan aktif (`memberIds` size 2, terurut leksikografis untuk mencegah duplikasi).
- `/conversations/{convId}` + subkoleksi `/messages/{msgId}` — Chat privat/grup terisolasi ketat pada `memberIds`.
- `/posts/{postId}` + subkoleksi `/comments/{commentId}` — Feed komunitas sukarela dengan visibilitas (`public`, `friends`, `private`), reaksi, laporan.
- `/savings_groups/{groupId}` + subkoleksi `/members/{memberId}`, `/invitations/{invId}`, `/contributions/{contribId}`, `/withdrawals/{wdId}`, `/audit_logs/{logId}` — Sistem Tabungan Bersama dengan peran (`owner`, `admin`, `treasurer`, `member`, `viewer`) dan alur `committed -> recorded -> approved / rejected / reversed`.

### B. Rencana Migrasi ke PostgreSQL / Supabase (Ketika Kredensial Tersedia)
- Cetak biru SQL DDL lengkap disediakan di `/docs/SUPABASE_MIGRATION_BLUEPRINT.sql`.
- Menggunakan `BIGINT` untuk nominal Rupiah/JPY dan `NUMERIC(18,2)` untuk USD, foreign key ketat, Row Level Security (`auth.uid()`), transaksi SQL, tabel `event_outbox`, dan skrip ETL dari JSON Backup UANG KAS (tanpa kehilangan data).

---

## 6. UI/UX Redesign Plan

**Arah Visual:** *Premium Fintech × Editorial Brutalism × Modern Financial Terminal*
- **Design Tokens Baru:**
  - Light canvas: Off-White `#F8F9FA` + Editorial Paper accent `#F1E8D5` (permukaan tertentu seperti kartu highlight/briefing)
  - Dark canvas: Charcoal `#171614` + Surface `#1F1E1B`
  - Primary accent: Burgundy `#6D001A` / Hover `#520014`
  - Semantic: Green `#16A34A`, Red `#E11D48`, Blue `#2563EB`, Amber `#F59E0B`
- **Tipografi:** `Plus Jakarta Sans` (UI & display), `Inter` (konten & paragraf), `IBM Plex Mono` (`tabular-nums` untuk seluruh nominal/kurs/data), `Noto Sans JP` (dukungan teks/simbol JPY Jepang).
- **Top Header Command Center:** Logo UANG KAS · Pencarian global · Pemilih mata uang tampilan (`IDR`/`JPY`/`USD`) · Lonceng notifikasi persisten · Status koneksi · Pengalih tema · Avatar profil.
- **Sidebar Terstruktur (Desktop) & Bottom Nav + Drawer (Mobile):**
  - **Utama:** Beranda · Transaksi · Dompet · Anggaran · Tabungan
  - **Kolaborasi:** Tabungan Bersama · Komunitas · Pesan
  - **Global & AI:** Analisis · Global Finance · AI Advisor
  - **Data & Sistem:** Download Center · Profil & Pengaturan
- **Modular Dashboard:** Drag/naik-turun urutan widget, toggle tampil/sembunyi tersimpan di profil pengguna, skeleton loading saat fetch awal, empty state edukatif, dan target sentuh mobile ≥44px.

---

## 7. API Integration Requirements

| Integrasi | Tujuan | Kebutuhan / Kredensial | Status Saat Ini | Strategi Implementasi |
|---|---|---|---|---|
| **Google Gemini API (`@google/genai`)** | AI Orchestrator, NL parser, OCR struk, rekomendasi | `GEMINI_API_KEY` (server-side env) | **OPERATIONAL** | Upgrade ke orchestrator multi-spesialis + verifikasi token Firebase. |
| **Firebase Auth + Firestore** | Auth, ledger pribadi, sosial, shared savings, realtime | `firebase-applet-config.json` | **OPERATIONAL** | Perluasan skema additive + `firestore.rules` + ESLint. |
| **Foreign Exchange API (IDR/JPY/USD)** | Kurs aktual dengan timestamp & cache | Tanpa key (mis. Frankfurter ECB API publik resmi, gratis & legal) atau `FX_API_KEY` opsional (ExchangeRate-API/OpenExchangeRates) | **READY TO INTEGRATE** | Backend proxy `/api/fx/rates` dengan cache 15–60 menit, status `Live`/`Updated recently`/`Delayed`/`Stale`/`Offline`. Wajib uji konektivitas runtime sebelum diklaim aktif! |
| **TradingView Official Widgets** | Chart interaktif candlestick/garis, overview pasar, kalender ekonomi | Tidak butuh API key untuk widget embed publik resmi TradingView | **READY TO INTEGRATE** | Embed skrip resmi TradingView (`tradingview-widget`) dengan pengungkapan keterlambatan data & penyedia. Tidak melakukan scraping. |
| **Licensed Market News / Realtime Tick API** | Feed berita pasar & tick bursa real-time IDX/NYSE | `MARKET_DATA_API_KEY` / lisensi komersial (mis. Alpha Vantage / Polygon / Finnhub) | **BLOCKED (Key Missing)** | Sediakan interface adapter & banner status transparan; jangan mengarang berita/harga! |
| **Supabase PostgreSQL** | Migrasi RDBMS masa depan | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` | **BLOCKED (Not Configured)** | Dokumentasi migrasi DDL lengkap di `/docs/SUPABASE_MIGRATION_BLUEPRINT.sql`. |
| **Payment Gateway (Dana Riil Grup)** | Rekening bersama riil & transfer otomatis | Mitra berlisensi OJK/BI (Midtrans/Xendit) + review legal | **OUT OF SCOPE / BLOCKED** | Shared Savings tahap ini murni sistem pencatatan & koordinasi kontribusi. |
| **Android APK / AAB** | Packaging Capacitor | Android SDK / Gradle / Keystore | **BLOCKED (No Android Toolchain)** | Web app tetap optimal sebagai installable PWA. |

---

## 8. Security and Risk Assessment

| Risiko | Tingkat | Temuan Saat Ini / Mitigasi Terencana |
|---|---|---|
| **Unauthenticated AI Proxy Calls** | **TINGGI** | `/api/ai/*` saat ini hanya memakai rate limit IP & Zod. **Mitigasi:** tambahkan verifikasi kriptografis Firebase ID token (`verifyIdToken`) pada backend atau middleware khusus yang memvalidasi `projectId` (tanpa IAM!). |
| **Kebocoran PII di Modul Sosial** | **TINGGI** | **Mitigasi:** Gunakan Split Collection (`/public_profiles/{uid}` vs `/users/{uid}`). Saldo, transaksi, email, dan target privat **tidak pernah** dimasukkan ke koleksi publik atau feed komunitas. |
| **IDOR & Manipulasi Saldo Shared Savings** | **TINGGI** | **Mitigasi:** Seluruh akses grup wajib memeriksa keanggotaan & role di `firestore.rules` (`exists(/savings_groups/{id}/members/{uid})`), memisahkan `committed` vs `recorded` vs `approved`, dan mencatat audit log immutable. |
| **Duplikasi Transaksi / Race Condition** | **SEDANG** | **Mitigasi:** Cek `idempotencyKey` sebelum `writeBatch` dan gunakan kunci dokumen deterministik untuk transaksi penting serta pasangan pertemanan (`uidA_uidB`). |
| **CSV Injection & Quoted Comma Bug** | **SEDANG** | Ekspor sudah menetralkan `=+-@`. **Mitigasi:** Ganti `split(',')` dengan parser RFC 4180 sejati untuk impor. |
| **Prompt Injection di AI Advisor** | **SEDANG** | **Mitigasi:** Sanitasi teks pengguna, kirim hanya ringkasan agregat yang diperlukan (zero kredensial/email), tandai keluaran AI sebagai estimasi, dan wajibkan konfirmasi manusia untuk setiap penulisan ledger. |
| **Klaim Data Pasar / Kurs Palsu** | **SEDANG** | **Mitigasi:** Selalu sertakan nama provider, timestamp, timezone, dan status kesegaran (`Stale`/`Offline`/`Delayed`). Dilarang fallback ke angka acak. |
| **Batas Kuota Firestore** | **SEDANG** | **Mitigasi:** Paginasi cursor (`startAfter`), hindari listener `onSnapshot` berlebihan pada feed statis, gunakan `getDocs` + cache state + limit ketat. |
| **Kepatuhan UU PDP Indonesia** | **INFO** | Sediakan kontrol privasi, ekspor data mandiri, dan konfirmasi penghapusan akun; jangan klaim sertifikasi legal sebelum audit hukum. |

---

## 9. Prioritized Implementation Roadmap (Controlled Phases)

Mengikuti rekomendasi arsitektur gambar (`Financial Core → Shared Savings → Social Finance → Global Finance/FX → AI Advisor → Data Center`):

1. **Phase 1 — Audit & Blueprint** ✅ **COMPLETED** (dokumen ini + DDL blueprint PostgreSQL/Supabase).
2. **Phase 2 — Design System & Command Center Redesign**: Token `#171614` / `#F1E8D5` / `#6D001A`, font `Inter` + `IBM Plex Mono` + `Noto Sans JP`, URL/hash routing, header command center (pencarian global, pemilih mata uang, notifikasi, tema), reorder widget dasbor, skeleton loading.
3. **Phase 3 — Financial Core Stabilization & Security Hardening**: Paginasi transaksi, parser CSV RFC 4180, validasi `idempotencyKey`, verifikasi Bearer token di `/api/*`, inbox notifikasi persisten.
4. **Phase 4 — Social Finance Network**: `/public_profiles`, username, pencarian pengguna, permintaan & daftar pertemanan, blokir/lapor, pesan realtime 1:1 & grup, feed komunitas, komentar, reaksi, kontrol privasi.
5. **Phase 5 — UANG KAS Shared Savings**: Grup tabungan, undangan, role (`owner/admin/treasurer/member/viewer`), kontribusi (komitmen vs tercatat vs disetujui), penarikan, reversal, sinkronisasi realtime, audit log grup.
6. **Phase 6 — Global Currency Intelligence (IDR/JPY/USD)**: Backend proxy FX terverifikasi + cache snapshot + presisi mata uang + status `Live/Delayed/Stale/Offline` + histori kurs & kalkulator.
7. **Phase 7 — Global Finance Terminal**: Embed resmi TradingView (chart candlestick/garis, overview pasar, watchlist), pengungkapan delay & ketersediaan simbol, pemisahan tegas Tabungan vs Edukasi Investasi.
8. **Phase 8 — Advanced AI Orchestrator**: Spesialis AI (Cash Flow, Savings, Budget, Forecast, FX, Market Info, Education), format 7 bagian, 3 skenario (`Conservative`, `Balanced`, `Goal-oriented`), label `ESTIMATE`.
9. **Phase 9 — Download & Data Center**: Ekspor **PDF** (siap cetak), **XLSX**, **CSV**, **JSON Backup + Restore dengan preview & deteksi konflik**, laporan grup sesuai izin, riwayat ekspor.
10. **Phase 10 — Security, QA & Responsive Verification**: Audit ESLint `firestore.rules`, uji isolasi lintas akun, uji invarian finansial, uji responsif 320px–1920px, laporan status `PASS/FAIL/BLOCKED/NOT VERIFIED`.
11. **Phase 11 — Release Preparation**: Build produksi, dokumentasi akhir, status PWA, catatan kesiapan migrasi Supabase/Android.
