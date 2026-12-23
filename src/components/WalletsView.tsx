import { useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  Edit3,
  Plus,
  RotateCcw,
  Wallet as WalletIcon,
} from 'lucide-react';
import { Modal } from './Modal';
import { formatIDR, getTodayJakarta, parseIndonesianAmount } from '../lib/financialEngine';
import { createWallet, recordTransaction, updateWalletMeta } from '../services/financeStore';
import type { Wallet, WalletType } from '../types/finance';

const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  cash: 'Tunai',
  bank: 'Rekening Bank',
  ewallet: 'E-Wallet',
  savings: 'Tabungan',
  custom: 'Kustom',
};

interface WalletsViewProps {
  uid: string;
  wallets: Wallet[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function WalletsView({ uid, wallets, onNotify }: WalletsViewProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Wallet | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create form
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('bank');
  const [institution, setInstitution] = useState('');
  const [openingRaw, setOpeningRaw] = useState('');

  // Transfer form
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmountRaw, setTransferAmountRaw] = useState('');
  const [transferDate, setTransferDate] = useState(getTodayJakarta());
  const [transferNote, setTransferNote] = useState('');

  const activeWallets = wallets.filter((w) => !w.isArchived);
  const visibleWallets = showArchived ? wallets : activeWallets;
  const totalAssets = activeWallets.reduce((s, w) => s + w.balance, 0);

  const openCreate = () => {
    setName('');
    setType('bank');
    setInstitution('');
    setOpeningRaw('');
    setEditing(null);
    setShowCreate(true);
  };

  const openEdit = (w: Wallet) => {
    setEditing(w);
    setName(w.name);
    setType(w.type);
    setInstitution(w.institution || '');
    setOpeningRaw('');
    setShowCreate(true);
  };

  const handleSaveWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('Nama dompet wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateWalletMeta(uid, editing.id, {
          name,
          type,
          institution,
          isArchived: editing.isArchived,
        });
        onNotify('Dompet berhasil diperbarui.');
      } else {
        const opening = openingRaw.trim() ? parseIndonesianAmount(openingRaw) : 0;
        if (openingRaw.trim() && opening === null) {
          onNotify('Format saldo awal tidak valid.', 'error');
          setSaving(false);
          return;
        }
        await createWallet(uid, {
          name,
          type,
          institution,
          openingBalance: opening ?? 0,
          date: getTodayJakarta(),
        });
        onNotify('Dompet baru berhasil dibuat.');
      }
      setShowCreate(false);
    } catch {
      onNotify('Gagal menyimpan dompet. Periksa koneksi Anda.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (w: Wallet) => {
    try {
      await updateWalletMeta(uid, w.id, {
        name: w.name,
        type: w.type,
        institution: w.institution || '',
        isArchived: !w.isArchived,
      });
      onNotify(w.isArchived ? 'Dompet diaktifkan kembali.' : 'Dompet diarsipkan.');
    } catch {
      onNotify('Gagal memperbarui status dompet.', 'error');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseIndonesianAmount(transferAmountRaw);
    if (!amt || amt <= 0) {
      onNotify('Nominal transfer harus lebih dari Rp0.', 'error');
      return;
    }
    if (!fromId || !toId || fromId === toId) {
      onNotify('Pilih dua dompet yang berbeda.', 'error');
      return;
    }
    setSaving(true);
    try {
      const fromName = activeWallets.find((w) => w.id === fromId)?.name || 'Dompet asal';
      const toName = activeWallets.find((w) => w.id === toId)?.name || 'Dompet tujuan';
      await recordTransaction(uid, {
        type: 'transfer',
        amount: amt,
        walletId: fromId,
        toWalletId: toId,
        categoryName: 'Transfer Internal',
        date: transferDate,
        description: transferNote.trim() || `Transfer dari ${fromName} ke ${toName}`,
        source: 'manual',
      });
      setShowTransfer(false);
      setTransferAmountRaw('');
      setTransferNote('');
      onNotify('Transfer internal tercatat tanpa menggandakan pemasukan atau pengeluaran.');
    } catch {
      onNotify('Gagal mencatat transfer internal.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Manajemen Akun & Aset Likuid
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111111] dark:text-white">
            Dompet Saya
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {activeWallets.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                setFromId(activeWallets[0]?.id || '');
                setToId(activeWallets[1]?.id || '');
                setShowTransfer(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-neutral-200 dark:border-neutral-700 text-[#111111] dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
              Transfer Internal
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Dompet
          </button>
        </div>
      </div>

      {/* Consolidated Total */}
      <div className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Total Aset Konsolidasi (Aktif)</p>
          <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-[#111111] dark:text-white">
            {formatIDR(totalAssets)}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400">
          <span>{activeWallets.length} aktif</span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="font-medium text-[#6D001A] dark:text-rose-400 hover:underline cursor-pointer"
          >
            {showArchived ? 'Sembunyikan arsip' : `Lihat arsip (${wallets.length - activeWallets.length})`}
          </button>
        </div>
      </div>

      {/* Wallets Grid */}
      {visibleWallets.length === 0 ? (
        <div className="bg-white dark:bg-[#161619] border border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl p-10 text-center">
          <WalletIcon className="w-8 h-8 text-neutral-400 mx-auto" />
          <h2 className="mt-3 text-base font-semibold text-[#111111] dark:text-white">
            Belum ada dompet dibuat
          </h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
            Setiap dompet dimulai dari Rp0. Anda dapat mencatat saldo awal terverifikasi yang dipisahkan dari pemasukan biasa.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Dompet Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleWallets.map((w) => (
            <div
              key={w.id}
              className={`bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 flex flex-col justify-between ${
                w.isArchived ? 'opacity-60' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {WALLET_TYPE_LABELS[w.type]}
                      {w.institution ? ` · ${w.institution}` : ''}
                      {w.isArchived ? ' · Diarsipkan' : ''}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-[#111111] dark:text-white truncate">
                      {w.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(w)}
                      className="p-1.5 rounded-lg text-neutral-500 hover:text-[#111111] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      aria-label={`Ubah ${w.name}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleArchive(w)}
                      className="p-1.5 rounded-lg text-neutral-500 hover:text-[#111111] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      aria-label={w.isArchived ? `Aktifkan ${w.name}` : `Arsipkan ${w.name}`}
                    >
                      {w.isArchived ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <p className={`mt-5 text-2xl font-bold font-mono tabular-nums truncate ${w.balance < 0 ? 'text-[#E11D48]' : 'text-[#111111] dark:text-white'}`}>
                  {formatIDR(w.balance)}
                </p>
              </div>
              <p className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                Saldo awal: {formatIDR(w.openingBalance)}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title={editing ? 'Ubah Informasi Dompet' : 'Tambah Dompet Baru'}
        description={
          editing
            ? 'Perbarui nama, jenis, atau institusi dompet.'
            : 'Saldo awal bersifat opsional dan dicatat terpisah dari pemasukan biasa.'
        }
      >
        <form onSubmit={handleSaveWallet} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Nama Dompet
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Rekening Utama, Dompet Tunai, GoPay"
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Jenis Akun
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as WalletType)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
              >
                <option value="bank">Rekening Bank</option>
                <option value="cash">Tunai</option>
                <option value="ewallet">E-Wallet</option>
                <option value="savings">Tabungan</option>
                <option value="custom">Kustom</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Bank / Penyedia (Opsional)
              </label>
              <input
                type="text"
                maxLength={60}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Contoh: BCA, Mandiri, OVO"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
              />
            </div>
          </div>
          {!editing && (
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Saldo Awal Terverifikasi (Opsional, default Rp0)
              </label>
              <input
                type="text"
                value={openingRaw}
                onChange={(e) => setOpeningRaw(e.target.value)}
                placeholder="Contoh: 0, 500rb, 2.500.000, atau 5jt"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[#6D001A]"
              />
              <p className="mt-1 text-[11px] text-neutral-500">
                Saldo awal tidak akan dihitung sebagai pemasukan bulan ini.
              </p>
            </div>
          )}
          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Buat Dompet'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal
        open={showTransfer}
        onClose={() => setShowTransfer(false)}
        title="Transfer Internal Antar Dompet"
        description="Memindahkan dana tanpa menggelembungkan laporan pemasukan atau pengeluaran."
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Dari Dompet
              </label>
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                required
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
              >
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatIDR(w.balance, true)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Ke Dompet
              </label>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                required
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
              >
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatIDR(w.balance, true)})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Nominal (IDR)
              </label>
              <input
                type="text"
                required
                value={transferAmountRaw}
                onChange={(e) => setTransferAmountRaw(e.target.value)}
                placeholder="Contoh: 500rb atau 1.000.000"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm font-mono tabular-nums focus:outline-none focus:border-[#6D001A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Tanggal
              </label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Catatan (Opsional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
              placeholder="Contoh: Top-up saldo bulanan"
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
            />
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowTransfer(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? 'Memproses...' : 'Catat Transfer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
