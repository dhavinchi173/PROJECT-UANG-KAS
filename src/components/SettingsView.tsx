import { useState } from 'react';
import { Download, LogOut, Plus, Trash2 } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { getTodayJakarta, parseIndonesianAmount } from '../lib/financialEngine';
import {
  createCategory,
  deleteCategory,
  exportFullUserBackup,
  updateUserProfile,
} from '../services/financeStore';
import {
  DEFAULT_VISIBLE_WIDGETS,
  type Category,
  type ThemeMode,
  type UserProfile,
} from '../types/finance';

const WIDGET_LABELS: Record<string, string> = {
  summary_cards: 'Kartu Ringkasan Saldo & Arus Kas',
  daily_limit: 'Batas Pengeluaran Harian Aman',
  priorities: 'Daftar Prioritas & Peringatan',
  cashflow_chart: 'Grafik Arus Kas 6 Bulan',
  category_chart: 'Grafik Distribusi Pengeluaran',
  recent_transactions: 'Daftar Transaksi Terbaru',
  goals_preview: 'Ringkasan Target Tabungan',
};

interface SettingsViewProps {
  uid: string;
  profile: UserProfile;
  categories: Category[];
  onSignOut: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function SettingsView({ uid, profile, categories, onSignOut, onNotify }: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [reserveRaw, setReserveRaw] = useState(String(profile.monthlyReserveTarget || 0));
  const [devCredit, setDevCredit] = useState(profile.developerCredit || 'Dikembangkan oleh ABI');
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'income' | 'expense'>('expense');
  const [newCatEssential, setNewCatEssential] = useState(true);
  const [saving, setSaving] = useState(false);

  const visibleWidgets = profile.visibleWidgets ?? [...DEFAULT_VISIBLE_WIDGETS];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const reserve = reserveRaw.trim() ? parseIndonesianAmount(reserveRaw) ?? 0 : 0;
    setSaving(true);
    try {
      await updateUserProfile(uid, {
        displayName: displayName.trim() || profile.displayName,
        monthlyReserveTarget: reserve,
        developerCredit: devCredit.trim() || 'Dikembangkan oleh ABI',
      });
      onNotify('Profil dan preferensi berhasil disimpan.');
    } catch {
      onNotify('Gagal menyimpan profil.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTheme = async (theme: ThemeMode) => {
    try {
      await updateUserProfile(uid, { theme });
      onNotify(`Tema diubah ke mode ${theme === 'light' ? 'Terang' : theme === 'dark' ? 'Gelap' : 'Sistem'}.`);
    } catch {
      onNotify('Gagal memperbarui tema.', 'error');
    }
  };

  const handleToggleWidget = async (key: string) => {
    const next = visibleWidgets.includes(key)
      ? visibleWidgets.filter((w) => w !== key)
      : [...visibleWidgets, key];
    try {
      await updateUserProfile(uid, { visibleWidgets: next });
    } catch {
      onNotify('Gagal memperbarui tata letak dasbor.', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await createCategory(uid, {
        name: newCatName.trim(),
        type: newCatType,
        isEssential: newCatType === 'expense' ? newCatEssential : false,
      });
      setNewCatName('');
      onNotify('Kategori baru berhasil ditambahkan.');
    } catch {
      onNotify('Gagal menambahkan kategori.', 'error');
    }
  };

  const handleBackup = async () => {
    try {
      const json = await exportFullUserBackup(uid);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `uang-kas-backup-${getTodayJakarta()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Cadangan JSON lengkap berhasil diunduh.');
    } catch {
      onNotify('Gagal mengekspor cadangan data.', 'error');
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Akun, Tampilan & Keamanan Data
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111111] dark:text-white">
          Profil & Pengaturan
        </h1>
      </div>

      {/* Profile & Reserve */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-neutral-200 dark:border-neutral-800">
          <div>
            <h2 className="text-base font-semibold text-[#111111] dark:text-white">Informasi Profil</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{profile.email}</p>
          </div>
          <PWAInstallButton compact />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Nama Tampilan</label>
            <input type="text" required maxLength={100} value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Cadangan Kas Bulanan (IDR)</label>
            <input type="text" value={reserveRaw} onChange={(e) => setReserveRaw(e.target.value)} placeholder="Contoh: 500rb" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm font-mono tabular-nums" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Kredit Pengembang</label>
          <input type="text" maxLength={100} value={devCredit} onChange={(e) => setDevCredit(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer">
            {saving ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </div>
      </form>

      {/* Theme */}
      <section className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#111111] dark:text-white">Tema Tampilan</h2>
        <div className="mt-4 inline-flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
          {([
            { id: 'light', label: 'Terang' },
            { id: 'dark', label: 'Gelap' },
            { id: 'system', label: 'Sistem' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleTheme(t.id)}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                profile.theme === t.id
                  ? 'bg-white dark:bg-[#161619] text-[#111111] dark:text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* Customizable Dashboard Widgets */}
      <section className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#111111] dark:text-white">Kustomisasi Widget Dasbor</h2>
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          Pilih komponen keuangan yang ingin ditampilkan di halaman Beranda.
        </p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {DEFAULT_VISIBLE_WIDGETS.map((key) => {
            const active = visibleWidgets.includes(key);
            return (
              <label key={key} className="flex items-center gap-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => handleToggleWidget(key)}
                  className="accent-[#6D001A] w-4 h-4 rounded"
                />
                <span className="text-neutral-700 dark:text-neutral-200">{WIDGET_LABELS[key]}</span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Custom Categories */}
      <section className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#111111] dark:text-white">Kategori Transaksi</h2>
        <form onSubmit={handleAddCategory} className="flex flex-wrap gap-3 items-center">
          <input
            type="text"
            required
            maxLength={50}
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="Nama kategori baru"
            className="flex-1 min-w-[180px] rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs"
          />
          <select value={newCatType} onChange={(e) => setNewCatType(e.target.value as 'income' | 'expense')} className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs">
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
          </select>
          {newCatType === 'expense' && (
            <label className="flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
              <input type="checkbox" checked={newCatEssential} onChange={(e) => setNewCatEssential(e.target.checked)} className="accent-[#6D001A]" />
              Kebutuhan Pokok
            </label>
          )}
          <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            Tambah
          </button>
        </form>
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-60 overflow-y-auto">
          {categories.map((c) => (
            <div key={c.id} className="py-2 flex items-center justify-between text-xs">
              <span>
                <strong className="text-[#111111] dark:text-neutral-100">{c.name}</strong>{' '}
                <span className="text-neutral-500">
                  · {c.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}
                  {c.type === 'expense' && c.isEssential ? ' · Pokok' : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={() => deleteCategory(uid, c.id).then(() => onNotify('Kategori dihapus.'))}
                className="p-1 text-neutral-400 hover:text-[#E11D48] cursor-pointer"
                aria-label={`Hapus kategori ${c.name}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Data Export & Sign Out */}
      <section className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#111111] dark:text-white">Ekspor & Keamanan Akun</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Unduh salinan lengkap data keuangan Anda dalam format JSON atau keluar dari sesi.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackup}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-neutral-200 dark:border-neutral-700 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Cadangan JSON
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#E11D48] border border-rose-200 dark:border-rose-900 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </section>

      <footer className="text-xs text-neutral-500 dark:text-neutral-400 pb-4">
        UANG KAS · {profile.developerCredit || 'Dikembangkan oleh ABI'}
      </footer>
    </div>
  );
}
