# UANG KAS V2.0 — Development Changelog

All significant upgrades, audits, migrations, and verification results are recorded chronologically here.

## [2.0.0-phase01] — 2026-12-23
### Audited
- Complete read-only audit of **13,928 lines** across `src/`, `server.ts`, `firestore.rules`, `firebase-blueprint.json`, `vite.config.ts`, `index.html`, and `docs/`.
- Confirmed **107 legacy hardcoded dark hex strings** (`#161619`, `#0D0D0F`) across 11 components blocking unified token theming.
- Confirmed **13 eager `onSnapshot` listeners** in `src/App.tsx`.
- Verified live `GET /api/health` (`status: ok`, `ai: true`, `fx: true`, `authVerification: true`) and `GET /api/fx/rates` (Frankfurter ECB reference: `USD/IDR 18430`, `USD/JPY 161.68`, `sourceDate: 2026-12-22`, status `Delayed`).
- Verified `npx eslint firestore.rules` exits `0` (931 lines, 28 `match /` blocks).
- Verified missing external credentials/toolchains transparently (`ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`, `HIGGSFIELD_API_KEY`, `SUPABASE_*`, `MARKET_DATA_API_KEY`, `CANVA_CLIENT_ID`, `PINTEREST_ACCESS_TOKEN`, `FIGMA_ACCESS_TOKEN`, native Android/iOS/Desktop toolchains).

### Added
- `/docs/V2_PHASE_01_AUDIT_AND_BLUEPRINT.md` — Comprehensive V2.0 upgrade blueprint, architecture map, gap matrix, dependency register, non-destructive migration plan, 12-phase roadmap, and initial `PASS / FAIL / BLOCKED / NOT VERIFIED` acceptance snapshot.
- `/docs/V2_CHANGELOG.md` — Ongoing V2.0 development changelog.

### Fixed (Pre-Phase 01 Baseline)
- Resolved Vite 8 `WebSocket closed without opened.` console error in `server.ts` by setting `hmr: false, ws: false` and patching `/@vite/client` in dev middleware mode to return early while keeping style injection, `ErrorOverlay`, and `import.meta.hot` intact.

### Data & Recovery Impact
- Zero source code or Firestore records modified during Phase 01 audit. Existing data and ledger invariants remain 100% preserved.

## [2.0.0] — 2026-12-23 (Phases 02–12 Executed)
### Added
- **Unified Token Theme Engine & Studio (`src/lib/themeEngine.ts`, `src/components/studio/StudioView.tsx`)**: 6 built-in themes (`light`, `dark`, `oled`, `editorial`, `burgundy`, `custom`), 8-template Theme Marketplace, Custom Theme Editor with Zod-validated `#RRGGBB` tokens, JSON export/import, cloud save (`users/{uid}/studio_themes`), 7 workspace presets, drag-and-drop/arrow widget reorder, span (`1`/`2`), visibility, and `bar`/`area` chart switching.
- **UANG KAS Motion Engine (`src/lib/motionConfig.ts`, `src/components/motion/MotionPrimitives.tsx`)**: 5-tier Motion Quality (`off`, `essential`, `standard`, `high`, `cinematic`) honoring OS `prefers-reduced-motion`, powered by `motion` (MIT). Includes `PageTransition`, `AnimatedCounter`, `ProgressRing`, and `AiProcessingBanner`.
- **Customizable Dashboard & Collapsible Shell (`src/components/DashboardView.tsx`, `src/App.tsx`, `src/components/BrandMark.tsx`)**: Renders configured widget layout order/spans/chart types, animated KPI counters, collapsible desktop sidebar (`68px` / `240px`), `SyncState` badge (`Online`, `Offline`, `Sinkron...`, `Tersimpan`, `Gagal`), and safe local brand logo preview via `<img>`.
- **Deterministic Savings Prediction Engine (`src/lib/forecastingEngine.ts`, `src/components/forecast/SavingsForecastLab.tsx`)**: Pure statistical SMA, EMA (`α=0.5`), OLS trend, volatility, consistency, 3 scenarios (Konservatif/Seimbang/Optimistis), ±10% sensitivity table, and interactive goal completion simulator embedded in `AnalyticsView`.
- **Persistent Research Notebook (`src/components/notebook/ResearchNotebookView.tsx`)**: Save AI briefings or manual research notes to `users/{uid}/research_notes`, search/filter, side-by-side 2-report comparison, personal note editing, formula-safe CSV export, and print PDF.
- **10-Agent AI Orchestration Registry & Adapters (`src/integrations/ai/agents/registry.ts`, `src/integrations/ai/providers/adapters.ts`, `src/components/AiAssistantView.tsx`)**: Transparent agent directory, processing indicator banner, one-click save to Research Notebook, opt-in browser Web Speech `Baca Suara` playback, and append-only usage logs (`users/{uid}/ai_usage_logs`).
- **Global Finance Terminal Modes & Verified Institutional Feeds (`src/components/GlobalFinanceView.tsx`, `src/lib/economicSources.ts`, `server.ts`)**: `Compact`/`Standard`/`Advanced`/`Fullscreen` modes, 17 official economic source directory entries, print Daily Briefing PDF, plus live allowlisted `GET /api/macro/feeds` (Federal Reserve & Bank of Japan official RSS, 30-min cache, zero SSRF).
- **Creative & Engineering Lab (`src/components/lab/CreativeAndOssLabView.tsx`, `src/integrations/design/assetAdapters.ts`, `src/lib/offlineQueue.ts`)**: Live `GET /api/providers/status` (booleans/notes only), persistent threshold alert rules (`users/{uid}/alert_rules`) with pause monitoring toggle, local offline transaction draft queue posted idempotently via `recordTransaction`, multi-device readiness matrix, OSS register, and local design-export importer (Canva, Photoshop, Figma, Pinterest).

### Security & Rules
- Updated `firebase-blueprint.json` and `firestore.rules` with owner-isolated validation for `research_notes`, `studio_themes`, hardened `alert_rules`, and append-only `ai_usage_logs` under `/users/{userId}`.
- Verified `npx eslint firestore.rules` exits `0` with zero errors.
- Deployed updated rules live via `fax.DeployRules`.
- Backend AI routes verified fail-closed (`POST /api/ai/orchestrate` unauthenticated returned HTTP `401`).
- Read-only `bun audit`: `motion` added `0` vulnerabilities; 5 pre-existing transitive findings remain (`exceljs` write-only `unzipper` high, `glob`/`minimatch`/`uuid` moderate).

### Acceptance Status Matrix
| Area | Status | Notes |
| --- | --- | --- |
| Build & TypeScript (`vite build` + `tsc --noEmit`) | PASS | Clean compile & lint exit 0 |
| Firestore Rules ESLint + Deploy | PASS | Exit 0, deployed to `ai-studio-aae19aad-cb81-4c32-9eae-883aa3d40934` |
| Deterministic Forecast & Theme JSON Checks | PASS | SMA, EMA, empty-ledger Rp0, 3 scenarios, goal sim, invalid CSS hex rejected |
| Live APIs (`/api/health`, `/api/providers/status`, `/api/fx/rates`, `/api/macro/feeds`) | PASS | Live ECB FX (`USD/IDR 18430`, `USD/JPY 161.68`), 12 live Fed & BOJ RSS items |
| Auth Guard (`POST /api/ai/orchestrate` unauth) | PASS | Returned HTTP `401` |
| Vite HMR WebSocket Patch (`/@vite/client`) | PASS | Verified patched after dev server restart |
| Visual Multi-Theme Browser QA | NOT VERIFIED | Manual signed-in browser inspection recommended across Light/Dark/OLED/Editorial/Burgundy |
| External AI/Design APIs (`Claude`, `ElevenLabs`, `Higgsfield`, `Canva/Pinterest/Figma OAuth`, `Supabase`, `Licensed Market News`) | BLOCKED | Required server-side API keys/OAuth credentials not configured in environment |
| Native Builds (`Android APK/AAB`, `iOS Xcode`, `Desktop Tauri`) | BLOCKED | `cap`, `gradle`, `adb`, `xcodebuild`, `tauri`, `rustc`, `cargo` absent in web sandbox |

### Data & Recovery Impact
- Existing `/users/{userId}` wallets, transactions, budgets, goals, shared savings groups, social records, and `Rp0` initial-balance guarantees remain untouched and preserved.

