# UANG KAS V2.0 — Phase 01: Complete System Audit & Next-Generation Upgrade Blueprint

**Project Owner:** ABI  
**Product:** UANG KAS — Personal Financial Operating System, Collaborative Savings Network & Global Economic Intelligence Platform  
**Audit Date:** 23 Desember 2026  
**Timezone:** `Asia/Jakarta`  
**Audit Status:** `COMPLETED` (Read-Only Inspection — Zero Existing Code or User Data Modified)  
**Primary Policy:** Preserve all valid existing user data, financial ledger invariants, authentication, routing, and working modules. Zero fabricated metrics, citations, live indicators, or unverified integration claims.

---

## 1. Inspected Baseline (Verified Workspace Metrics)

Total verified source volume: **13,928 lines** across `src/`, `server.ts`, `firestore.rules`, `firebase-blueprint.json`, `vite.config.ts`, `index.html`, and `docs/`.

| Layer | Inspected Files / Counts | Actual Status | Verified Runtime Notes |
|---|---|---|---|
| **Runtime & Build** | `package.json`, `vite.config.ts` (126 ln), `tsconfig.json`, `index.html` (27 ln) | `PASS` | Node `v22.24.0`, React 19.0.1, Vite 8.3.0, TS 7.0.2, Tailwind v4.3.3, `vite-plugin-pwa` 2.0.0. `tsc --noEmit` & `vite build` pass. |
| **Backend Express Server** | `server.ts` (773 ln) | `PASS` | Runs port `3000`. HMR WebSocket error resolved cleanly (`hmr: false, ws: false` + early-return patch on `/@vite/client`). 8 API routes verified. |
| **API Auth & Rate Limit** | `server.ts` (`verifyFirebaseBearer`, `checkRateLimit`) | `PASS` | Zero-IAM cryptographic RS256 Firebase ID Token verification via Google public JWKS (1h cache). Enforced on all 5 `/api/ai/*` routes. |
| **Active Persistence & Auth** | `src/lib/firebase.ts` (89 ln), `firebase-applet-config.json` | `PASS` | Firebase Auth (Google Sign-In popup) + Cloud Firestore Enterprise (`ai-studio-aae19aad-cb81-4c32-9eae-883aa3d40934`). |
| **Firestore Security Rules** | `firestore.rules` (931 ln, 28 `match /` blocks), `firebase-blueprint.json` (431 ln) | `PASS` | `npx eslint firestore.rules` exits `0` (`RULES_ESLINT_OK`). Default-deny catch-all, Split Collection PII isolation, role gates, immutable posted tx & audit logs. |
| **App Shell & Routing** | `src/App.tsx` (992 ln) | `PASS` | Hash URL routing (`hashchange`), grouped sidebar, mobile drawer + bottom nav, global search, currency selector (`IDR/JPY/USD`), notifications bell. Uses **13 active `onSnapshot` listeners** on login. |
| **Personal Finance Core** | `src/lib/financialEngine.ts` (808 ln), `src/services/financeStore.ts` (704 ln) | `PASS` | Exact integer IDR arithmetic, RFC 4180 CSV parser, idempotency check in `recordTransaction()`, cursor pagination (`fetchTransactionsPage()`), backup format `v2`. |
| **Ecosystem Store & Views** | `src/services/ecosystemStore.ts` (894 ln), 18 components in `src/components/` | `PASS` | Shared Savings (tracking + role approval + audit log), Social Finance (public profiles, friends, posts, reports), Realtime Messaging, Data Center (`exceljs` 5-sheet `.xlsx`, print PDF, formula-safe CSV, JSON backup + validated restore). |
| **FX & Market Data** | `src/lib/currency.ts` (93 ln), `src/components/GlobalFinanceView.tsx` (441 ln) | `PARTIAL` | `GET /api/fx/rates` live-verified via Frankfurter ECB reference (`USD/IDR: 18430`, `USD/JPY: 161.68`, `sourceDate: 2026-12-22`, status `Delayed`). TradingView official Advanced Chart embed integrated. Licensed news/tick feeds blocked (`MARKET_DATA_API_KEY` missing). |
| **AI Intelligence** | `server.ts`, `src/components/AiAssistantView.tsx` (431 ln) | `PARTIAL` | Single provider (`@google/genai`, `gemini-helium`, `store: false`). 5 endpoints operational (`parse-transaction`, `scan-receipt`, `analyze`, `recommendations`, `orchestrate`). Multi-model abstraction, 10-agent explicit registry, and saved Research Notebook not yet built. |
| **Design Tokens & Themes** | `src/index.css` (87 ln), `src/components/*.tsx` | `PARTIAL` | Only `light` / `dark` / `system`. **107 legacy hardcoded dark hex strings** (`#161619`, `#0D0D0F`) remain across 11 components. Missing `Space Grotesk`, Gold `#C49A50`, Ivory `#F8F6F0`, Graphite `#262626`, OLED Dark, Warm Editorial, Burgundy Institutional, and Custom Theme Editor. |
| **Workspace Customization** | `SettingsView.tsx` (295 ln), `DashboardView.tsx` (597 ln) | `PARTIAL` | Toggle visibility of 7 dashboard widgets exists. Missing **UANG KAS STUDIO** (drag/drop reorder, resize, density modes, layout presets, theme marketplace, custom JSON theme export/import). |
| **Motion Engine** | CSS `@media (prefers-reduced-motion)` only | `GAP` | Zero animation engine installed (no `motion` / `framer-motion`). No user-configurable Animation Quality (`Off`, `Essential`, `Standard`, `High`, `Cinematic`) or animated counters/route transitions. |
| **PWA & Native Packaging** | `vite.config.ts`, `public/` (5 PNG/SVG icons), `PWAInstallButton.tsx` (138 ln) | `PARTIAL` | Installable PWA active with service worker & manifest. Native toolchains (`cap`, `gradle`, `adb`, `xcodebuild`, `tauri`, `rustc`, `cargo`) are **absent** in container (`BLOCKED`). |
| **Supabase Migration Prep** | `docs/SUPABASE_MIGRATION_BLUEPRINT.sql` (185 ln) | `BLOCKED` | Ready as SQL blueprint (`NOT DEPLOYED`); `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are not configured. |

### Verified Environment Variable & Toolchain Audit

| Key / Tool | Present | Impact |
|---|---|---|
| `GEMINI_API_KEY` | `YES` | Primary AI orchestration operational. |
| `ANTHROPIC_API_KEY` | `NO` | Claude Opus adapter can be built with graceful unavailable state; live calls `BLOCKED`. |
| `ELEVENLABS_API_KEY` | `NO` | Voice TTS adapter can be built with graceful fallback (browser Web Speech optional); cloud TTS `BLOCKED`. |
| `HIGGSFIELD_API_KEY` | `NO` | Creative media workflow documented as adapter only; generation `BLOCKED`. |
| `SUPABASE_URL` / `ANON` / `SERVICE_ROLE` | `NO` | Active DB remains Firebase Firestore Enterprise; Supabase migration blueprint ready. |
| `MARKET_DATA_API_KEY` / `ALPHA_VANTAGE_API_KEY` / `FINNHUB_API_KEY` | `NO` | Live institutional ticks/licensed news `BLOCKED`; Frankfurter ECB + TradingView public embeds remain active. |
| `CANVA_CLIENT_ID` / `PINTEREST_ACCESS_TOKEN` / `FIGMA_ACCESS_TOKEN` | `NO` | Design import supports local PNG/JPG/SVG/JSON token upload; external SDK OAuth `BLOCKED`. |
| `cap`, `gradle`, `adb`, `xcodebuild`, `tauri`, `rustc`, `cargo` | `NO` | Native APK/AAB/iOS/Desktop compilation `BLOCKED` in web sandbox. |

---

## 2. Current Architecture Map

```text
Browser (React 19 + TypeScript + Tailwind v4 + Recharts + exceljs + VitePWA)
│
├── App Shell (src/App.tsx — 992 ln, Hash Router, 13 onSnapshot listeners)
│   ├── Auth Gate: Google Sign-In Popup (Firebase Auth)
│   ├── Views (13): dashboard · transactions · wallets · budgets · savings
│   │               shared_savings · social · messaging · analytics
│   │               global_finance · ai · data_center · settings
│   └── Global Bar: Search · IDR/JPY/USD Toggle · Notifications Bell · Theme Toggle
│
├── Deterministic Core (src/lib/)
│   ├── financialEngine.ts (808 ln) — Exact integer IDR, RFC4180 CSV, forecasting basics
│   ├── currency.ts (93 ln)        — Exact IDR/JPY/USD formatting & conversion
│   ├── authFetch.ts (18 ln)       — Attaches Firebase Bearer ID Token
│   └── firebase.ts (89 ln)        — Client SDK init
│
├── Cloud Persistence (src/services/ + Firestore Enterprise)
│   ├── financeStore.ts (704 ln)   — /users/{uid}/{wallets,categories,transactions,budgets,goals,recurring,ai_messages}
│   └── ecosystemStore.ts (894 ln) — /users/{uid}/{notifications,exports,watchlists}
│                                    /public_profiles · /friend_requests · /friendships · /user_blocks
│                                    /conversations/{id}/messages · /posts/{id}/comments · /content_reports
│                                    /savings_groups/{id}/{members,invitations,contributions,audit_logs}
│
└── Express Backend (server.ts — 773 ln, Port 3000)
    ├── GET  /api/health                  (public capability matrix)
    ├── GET  /api/fx/rates                (30m cache, Frankfurter ECB reference)
    ├── GET  /api/fx/history              (1h cache, 7–90d timeseries)
    └── POST /api/ai/{parse-transaction, scan-receipt, analyze, recommendations, orchestrate}
             └── verifyFirebaseBearer (RS256 JWKS) -> UID Rate Limit -> @google/genai (gemini-helium)
```

### Key Technical Debt Uncovered in Audit
1. **107 Legacy Hardcoded Dark Colors (`#161619`, `#0D0D0F`)** across 11 components block unified token-based theming (`OLED Dark`, `Warm Editorial`, `Burgundy Institutional`, `Custom User Theme`).
2. **13 Eager `onSnapshot` Listeners** in `src/App.tsx` subscribe even when a user is on a single view; secondary views (exports, watchlists, AI messages) can be optimized cleanly to conserve Firestore reads.
3. **Missing Dedicated V2 Modules:**
   - No `UANG KAS STUDIO` (drag/reorder/resize widgets, layout presets, density selector, theme marketplace & JSON theme editor, design asset import adapter).
   - No `Motion Engine` (`motion` package + 5-tier Animation Quality selector + animated balance counters + route/modal transitions).
   - No `src/integrations/ai/` multi-provider abstraction (Gemini, Anthropic stub, ElevenLabs stub, media workflow stub) with explicit 10-agent definitions, tool permissions, and token/usage log.
   - No **Global Economic Intelligence Center** official source registry (BI, BPS, OJK, Kemenkeu, BOJ, Fed, BLS, IMF, World Bank, OECD, BIS, ADB) + verified RSS/research parser + Daily Briefing PDF layout.
   - No **Statistical Savings Prediction Engine** separated from LLM (`moving average`, `exponential smoothing`, `sensitivity analysis`, contribution scenario simulator with custom amount & forecast ranges).
   - No **Financial Research Notebook** (`/users/{uid}/research_notes/{noteId}`) storing versioned AI analyses with timestamps, sources, tags, comparisons, and PDF/CSV export.
   - No **Threshold-Based Alert Preferences** (e.g., USD/IDR threshold alert, behind-schedule goal alert, pause autonomous monitoring).
   - No **Offline Sync Status Taxonomy** (`Online`, `Offline`, `Syncing`, `Sync failed`, `Updated`) + pending offline draft queue with server validation guard.
4. **Minor Existing Warning:** `vite.config.ts` uses `__dirname` instead of `import.meta.dirname`.
5. **Transitive Audit Note:** Earlier `bun audit` noted `exceljs > unzipper` advisory (app only *writes* in-memory `.xlsx`, never unzips untrusted archives).

---

## 3. V2.0 Target Feature Gap Matrix

| V2.0 Pillar | Current State | Target V2.0 State | Status |
|---|---|---|---|
| **01–02. Visual System & UANG KAS STUDIO** | 3 themes, 7 widget visibility checkboxes, 107 legacy hex strings | 6 theme presets + Custom JSON Theme Editor + Drag/reorder/resize widgets + 7 workspace presets + Density toggle + Theme Marketplace + Asset Import Adapter (PNG/JPG/SVG/JSON) | `GAP (HIGH)` |
| **03. Motion Engine** | CSS reduced-motion only | `motion` library + Animation Quality setting (`Off/Essential/Standard/High/Cinematic`) + animated KPI counters, route/panel transitions, progress rings, AI processing states | `GAP (HIGH)` |
| **04. Multi-Device & Offline Engine** | PWA active, basic offline badge | Enhanced Sync Status (`Online/Offline/Syncing/Sync failed/Updated`), pending draft notes/tx queue (never auto-post without online validation), Android/iOS/Desktop build blueprints | `PARTIAL / BLOCKED (native SDKs)` |
| **05. AI Command Center (10 Agents)** | 1 orchestrator + 8 role hints | `src/integrations/ai/` multi-provider abstraction + 10 explicit scoped agents + permission boundaries + cross-validation checklist + usage log + Gemini live + Claude/ElevenLabs/Higgsfield honest adapters | `PARTIAL` |
| **06. Global Economic Intelligence Center** | Frankfurter ECB FX + TradingView widget | Full 3-column + bottom panel Terminal redesign (`Compact/Standard/Advanced/Fullscreen`), Official Source Registry (ID/JP/US/Intl), verified RSS/feed proxy where reachable, impact tags, Daily Briefing print PDF | `PARTIAL / BLOCKED (licensed news)` |
| **07. Smart Savings Prediction Engine** | Basic 6-month cashflow projection | Deterministic layered engine (Baseline, Conservative/Balanced/Optimistic, Moving Average, Exponential Smoothing, Sensitivity), custom monthly contribution simulator, zero fake interest assumptions | `PARTIAL` |
| **08. Financial Research Notebook** | Ephemeral AI orchestrate response | Persistent `/users/{uid}/research_notes/{noteId}` archive, search, tagging, compare vs actuals, source verification badges (`VERIFIED` / `UNVERIFIED`), PDF/CSV export | `GAP (MED-HIGH)` |
| **09–10. Creative & Open-Source Lab** | Ad-hoc dependencies | Documented Design Reference Matrix (Pinterest/Canva/Photoshop/Figma/X/Threads — zero scraping), verified Open-Source Dependency Register, license & security audit table | `GAP (DOC + UI)` |
| **11. Multi-Model & Voice** | Gemini only | Provider Registry UI (active/unconfigured states, zero fake API key forms!), ElevenLabs adapter + optional Web Speech API readout (user-triggered only, never auto-read private numbers) | `PARTIAL / BLOCKED (keys)` |
| **13. Threshold Alerts & Monitoring** | Budget/recurring alert checks | Configurable FX threshold alerts (USD/IDR, JPY/IDR), behind-schedule savings alerts, pause toggle for autonomous monitoring | `GAP (MED)` |
| **14. Security & Integrity** | Hardened rules (931 ln, ESLint clean), RS256 Bearer auth | Maintain all existing invariants + add rules/blueprint for `research_notes`, `theme_presets`, `monitor_rules` + strict AI data minimization | `PASS (extend additively)` |

---

## 4. Proposed Non-Destructive Architecture Evolution

All existing routes, collections, and components remain operational while new capabilities are introduced modularly:

```text
src/
├── integrations/
│   ├── ai/
│   │   ├── providers/
│   │   │   ├── gemini/          # Active server-backed adapter (via /api/ai/*)
│   │   │   ├── anthropic/       # Honest stub adapter (unconfigured unless ANTHROPIC_API_KEY set)
│   │   │   ├── elevenlabs/      # Honest voice adapter + opt-in browser speechSynthesis fallback
│   │   │   └── media-generation/# Higgsfield workflow spec & stub
│   │   ├── agents/              # 10 explicit agent specs, scopes, data-minimization rules
│   │   ├── orchestration/       # Client coordinator calling /api/ai/orchestrate
│   │   ├── policies/            # Read-only ledger guard, fact/estimate tagging
│   │   └── usage/               # Client session usage counters (non-secret)
│   └── design/                  # Adapter interfaces for Canva/Pinterest/Figma/Photoshop asset import
├── lib/
│   ├── themeEngine.ts           # 6 built-in themes + CSS var injection + JSON schema validation
│   ├── motionConfig.ts          # 5-tier Animation Quality presets + reduced-motion hook
│   ├── forecastingEngine.ts     # Deterministic statistical engine (baseline, SMA, EMA, sensitivity)
│   ├── economicSources.ts       # Official institutional registry (BI, BPS, OJK, BOJ, Fed, IMF, etc.)
│   └── offlineQueue.ts          # Safe localStorage pending draft queue (requires online confirmation)
├── components/
│   ├── studio/StudioView.tsx    # UANG KAS STUDIO (widget reorder/resize, presets, marketplace, theme editor)
│   ├── motion/MotionPrimitives.tsx # AnimatedCounter, PageTransition, ProgressRing, AiPulse
│   ├── notebook/ResearchNotebookView.tsx # Saved AI analyses, compare, search, tags, PDF/CSV export
│   ├── terminal/GlobalFinanceTerminal.tsx # Redesigned L/C/R/B Terminal + Official Sources + Daily Briefing
│   ├── forecast/SavingsForecastLab.tsx # Statistical engine + custom contribution simulator
│   └── lab/CreativeAndOssLabView.tsx # Design references, asset importer, OSS dependency register
└── server.ts                    # Add /api/ai/status (provider availability), /api/macro/feeds (verified RSS only)
```

---

## 5. Non-Destructive Database & Security Plan

Zero breaking changes to `/users/{userId}/...` or existing ecosystem collections. All additions are strictly additive, mirrored in both `firebase-blueprint.json` and `firestore.rules`, and gated by `npx eslint firestore.rules`:

1. **`/users/{userId}/research_notes/{noteId}`** — Private saved AI analyses (title, category, agentId, facts, estimates, sources with verification status, tags, notes, `createdAt`, `updatedAt`). Owner-only read/write.
2. **`/users/{userId}/studio_themes/{themeId}`** — Versioned custom themes & workspace layouts (name, basePreset, tokens map, widgetLayout array, density, `schemaVersion`, timestamps). Owner-only read/write.
3. **`/users/{userId}/alert_rules/{ruleId}`** — Configurable notification thresholds (`fx_threshold`, `savings_pace`, `budget_pct`, threshold value, enabled/paused toggle, timestamps). Owner-only read/write.
4. **`/users/{userId}/ai_usage_logs/{logId}`** — Lightweight audit metadata of agent invocations (`agentId`, `provider`, `dataScope`, `createdAt`; zero raw sensitive transactions).
5. **User Profile Optional Fields (Backward Compatible):** `themePreset`, `animationQuality` (`off|essential|standard|high|cinematic`), `dashboardDensity` (`compact|comfortable`), `sidebarCollapsed`, `monitoringPaused`.

**Recovery & Rollback:** Every phase preserves the existing `transactions`/`wallets` ledger untouched and supports full JSON export/restore via Data Center. New collections are additive and can be disabled cleanly without affecting core financial balances.

---

## 6. External Dependencies & Open-Source Evaluation (Before Installing)

| Package | Role | License | Decision |
|---|---|---|---|
| `motion` (or `framer-motion`) | UANG KAS Motion Engine (`useReducedMotion`, layout/page transitions, counters) | MIT | **RECOMMENDED for Phase 03** (tree-shakeable, React 19 compatible, lightweight). |
| `recharts` (already installed) | Charts & forecast visualization | MIT | **KEEP** (no need to add ECharts/D3 bloat simultaneously). |
| `exceljs` (already installed) | 5-sheet `.xlsx` export | MIT | **KEEP** (write-only usage; advisory only affects unused `unzipper` path). |
| `zod` (already installed) | Strict API/theme JSON validation | MIT | **KEEP**. |
| `three` / `@react-three/fiber` | Optional 3D objects | MIT | **DEFER** unless specifically requested (protects mobile GPU & bundle size). |
| `gsap`, `rive`, `lottie` | Secondary animation stacks | Mixed | **DEFER** to avoid bundle duplication alongside `motion`. |

---

## 7. Prioritized 12-Phase Execution Plan

1. **Phase 01 — Complete Audit & Blueprint** → `PASS` (this document + `/docs/V2_CHANGELOG.md`).
2. **Phase 02 — Design System Revolution & UANG KAS STUDIO** → CSS token migration across all 11 legacy components (removing 107 hardcoded hex strings), `Space Grotesk` + Gold/Ivory/Graphite palette, 6 theme presets, Custom JSON Theme Editor, Marketplace, drag/reorder/resize widget builder, density modes, asset import adapter (PNG/JPG/SVG/JSON).
3. **Phase 03 — UANG KAS Motion Engine** → Install `motion`, build `MotionPrimitives`, add 5-tier Animation Quality selector (`Off/Essential/Standard/High/Cinematic`, default `Standard`), animated counters, progress rings, smooth route transitions, respect OS `prefers-reduced-motion`.
4. **Phase 04 — Cross-Platform & Offline Sync Engine** → Upgrade sync status indicator (`Online/Offline/Syncing/Sync failed/Updated`), safe offline draft queue requiring server confirmation before ledger posting, fix `vite.config.ts` `__dirname` warning, document Capacitor Android/iOS & Tauri desktop build specs honestly.
5. **Phase 05 — AI Agent Command Center (10 Agents)** → Build `src/integrations/ai/` multi-provider abstraction, 10 scoped agents, explicit permission summary, provider status endpoint (`/api/providers/status`), usage history logging, Gemini live + honest stubs for Claude/ElevenLabs/Higgsfield.
6. **Phase 06 — Global Economic Intelligence Center** → Redesign Global Finance Terminal (Left/Center/Right/Bottom panels + `Compact/Standard/Advanced/Fullscreen`), Official Source Registry (ID/JP/US/Intl), verified RSS proxy route (`/api/macro/feeds`) with real timestamps & `UNVERIFIED` fallback if unreachable, news impact taxonomy, Daily Briefing printable PDF.
7. **Phase 07 — Smart Savings Prediction Engine** → Build deterministic `src/lib/forecastingEngine.ts` (Baseline, Conservative/Balanced/Optimistic, SMA, EMA, Sensitivity, custom contribution goal simulator) + interactive UI in Savings/Analytics.
8. **Phase 08 — Financial Research Notebook** → Firestore schema + rules + ESLint + Deploy, full UI for saving AI analyses, tagging, searching, comparing forecast vs actuals, source verification badges, PDF/CSV export.
9. **Phase 09 — Creative Research & OSS Engineering Lab** → In-app documented reference matrix (Pinterest/Canva/Photoshop/Figma/X/Threads workflows), verified open-source dependency register with licenses & status.
10. **Phase 10 — Multi-Model & Voice Controls** → Provider health cards, opt-in browser Web Speech audio briefing playback (never auto-reads private financial balances), ElevenLabs/Claude/Higgsfield env-gated integration guides.
11. **Phase 11 — Security, Rules & Performance Hardening** → Deploy extended `firestore.rules`, audit ESLint (0 errors), optimize lazy `onSnapshot` listeners, run deterministic financial & forecasting invariant tests, full `compile_applet` + `lint_applet`.
12. **Phase 12 — Release Verification & Final Acceptance Matrix** → Live API/runtime smoke tests, mark every acceptance criterion `PASS / FAIL / BLOCKED / NOT VERIFIED`, update `/docs/V2_CHANGELOG.md`.

---

## 8. Initial Phase 01 Acceptance Criteria Snapshot

| Criterion | Status | Evidence / Reason |
|---|---|---|
| Existing codebase & data inspected read-only | `PASS` | 13,928 lines, 18 components, 8 API routes, 28 Firestore match blocks audited. |
| Active FX reference rates verified | `PASS` | `GET /api/fx/rates` returns Frankfurter ECB `USD/IDR=18430`, `USD/JPY=161.68`. |
| Active AI backend & JWT auth verified | `PASS` | `GEMINI_API_KEY` active; RS256 JWKS verification enforced on all 5 `/api/ai/*` routes. |
| Existing Firestore rules ESLint verified | `PASS` | `npx eslint firestore.rules` exits `0`. |
| Vite HMR WebSocket error resolved | `PASS` | `hmr: false, ws: false` + early-return patch in `server.ts`. |
| Complete visual redesign & UANG KAS STUDIO | `NOT VERIFIED` | Scheduled for Phase 02. |
| Motion Engine (`motion` + 5 presets) | `NOT VERIFIED` | Scheduled for Phase 03. |
| 10-Agent AI Command Center & Research Notebook | `NOT VERIFIED` | Scheduled for Phases 05 & 08. |
| Statistical Savings Prediction Engine | `NOT VERIFIED` | Scheduled for Phase 07. |
| Global Finance Terminal redesign + Official Sources | `NOT VERIFIED` | Scheduled for Phase 06. |
| Licensed Market News / Realtime Tick API | `BLOCKED` | `MARKET_DATA_API_KEY` / Finnhub / Alpha Vantage keys not configured. |
| Claude Opus / ElevenLabs / Higgsfield live APIs | `BLOCKED` | Respective API keys not configured in environment. |
| Supabase PostgreSQL deployment | `BLOCKED` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` not configured. |
| Canva / Pinterest / Figma native OAuth SDKs | `BLOCKED` | Client credentials not configured; local asset import planned. |
| Android APK/AAB, iOS Xcode, Desktop binary builds | `BLOCKED` | No Capacitor/Gradle/Android SDK/Xcode/Rust/Tauri toolchain in container. |
