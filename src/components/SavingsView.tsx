import { useState } from 'react';
import { Plus, Trash2, PiggyBank } from 'lucide-react';
import { Modal } from './Modal';
import {
  computeEmergencyFund,
  computeSavingsStrategies,
  daysBetween,
  formatIDR,
  getTodayJakarta,
  parseIndonesianAmount,
  type FinancialSummary,
} from '../lib/financialEngine';
import {
  deleteSavingsGoal,
  recordTransaction,
  saveSavingsGoal,
  updateUserProfile,
} from '../services/financeStore';
import type {
  GoalPriority,
  SavingsGoal,
  SavingsStrategy,
  ScheduleType,
  UserProfile,
  Wallet,
} from '../types/finance';

const SAVINGS_HERO_IMG = '/src/assets/images/brand_savings_growth_1798031633058.jpg';

interface SavingsViewProps {
  uid: string;
  profile: UserProfile;
  summary: FinancialSummary;
  goals: SavingsGoal[];
  wallets: Wallet[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function SavingsView({ uid, profile, summary, goals, wallets, onNotify }: SavingsViewProps) {
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [saving, setSaving] = useState(false);

  // Goal form
  const [gName, setGName] = useState('');
  const [gTargetRaw, setGTargetRaw] = useState('');
  const [gTargetDate, setGTargetDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 12);
    return d.toISOString().slice(0, 10);
  });
  const [gPriority, setGPriority] = useState<GoalPriority>('high');
  const [gSchedule, setGSchedule] = useState<ScheduleType>('monthly');
  const [gDesc, setGDesc] = useState('');

  // Contribution form
  const [cAmountRaw, setCAmountRaw] = useState('');
  const [cSourceWallet, setCSourceWallet] = useState('');
  const [cDestWallet, setCDestWallet] = useState('');
  const [cMode, setCMode] = useState<'contribute' | 'withdraw'>('contribute');

  // Emergency Fund Calculator state
  const [efEssentialRaw, setEfEssentialRaw] = useState(String(summary.monthlyEssentialExpense || 2500000));
  const [efMonths, setEfMonths] = useState(6);
  const [efDependents, setEfDependents] = useState(0);

  // Savings Simulator state
  const [simTargetRaw, setSimTargetRaw] = useState('20000000');
  const [simMonthlyRaw, setSimMonthlyRaw] = useState('1000000');
  const [simCutRaw, setSimCutRaw] = useState('0');

  const activeWallets = wallets.filter((w) => !w.isArchived);
  const strategies = computeSavingsStrategies(summary);
  const today = getTodayJakarta();

  const efEssential = parseIndonesianAmount(efEssentialRaw) || 0;
  const emergencyResult = computeEmergencyFund(
    efEssential,
    efMonths,
    efDependents,
    summary.savingsWalletBalance,
    Math.max(0, summary.monthlyNetCashFlow),
  );

  const simTarget = parseIndonesianAmount(simTargetRaw) || 0;
  const simMonthly = (parseIndonesianAmount(simMonthlyRaw) || 0) + (parseIndonesianAmount(simCutRaw) || 0);
  const simMonthsNeeded = simTarget > 0 && simMonthly > 0 ? Math.ceil(simTarget / simMonthly) : null;

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmt = parseIndonesianAmount(gTargetRaw);
    if (!targetAmt || targetAmt <= 0) {
      onNotify('Target nominal harus lebih dari Rp0.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveSavingsGoal(uid, {
        name: gName.trim(),
        targetAmount: targetAmt,
        currentAmount: 0,
        targetDate: gTargetDate,
        priority: gPriority,
        scheduleType: gSchedule,
        description: gDesc.trim(),
        status: 'active',
      });
      setShowGoalModal(false);
      setGName('');
      setGTargetRaw('');
      setGDesc('');
      onNotify('Target tabungan baru berhasil dibuat.');
    } catch {
      onNotify('Gagal membuat target tabungan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    const amt = parseIndonesianAmount(cAmountRaw);
    if (!amt || amt <= 0) {
      onNotify('Masukkan nominal kontribusi yang valid.', 'error');
      return;
    }
    const walletId = cSourceWallet || activeWallets[0]?.id;
    if (!walletId) {
      onNotify('Buat dompet terlebih dahulu untuk mencatat alokasi tabungan.', 'error');
      return;
    }
    setSaving(true);
    try {
      await recordTransaction(uid, {
        type: cMode === 'contribute' ? 'savings_contribution' : 'savings_withdrawal',
        amount: amt,
        walletId,
        toWalletId: cDestWallet && cDestWallet !== walletId ? cDestWallet : undefined,
        goalId: contribGoal.id,
        categoryName: 'Tabungan',
        date: today,
        description:
          cMode === 'contribute'
            ? `Setoran ke target ${contribGoal.name}`
            : `Penarikan dari target ${contribGoal.name}`,
        source: 'manual',
      });
      setContribGoal(null);
      setCAmountRaw('');
      onNotify(
        cMode === 'contribute'
          ? 'Setoran tabungan tercatat tanpa menggandakan kekayaan.'
          : 'Penarikan tabungan berhasil dicatat.',
      );
    } catch {
      onNotify('Gagal mencatat mutasi tabungan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectStrategy = async (strategy: SavingsStrategy) => {
    try {
      await updateUserProfile(uid, { savingsStrategy: strategy });
      onNotify('Strategi tabungan berhasil diperbarui.');
    } catch {
      onNotify('Gagal memperbarui strategi tabungan.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Perencanaan Kekayaan & Strategi Realistis
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111111] dark:text-white">
            Tabungan Cerdas & Target
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowGoalModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Target Baru
        </button>
      </div>

      {/* Editorial Progress Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
        <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-center">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Total Tersisih dalam Target
          </p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-[#2563EB]">
            {formatIDR(summary.totalGoalSaved)}
          </p>
          <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <p className="text-neutral-500 dark:text-neutral-400">Arus Kas Bersih Bulan Ini</p>
              <p className="mt-1 font-mono tabular-nums font-semibold">{formatIDR(summary.monthlyNetCashFlow)}</p>
            </div>
            <div>
              <p className="text-neutral-500 dark:text-neutral-400">Dompet Tabungan</p>
              <p className="mt-1 font-mono tabular-nums font-semibold">{formatIDR(summary.savingsWalletBalance)}</p>
            </div>
            <div>
              <p className="text-neutral-500 dark:text-neutral-400">Target Aktif</p>
              <p className="mt-1 font-mono tabular-nums font-semibold">{goals.filter((g) => g.status === 'active').length} target</p>
            </div>
          </div>
          <p className="mt-4 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
            Rekomendasi tabungan dihitung dari surplus kas aktual Anda, bukan persentase otomatis tanpa mempertimbangkan biaya pokok.
          </p>
        </div>
        <div className="lg:col-span-5 min-h-[180px] bg-neutral-100 dark:bg-neutral-900">
          <img
            src={SAVINGS_HERO_IMG}
            alt="Visualisasi pertumbuhan tabungan bertahap UANG KAS"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Active Goals */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-[#111111] dark:text-white">
          Daftar Target Keuangan
        </h2>
        {goals.length === 0 ? (
          <div className="bg-white dark:bg-[#161619] border border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl p-10 text-center">
            <PiggyBank className="w-8 h-8 text-neutral-400 mx-auto" />
            <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">
              Buat target Dana Darurat, Kendaraan, Pendidikan, atau rencana jangka panjang Anda.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {goals.map((g) => {
              const rem = Math.max(0, g.targetAmount - g.currentAmount);
              const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
              const daysLeft = Math.max(1, daysBetween(today, g.targetDate));
              const reqDaily = Math.ceil(rem / daysLeft);
              const reqMonthly = Math.ceil(rem / Math.max(1, daysLeft / 30));

              return (
                <div key={g.id} className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          Prioritas {g.priority === 'high' ? 'Tinggi' : g.priority === 'medium' ? 'Sedang' : 'Rendah'} · Tenggat {g.targetDate}
                        </p>
                        <h3 className="mt-1 text-base font-semibold text-[#111111] dark:text-white">{g.name}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteSavingsGoal(uid, g.id).then(() => onNotify('Target dihapus.'))}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-[#E11D48] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                        aria-label={`Hapus ${g.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="mt-4 flex items-baseline justify-between gap-2">
                      <span className="text-lg font-bold font-mono tabular-nums text-[#2563EB]">{formatIDR(g.currentAmount)}</span>
                      <span className="text-xs font-mono tabular-nums text-neutral-500">/ {formatIDR(g.targetAmount)} ({pct}%)</span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                      <div className="h-full bg-[#2563EB] rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-3 text-xs text-neutral-500 dark:text-neutral-400 space-y-1">
                      <p>Sisa target: <span className="font-mono tabular-nums">{formatIDR(rem)}</span> ({daysLeft} hari tersisa)</p>
                      <p>Estimasi setoran ideal: <span className="font-mono tabular-nums">{formatIDR(reqMonthly)}/bln</span> · <span className="font-mono tabular-nums">{formatIDR(reqDaily)}/hari</span></p>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setContribGoal(g);
                        setCMode('contribute');
                        setCSourceWallet(activeWallets[0]?.id || '');
                        setCDestWallet('');
                      }}
                      className="flex-1 py-2 text-xs font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer"
                    >
                      Setor Dana
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContribGoal(g);
                        setCMode('withdraw');
                        setCSourceWallet(activeWallets[0]?.id || '');
                        setCDestWallet('');
                      }}
                      className="px-3.5 py-2 text-xs font-medium border border-neutral-200 dark:border-neutral-700 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      Tarik
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4 Savings Strategies */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#111111] dark:text-white">
            Strategi Alokasi Tabungan
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Berdasarkan surplus arus kas bulan ini: <span className="font-mono tabular-nums">{formatIDR(Math.max(0, summary.monthlyNetCashFlow))}</span>
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {strategies.map((s) => {
            const active = profile.savingsStrategy === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => handleSelectStrategy(s.key)}
                className={`text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FDF2F4] dark:bg-[#6D001A]/20 border-[#6D001A]'
                    : 'bg-white dark:bg-[#161619] border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
                }`}
              >
                <p className="text-xs font-medium text-[#6D001A] dark:text-rose-400">
                  {active ? 'Strategi Aktif' : 'Pilih Strategi'}
                </p>
                <h3 className="mt-1 text-base font-semibold text-[#111111] dark:text-white">{s.label}</h3>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{s.tagline}</p>
                <div className="mt-4 pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Tabungan/bln</span>
                    <span className="font-mono tabular-nums font-semibold">{formatIDR(s.monthlyRecommendedSaving, true)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Penyangga kas</span>
                    <span className="font-mono tabular-nums">{formatIDR(s.liquidityBuffer, true)}</span>
                  </div>
                </div>
                <p className="mt-3 text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  {s.consequence}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Emergency Fund Calculator & Simulator */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#111111] dark:text-white">
              Kalkulator Dana Darurat
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Estimasi kebutuhan likuiditas berdasarkan pengeluaran pokok bulanan.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Biaya Pokok/bln</label>
              <input
                type="text"
                value={efEssentialRaw}
                onChange={(e) => setEfEssentialRaw(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Cakupan Bulan</label>
              <select
                value={efMonths}
                onChange={(e) => setEfMonths(Number(e.target.value))}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs"
              >
                <option value={3}>3 bulan</option>
                <option value={6}>6 bulan</option>
                <option value={12}>12 bulan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Tanggungan</label>
              <input
                type="number"
                min={0}
                max={10}
                value={efDependents}
                onChange={(e) => setEfDependents(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-500">Target ideal ({emergencyResult.monthsCoverage} bulan)</span>
              <span className="font-mono tabular-nums font-bold text-sm text-[#111111] dark:text-white">{formatIDR(emergencyResult.targetAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Saldo dompet tabungan saat ini</span>
              <span className="font-mono tabular-nums">{formatIDR(emergencyResult.currentEmergency)} ({emergencyResult.progressPercent}%)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Kekurangan dana darurat</span>
              <span className="font-mono tabular-nums text-[#E11D48]">{formatIDR(emergencyResult.shortfall)}</span>
            </div>
            <p className="pt-2 text-[11px] text-neutral-500 leading-relaxed">
              Asumsi: tiap tanggungan menambah bantalan 1 bulan (maks. +3 bulan). Angka ini adalah estimasi edukatif, bukan kewajiban mutlak.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#111111] dark:text-white">
              Simulasi Pencapaian Target
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Uji dampak tambahan tabungan atau penghematan biaya bulanan.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Target Nominal</label>
              <input
                type="text"
                value={simTargetRaw}
                onChange={(e) => setSimTargetRaw(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Setoran/bulan</label>
              <input
                type="text"
                value={simMonthlyRaw}
                onChange={(e) => setSimMonthlyRaw(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Hemat ekstra/bln</label>
              <input
                type="text"
                value={simCutRaw}
                onChange={(e) => setSimCutRaw(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-500">Total kontribusi simulasi</span>
              <span className="font-mono tabular-nums font-semibold">{formatIDR(simMonthly)} / bulan</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Estimasi waktu tercapai</span>
              <span className="font-mono tabular-nums font-bold text-sm text-[#2563EB]">
                {simMonthsNeeded !== null ? `${simMonthsNeeded} bulan` : 'Masukkan nominal valid'}
              </span>
            </div>
            <p className="pt-2 text-[11px] text-neutral-500 leading-relaxed">
              Estimasi linier tanpa memperhitungkan bunga atau inflasi. Simulasi tidak mengubah catatan keuangan aktual Anda.
            </p>
          </div>
        </div>
      </section>

      {/* New Goal Modal */}
      <Modal open={showGoalModal} onClose={() => setShowGoalModal(false)} title="Buat Target Tabungan Baru">
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Nama Target</label>
            <input type="text" required maxLength={80} value={gName} onChange={(e) => setGName(e.target.value)} placeholder="Contoh: Dana Darurat, Liburan, Modal Usaha" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Target Nominal (IDR)</label>
              <input type="text" required value={gTargetRaw} onChange={(e) => setGTargetRaw(e.target.value)} placeholder="Contoh: 15jt atau 15000000" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Tanggal Target</label>
              <input type="date" required value={gTargetDate} onChange={(e) => setGTargetDate(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Prioritas</label>
              <select value={gPriority} onChange={(e) => setGPriority(e.target.value as GoalPriority)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
                <option value="high">Tinggi</option>
                <option value="medium">Sedang</option>
                <option value="low">Rendah</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Jadwal</label>
              <select value={gSchedule} onChange={(e) => setGSchedule(e.target.value as ScheduleType)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
                <option value="monthly">Bulanan</option>
                <option value="weekly">Mingguan</option>
                <option value="daily">Harian</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Deskripsi (Opsional)</label>
            <input type="text" maxLength={240} value={gDesc} onChange={(e) => setGDesc(e.target.value)} placeholder="Alasan atau catatan target" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <button type="button" onClick={() => setShowGoalModal(false)} className="px-4 py-2 text-sm font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 cursor-pointer">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer">
              {saving ? 'Menyimpan...' : 'Simpan Target'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Contribution Modal */}
      <Modal
        open={!!contribGoal}
        onClose={() => setContribGoal(null)}
        title={cMode === 'contribute' ? `Setor ke ${contribGoal?.name}` : `Tarik dari ${contribGoal?.name}`}
        description="Pilih dompet tujuan berbeda jika ingin memindahkan saldo aktual antar akun."
      >
        <form onSubmit={handleContribution} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Nominal (IDR)</label>
            <input type="text" required value={cAmountRaw} onChange={(e) => setCAmountRaw(e.target.value)} placeholder="Contoh: 500rb" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm font-mono tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Dompet Asal Pencatatan</label>
            <select value={cSourceWallet} onChange={(e) => setCSourceWallet(e.target.value)} required className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
              {activeWallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name} ({formatIDR(w.balance, true)})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Pindah ke Dompet Tabungan (Opsional)
            </label>
            <select value={cDestWallet} onChange={(e) => setCDestWallet(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
              <option value="">Tandai alokasi di dompet yang sama (tanpa pindah saldo)</option>
              {activeWallets.filter((w) => w.id !== cSourceWallet).map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <button type="button" onClick={() => setContribGoal(null)} className="px-4 py-2 text-sm font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 cursor-pointer">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer">
              {saving ? 'Menyimpan...' : cMode === 'contribute' ? 'Catat Setoran' : 'Catat Penarikan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
