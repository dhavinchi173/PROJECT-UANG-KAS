import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import { Modal } from './Modal';
import {
  formatIDR,
  generateTransactionsCsv,
  getTodayJakarta,
  parseCsvPreview,
  parseIndonesianAmount,
  type CsvPreviewRow,
} from '../lib/financialEngine';
import { authFetch } from '../lib/authFetch';
import { recordTransaction, reverseTransaction } from '../services/financeStore';
import type {
  Category,
  ParsedTransactionDraft,
  ReceiptExtraction,
  Transaction,
  TransactionType,
  Wallet,
} from '../types/finance';

const TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Pemasukan',
  expense: 'Pengeluaran',
  transfer: 'Transfer',
  opening_balance: 'Saldo Awal',
  savings_contribution: 'Setoran Tabungan',
  savings_withdrawal: 'Penarikan Tabungan',
};

interface TransactionsViewProps {
  uid: string;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  openAddTrigger: number;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function TransactionsView({
  uid,
  wallets,
  categories,
  transactions,
  openAddTrigger,
  onNotify,
}: TransactionsViewProps) {
  const activeWallets = wallets.filter((w) => !w.isArchived);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w.name])), [wallets]);

  // Filters
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterWallet, setFilterWallet] = useState<string>('all');
  const [filterMonth, setFilterMonth] = useState<string>('');

  // Manual modal
  const [showAdd, setShowAdd] = useState(false);
  const [lastTrigger, setLastTrigger] = useState(openAddTrigger);
  if (openAddTrigger !== lastTrigger) {
    setLastTrigger(openAddTrigger);
    setShowAdd(true);
  }

  const [txType, setTxType] = useState<'income' | 'expense' | 'transfer' | 'opening_balance'>('expense');
  const [amountRaw, setAmountRaw] = useState('');
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [date, setDate] = useState(getTodayJakarta());
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // AI Quick Text parser
  const [aiInput, setAiInput] = useState('');
  const [aiParsing, setAiParsing] = useState(false);
  const [aiDraft, setAiDraft] = useState<ParsedTransactionDraft | null>(null);
  const [draftWalletId, setDraftWalletId] = useState('');
  const [draftToWalletId, setDraftToWalletId] = useState('');

  // Receipt OCR
  const fileRef = useRef<HTMLInputElement>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrData, setOcrData] = useState<ReceiptExtraction | null>(null);
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string | null>(null);
  const [ocrWalletId, setOcrWalletId] = useState('');

  // CSV Import
  const csvRef = useRef<HTMLInputElement>(null);
  const [csvPreview, setCsvPreview] = useState<CsvPreviewRow[] | null>(null);
  const [csvWalletId, setCsvWalletId] = useState('');

  // Reversal confirmation
  const [reversingTx, setReversingTx] = useState<Transaction | null>(null);

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterType !== 'all' && tx.type !== filterType) return false;
      if (filterWallet !== 'all' && tx.walletId !== filterWallet && tx.toWalletId !== filterWallet) return false;
      if (filterMonth && !tx.date.startsWith(filterMonth)) return false;
      if (q) {
        const hay = `${tx.description} ${tx.merchant || ''} ${tx.categoryName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, filterType, filterWallet, filterMonth, search]);

  const activeCatOptions = categories.filter((c) => c.type === (txType === 'income' ? 'income' : 'expense'));

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseIndonesianAmount(amountRaw);
    if (!amt || amt <= 0) {
      onNotify('Format nominal tidak valid. Contoh: 50rb, 1,5jt, atau 125000.', 'error');
      return;
    }
    const targetWallet = walletId || activeWallets[0]?.id;
    if (!targetWallet) {
      onNotify('Buat minimal satu dompet terlebih dahulu di menu Dompet.', 'error');
      return;
    }
    if (txType === 'transfer' && (!toWalletId || toWalletId === targetWallet)) {
      onNotify('Pilih dompet tujuan yang berbeda untuk transfer internal.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const catObj = activeCatOptions.find((c) => c.name === categoryName);
      await recordTransaction(uid, {
        type: txType,
        amount: amt,
        walletId: targetWallet,
        toWalletId: txType === 'transfer' ? toWalletId : undefined,
        categoryId: catObj?.id,
        categoryName: txType === 'transfer' ? 'Transfer Internal' : txType === 'opening_balance' ? 'Saldo Awal' : categoryName || activeCatOptions[0]?.name || 'Lainnya',
        date,
        merchant: merchant.trim(),
        description: description.trim() || `${TYPE_LABELS[txType]} ${categoryName || ''}`.trim(),
        source: 'manual',
        tags: tagsRaw.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8),
        idempotencyKey: `man_${Date.now()}`,
      });
      setShowAdd(false);
      setAmountRaw('');
      setDescription('');
      setMerchant('');
      setTagsRaw('');
      onNotify('Transaksi berhasil dicatat ke buku besar.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mencatat transaksi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAiParse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiInput.trim()) return;
    setAiParsing(true);
    try {
      const res = await authFetch('/api/ai/parse-transaction', {
        method: 'POST',
        body: JSON.stringify({
          text: aiInput.trim(),
          todayDate: getTodayJakarta(),
          walletNames: activeWallets.map((w) => w.name),
          categoryNames: categories.map((c) => c.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memproses kalimat.');
      const draft: ParsedTransactionDraft = data.draft;
      setAiDraft(draft);
      const matchedWallet = activeWallets.find((w) => w.name.toLowerCase().includes((draft.walletHint || '').toLowerCase()));
      setDraftWalletId(matchedWallet?.id || activeWallets[0]?.id || '');
      const matchedTo = draft.toWalletHint
        ? activeWallets.find((w) => w.name.toLowerCase().includes(draft.toWalletHint!.toLowerCase()))
        : undefined;
      setDraftToWalletId(matchedTo?.id || activeWallets[1]?.id || '');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memproses input AI.', 'error');
    } finally {
      setAiParsing(false);
    }
  };

  const handleConfirmAiDraft = async () => {
    if (!aiDraft) return;
    if (!aiDraft.amount || aiDraft.amount <= 0) {
      onNotify('Mohon lengkapi nominal Rupiah sebelum menyimpan.', 'error');
      return;
    }
    if (!draftWalletId) {
      onNotify('Buat dompet terlebih dahulu sebelum menyimpan transaksi.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await recordTransaction(uid, {
        type: aiDraft.type,
        amount: Math.round(aiDraft.amount),
        walletId: draftWalletId,
        toWalletId: aiDraft.type === 'transfer' ? draftToWalletId : undefined,
        categoryName: aiDraft.categoryName || 'Lainnya',
        date: /^\d{4}-\d{2}-\d{2}$/.test(aiDraft.date) ? aiDraft.date : getTodayJakarta(),
        merchant: aiDraft.merchant || '',
        description: aiDraft.description || aiInput.trim(),
        source: 'ai_text',
      });
      setAiDraft(null);
      setAiInput('');
      onNotify('Transaksi AI berhasil dikonfirmasi dan disimpan.');
    } catch {
      onNotify('Gagal menyimpan transaksi AI.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceiptSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onNotify('Gunakan gambar JPG, PNG, atau WEBP.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('Ukuran gambar maksimal 5 MB.', 'error');
      return;
    }

    setOcrLoading(true);
    const previewUrl = URL.createObjectURL(file);
    setOcrPreviewUrl(previewUrl);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('Gagal membaca gambar.'));
        reader.readAsDataURL(file);
      });

      const res = await authFetch('/api/ai/scan-receipt', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type,
          todayDate: getTodayJakarta(),
          categoryNames: categories.filter((c) => c.type === 'expense').map((c) => c.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengekstrak struk.');
      setOcrData(data.extraction);
      setOcrWalletId(activeWallets[0]?.id || '');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membaca struk.', 'error');
      setOcrPreviewUrl(null);
    } finally {
      setOcrLoading(false);
    }
  };

  const isDuplicateReceipt = useMemo(() => {
    if (!ocrData || !ocrData.grandTotal) return false;
    return transactions.some(
      (tx) =>
        tx.status === 'posted' &&
        tx.type === 'expense' &&
        tx.amount === ocrData.grandTotal &&
        (!ocrData.date || tx.date === ocrData.date),
    );
  }, [ocrData, transactions]);

  const handleConfirmReceipt = async () => {
    if (!ocrData || !ocrData.grandTotal || ocrData.grandTotal <= 0) {
      onNotify('Nominal total struk belum valid.', 'error');
      return;
    }
    if (!ocrWalletId) {
      onNotify('Buat dompet terlebih dahulu.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await recordTransaction(uid, {
        type: 'expense',
        amount: Math.round(ocrData.grandTotal),
        walletId: ocrWalletId,
        categoryName: ocrData.suggestedCategory || 'Belanja Kebutuhan',
        date: ocrData.date && /^\d{4}-\d{2}-\d{2}$/.test(ocrData.date) ? ocrData.date : getTodayJakarta(),
        merchant: ocrData.merchant || '',
        description: ocrData.merchant ? `Belanja di ${ocrData.merchant}` : 'Transaksi dari struk',
        paymentMethod: ocrData.paymentMethod || '',
        source: 'receipt_ocr',
      });
      setOcrData(null);
      setOcrPreviewUrl(null);
      onNotify('Struk berhasil diverifikasi dan disimpan.');
    } catch {
      onNotify('Gagal menyimpan transaksi struk.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const csv = generateTransactionsCsv(filteredTx, wallets);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uang-kas-transaksi-${getTodayJakarta()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('File CSV berhasil diunduh.');
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const rows = parseCsvPreview(text, transactions);
    if (rows.length === 0) {
      onNotify('Tidak ada baris valid. Format kolom: tanggal,jenis,nominal,deskripsi,kategori', 'error');
      return;
    }
    setCsvWalletId(activeWallets[0]?.id || '');
    setCsvPreview(rows);
  };

  const handleConfirmCsvImport = async () => {
    if (!csvPreview || !csvWalletId) return;
    const nonDupes = csvPreview.filter((r) => !r.isDuplicate);
    if (nonDupes.length === 0) {
      onNotify('Semua baris terdeteksi sebagai duplikat.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      for (const row of nonDupes) {
        await recordTransaction(uid, {
          type: row.type,
          amount: row.amount,
          walletId: csvWalletId,
          categoryName: row.categoryName,
          date: row.date,
          description: row.description,
          source: 'csv_import',
        });
      }
      setCsvPreview(null);
      onNotify(`${nonDupes.length} transaksi berhasil diimpor.`);
    } catch {
      onNotify('Sebagian impor CSV gagal.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReverse = async () => {
    if (!reversingTx) return;
    try {
      await reverseTransaction(uid, reversingTx);
      setReversingTx(null);
      onNotify('Transaksi dibatalkan secara terlacak dan saldo dompet telah disesuaikan kembali.');
    } catch {
      onNotify('Gagal membatalkan transaksi.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Buku Besar Integer Rupiah · {filteredTx.length} catatan
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111111] dark:text-white">
            Transaksi
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleReceiptSelected} />
          <input ref={csvRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFile} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={ocrLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-neutral-200 dark:border-neutral-700 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            {ocrLoading ? 'Membaca struk...' : 'Pindai Struk'}
          </button>
          <button
            type="button"
            onClick={() => csvRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-neutral-200 dark:border-neutral-700 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Impor CSV
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredTx.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-neutral-200 dark:border-neutral-700 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setWalletId(activeWallets[0]?.id || '');
              setToWalletId(activeWallets[1]?.id || '');
              setShowAdd(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Catat Manual
          </button>
        </div>
      </div>

      {/* AI Quick Natural Language Entry */}
      <form
        onSubmit={handleAiParse}
        className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
      >
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <Sparkles className="w-4 h-4 text-[#6D001A] dark:text-rose-400 shrink-0" />
          <input
            type="text"
            value={aiInput}
            onChange={(e) => setAiInput(e.target.value)}
            placeholder='Ketik cepat, contoh: "Makan siang 35 ribu", "Terima gaji Rp8 juta", atau "Transfer 500rb"'
            className="w-full bg-transparent text-sm focus:outline-none placeholder:text-neutral-400"
          />
        </div>
        <button
          type="submit"
          disabled={aiParsing || !aiInput.trim()}
          className="px-4 py-2 text-xs font-medium text-white bg-[#111111] dark:bg-neutral-100 dark:text-[#111111] hover:opacity-90 disabled:opacity-40 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          {aiParsing ? 'Menganalisis...' : 'Urai dengan AI'}
        </button>
      </form>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari keterangan atau merchant..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#161619]"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#161619]"
        >
          <option value="all">Semua Jenis</option>
          <option value="income">Pemasukan</option>
          <option value="expense">Pengeluaran</option>
          <option value="transfer">Transfer Internal</option>
          <option value="opening_balance">Saldo Awal</option>
          <option value="savings_contribution">Setoran Tabungan</option>
        </select>
        <select
          value={filterWallet}
          onChange={(e) => setFilterWallet(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#161619]"
        >
          <option value="all">Semua Dompet</option>
          {wallets.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
        <input
          type="month"
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#161619]"
        />
      </div>

      {/* Responsive Table */}
      <div className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
        {filteredTx.length === 0 ? (
          <div className="p-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
            Belum ada transaksi yang sesuai filter. Gunakan tombol <strong>Catat Manual</strong>, ketik cepat AI, atau pindai struk belanja.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4">Dompet</th>
                  <th className="py-3 px-4">Kategori / Jenis</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                {filteredTx.map((tx) => {
                  const isIn = tx.type === 'income' || tx.type === 'opening_balance';
                  const isOut = tx.type === 'expense';
                  return (
                    <tr key={tx.id} className={`hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors ${tx.status === 'reversed' ? 'opacity-50' : ''}`}>
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap text-neutral-600 dark:text-neutral-400">
                        {tx.date}
                      </td>
                      <td className="py-3 px-4 min-w-[200px]">
                        <p className={`font-medium ${tx.status === 'reversed' ? 'line-through' : 'text-[#111111] dark:text-neutral-100'}`}>
                          {tx.description}
                        </p>
                        {(tx.merchant || tx.status === 'reversed') && (
                          <p className="text-[11px] text-neutral-500 mt-0.5">
                            {tx.merchant || ''}{tx.status === 'reversed' ? ' · Dibatalkan (terlacak)' : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-neutral-600 dark:text-neutral-300">
                        {walletMap.get(tx.walletId) || 'Dompet'}
                        {tx.toWalletId ? ` → ${walletMap.get(tx.toWalletId) || 'Tujuan'}` : ''}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-neutral-600 dark:text-neutral-400">
                        {tx.categoryName || TYPE_LABELS[tx.type]} · {TYPE_LABELS[tx.type]}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        tx.status === 'reversed'
                          ? 'text-neutral-400 line-through'
                          : isIn
                          ? 'text-[#10B981]'
                          : isOut
                          ? 'text-[#E11D48]'
                          : 'text-[#2563EB]'
                      }`}>
                        {isIn ? '+' : isOut ? '-' : ''}{formatIDR(tx.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {tx.status === 'posted' ? (
                          <button
                            type="button"
                            onClick={() => setReversingTx(tx)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-500 hover:text-[#E11D48] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Batalkan
                          </button>
                        ) : (
                          <span className="text-[11px] text-neutral-400">Reversed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Transaction Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Catat Transaksi Baru" description="Seluruh nominal disimpan sebagai bilangan bulat Rupiah (IDR).">
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-lg">
            {(['expense', 'income', 'transfer', 'opening_balance'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTxType(t)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  txType === t
                    ? 'bg-white dark:bg-[#161619] text-[#111111] dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {t === 'opening_balance' ? 'Saldo Awal' : TYPE_LABELS[t]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Nominal (IDR)</label>
              <input
                type="text"
                required
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                placeholder="Contoh: 35rb, 1,5jt, 150000"
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Tanggal</label>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                {txType === 'transfer' ? 'Dompet Asal' : 'Dompet'}
              </label>
              <select value={walletId || activeWallets[0]?.id || ''} onChange={(e) => setWalletId(e.target.value)} required className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
                {activeWallets.length === 0 && <option value="">Belum ada dompet</option>}
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>{w.name} ({formatIDR(w.balance, true)})</option>
                ))}
              </select>
            </div>
            {txType === 'transfer' ? (
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Dompet Tujuan</label>
                <select value={toWalletId} onChange={(e) => setToWalletId(e.target.value)} required className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
                  <option value="">Pilih tujuan</option>
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>
            ) : txType !== 'opening_balance' ? (
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Kategori</label>
                <select value={categoryName || activeCatOptions[0]?.name || ''} onChange={(e) => setCategoryName(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2.5 text-sm">
                  {activeCatOptions.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Merchant (Opsional)</label>
              <input type="text" maxLength={80} value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Contoh: Indomaret, Grab" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Tag (pisahkan koma)</label>
              <input type="text" maxLength={120} value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="kantor, bulanan" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Deskripsi</label>
            <input type="text" required maxLength={240} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Keterangan singkat transaksi" className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm" />
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm font-medium rounded-lg border border-neutral-200 dark:border-neutral-700 cursor-pointer">Batal</button>
            <button type="submit" disabled={submitting} className="px-5 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] disabled:opacity-60 rounded-lg cursor-pointer">
              {submitting ? 'Menyimpan...' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* AI Draft Confirmation Modal */}
      <Modal
        open={!!aiDraft}
        onClose={() => setAiDraft(null)}
        title="Konfirmasi Transaksi AI"
        description="Periksa kembali hasil interpretasi sebelum dicatat ke buku besar."
      >
        {aiDraft && (
          <div className="space-y-4">
            <div className="text-xs text-neutral-500">
              Tingkat keyakinan ekstraksi: <strong className="text-[#111111] dark:text-white">{aiDraft.confidence === 'high' ? 'Tinggi' : aiDraft.confidence === 'medium' ? 'Sedang' : 'Rendah'}</strong>
            </div>
            {aiDraft.ambiguousNotes.length > 0 && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                {aiDraft.ambiguousNotes.join(' ')}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Jenis</label>
                <select value={aiDraft.type} onChange={(e) => setAiDraft({ ...aiDraft, type: e.target.value as ParsedTransactionDraft['type'] })} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-sm">
                  <option value="expense">Pengeluaran</option>
                  <option value="income">Pemasukan</option>
                  <option value="transfer">Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Nominal (IDR)</label>
                <input
                  type="number"
                  value={aiDraft.amount ?? ''}
                  onChange={(e) => setAiDraft({ ...aiDraft, amount: e.target.value ? Number(e.target.value) : null })}
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Dompet</label>
                <select value={draftWalletId} onChange={(e) => setDraftWalletId(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-sm">
                  {activeWallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>
              {aiDraft.type === 'transfer' ? (
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Ke Dompet</label>
                  <select value={draftToWalletId} onChange={(e) => setDraftToWalletId(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-sm">
                    {activeWallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Kategori</label>
                  <input type="text" value={aiDraft.categoryName} onChange={(e) => setAiDraft({ ...aiDraft, categoryName: e.target.value })} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-sm" />
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Tanggal</label>
                <input type="date" value={aiDraft.date} onChange={(e) => setAiDraft({ ...aiDraft, date: e.target.value })} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Deskripsi</label>
                <input type="text" value={aiDraft.description} onChange={(e) => setAiDraft({ ...aiDraft, description: e.target.value })} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-3">
              <button type="button" onClick={() => setAiDraft(null)} className="px-4 py-2 text-sm rounded-lg border border-neutral-200 dark:border-neutral-700 cursor-pointer">Batal</button>
              <button type="button" onClick={handleConfirmAiDraft} disabled={submitting} className="px-5 py-2 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer">
                {submitting ? 'Menyimpan...' : 'Konfirmasi & Simpan'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Receipt OCR Confirmation Modal */}
      <Modal
        open={!!ocrData}
        onClose={() => {
          setOcrData(null);
          setOcrPreviewUrl(null);
        }}
        title="Konfirmasi Hasil Pindai Struk"
        size="lg"
        description="Periksa angka dan tanggal sebelum menyimpan pengeluaran."
      >
        {ocrData && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {ocrPreviewUrl && (
              <div className="md:col-span-5 rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-800 max-h-80">
                <img src={ocrPreviewUrl} alt="Pratinjau struk belanja" className="w-full h-full object-contain bg-neutral-50 dark:bg-neutral-900" />
              </div>
            )}
            <div className={`${ocrPreviewUrl ? 'md:col-span-7' : 'md:col-span-12'} space-y-3`}>
              {isDuplicateReceipt && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Terdeteksi kemungkinan struk duplikat dengan nominal dan tanggal yang sama.</span>
                </div>
              )}
              {ocrData.uncertainFields.length > 0 && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Perlu pengecekan: {ocrData.uncertainFields.join(', ')}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Merchant</label>
                  <input type="text" value={ocrData.merchant} onChange={(e) => setOcrData({ ...ocrData, merchant: e.target.value })} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Tanggal</label>
                  <input type="date" value={ocrData.date || getTodayJakarta()} onChange={(e) => setOcrData({ ...ocrData, date: e.target.value })} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Total Akhir (IDR)</label>
                  <input type="number" value={ocrData.grandTotal ?? ''} onChange={(e) => setOcrData({ ...ocrData, grandTotal: e.target.value ? Number(e.target.value) : null })} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Dompet</label>
                  <select value={ocrWalletId} onChange={(e) => setOcrWalletId(e.target.value)} className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3 py-2 text-xs">
                    {activeWallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
              </div>
              {ocrData.items.length > 0 && (
                <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3">
                  <p className="text-[11px] font-medium text-neutral-500 mb-1.5">Rincian Item Terbaca</p>
                  <div className="max-h-28 overflow-y-auto space-y-1 text-xs">
                    {ocrData.items.map((it, i) => (
                      <div key={i} className="flex justify-between gap-2">
                        <span className="truncate">{it.qty}x {it.name}</span>
                        <span className="font-mono tabular-nums shrink-0">{formatIDR(it.price)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="pt-2 flex justify-end gap-3">
                <button type="button" onClick={() => { setOcrData(null); setOcrPreviewUrl(null); }} className="px-4 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 cursor-pointer">Batal</button>
                <button type="button" onClick={handleConfirmReceipt} disabled={submitting} className="px-4 py-2 text-xs font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer">
                  {submitting ? 'Menyimpan...' : 'Simpan Pengeluaran'}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* CSV Import Preview Modal */}
      <Modal
        open={!!csvPreview}
        onClose={() => setCsvPreview(null)}
        title="Pratinjau Impor CSV"
        size="lg"
        description="Format kolom: tanggal(YYYY-MM-DD),jenis(income/expense),nominal,deskripsi,kategori"
      >
        {csvPreview && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {csvPreview.length} baris ditemukan · {csvPreview.filter((r) => r.isDuplicate).length} duplikat dilewati otomatis
              </p>
              <select value={csvWalletId} onChange={(e) => setCsvWalletId(e.target.value)} className="px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F]">
                {activeWallets.map((w) => <option key={w.id} value={w.id}>Masuk ke: {w.name}</option>)}
              </select>
            </div>
            <div className="max-h-60 overflow-y-auto border border-neutral-200 dark:border-neutral-800 rounded-lg divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
              {csvPreview.map((r, idx) => (
                <div key={idx} className={`p-2.5 flex items-center justify-between gap-3 ${r.isDuplicate ? 'opacity-45' : ''}`}>
                  <div className="min-w-0">
                    <p className="font-medium truncate">{r.description} {r.isDuplicate ? '(Duplikat)' : ''}</p>
                    <p className="text-[11px] text-neutral-500">{r.date} · {r.categoryName}</p>
                  </div>
                  <span className={`font-mono tabular-nums font-semibold shrink-0 ${r.type === 'income' ? 'text-[#10B981]' : 'text-[#E11D48]'}`}>
                    {formatIDR(r.amount)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setCsvPreview(null)} className="px-4 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 cursor-pointer">Batal</button>
              <button type="button" onClick={handleConfirmCsvImport} disabled={submitting} className="px-4 py-2 text-xs font-medium text-white bg-[#6D001A] hover:bg-[#520014] rounded-lg cursor-pointer">
                {submitting ? 'Mengimpor...' : 'Konfirmasi Impor'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reversal Confirmation Modal */}
      <Modal
        open={!!reversingTx}
        onClose={() => setReversingTx(null)}
        title="Batalkan Transaksi (Reversal)"
        size="sm"
        description="Catatan asli tetap tersimpan untuk jejak audit, namun saldo dompet akan dipulihkan."
      >
        {reversingTx && (
          <div className="space-y-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              Yakin ingin membatalkan <strong>{reversingTx.description}</strong> sebesar{' '}
              <span className="font-mono tabular-nums font-semibold">{formatIDR(reversingTx.amount)}</span>?
            </p>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setReversingTx(null)} className="px-4 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 cursor-pointer">Kembali</button>
              <button type="button" onClick={handleConfirmReverse} className="px-4 py-2 text-xs font-medium text-white bg-[#E11D48] hover:opacity-90 rounded-lg cursor-pointer">Ya, Batalkan</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
