import { useState } from 'react';
import {
  CalendarClock,
  Check,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { Modal } from './Modal';
import {
  formatIDR,
  getMonthLabel,
  getTodayJakarta,
  parseIndonesianAmount,
  type DailyLimitResult,
  type FinancialSummary,
} from '../lib/financialEngine';
import {
  confirmRecurringRule,
  createRecurringRule,
  deleteBudget,
  deleteRecurringRule,
  saveBudget,
  toggleRecurringRule,
} from '../services/financeStore';
import type {
  Budget,
  BudgetPeriod,
  Category,
  RecurringFrequency,
  RecurringRule,
  Wallet,
} from '../types/finance';

interface BudgetsViewProps {
  uid: string;
  summary: FinancialSummary;
  dailyLimit: DailyLimitResult;
  budgets: Budget[];
  categories: Category[];
  wallets: Wallet[];
  recurring: RecurringRule[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const FREQ_LABELS: Record<RecurringFrequency, string> = {
  daily: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan',
  yearly: 'Tahunan',
};

export function BudgetsView({
  uid,
  summary,
  dailyLimit,
  budgets,
  categories,
  wallets,
  recurring,
  onNotify,
}: BudgetsViewProps) {
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [showRecModal, setShowRecModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Budget form
  const [bName, setBName] = useState('');
  const [bCategory, setBCategory] = useState('');
  const [bPeriod, setBPeriod] = useState<BudgetPeriod>('monthly');
  const [bLimitRaw, setBLimitRaw] = useState('');
  const [bThreshold, setBThreshold] = useState(75);

  // Recurring form
  const [rName, setRName] = useState('');
  const [rType, setRType] = useState<'income' | 'expense'>('expense');
  const [rAmountRaw, setRAmountRaw] = useState('');
  const [rWalletId, setRWalletId] = useState('');
  const [rCategoryName, setRCategoryName] = useState('');
  const [rFreq, setRFreq] = useState<RecurringFrequency>('monthly');
  const [rNextDate, setRNextDate] = useState(getTodayJakarta());

  const activeWallets = wallets.filter((w) => !w.isArchived);
  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const monthBudgets = budgets.filter((b) => b.monthKey === summary.monthKey);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const limitAmt = parseIndonesianAmount(bLimitRaw);
    if (!limitAmt || limitAmt <= 0) {
      onNotify('Masukkan batas anggaran yang valid.', 'error');
      return;
    }
    setSaving(true);
    try {
      const cat = expenseCategories.find((c) => c.name === bCategory);
      await saveBudget(uid, {
        name: bName.trim() || bCategory || 'Anggaran Bulanan',
        categoryId: cat?.id || '',
        categoryName: bCategory,
        period: bPeriod,
        monthKey: summary.monthKey,
        limitAmount: limitAmt,
        alertThreshold: bThreshold,
      });
      setShowBudgetModal(false);
      setBName('');
      setBLimitRaw('');
      setBCategory('');
      onNotify('Anggaran berhasil disimpan.');
    } catch {
      onNotify('Gagal menyimpan anggaran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseIndonesianAmount(rAmountRaw);
    if (!amt || amt <= 0) {
      onNotify('Masukkan nominal transaksi berulang yang valid.', 'error');
      return;
    }
    const targetWallet = rWalletId || activeWallets[0]?.id;
    if (!targetWallet) {
      onNotify('Buat dompet terlebih dahulu.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createRecurringRule(uid, {
        name: rName.trim(),
        type: rType,
        amount: amt,
        walletId: targetWallet,
        categoryName: rCategoryName || (rType === 'income' ? 'Gaji' : 'Langganan'),
        frequency: rFreq,
        nextDueDate: rNextDate,
        status: 'active',
      });
      setShowRecModal(false);
      setRName('');
      setRAmountRaw('');
      onNotify('Jadwal transaksi berulang berhasil ditambahkan.');
    } catch {
      onNotify('Gagal menambah jadwal berulang.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRule = async (rule: RecurringRule) => {
    try {
      await confirmRecurringRule(uid, rule);
      onNotify(`"${rule.name}" dicatat ke buku besar dan jadwal diperbarui.`);
    } catch {
      onNotify('Gagal mengonfirmasi transaksi berulang.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Perencanaan & Disiplin Kas · {getMonthLabel(summary.monthKey)}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111111] dark:text-white">
            Anggaran & Jadwal Berulang
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setRWalletId(activeWallets[0]?.id || '');
              setShowRecModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-neutral-200 dark:border-neutral-700 text-[#111111] dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarClock className="w-4 h-4" />
            Tambah Jadwal
          </button>
          <button
            type="button"
            onClick={() => setShowBudgetModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Anggaran
          </button>
        </div>
      </div>

      {/* Smart Daily Spending Limit Breakdown */}
      <section className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Batas Pengeluaran Harian Ideal
            </p>
            <p className="mt-1 text-3xl font-bold font-mono tabular-nums text-[#6D001A] dark:text-rose-400">
              {formatIDR(dailyLimit.recommendedDailyLimit)}
              <span className="text-sm font-normal text-neutral-500 dark:text-neutral-400"> / hari</span>
            </p>
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Terpakai hari ini: <span className="font-mono tabular-nums font-medium text-[#111111] dark:text-neutral-100">{formatIDR(dailyLimit.spentToday)}</span> · Sisa hari: {dailyLimit.remainingDays} hari
          </div>
        </div>
        <div className="mt-6 pt-5 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="text-neutral-500 dark:text-neutral-400">Saldo Likuid</p>
            <p className="mt-1 font-mono tabular-nums font-semibold text-sm">{formatIDR(dailyLimit.liquidBalance)}</p>
          </div>
          <div>
            <p className="text-neutral-500 dark:text-neutral-400">− Tagihan Berulang</p>
            <p className="mt-1 font-mono tabular-nums font-semibold text-sm">{formatIDR(dailyLimit.upcomingRecurringCommitments)}</p>
          </div>
          <div>
            <p className="text-neutral-500 dark:text-neutral-400">− Alokasi Tabungan</p>
            <p className="mt-1 font-mono tabular-nums font-semibold text-sm">{formatIDR(dailyLimit.plannedSavingsAllocation)}</p>
          </div>
          <div>
            <p className="text-neutral-500 dark:text-neutral-400">− Cadangan Kas</p>
            <p className="mt-1 font-mono tabular-nums font-semibold text-sm">{formatIDR(dailyLimit.reserveBuffer)}</p>
          </div>
        </div>
      </section>

      {/* Budget Cards */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-[#111111] dark:text-white">
          Daftar Anggaran Bulan Ini
        </h2>
        {monthBudgets.length === 0 ? (
          <div className="bg-white dark:bg-[#161619] border border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
            Belum ada anggaran ditetapkan untuk {getMonthLabel(summary.monthKey)}. Klik <strong>Buat Anggaran</strong> untuk memantau pengeluaran per kategori.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {monthBudgets.map((b) => {
              const spent = b.categoryName
                ? summary.categoryBreakdown.find((c) => c.name === b.categoryName)?.amount || 0
                : summary.monthlyExpense;
              const pct = b.limitAmount > 0 ? Math.round((spent / b.limitAmount) * 100) : 0;
              const remaining = b.limitAmount - spent;
              const barColor = pct >= 100 ? 'bg-[#E11D48]' : pct >= b.alertThreshold ? 'bg-[#F59E0B]' : 'bg-[#10B981]';
              const statusText = pct >= 100 ? 'Melebihi batas' : pct >= b.alertThreshold ? `Peringatan (${b.alertThreshold}%)` : 'Terkendali';

              return (
                <div key={b.id} className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        {b.categoryName || 'Semua Pengeluaran'} · Ambang peringatan {b.alertThreshold}%
                      </p>
                      <h3 className="mt-0.5 text-base font-semibold text-[#111111] dark:text-white">{b.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteBudget(uid, b.id).then(() => onNotify('Anggaran dihapus.'))}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-[#E11D48] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      aria-label={`Hapus anggaran ${b.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums font-semibold text-sm text-[#111111] dark:text-white">
                      {formatIDR(spent)} <span className="font-normal text-neutral-500">/ {formatIDR(b.limitAmount)}</span>
                    </span>
                    <span className={`font-medium ${pct >= 100 ? 'text-[#E11D48]' : pct >= b.alertThreshold ? 'text-[#F59E0B]' : 'text-[#16A34A]'}`}>
                      {pct}% · {statusText}
                    </span>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-300 ${barColor}`} style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                  <p className="mt-2 text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                    {remaining >= 0 ? `Sisa anggaran ${formatIDR(remaining)}` : `Selisih berlebih ${formatIDR(Math.abs(remaining))}`}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recurring Rules */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#111111] dark:text-white">
            Pengingat Transaksi Berulang
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Tagihan terjadwal tidak diposting otomatis tanpa konfirmasi Anda.
          </p>
        </div>
        {recurring.length === 0 ? (
          <div className="bg-white dark:bg-[#161619] border border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
            Belum ada jadwal gaji, sewa, listrik, atau langganan berulang.
          </div>
        ) : (
          <div className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl divide-y divide-neutral-200 dark:divide-neutral-800">
            {recurring.map((r) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111111] dark:text-white">
                    {r.name}
                    {r.status === 'paused' ? ' (Dijeda)' : ''}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {FREQ_LABELS[r.frequency]} · Jatuh tempo {r.nextDueDate} · {r.categoryName || 'Umum'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <span className={`font-mono tabular-nums text-sm font-semibold ${r.type === 'income' ? 'text-[#10B981]' : 'text-[#E11D48]'}`}>
                    {r.type === 'income' ? '+' : '-'}{formatIDR(r.amount)}
                  </span>
                  {r.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => handleConfirmRule(r)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Konfirmasi Catat
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleRecurringRule(uid, r)}
                    className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    aria-label={r.status === 'active' ? 'Jeda jadwal' : 'Aktifkan jadwal'}
                  >
                    {r.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRecurringRule(uid, r.id).then(() => onNotify('Jadwal dihapus.'))}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-[#E11D48] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    aria-label="Hapus jadwal"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Budget Modal */}
      <Modal
        open={showBudgetModal}
        onClose={() => setShowBudgetModal(false)}
        title="Buat Anggaran Baru"
        description={`Periode aktif: ${getMonthLabel(summary.monthKey)}`}
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Nama Anggaran
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="Contoh: Anggaran Makan Harian"
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Kategori (Opsional)
              </label>
              <select
                value={bCategory}
                onChange={(e) => setBCategory(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
              >
                <option value="">Semua Pengeluaran</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Periode
              </label>
              <select
                value={bPeriod}
                onChange={(e) => setBPeriod(e.target.value as BudgetPeriod)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
              >
                <option value="monthly">Bulanan</option>
                <option value="weekly">Mingguan</option>
                <option value="daily">Harian</option>
                <option value="annual">Tahunan</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Batas Nominal (IDR)
              </label>
              <input
                type="text"
                required
                value={bLimitRaw}
                onChange={(e) => setBLimitRaw(e.target.value)}
                placeholder="Contoh: 1,5jt atau 1500000"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[#6D001A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Ambang Peringatan (%)
              </label>
              <select
                value={bThreshold}
                onChange={(e) => setBThreshold(Number(e.target.value))}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
              >
                <option value={50}>50%</option>
                <option value={75}>75%</option>
                <option value={90}>90%</option>
                <option value={100}>100%</option>
              </select>
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <button type="button" onClick={() => setShowBudgetModal(false)} className="px-4 py-2 text-sm font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 cursor-pointer">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer">
              {saving ? 'Menyimpan...' : 'Simpan Anggaran'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Recurring Modal */}
      <Modal
        open={showRecModal}
        onClose={() => setShowRecModal(false)}
        title="Tambah Jadwal Transaksi Berulang"
        description="Sistem akan mengingatkan saat jatuh tempo tanpa memposting diam-diam."
      >
        <form onSubmit={handleSaveRecurring} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Nama Tagihan / Pemasukan
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={rName}
              onChange={(e) => setRName(e.target.value)}
              placeholder="Contoh: Listrik PLN, Sewa Kos, Gaji Bulanan"
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Jenis</label>
              <select value={rType} onChange={(e) => setRType(e.target.value as 'income' | 'expense')} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
                <option value="expense">Pengeluaran</option>
                <option value="income">Pemasukan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Frekuensi</label>
              <select value={rFreq} onChange={(e) => setRFreq(e.target.value as RecurringFrequency)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
                <option value="monthly">Bulanan</option>
                <option value="weekly">Mingguan</option>
                <option value="daily">Harian</option>
                <option value="yearly">Tahunan</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Nominal (IDR)</label>
              <input type="text" required value={rAmountRaw} onChange={(e) => setRAmountRaw(e.target.value)} placeholder="Contoh: 450rb" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Jatuh Tempo Berikutnya</label>
              <input type="date" required value={rNextDate} onChange={(e) => setRNextDate(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Dompet</label>
              <select value={rWalletId} onChange={(e) => setRWalletId(e.target.value)} required className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Kategori</label>
              <input type="text" value={rCategoryName} onChange={(e) => setRCategoryName(e.target.value)} placeholder="Contoh: Utilitas & Listrik" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <button type="button" onClick={() => setShowRecModal(false)} className="px-4 py-2 text-sm font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 cursor-pointer">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer">
              {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
