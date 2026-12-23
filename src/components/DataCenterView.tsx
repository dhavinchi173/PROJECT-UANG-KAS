import { useRef, useState, type ChangeEvent } from 'react';
import ExcelJS from 'exceljs';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  History,
  Laptop,
  Printer,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import {
  formatIDR,
  generateTransactionsCsv,
  getMonthLabel,
  type FinancialSummary,
} from '../lib/financialEngine';
import { exportFullUserBackup } from '../services/financeStore';
import {
  executeSafeBackupRestore,
  recordExportHistory,
  validateBackupJson,
  type BackupRestorePreview,
} from '../services/ecosystemStore';
import type {
  Budget,
  ExportRecord,
  SavingsGoal,
  SavingsGroup,
  Transaction,
  Wallet,
} from '../types/finance';

interface DataCenterViewProps {
  uid: string;
  monthKey: string;
  summary: FinancialSummary;
  wallets: Wallet[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  groups: SavingsGroup[];
  exportHistory: ExportRecord[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataCenterView({
  uid,
  monthKey,
  summary,
  wallets,
  transactions,
  budgets,
  goals,
  groups,
  exportHistory,
  onNotify,
}: DataCenterViewProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [restorePreview, setRestorePreview] = useState<BackupRestorePreview | null>(null);
  const [restoring, setRestoring] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleExportCsv = async () => {
    setBusy('csv');
    try {
      const csv = generateTransactionsCsv(transactions, wallets);
      const fileName = `uang-kas-transaksi-${monthKey}.csv`;
      triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), fileName);
      await recordExportHistory(uid, {
        format: 'csv',
        scope: 'Buku besar transaksi pribadi',
        itemCount: transactions.length,
        fileName,
      });
      onNotify(`Berhasil mengekspor ${transactions.length} transaksi ke CSV.`);
    } catch {
      onNotify('Gagal mengekspor CSV.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleExportXlsx = async () => {
    setBusy('xlsx');
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'UANG KAS';
      wb.created = new Date();

      const wsSummary = wb.addWorksheet('Ringkasan');
      wsSummary.columns = [
        { header: 'Metrik', key: 'metric', width: 32 },
        { header: 'Nilai (IDR)', key: 'value', width: 22 },
      ];
      wsSummary.addRows([
        { metric: 'Periode Laporan', value: getMonthLabel(monthKey) },
        { metric: 'Total Saldo Semua Dompet', value: summary.totalBalance },
        { metric: 'Saldo Likuid', value: summary.liquidBalance },
        { metric: 'Pemasukan Bulan Ini', value: summary.monthlyIncome },
        { metric: 'Pengeluaran Bulan Ini', value: summary.monthlyExpense },
        { metric: 'Arus Kas Bersih', value: summary.monthlyNetCashFlow },
        { metric: 'Total Dana Target Tabungan', value: goals.reduce((s, g) => s + g.currentAmount, 0) },
        { metric: 'Jumlah Transaksi Tercatat', value: transactions.length },
      ]);
      wsSummary.getRow(1).font = { bold: true };

      const wsWallets = wb.addWorksheet('Dompet');
      wsWallets.columns = [
        { header: 'Nama', key: 'name', width: 26 },
        { header: 'Jenis', key: 'type', width: 14 },
        { header: 'Institusi', key: 'institution', width: 20 },
        { header: 'Saldo (IDR)', key: 'balance', width: 18 },
        { header: 'Saldo Awal (IDR)', key: 'opening', width: 18 },
      ];
      wallets.forEach((w) => {
        wsWallets.addRow({
          name: w.name,
          type: w.type,
          institution: w.institution || '',
          balance: w.balance,
          opening: w.openingBalance,
        });
      });
      wsWallets.getRow(1).font = { bold: true };

      const wsTx = wb.addWorksheet('Transaksi');
      const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
      wsTx.columns = [
        { header: 'Tanggal', key: 'date', width: 12 },
        { header: 'Jenis', key: 'type', width: 20 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'Dompet', key: 'wallet', width: 20 },
        { header: 'Kategori', key: 'category', width: 20 },
        { header: 'Nominal (IDR)', key: 'amount', width: 16 },
        { header: 'Merchant', key: 'merchant', width: 20 },
        { header: 'Deskripsi', key: 'description', width: 32 },
        { header: 'Sumber', key: 'source', width: 14 },
      ];
      transactions.forEach((t) => {
        const neutralize = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
        wsTx.addRow({
          date: t.date,
          type: t.type,
          status: t.status,
          wallet: neutralize(walletMap.get(t.walletId) || t.walletId),
          category: neutralize(t.categoryName || ''),
          amount: t.amount,
          merchant: neutralize(t.merchant || ''),
          description: neutralize(t.description),
          source: t.source,
        });
      });
      wsTx.getRow(1).font = { bold: true };

      const wsBudgets = wb.addWorksheet('Anggaran');
      wsBudgets.columns = [
        { header: 'Nama', key: 'name', width: 24 },
        { header: 'Kategori', key: 'category', width: 20 },
        { header: 'Periode', key: 'period', width: 12 },
        { header: 'Bulan', key: 'month', width: 10 },
        { header: 'Batas (IDR)', key: 'limit', width: 18 },
      ];
      budgets.forEach((b) => {
        wsBudgets.addRow({
          name: b.name,
          category: b.categoryName || 'Semua',
          period: b.period,
          month: b.monthKey,
          limit: b.limitAmount,
        });
      });
      wsBudgets.getRow(1).font = { bold: true };

      const wsGoals = wb.addWorksheet('Target Tabungan');
      wsGoals.columns = [
        { header: 'Nama Target', key: 'name', width: 26 },
        { header: 'Terkumpul (IDR)', key: 'current', width: 18 },
        { header: 'Target (IDR)', key: 'target', width: 18 },
        { header: 'Tenggat', key: 'date', width: 12 },
        { header: 'Status', key: 'status', width: 12 },
      ];
      goals.forEach((g) => {
        wsGoals.addRow({
          name: g.name,
          current: g.currentAmount,
          target: g.targetAmount,
          date: g.targetDate,
          status: g.status,
        });
      });
      wsGoals.getRow(1).font = { bold: true };

      const buffer = await wb.xlsx.writeBuffer();
      const fileName = `uang-kas-laporan-${monthKey}.xlsx`;
      triggerDownload(
        new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        fileName,
      );
      await recordExportHistory(uid, {
        format: 'xlsx',
        scope: 'Buku kerja lengkap 5 sheet',
        itemCount: transactions.length + wallets.length + budgets.length + goals.length,
        fileName,
      });
      onNotify('Laporan Excel (.xlsx) berhasil diunduh.');
    } catch (err) {
      console.error(err);
      onNotify('Gagal membuat laporan Excel.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleExportJson = async () => {
    setBusy('json');
    try {
      const jsonStr = await exportFullUserBackup(uid);
      const fileName = `uang-kas-backup-${monthKey}.json`;
      triggerDownload(new Blob([jsonStr], { type: 'application/json' }), fileName);
      await recordExportHistory(uid, {
        format: 'json',
        scope: 'Cadangan penuh akun pribadi',
        itemCount: transactions.length + wallets.length + budgets.length + goals.length,
        fileName,
      });
      onNotify('Cadangan JSON penuh berhasil diunduh.');
    } catch {
      onNotify('Gagal membuat cadangan JSON.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handlePrintPdf = async () => {
    window.print();
    try {
      await recordExportHistory(uid, {
        format: 'pdf',
        scope: `Laporan cetak ${getMonthLabel(monthKey)}`,
        itemCount: transactions.length,
        fileName: `uang-kas-laporan-${monthKey}.pdf`,
      });
    } catch {
      // Non-blocking audit log
    }
  };

  const handleExportGroupCsv = async (g: SavingsGroup) => {
    const rows = [
      ['Nama Grup', 'Mata Uang', 'Target', 'Saldo Disetujui', 'Komitmen Rencana', 'Jumlah Anggota', 'Tenggat'].join(','),
      [`"${g.name.replace(/"/g, '""')}"`, g.currency, g.targetAmount, g.approvedBalance, g.committedTotal, g.memberIds.length, g.targetDate].join(','),
    ];
    const fileName = `shared-savings-${g.id}.csv`;
    triggerDownload(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' }), fileName);
    await recordExportHistory(uid, {
      format: 'csv',
      scope: `Ringkasan grup ${g.name}`,
      itemCount: 1,
      fileName,
    });
    onNotify(`Ringkasan grup "${g.name}" diekspor.`);
  };

  const handleSelectRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onNotify('Ukuran berkas cadangan maksimal 5 MB.', 'error');
      return;
    }
    const text = await file.text();
    const preview = validateBackupJson(text, transactions);
    setRestorePreview(preview);
    e.target.value = '';
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview?.valid) return;
    setRestoring(true);
    try {
      const result = await executeSafeBackupRestore(uid, restorePreview, wallets, transactions);
      setRestorePreview(null);
      onNotify(`Pemulihan selesai: ${result.walletsAdded} dompet & ${result.txAdded} transaksi baru ditambahkan (duplikat dilewati).`);
    } catch {
      onNotify('Gagal memulihkan cadangan JSON.', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="text-xl font-bold tracking-tight">Download & Data Center</h1>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
          Ekspor laporan keuangan PDF, Excel (.xlsx), CSV aman, cadangan JSON penuh, dan status rilis platform UANG KAS V4.0.
        </p>
      </div>

      {/* Honest Universal Platform & Build Availability Matrix */}
      <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#F06432] font-semibold">
              Versi 4.0.0 · Dirilis 2026-12-23
            </div>
            <h2 className="text-sm font-semibold mt-0.5">Ketersediaan Platform & Build Resmi</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Unduhan hanya aktif untuk paket build yang benar-benar telah terkompilasi dan terverifikasi.
            </p>
          </div>
          <PWAInstallButton compact />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Globe className="w-4 h-4 text-[#287A52]" />
              <span className="font-mono text-[10px] font-semibold text-[#287A52]">TERSEDIA</span>
            </div>
            <div className="font-semibold">Web Application</div>
            <p className="text-[11px] text-neutral-500">Aktif langsung di browser desktop & mobile tanpa instalasi tambahan.</p>
          </div>

          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Smartphone className="w-4 h-4 text-[#287A52]" />
              <span className="font-mono text-[10px] font-semibold text-[#287A52]">SIAP INSTAL</span>
            </div>
            <div className="font-semibold">PWA (Android / Desktop)</div>
            <p className="text-[11px] text-neutral-500">Gunakan tombol Instal PWA atau menu Tambah ke Layar Utama browser.</p>
          </div>

          <div className="p-3.5 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 space-y-1.5 opacity-85">
            <div className="flex items-center justify-between gap-2">
              <Smartphone className="w-4 h-4 text-neutral-400" />
              <span className="font-mono text-[10px] font-semibold text-neutral-500">BELUM TERSEDIA</span>
            </div>
            <div className="font-semibold">Android APK / AAB & iOS</div>
            <p className="text-[11px] text-neutral-500">Menunggu build native (Capacitor / Gradle / Xcode CI) di luar sandbox web.</p>
          </div>

          <div className="p-3.5 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 space-y-1.5 opacity-85">
            <div className="flex items-center justify-between gap-2">
              <Laptop className="w-4 h-4 text-neutral-400" />
              <span className="font-mono text-[10px] font-semibold text-neutral-500">BELUM TERSEDIA</span>
            </div>
            <div className="font-semibold">Desktop (Win / macOS / Linux)</div>
            <p className="text-[11px] text-neutral-500">Menunggu pipeline build Tauri / Rust desktop; tidak ada file installer palsu.</p>
          </div>
        </div>
      </section>

      {/* Export cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <button
          type="button"
          onClick={handlePrintPdf}
          className="text-left p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] hover:border-[#6D001A] transition-colors space-y-2 cursor-pointer"
        >
          <Printer className="w-5 h-5 text-[#6D001A] dark:text-rose-400" />
          <div className="text-sm font-semibold">Laporan PDF</div>
          <p className="text-xs text-neutral-500">Cetak / Simpan sebagai PDF vektor siap presentasi ({getMonthLabel(monthKey)}).</p>
        </button>

        <button
          type="button"
          disabled={busy === 'xlsx'}
          onClick={handleExportXlsx}
          className="text-left p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] hover:border-[#16A34A] transition-colors space-y-2 cursor-pointer disabled:opacity-50"
        >
          <FileSpreadsheet className="w-5 h-5 text-[#16A34A]" />
          <div className="text-sm font-semibold">{busy === 'xlsx' ? 'Membuat...' : 'Workbook Excel (.xlsx)'}</div>
          <p className="text-xs text-neutral-500">5 sheet lengkap: Ringkasan, Dompet, Transaksi, Anggaran & Target.</p>
        </button>

        <button
          type="button"
          disabled={busy === 'csv'}
          onClick={handleExportCsv}
          className="text-left p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] hover:border-blue-500 transition-colors space-y-2 cursor-pointer disabled:opacity-50"
        >
          <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <div className="text-sm font-semibold">{busy === 'csv' ? 'Membuat...' : 'Ekspor CSV Aman'}</div>
          <p className="text-xs text-neutral-500">Standar RFC 4180 dengan perlindungan anti formula injection.</p>
        </button>

        <button
          type="button"
          disabled={busy === 'json'}
          onClick={handleExportJson}
          className="text-left p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] hover:border-amber-500 transition-colors space-y-2 cursor-pointer disabled:opacity-50"
        >
          <Download className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          <div className="text-sm font-semibold">{busy === 'json' ? 'Membuat...' : 'Cadangan JSON'}</div>
          <p className="text-xs text-neutral-500">Cadangan penuh akun untuk arsip atau migrasi antar perangkat.</p>
        </button>
      </div>

      {/* JSON Backup Restore Workflow */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
              Pulihkan Cadangan JSON (Restore Aman)
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Berkas divalidasi skemanya, duplikat otomatis dideteksi & dilewati tanpa menghapus data aktif Anda.
            </p>
          </div>
          <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleSelectRestoreFile} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Pilih Berkas JSON
          </button>
        </div>

        {restorePreview && (
          <div className="p-4 rounded-xl bg-[#F1E8D5]/55 dark:bg-[#171614] border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs">
            {!restorePreview.valid ? (
              <p className="text-[#E11D48] font-medium">{restorePreview.error}</p>
            ) : (
              <>
                <div className="font-semibold">
                  Pratinjau Cadangan Valid {restorePreview.exportedAt ? `· Diekspor ${restorePreview.exportedAt.slice(0, 10)}` : ''}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                  <div>Dompet: <strong>{restorePreview.counts.wallets}</strong></div>
                  <div>Transaksi: <strong>{restorePreview.counts.transactions}</strong></div>
                  <div>Duplikat dilewati: <strong>{restorePreview.duplicateTxCount}</strong></div>
                  <div>Target: <strong>{restorePreview.counts.goals}</strong></div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={handleConfirmRestore}
                    className="px-4 py-2 rounded-lg bg-[#6D001A] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {restoring ? 'Memulihkan...' : 'Konfirmasi & Pulihkan Data Baru'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestorePreview(null)}
                    className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Shared Savings group exports */}
      {groups.length > 0 && (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-3 no-print">
          <h2 className="text-sm font-semibold">Ekspor Ringkasan Tabungan Bersama</h2>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {groups.map((g) => (
              <div key={g.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-semibold">{g.name}</span>
                  <span className="text-neutral-500"> · {g.memberIds.length} anggota · {g.currency}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleExportGroupCsv(g)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 font-medium cursor-pointer"
                >
                  Unduh CSV
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Export History */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-3 no-print">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <History className="w-4 h-4 text-neutral-500" />
          Riwayat Ekspor ({exportHistory.length})
        </h2>
        {exportHistory.length === 0 ? (
          <p className="text-xs text-neutral-500">Belum ada riwayat ekspor.</p>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
            {exportHistory.slice(0, 12).map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium truncate">{item.fileName}</div>
                  <div className="text-neutral-500">{item.scope} · {item.itemCount} item</div>
                </div>
                <span className="font-mono uppercase text-[11px] text-neutral-500">{item.format}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Print-ready PDF Template (visible when printing!) */}
      <div className="hidden print-only space-y-6 p-4">
        <div className="border-b-2 border-[#6D001A] pb-4 flex items-end justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">UANG KAS — Laporan Keuangan</h1>
            <p className="text-xs text-neutral-600 mt-1">Periode: {getMonthLabel(monthKey)} · Zona Waktu: Asia/Jakarta · Mata Uang: IDR</p>
          </div>
          <div className="text-xs text-neutral-500">Dicetak: {new Date().toLocaleDateString('id-ID')}</div>
        </div>

        <div className="grid grid-cols-4 gap-4 print-break-avoid">
          <div className="border p-3 rounded">
            <div className="text-[10px] text-neutral-500">Total Saldo</div>
            <div className="font-mono font-bold text-sm">{formatIDR(summary.totalBalance)}</div>
          </div>
          <div className="border p-3 rounded">
            <div className="text-[10px] text-neutral-500">Pemasukan</div>
            <div className="font-mono font-bold text-sm">{formatIDR(summary.monthlyIncome)}</div>
          </div>
          <div className="border p-3 rounded">
            <div className="text-[10px] text-neutral-500">Pengeluaran</div>
            <div className="font-mono font-bold text-sm">{formatIDR(summary.monthlyExpense)}</div>
          </div>
          <div className="border p-3 rounded">
            <div className="text-[10px] text-neutral-500">Arus Kas Bersih</div>
            <div className="font-mono font-bold text-sm">{formatIDR(summary.monthlyNetCashFlow)}</div>
          </div>
        </div>

        <div className="print-break-avoid">
          <h2 className="text-sm font-bold mb-2">Transaksi Terbaru (maks. 40 baris)</h2>
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="border-b border-neutral-400 text-left">
                <th className="py-1.5 pr-2">Tanggal</th>
                <th className="py-1.5 pr-2">Jenis</th>
                <th className="py-1.5 pr-2">Kategori</th>
                <th className="py-1.5 pr-2">Deskripsi</th>
                <th className="py-1.5 text-right">Nominal (IDR)</th>
              </tr>
            </thead>
            <tbody>
              {transactions.slice(0, 40).map((t) => (
                <tr key={t.id} className="border-b border-neutral-200">
                  <td className="py-1 pr-2 font-mono">{t.date}</td>
                  <td className="py-1 pr-2">{t.type}</td>
                  <td className="py-1 pr-2">{t.categoryName || '-'}</td>
                  <td className="py-1 pr-2">{t.description}</td>
                  <td className="py-1 text-right font-mono">{formatIDR(t.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
