import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Wallet as WalletIcon,
  PiggyBank,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  formatIDR,
  getMonthLabel,
  type DailyLimitResult,
  type FinancialSummary,
  type SpendingAnomaly,
} from '../lib/financialEngine';
import { convertFromIDR, formatCurrencyAmount } from '../lib/currency';
import { DEFAULT_WIDGET_LAYOUT } from '../lib/themeEngine';
import { AnimatedCounter } from './motion/MotionPrimitives';
import {
  DEFAULT_VISIBLE_WIDGETS,
  type AnimationQuality,
  type AppView,
  type Budget,
  type DisplayCurrency,
  type FxRatesResponse,
  type RecurringRule,
  type SavingsGoal,
  type Transaction,
  type UserProfile,
  type Wallet,
  type WidgetLayoutItem,
} from '../types/finance';

const EMPTY_VAULT_IMG = '/src/assets/images/brand_empty_vault_1798031632041.jpg';
const PIE_COLORS = ['#6D001A', '#2563EB', '#10B981', '#F59E0B', '#64748B', '#E11D48'];

interface DashboardViewProps {
  profile: UserProfile;
  summary: FinancialSummary;
  dailyLimit: DailyLimitResult;
  wallets: Wallet[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  recurring: RecurringRule[];
  anomalies: SpendingAnomaly[];
  onNavigate: (view: AppView) => void;
  onQuickAdd: () => void;
  displayCurrency?: DisplayCurrency;
  fxRates?: FxRatesResponse | null;
  widgetLayout?: WidgetLayoutItem[];
  animationQuality?: AnimationQuality;
}

export function DashboardView({
  profile,
  summary,
  dailyLimit,
  wallets,
  transactions,
  budgets,
  goals,
  recurring,
  anomalies,
  onNavigate,
  onQuickAdd,
  displayCurrency = 'IDR',
  fxRates = null,
  widgetLayout,
  animationQuality = 'standard',
}: DashboardViewProps) {
  const legacyVisible = new Set(profile.visibleWidgets ?? DEFAULT_VISIBLE_WIDGETS);
  const resolvedLayout: WidgetLayoutItem[] =
    widgetLayout && widgetLayout.length > 0
      ? widgetLayout
      : DEFAULT_WIDGET_LAYOUT.map((item) => ({ ...item, visible: legacyVisible.has(item.id) }));
  const formatMaybeConverted = (amountIDR: number) => {
    if (displayCurrency === 'IDR') return null;
    const conv = convertFromIDR(amountIDR, displayCurrency, fxRates);
    return conv !== null ? `≈ ${formatCurrencyAmount(conv, displayCurrency)}` : `Kurs ${displayCurrency} belum tersedia`;
  };
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const activeWallets = wallets.filter((w) => !w.isArchived);
  const recentTx = transactions.slice(0, 6);

  // Build priority alerts from real data only
  const alerts: Array<{ title: string; detail: string; actionView: AppView; actionLabel: string }> = [];
  const monthBudgets = budgets.filter((b) => b.monthKey === summary.monthKey);
  for (const b of monthBudgets) {
    const spent = b.categoryName
      ? summary.categoryBreakdown.find((c) => c.name === b.categoryName)?.amount || 0
      : summary.monthlyExpense;
    const pct = b.limitAmount > 0 ? Math.round((spent / b.limitAmount) * 100) : 0;
    if (pct >= b.alertThreshold) {
      alerts.push({
        title: `Anggaran ${b.name} mencapai ${pct}%`,
        detail: `${formatIDR(spent)} dari batas ${formatIDR(b.limitAmount)} bulan ini.`,
        actionView: 'budgets',
        actionLabel: 'Tinjau anggaran',
      });
    }
  }
  const activeRecurring = recurring.filter((r) => r.status === 'active');
  if (activeRecurring.length > 0) {
    alerts.push({
      title: `${activeRecurring.length} jadwal transaksi berulang aktif`,
      detail: 'Pastikan Anda mengonfirmasi tagihan saat jatuh tempo agar buku besar tetap akurat.',
      actionView: 'budgets',
      actionLabel: 'Lihat jadwal',
    });
  }
  if (anomalies.length > 0) {
    alerts.push({
      title: anomalies[0].title,
      detail: anomalies[0].reason,
      actionView: 'analytics',
      actionLabel: 'Cek analisis',
    });
  }

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Ringkasan · {getMonthLabel(summary.monthKey)}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111111] dark:text-white">
            Halo, {profile.displayName.split(' ')[0]}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {activeWallets.length === 0 && (
            <button
              type="button"
              onClick={() => onNavigate('wallets')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 text-[#111111] dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <WalletIcon className="w-4 h-4" />
              Buat Dompet
            </button>
          )}
          <button
            type="button"
            onClick={onQuickAdd}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Catat Transaksi
          </button>
        </div>
      </div>

      {/* Zero-Data Honest Onboarding State */}
      {activeWallets.length === 0 && transactions.length === 0 && (
        <section className="grid grid-cols-1 md:grid-cols-12 gap-6 bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
          <div className="md:col-span-5 min-h-[200px] bg-neutral-100 dark:bg-neutral-900">
            <img
              src={EMPTY_VAULT_IMG}
              alt="Dompet awal bersih UANG KAS dengan saldo awal Rp0"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-7 p-6 md:p-8 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#6D001A] dark:text-rose-400">
              Mulai dari Nol · Tanpa Data Palsu
            </p>
            <h2 className="mt-2 text-xl font-semibold text-[#111111] dark:text-white">
              Saldo awal Anda saat ini Rp0
            </h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-lg">
              UANG KAS tidak pernah memasukkan transaksi fiktif. Langkah pertama: buat dompet (Tunai, Rekening Bank, atau E-Wallet) beserta saldo awal terverifikasi bila ada, lalu catat arus kas Anda.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('wallets')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tambah Dompet Pertama
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ai')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-neutral-200 dark:border-neutral-700 text-[#111111] dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tanya Asisten AI
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Compact Ecosystem Quick Navigation */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Scan Struk AI', desc: 'OCR lokal + review sebelum simpan', view: 'scanner' as AppView },
          { label: 'Tabungan Keluarga', desc: 'Ledger terpisah & izin anggota', view: 'shared_savings' as AppView },
          { label: 'Global Finance & FX', desc: 'Kurs IDR/JPY/USD & Terminal', view: 'global_finance' as AppView },
          { label: 'UANG KAS Studio', desc: 'Tema, AI Design Agent & animasi', view: 'studio' as AppView },
        ].map((item) => (
          <button
            key={item.view}
            type="button"
            onClick={() => onNavigate(item.view)}
            className="text-left px-4 py-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] hover:border-[#F06432] transition-colors cursor-pointer"
          >
            <div className="text-xs font-semibold text-[#171614] dark:text-white">{item.label}</div>
            <div className="text-[11px] text-neutral-500 mt-0.5 truncate">{item.desc}</div>
          </button>
        ))}
      </section>

      {/* Customizable Studio Widget Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {resolvedLayout.filter((item) => item.visible).map((item) => {
          const spanClass = item.span === 2 || item.id === 'summary_cards' ? 'lg:col-span-2' : 'lg:col-span-1';

          if (item.id === 'summary_cards') {
            return (
              <section key={item.id} className={`${spanClass} grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4`}>
                <div className="bg-white dark:bg-[#1F1E1B] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 min-w-0">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Total Saldo Aktif</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#171614] dark:text-white truncate" title={formatIDR(summary.totalBalance)}>
                    <AnimatedCounter value={summary.totalBalance} formatFn={(v) => formatIDR(v)} quality={animationQuality} />
                  </p>
                  {displayCurrency !== 'IDR' && (
                    <p className="text-[11px] font-mono tabular-nums text-[#6D001A] dark:text-rose-300 mt-0.5">
                      {formatMaybeConverted(summary.totalBalance)}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                    {activeWallets.length} dompet · Likuid {formatIDR(summary.liquidBalance, true)}
                  </p>
                </div>

                <div className="bg-white dark:bg-[#1F1E1B] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 min-w-0">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Pemasukan Bulan Ini</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#16A34A] dark:text-emerald-400 truncate" title={formatIDR(summary.monthlyIncome)}>
                    <AnimatedCounter value={summary.monthlyIncome} formatFn={(v) => formatIDR(v)} quality={animationQuality} />
                  </p>
                  {displayCurrency !== 'IDR' && (
                    <p className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5">
                      {formatMaybeConverted(summary.monthlyIncome)}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                    Di luar transfer internal & saldo awal
                  </p>
                </div>

                <div className="bg-white dark:bg-[#1F1E1B] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 min-w-0">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Pengeluaran Bulan Ini</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#E11D48] truncate" title={formatIDR(summary.monthlyExpense)}>
                    <AnimatedCounter value={summary.monthlyExpense} formatFn={(v) => formatIDR(v)} quality={animationQuality} />
                  </p>
                  {displayCurrency !== 'IDR' && (
                    <p className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5">
                      {formatMaybeConverted(summary.monthlyExpense)}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                    Pokok {formatIDR(summary.monthlyEssentialExpense, true)} · Variabel {formatIDR(summary.monthlyVariableExpense, true)}
                  </p>
                </div>

                <div className="bg-white dark:bg-[#1F1E1B] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 min-w-0">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Arus Kas Bersih</p>
                  <p
                    className={`mt-2 text-2xl font-bold font-mono tabular-nums truncate ${
                      summary.monthlyNetCashFlow >= 0
                        ? 'text-[#171614] dark:text-white'
                        : 'text-[#E11D48]'
                    }`}
                    title={formatIDR(summary.monthlyNetCashFlow)}
                  >
                    <AnimatedCounter value={summary.monthlyNetCashFlow} formatFn={(v) => formatIDR(v)} quality={animationQuality} />
                  </p>
                  {displayCurrency !== 'IDR' && (
                    <p className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5">
                      {formatMaybeConverted(summary.monthlyNetCashFlow)}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                    {summary.savingsRate !== null
                      ? `Tingkat tabungan ${summary.savingsRate}%`
                      : 'Belum ada pemasukan periode ini'}
                  </p>
                </div>
              </section>
            );
          }

          if (item.id === 'daily_limit') {
            return (
              <div key={item.id} className={`${spanClass} bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Batas Pengeluaran Harian Aman
                    </p>
                    <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#6D001A] dark:text-rose-400">
                      {formatIDR(dailyLimit.recommendedDailyLimit)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('budgets')}
                    className="text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:text-[#6D001A] dark:hover:text-rose-400 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Atur
                  </button>
                </div>
                <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-500 dark:text-neutral-400">Terpakai hari ini</span>
                    <span className="font-mono tabular-nums font-medium">{formatIDR(dailyLimit.spentToday)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-500 dark:text-neutral-400">Sisa hari ini</span>
                    <span className={`font-mono tabular-nums font-medium ${dailyLimit.remainingToday < 0 ? 'text-[#E11D48]' : 'text-[#10B981]'}`}>
                      {formatIDR(dailyLimit.remainingToday)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-500 dark:text-neutral-400">Sisa hari bulan ini</span>
                    <span className="font-mono tabular-nums">{dailyLimit.remainingDays} hari</span>
                  </div>
                </div>
                <p className="mt-4 text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Dihitung dari saldo likuid dikurangi tagihan berulang mendatang, alokasi tabungan aktif, dan cadangan kas bulanan ({formatIDR(dailyLimit.reserveBuffer, true)}).
                </p>
              </div>
            );
          }

          if (item.id === 'priorities') {
            return (
              <div key={item.id} className={`${spanClass} bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6`}>
                <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
                  Prioritas Keuangan Saat Ini
                </h2>
                {alerts.length === 0 ? (
                  <div className="mt-4 py-6 text-sm text-neutral-500 dark:text-neutral-400">
                    Tidak ada peringatan anggaran atau anomali terdeteksi saat ini. Terus jaga pencatatan rutin agar analisis tetap akurat.
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
                    {alerts.slice(0, 3).map((a, idx) => (
                      <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#111111] dark:text-neutral-100">{a.title}</p>
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{a.detail}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate(a.actionView)}
                          className="text-xs font-medium text-[#6D001A] dark:text-rose-400 hover:underline whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                        >
                          {a.actionLabel}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          }

          if (item.id === 'cashflow_chart') {
            return (
              <div key={item.id} className={`${spanClass} bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6`}>
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
                      Arus Kas 6 Bulan Terakhir
                    </h2>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      Perbandingan pemasukan dan pengeluaran aktual ({item.chartType === 'area' ? 'Area' : 'Batang'})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('analytics')}
                    className="text-xs font-medium text-[#6D001A] dark:text-rose-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Analisis lengkap
                  </button>
                </div>
                {summary.monthlySeries.every((m) => m.income === 0 && m.expense === 0) ? (
                  <div className="h-56 flex items-center justify-center text-sm text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-lg">
                    Grafik akan muncul setelah transaksi tercatat.
                  </div>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      {item.chartType === 'area' ? (
                        <AreaChart data={summary.monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
                          <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                          <YAxis tickFormatter={(v) => formatIDR(Number(v), true)} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={68} />
                          <Tooltip
                            formatter={(value) => formatIDR(Number(value))}
                            contentStyle={{ borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', fontSize: '12px' }}
                          />
                          <Area type="monotone" dataKey="income" name="Pemasukan" stroke="#10B981" fill="#10B981" fillOpacity={0.18} strokeWidth={2} />
                          <Area type="monotone" dataKey="expense" name="Pengeluaran" stroke="#E11D48" fill="#E11D48" fillOpacity={0.16} strokeWidth={2} />
                        </AreaChart>
                      ) : (
                        <BarChart data={summary.monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
                          <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                          <YAxis tickFormatter={(v) => formatIDR(Number(v), true)} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={68} />
                          <Tooltip
                            formatter={(value) => formatIDR(Number(value))}
                            contentStyle={{ borderRadius: '8px', border: '1px solid rgba(148,163,184,0.25)', fontSize: '12px' }}
                          />
                          <Bar dataKey="income" name="Pemasukan" fill="#10B981" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="expense" name="Pengeluaran" fill="#E11D48" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            );
          }

          if (item.id === 'category_chart') {
            return (
              <div key={item.id} className={`${spanClass} bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6`}>
                <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
                  Distribusi Pengeluaran
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 mb-4">
                  Berdasarkan kategori · {getMonthLabel(summary.monthKey)}
                </p>
                {summary.categoryBreakdown.length === 0 ? (
                  <div className="h-56 flex items-center justify-center text-sm text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-lg">
                    Belum ada pengeluaran pada bulan ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4">
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={summary.categoryBreakdown.slice(0, 6)}
                            dataKey="amount"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={45}
                            outerRadius={72}
                            paddingAngle={2}
                          >
                            {summary.categoryBreakdown.slice(0, 6).map((_, i) => (
                              <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value) => formatIDR(Number(value))} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-2">
                      {summary.categoryBreakdown.slice(0, 5).map((cat, idx) => (
                        <div key={cat.name} className="flex items-center justify-between text-xs gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                            <span className="truncate text-neutral-700 dark:text-neutral-300">{cat.name}</span>
                          </div>
                          <span className="font-mono tabular-nums text-[#111111] dark:text-neutral-100 shrink-0">
                            {formatIDR(cat.amount, true)} · {cat.share}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          }

          if (item.id === 'recent_transactions') {
            return (
              <div key={item.id} className={`${spanClass} bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6`}>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
                    Transaksi Terbaru
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('transactions')}
                    className="text-xs font-medium text-[#6D001A] dark:text-rose-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Lihat semua
                  </button>
                </div>
                {recentTx.length === 0 ? (
                  <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    Belum ada transaksi tercatat.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {recentTx.map((tx) => {
                      const isIn = tx.type === 'income' || tx.type === 'opening_balance';
                      const isOut = tx.type === 'expense';
                      return (
                        <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center shrink-0">
                              {isIn ? (
                                <ArrowDownLeft className="w-4 h-4 text-[#10B981]" />
                              ) : isOut ? (
                                <ArrowUpRight className="w-4 h-4 text-[#E11D48]" />
                              ) : (
                                <PiggyBank className="w-4 h-4 text-[#2563EB]" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className={`text-sm font-medium truncate ${tx.status === 'reversed' ? 'line-through text-neutral-400' : 'text-[#111111] dark:text-neutral-100'}`}>
                                {tx.description}
                              </p>
                              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                                {tx.date} · {tx.categoryName || tx.type} · {walletMap.get(tx.walletId) || 'Dompet'}
                                {tx.status === 'reversed' ? ' · Dibatalkan' : ''}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`text-sm font-mono tabular-nums font-semibold shrink-0 ${
                              tx.status === 'reversed'
                                ? 'text-neutral-400 line-through'
                                : isIn
                                ? 'text-[#10B981]'
                                : isOut
                                ? 'text-[#E11D48]'
                                : 'text-[#2563EB]'
                            }`}
                          >
                            {isIn ? '+' : isOut ? '-' : ''}{formatIDR(tx.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          if (item.id === 'goals_preview') {
            return (
              <div key={item.id} className={`${spanClass} bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6`}>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
                    Target Tabungan Aktif
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('savings')}
                    className="text-xs font-medium text-[#6D001A] dark:text-rose-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Kelola
                  </button>
                </div>
                {goals.length === 0 ? (
                  <div className="py-6 text-center">
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                      Belum ada target tabungan dibuat.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('savings')}
                      className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#6D001A] dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Buat target pertama
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {goals.slice(0, 4).map((g) => {
                      const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
                      return (
                        <div key={g.id}>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-[#111111] dark:text-neutral-100 truncate">{g.name}</span>
                            <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-400 shrink-0">{pct}%</span>
                          </div>
                          <div className="mt-1.5 h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                            <div className="h-full bg-[#2563EB] rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
                          </div>
                          <p className="mt-1 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                            {formatIDR(g.currentAmount)} / {formatIDR(g.targetAmount)} · Tenggat {g.targetDate}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          return null;
        })}
      </div>
    </div>
  );
}
