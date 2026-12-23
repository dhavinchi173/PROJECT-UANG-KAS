import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  Check,
  Database,
  FlaskConical,
  Globe,
  LayoutDashboard,
  ListOrdered,
  Menu,
  MessageCircle,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PiggyBank,
  ScanLine,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  UserCheck,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  logOut,
  OperationType,
  signInWithGoogle,
  testConnection,
} from './lib/firebase';
import {
  computeFinancialSummary,
  computeForecast,
  computeHealthAssessment,
  computeSmartDailyLimit,
  detectSpendingAnomalies,
  formatIDR,
  getCurrentMonthKey,
  getMonthLabel,
} from './lib/financialEngine';
import {
  applyThemeToDocument,
  loadLocalStudioState,
  saveLocalStudioState,
  type LocalStudioState,
} from './lib/themeEngine';
import { loadMotionQuality, saveMotionQuality } from './lib/motionConfig';
import { loadLocalBrandLogoDataUrl } from './integrations/design/assetAdapters';
import {
  ensureUserProfile,
  fetchTransactionsPage,
  recordTransaction,
  updateUserProfile,
} from './services/financeStore';
import {
  markAllNotificationsRead,
  markNotificationRead,
} from './services/ecosystemStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandMark } from './components/BrandMark';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PageTransition } from './components/motion/MotionPrimitives';
import { WelcomeScreen } from './components/WelcomeScreen';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { CameraScanIntelligenceView } from './components/scanner/CameraScanIntelligenceView';
import { WalletsView } from './components/WalletsView';
import { BudgetsView } from './components/BudgetsView';
import { SavingsView } from './components/SavingsView';
import { SharedSavingsView } from './components/SharedSavingsView';
import { SocialFinanceView } from './components/SocialFinanceView';
import { MessagingView } from './components/MessagingView';
import { AnalyticsView } from './components/AnalyticsView';
import { GlobalFinanceView } from './components/GlobalFinanceView';
import { AiAssistantView } from './components/AiAssistantView';
import { ResearchNotebookView } from './components/notebook/ResearchNotebookView';
import { StudioView } from './components/studio/StudioView';
import { CreativeAndOssLabView } from './components/lab/CreativeAndOssLabView';
import { DataCenterView } from './components/DataCenterView';
import { SettingsView } from './components/SettingsView';
import type {
  AiMessage,
  AnimationQuality,
  AppNotification,
  AppView,
  Budget,
  Category,
  CustomThemeTokens,
  DashboardDensity,
  DisplayCurrency,
  ExportRecord,
  FxRatesResponse,
  OfflineDraftTx,
  PublicProfile,
  RecurringRule,
  SavingsGoal,
  SavingsGroup,
  SyncState,
  ThemePresetId,
  Transaction,
  UserProfile,
  Wallet,
  WatchlistItem,
  WidgetLayoutItem,
} from './types/finance';

interface NavEntry {
  id: AppView;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  group: 'Utama' | 'Kolaborasi' | 'Global & AI' | 'Data & Sistem';
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', label: 'Beranda', shortLabel: 'Beranda', icon: LayoutDashboard, group: 'Utama' },
  { id: 'transactions', label: 'Transaksi', shortLabel: 'Transaksi', icon: ListOrdered, group: 'Utama' },
  { id: 'scanner', label: 'Scan Struk AI', shortLabel: 'Scan', icon: ScanLine, group: 'Utama' },
  { id: 'wallets', label: 'Dompet', shortLabel: 'Dompet', icon: WalletIcon, group: 'Utama' },
  { id: 'budgets', label: 'Anggaran', shortLabel: 'Anggaran', icon: CalendarClock, group: 'Utama' },
  { id: 'savings', label: 'Tabungan', shortLabel: 'Tabungan', icon: PiggyBank, group: 'Utama' },
  { id: 'shared_savings', label: 'Tabungan Keluarga', shortLabel: 'Keluarga', icon: Users, group: 'Kolaborasi' },
  { id: 'social', label: 'Komunitas & Teman', shortLabel: 'Komunitas', icon: UserCheck, group: 'Kolaborasi' },
  { id: 'messaging', label: 'Pesan Realtime', shortLabel: 'Pesan', icon: MessageCircle, group: 'Kolaborasi' },
  { id: 'analytics', label: 'Analisis', shortLabel: 'Analisis', icon: BarChart3, group: 'Global & AI' },
  { id: 'global_finance', label: 'Global Finance & FX', shortLabel: 'Global', icon: Globe, group: 'Global & AI' },
  { id: 'ai', label: 'AI Advisor', shortLabel: 'AI', icon: Sparkles, group: 'Global & AI' },
  { id: 'notebook', label: 'Research Notebook', shortLabel: 'Riset', icon: BookOpen, group: 'Global & AI' },
  { id: 'studio', label: 'UANG KAS Studio', shortLabel: 'Studio', icon: Palette, group: 'Data & Sistem' },
  { id: 'lab', label: 'Creative & Lab', shortLabel: 'Lab', icon: FlaskConical, group: 'Data & Sistem' },
  { id: 'data_center', label: 'Download Center', shortLabel: 'Data', icon: Database, group: 'Data & Sistem' },
  { id: 'settings', label: 'Profil & Pengaturan', shortLabel: 'Profil', icon: Settings, group: 'Data & Sistem' },
];

const NAV_GROUPS: NavEntry['group'][] = ['Utama', 'Kolaborasi', 'Global & AI', 'Data & Sistem'];
const VALID_VIEWS = new Set<AppView>(NAV_ITEMS.map((n) => n.id));
const MOBILE_NAV_IDS: AppView[] = ['dashboard', 'transactions', 'scanner', 'shared_savings', 'settings'];

function parseHashView(): AppView {
  const raw = (window.location.hash || '').replace(/^#\/?/, '') as AppView;
  return VALID_VIEWS.has(raw) ? raw : 'dashboard';
}

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [publicProfile, setPublicProfile] = useState<PublicProfile | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [olderTransactions, setOlderTransactions] = useState<Transaction[]>([]);
  const [txCursor, setTxCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreTx, setHasMoreTx] = useState(false);
  const [loadingMoreTx, setLoadingMoreTx] = useState(false);

  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [recurring, setRecurring] = useState<RecurringRule[]>([]);
  const [aiMessages, setAiMessages] = useState<AiMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [exportHistory, setExportHistory] = useState<ExportRecord[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [savingsGroups, setSavingsGroups] = useState<SavingsGroup[]>([]);

  const [activeView, setActiveView] = useState<AppView>(() => parseHashView());
  const [pendingConvId, setPendingConvId] = useState<string | null>(null);
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>('IDR');
  const [fxRates, setFxRates] = useState<FxRatesResponse | null>(null);
  const [fxLoading, setFxLoading] = useState(false);

  const [openAddTrigger, setOpenAddTrigger] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const [studioState, setStudioState] = useState<LocalStudioState>(() => loadLocalStudioState());
  const [animationQuality, setAnimationQuality] = useState<AnimationQuality>(() => loadMotionQuality());
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(() => loadLocalBrandLogoDataUrl());
  const [monitoringPaused, setMonitoringPaused] = useState<boolean>(() => {
    try {
      return localStorage.getItem('uang_kas_monitoring_paused') === '1';
    } catch {
      return false;
    }
  });
  const [syncState, setSyncState] = useState<SyncState>(() =>
    typeof navigator !== 'undefined' && navigator.onLine ? 'online' : 'offline',
  );

  const navigate = useCallback((view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    if (window.location.hash !== `#/${view}`) {
      window.location.hash = `#/${view}`;
    }
  }, []);

  // Sync browser back/forward hash navigation
  useEffect(() => {
    const onHash = () => setActiveView(parseHashView());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const showToast = useCallback((msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3600);
  }, []);

  const fetchFxRates = useCallback(async () => {
    setFxLoading(true);
    try {
      const res = await fetch('/api/fx/rates');
      const data = (await res.json()) as FxRatesResponse;
      setFxRates(data);
    } catch {
      setFxRates({
        status: 'Offline',
        provider: 'Frankfurter (ECB reference)',
        sourceDate: '',
        fetchedAt: new Date().toISOString(),
        timezone: 'Asia/Jakarta',
        base: 'USD',
        rates: { IDR: null, JPY: null, USD: 1 },
        cached: false,
        error: 'Layanan kurs sedang offline.',
      });
    } finally {
      setFxLoading(false);
    }
  }, []);

  useEffect(() => {
    testConnection();
    fetchFxRates();
  }, [fetchFxRates]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const p = await ensureUserProfile(
            nextUser.uid,
            nextUser.email || '',
            nextUser.displayName || 'Pengguna',
          );
          setProfile(p);
        } catch {
          setAuthError('Gagal memuat profil akun. Periksa koneksi internet Anda.');
        }
      } else {
        setProfile(null);
        setPublicProfile(null);
        setWallets([]);
        setCategories([]);
        setTransactions([]);
        setOlderTransactions([]);
        setBudgets([]);
        setGoals([]);
        setRecurring([]);
        setAiMessages([]);
        setNotifications([]);
        setExportHistory([]);
        setWatchlist([]);
        setSavingsGroups([]);
      }
    });
    return unsub;
  }, []);

  // Apply UANG KAS Studio theme, density, sidebar width & motion quality
  useEffect(() => {
    applyThemeToDocument(
      studioState.themePreset,
      studioState.customTokens,
      studioState.density,
      studioState.sidebarCollapsed,
    );
    saveLocalStudioState(studioState);
  }, [studioState]);

  useEffect(() => {
    document.documentElement.dataset.motion = animationQuality;
    saveMotionQuality(animationQuality);
  }, [animationQuality]);

  // Network online/offline sync indicator
  useEffect(() => {
    const onOnline = () => {
      setSyncState('syncing');
      window.setTimeout(() => setSyncState('updated'), 900);
      window.setTimeout(() => setSyncState('online'), 2800);
    };
    const onOffline = () => setSyncState('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleApplyStudio = useCallback(
    (patch: {
      themePreset?: ThemePresetId;
      customTokens?: CustomThemeTokens;
      widgetLayout?: WidgetLayoutItem[];
      density?: DashboardDensity;
      sidebarCollapsed?: boolean;
      animationQuality?: AnimationQuality;
    }) => {
      if (patch.animationQuality) {
        setAnimationQuality(patch.animationQuality);
      }
      const { animationQuality: _ignored, ...rest } = patch;
      void _ignored;
      if (Object.keys(rest).length > 0) {
        setStudioState((prev) => ({ ...prev, ...rest }));
      }
    },
    [],
  );

  const handleToggleMonitoring = useCallback(() => {
    setMonitoringPaused((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('uang_kas_monitoring_paused', next ? '1' : '0');
      } catch {
        // ignore
      }
      showToast(next ? 'Pemantauan alert dijeda.' : 'Pemantauan alert diaktifkan kembali.');
      return next;
    });
  }, [showToast]);

  const handleCommitOfflineDraft = useCallback(
    async (draft: OfflineDraftTx) => {
      if (!user) throw new Error('Masuk terlebih dahulu untuk memposting draf.');
      setSyncState('syncing');
      try {
        await recordTransaction(user.uid, {
          type: draft.type,
          amount: draft.amount,
          walletId: draft.walletId,
          toWalletId: draft.toWalletId,
          categoryName: draft.categoryName,
          date: draft.date,
          description: draft.description,
          source: 'manual',
          idempotencyKey: draft.id,
        });
        setSyncState('updated');
        window.setTimeout(() => setSyncState('online'), 2000);
      } catch (err) {
        setSyncState('sync_failed');
        throw err;
      }
    },
    [user],
  );

  // Scoped Firestore listeners (gated on authReady && uid, bounded with limit)
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const ownerFilter = where('ownerId', '==', uid);

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) setProfile(snap.data() as UserProfile);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`),
    );

    const unsubPublicProfile = onSnapshot(
      doc(db, 'public_profiles', uid),
      (snap) => setPublicProfile(snap.exists() ? (snap.data() as PublicProfile) : null),
      (err) => console.warn('Public profile listener:', err),
    );

    const unsubWallets = onSnapshot(
      query(collection(db, `users/${uid}/wallets`), ownerFilter, limit(50)),
      (snap) => setWallets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Wallet, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/wallets`),
    );

    const unsubCats = onSnapshot(
      query(collection(db, `users/${uid}/categories`), ownerFilter, limit(100)),
      (snap) => setCategories(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/categories`),
    );

    const unsubTx = onSnapshot(
      query(collection(db, `users/${uid}/transactions`), ownerFilter, orderBy('date', 'desc'), limit(250)),
      (snap) => {
        const docs = snap.docs;
        setTransactions(docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) })));
        if (docs.length >= 250) {
          setTxCursor(docs[docs.length - 1]);
          setHasMoreTx(true);
        } else {
          setHasMoreTx(false);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/transactions`),
    );

    const unsubBudgets = onSnapshot(
      query(collection(db, `users/${uid}/budgets`), ownerFilter, limit(100)),
      (snap) => setBudgets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Budget, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/budgets`),
    );

    const unsubGoals = onSnapshot(
      query(collection(db, `users/${uid}/goals`), ownerFilter, limit(50)),
      (snap) => setGoals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavingsGoal, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/goals`),
    );

    const unsubRec = onSnapshot(
      query(collection(db, `users/${uid}/recurring`), ownerFilter, limit(50)),
      (snap) => setRecurring(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RecurringRule, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/recurring`),
    );

    const unsubAi = onSnapshot(
      query(collection(db, `users/${uid}/ai_messages`), ownerFilter, orderBy('createdAt', 'asc'), limit(60)),
      (snap) => setAiMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiMessage, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/ai_messages`),
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, `users/${uid}/notifications`), ownerFilter, orderBy('createdAt', 'desc'), limit(40)),
      (snap) => setNotifications(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))),
      (err) => console.warn('Notifications listener:', err),
    );

    const unsubExports = onSnapshot(
      query(collection(db, `users/${uid}/exports`), ownerFilter, orderBy('createdAt', 'desc'), limit(30)),
      (snap) => setExportHistory(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExportRecord, 'id'>) }))),
      (err) => console.warn('Exports listener:', err),
    );

    const unsubWatch = onSnapshot(
      query(collection(db, `users/${uid}/watchlists`), ownerFilter, limit(40)),
      (snap) => setWatchlist(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WatchlistItem, 'id'>) }))),
      (err) => console.warn('Watchlist listener:', err),
    );

    const unsubGroups = onSnapshot(
      query(collection(db, 'savings_groups'), where('memberIds', 'array-contains', uid), limit(25)),
      (snap) => setSavingsGroups(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavingsGroup, 'id'>) }))),
      (err) => console.warn('Savings groups listener:', err),
    );

    return () => {
      unsubProfile();
      unsubPublicProfile();
      unsubWallets();
      unsubCats();
      unsubTx();
      unsubBudgets();
      unsubGoals();
      unsubRec();
      unsubAi();
      unsubNotifs();
      unsubExports();
      unsubWatch();
      unsubGroups();
    };
  }, [authReady, uid]);

  const allTransactions = useMemo(() => {
    if (olderTransactions.length === 0) return transactions;
    const seen = new Set(transactions.map((t) => t.id));
    return [...transactions, ...olderTransactions.filter((t) => !seen.has(t.id))];
  }, [transactions, olderTransactions]);

  const handleLoadMoreTx = async () => {
    if (!uid || !txCursor || loadingMoreTx) return;
    setLoadingMoreTx(true);
    try {
      const page = await fetchTransactionsPage(uid, 100, txCursor);
      setOlderTransactions((prev) => [...prev, ...page.items]);
      setTxCursor(page.lastDoc);
      setHasMoreTx(page.hasMore);
      showToast(`Memuat ${page.items.length} transaksi lama tambahan.`);
    } catch {
      showToast('Gagal memuat transaksi lama.', 'error');
    } finally {
      setLoadingMoreTx(false);
    }
  };

  // Deterministic derived financial analytics
  const summary = useMemo(
    () => computeFinancialSummary(wallets, allTransactions, goals, categories, monthKey),
    [wallets, allTransactions, goals, categories, monthKey],
  );

  const dailyLimit = useMemo(
    () => computeSmartDailyLimit(summary, recurring, allTransactions, profile?.monthlyReserveTarget || 0, goals),
    [summary, recurring, allTransactions, profile?.monthlyReserveTarget, goals],
  );

  const health = useMemo(
    () => computeHealthAssessment(summary, budgets, goals),
    [summary, budgets, goals],
  );

  const forecast = useMemo(
    () => computeForecast(summary, recurring),
    [summary, recurring],
  );

  const anomalies = useMemo(
    () => detectSpendingAnomalies(allTransactions, monthKey),
    [allTransactions, monthKey],
  );

  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  const globalSearchMatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return { pages: NAV_ITEMS.slice(0, 6), txs: [] as Transaction[], groups: [] as SavingsGroup[] };
    return {
      pages: NAV_ITEMS.filter((n) => n.label.toLowerCase().includes(q) || n.group.toLowerCase().includes(q)),
      txs: allTransactions
        .filter((t) => t.description.toLowerCase().includes(q) || (t.categoryName || '').toLowerCase().includes(q))
        .slice(0, 5),
      groups: savingsGroups.filter((g) => g.name.toLowerCase().includes(q)).slice(0, 4),
    };
  }, [searchTerm, allTransactions, savingsGroups]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error(err);
      setAuthError('Gagal masuk dengan Google. Pastikan pop-up diizinkan lalu coba lagi.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    navigate('dashboard');
  };

  const toggleQuickTheme = async () => {
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    const nextPreset: ThemePresetId = isCurrentlyDark ? 'light' : 'dark';
    setStudioState((prev) => ({ ...prev, themePreset: nextPreset }));
    if (uid && profile) {
      await updateUserProfile(uid, { theme: nextPreset === 'dark' ? 'dark' : 'light' });
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center uk-canvas">
        <div className="flex flex-col items-center gap-3">
          <BrandMark size={36} customLogoUrl={customLogoUrl} />
          <p className="text-xs uk-muted">Memuat ekosistem UANG KAS...</p>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <WelcomeScreen onSignIn={handleSignIn} error={authError} />;
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeView)?.label || 'Beranda';

  const isCollapsed = studioState.sidebarCollapsed;
  const sidebarWidthPx = isCollapsed ? 68 : 240;

  const renderSidebarContent = (mobileDrawer = false) => {
    const collapsed = !mobileDrawer && isCollapsed;
    return (
      <>
        <div className={`h-16 flex items-center border-b uk-border shrink-0 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark size={26} customLogoUrl={customLogoUrl} />
            {!collapsed && <span className="text-base font-bold tracking-tight whitespace-nowrap truncate">UANG KAS</span>}
          </div>
          {!mobileDrawer && !collapsed && (
            <button
              type="button"
              onClick={() => setStudioState((prev) => ({ ...prev, sidebarCollapsed: true }))}
              className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
              aria-label="Perkecil sidebar"
              title="Perkecil sidebar"
            >
              <PanelLeftClose className="w-4 h-4 uk-muted" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className={`flex-1 space-y-5 overflow-y-auto ${collapsed ? 'p-2' : 'p-3'}`}>
          {collapsed && (
            <button
              type="button"
              onClick={() => setStudioState((prev) => ({ ...prev, sidebarCollapsed: false }))}
              className="w-full flex items-center justify-center py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              aria-label="Perluas sidebar"
              title="Perluas sidebar"
            >
              <PanelLeftOpen className="w-4 h-4 uk-muted" />
            </button>
          )}
          {NAV_GROUPS.map((group) => (
            <div key={group} className="space-y-0.5">
              {!collapsed && (
                <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider uk-muted">
                  {group}
                </div>
              )}
              {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      collapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3 py-2'
                    } ${
                      active
                        ? 'bg-[#FDF2F4] dark:bg-[#6D001A]/25 text-[#6D001A] dark:text-rose-300'
                        : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800/70 hover:text-[#171614] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={`border-t uk-border space-y-2 shrink-0 ${collapsed ? 'p-2 flex flex-col items-center' : 'p-4'}`}>
          {!collapsed && <PWAInstallButton compact />}
          {!collapsed && (
            <p className="text-[11px] uk-muted">
              {profile.developerCredit || 'Dikembangkan oleh ABI'}
            </p>
          )}
        </div>
      </>
    );
  };

  return (
    <div className="min-h-screen flex uk-canvas">
      {/* Desktop Sidebar */}
      <aside
        style={{ width: sidebarWidthPx }}
        className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 uk-surface border-r uk-border z-30 transition-[width] duration-200"
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] flex flex-col uk-surface h-full shadow-xl z-10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className="flex-1 flex flex-col min-w-0 transition-[padding] duration-200 lg:pl-[var(--uk-sidebar-width)]"
      >
        {/* Command Center Top Header */}
        <header className="sticky top-0 z-20 h-14 uk-surface border-b uk-border px-3 md:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>
            <span className="text-sm font-semibold truncate">{activeNavLabel}</span>
            <span className="hidden md:inline text-xs uk-muted">·</span>
            <span className="hidden md:inline text-xs uk-muted whitespace-nowrap">
              {getMonthLabel(monthKey)}
            </span>
            <span
              className={`hidden xl:inline-flex items-center gap-1.5 ml-2 text-[10px] font-mono uppercase tracking-wide ${
                syncState === 'offline' || syncState === 'sync_failed'
                  ? 'text-[#E11D48]'
                  : syncState === 'syncing'
                  ? 'text-[#F59E0B]'
                  : 'text-[#16A34A]'
              }`}
              title="Status koneksi & sinkronisasi"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              {syncState === 'offline'
                ? 'Offline'
                : syncState === 'syncing'
                ? 'Sinkron...'
                : syncState === 'updated'
                ? 'Tersimpan'
                : syncState === 'sync_failed'
                ? 'Gagal'
                : 'Online'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSearchOpen(true);
              }}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-500 hover:text-[#171614] dark:hover:text-white cursor-pointer"
              aria-label="Pencarian global"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Cari...</span>
            </button>

            {/* Display Currency Selector */}
            <select
              value={displayCurrency}
              onChange={(e) => setDisplayCurrency(e.target.value as DisplayCurrency)}
              aria-label="Mata uang tampilan"
              className="text-xs font-mono font-semibold px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent cursor-pointer"
            >
              <option value="IDR">IDR</option>
              <option value="JPY">JPY</option>
              <option value="USD">USD</option>
            </select>

            <input
              type="month"
              value={monthKey}
              onChange={(e) => {
                if (e.target.value) setMonthKey(e.target.value);
              }}
              aria-label="Pilih bulan laporan"
              className="hidden sm:block text-xs px-2 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent"
            />

            {/* Persistent Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                aria-label="Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#6D001A] text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1F1E1B] shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifikasi ({unreadNotifCount} baru)</span>
                    {unreadNotifCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllNotificationsRead(uid!, notifications)}
                        className="text-[11px] text-[#6D001A] dark:text-rose-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-neutral-500">
                        Belum ada notifikasi baru.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) markNotificationRead(uid!, n.id);
                            if (n.linkView && VALID_VIEWS.has(n.linkView as AppView)) {
                              navigate(n.linkView as AppView);
                            }
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-4 py-3 text-xs hover:bg-neutral-50 dark:hover:bg-neutral-800/40 cursor-pointer ${
                            !n.isRead ? 'bg-[#FDF2F4]/40 dark:bg-[#6D001A]/10' : ''
                          }`}
                        >
                          <div className="font-semibold">{n.title}</div>
                          <p className="text-neutral-500 mt-0.5">{n.body}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleQuickTheme}
              className="p-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              aria-label="Ganti tema terang atau gelap"
            >
              <Sun className="w-4 h-4 hidden dark:block" />
              <Moon className="w-4 h-4 block dark:hidden" />
            </button>
          </div>
        </header>

        {/* Scrollable View */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 md:px-8 py-6 pb-24 lg:pb-10 min-w-0">
          <PageTransition viewKey={activeView} quality={animationQuality}>
            {activeView === 'dashboard' && (
              <DashboardView
                profile={profile}
                summary={summary}
                dailyLimit={dailyLimit}
                wallets={wallets}
                transactions={allTransactions}
                budgets={budgets}
                goals={goals}
                recurring={recurring}
                anomalies={anomalies}
                displayCurrency={displayCurrency}
                fxRates={fxRates}
                widgetLayout={studioState.widgetLayout}
                animationQuality={animationQuality}
                onNavigate={navigate}
                onQuickAdd={() => {
                  navigate('transactions');
                  setOpenAddTrigger((n) => n + 1);
                }}
              />
            )}

            {activeView === 'transactions' && (
              <div className="space-y-4">
                <TransactionsView
                  uid={user.uid}
                  wallets={wallets}
                  categories={categories}
                  transactions={allTransactions}
                  openAddTrigger={openAddTrigger}
                  onNotify={showToast}
                />
                {hasMoreTx && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      disabled={loadingMoreTx}
                      onClick={handleLoadMoreTx}
                      className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      {loadingMoreTx ? 'Memuat transaksi lama...' : 'Muat lebih banyak transaksi lama'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeView === 'scanner' && (
              <CameraScanIntelligenceView
                uid={user.uid}
                wallets={wallets}
                categories={categories}
                transactions={allTransactions}
                onNotify={showToast}
              />
            )}

            {activeView === 'wallets' && (
              <WalletsView uid={user.uid} wallets={wallets} onNotify={showToast} />
            )}

            {activeView === 'budgets' && (
              <BudgetsView
                uid={user.uid}
                summary={summary}
                dailyLimit={dailyLimit}
                budgets={budgets}
                categories={categories}
                wallets={wallets}
                recurring={recurring}
                onNotify={showToast}
              />
            )}

            {activeView === 'savings' && (
              <SavingsView
                uid={user.uid}
                profile={profile}
                summary={summary}
                goals={goals}
                wallets={wallets}
                onNotify={showToast}
              />
            )}

            {activeView === 'shared_savings' && (
              <SharedSavingsView
                uid={user.uid}
                displayName={publicProfile?.displayName || profile.displayName}
                groups={savingsGroups}
                onNotify={showToast}
              />
            )}

            {activeView === 'social' && (
              <SocialFinanceView
                uid={user.uid}
                displayName={profile.displayName}
                publicProfile={publicProfile}
                onStartChat={(convId) => {
                  setPendingConvId(convId);
                  navigate('messaging');
                }}
                onNotify={showToast}
              />
            )}

            {activeView === 'messaging' && (
              <MessagingView
                uid={user.uid}
                displayName={publicProfile?.displayName || profile.displayName}
                initialConvId={pendingConvId}
                onNotify={showToast}
              />
            )}

            {activeView === 'analytics' && (
              <AnalyticsView
                summary={summary}
                health={health}
                forecast={forecast}
                anomalies={anomalies}
                transactions={allTransactions}
              />
            )}

            {activeView === 'global_finance' && (
              <GlobalFinanceView
                uid={user.uid}
                fxRates={fxRates}
                fxLoading={fxLoading}
                onRefreshFx={fetchFxRates}
                watchlist={watchlist}
                onNotify={showToast}
              />
            )}

            {activeView === 'ai' && (
              <AiAssistantView
                uid={user.uid}
                profile={profile}
                summary={summary}
                goals={goals}
                budgets={budgets}
                messages={aiMessages}
                fxRates={fxRates}
                sharedGroups={savingsGroups}
                animationQuality={animationQuality}
                onNotify={showToast}
              />
            )}

            {activeView === 'notebook' && (
              <ResearchNotebookView uid={user.uid} onNotify={showToast} />
            )}

            {activeView === 'studio' && (
              <StudioView
                uid={user.uid}
                themePreset={studioState.themePreset}
                customTokens={studioState.customTokens}
                widgetLayout={studioState.widgetLayout}
                density={studioState.density}
                sidebarCollapsed={studioState.sidebarCollapsed}
                animationQuality={animationQuality}
                onApplyStudio={handleApplyStudio}
                onBrandLogoChanged={setCustomLogoUrl}
                onNotify={showToast}
              />
            )}

            {activeView === 'lab' && (
              <CreativeAndOssLabView
                uid={user.uid}
                monitoringPaused={monitoringPaused}
                onToggleMonitoring={handleToggleMonitoring}
                onCommitOfflineDraft={handleCommitOfflineDraft}
                onNotify={showToast}
              />
            )}

            {activeView === 'data_center' && (
              <DataCenterView
                uid={user.uid}
                monthKey={monthKey}
                summary={summary}
                wallets={wallets}
                transactions={allTransactions}
                budgets={budgets}
                goals={goals}
                groups={savingsGroups}
                exportHistory={exportHistory}
                onNotify={showToast}
              />
            )}

            {activeView === 'settings' && (
              <SettingsView
                uid={user.uid}
                profile={profile}
                categories={categories}
                onSignOut={handleSignOut}
                onNotify={showToast}
              />
            )}
          </PageTransition>
        </main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/50" onClick={() => setSearchOpen(false)}>
          <div
            className="w-full max-w-lg rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1F1E1B] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800">
              <Search className="w-4 h-4 text-neutral-400" />
              <input
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari halaman, transaksi, atau grup tabungan..."
                className="flex-1 text-sm bg-transparent focus:outline-none"
              />
              <button type="button" onClick={() => setSearchOpen(false)} className="text-xs text-neutral-400 cursor-pointer">
                Tutup
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-3 space-y-3 text-xs">
              {globalSearchMatches.pages.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase text-neutral-400">Halaman</div>
                  {globalSearchMatches.pages.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        navigate(p.id);
                        setSearchOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 flex justify-between cursor-pointer"
                    >
                      <span className="font-medium">{p.label}</span>
                      <span className="text-neutral-400">{p.group}</span>
                    </button>
                  ))}
                </div>
              )}
              {globalSearchMatches.txs.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase text-neutral-400">Transaksi</div>
                  {globalSearchMatches.txs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        navigate('transactions');
                        setSearchOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 flex justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate">{t.description}</span>
                      <span className="font-mono tabular-nums shrink-0">{formatIDR(t.amount)}</span>
                    </button>
                  ))}
                </div>
              )}
              {globalSearchMatches.groups.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase text-neutral-400">Tabungan Bersama</div>
                  {globalSearchMatches.groups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        navigate('shared_savings');
                        setSearchOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi utama mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#1F1E1B]/95 backdrop-blur-sm border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-5 pb-safe"
      >
        {MOBILE_NAV_IDS.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active
                  ? 'text-[#6D001A] dark:text-rose-400'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              <Icon className="w-4.5 h-4.5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 lg:bottom-6 right-4 z-50 max-w-sm rounded-lg px-4 py-3 text-xs font-medium text-white shadow-lg border ${
            toast.tone === 'error'
              ? 'bg-[#E11D48] border-rose-700'
              : 'bg-[#171614] dark:bg-neutral-800 border-neutral-700'
          }`}
        >
          {toast.msg}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
