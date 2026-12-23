import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  Camera,
  CheckCircle2,
  Download,
  Flashlight,
  RefreshCw,
  RotateCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/authFetch';
import { formatIDR, getTodayJakarta, parseIndonesianAmount } from '../../lib/financialEngine';
import {
  computeImageFingerprint,
  detectDuplicateReceipt,
  parseIndonesianReceiptText,
  preprocessImageCanvas,
} from '../../lib/receiptParser';
import { recordTransaction } from '../../services/financeStore';
import {
  deleteReceiptEvidence,
  fetchReceiptEvidence,
  saveReceiptEvidence,
} from '../../services/familyV4Store';
import type {
  Category,
  ReceiptEvidenceRecord,
  Transaction,
  Wallet,
} from '../../types/finance';

interface CameraScanIntelligenceViewProps {
  uid: string;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface QueuedScanPage {
  id: string;
  rawDataUrl: string;
  label: string;
}

export function CameraScanIntelligenceView({
  uid,
  wallets,
  categories,
  transactions,
  onNotify,
}: CameraScanIntelligenceViewProps) {
  const activeWallets = wallets.filter((w) => !w.isArchived);
  const [tab, setTab] = useState<'scan' | 'archive'>('scan');

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  // Queue & enhancement state
  const [queue, setQueue] = useState<QueuedScanPage[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [grayscale, setGrayscale] = useState(false);
  const [contrast, setContrast] = useState(1.15);
  const [processedDataUrl, setProcessedDataUrl] = useState<string | null>(null);
  const [fingerprint, setFingerprint] = useState('');

  // OCR & classification state
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStage, setOcrStage] = useState('');
  const [ocrEngineUsed, setOcrEngineUsed] = useState<'tesseract_local' | 'hybrid_ocr_ai' | 'gemini_vision'>('tesseract_local');
  const [rawOcrText, setRawOcrText] = useState('');
  const [uncertainFields, setUncertainFields] = useState<string[]>([]);
  const [aiClassifying, setAiClassifying] = useState(false);
  const [aiRationale, setAiRationale] = useState<string | null>(null);

  // Editable transaction confirmation draft
  const [hasDraft, setHasDraft] = useState(false);
  const [txType, setTxType] = useState<'income' | 'expense' | 'transfer'>('expense');
  const [merchant, setMerchant] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [date, setDate] = useState(getTodayJakarta());
  const [time, setTime] = useState('');
  const [refNo, setRefNo] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [currency, setCurrency] = useState<'IDR' | 'JPY' | 'USD' | ''>('IDR');
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Evidence archive
  const [evidence, setEvidence] = useState<ReceiptEvidenceRecord[]>([]);
  const [loadingArchive, setLoadingArchive] = useState(false);

  const activePage = queue.find((p) => p.id === activePageId) || null;

  useEffect(() => {
    setLoadingArchive(true);
    fetchReceiptEvidence(uid)
      .then(setEvidence)
      .catch(() => {})
      .finally(() => setLoadingArchive(false));
  }, [uid]);

  useEffect(() => {
    if (!walletId && activeWallets[0]?.id) {
      setWalletId(activeWallets[0].id);
    }
  }, [activeWallets, walletId]);

  // Preprocess active image whenever rotation/filter changes
  useEffect(() => {
    if (!activePage) {
      setProcessedDataUrl(null);
      setFingerprint('');
      return;
    }
    let cancelled = false;
    preprocessImageCanvas(activePage.rawDataUrl, { rotationDeg, grayscale, contrast })
      .then(async (res) => {
        if (cancelled) return;
        setProcessedDataUrl(res.dataUrl);
        const fp = await computeImageFingerprint(res.dataUrl);
        if (!cancelled) setFingerprint(fp);
      })
      .catch(() => {
        if (!cancelled) setProcessedDataUrl(activePage.rawDataUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [activePage, rotationDeg, grayscale, contrast]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setTorchOn(false);
    setTorchSupported(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Peramban tidak mendukung akses kamera langsung. Gunakan tombol Unggah Gambar.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
      setTorchSupported(Boolean(caps?.torch));
      setCameraActive(true);
    } catch {
      setCameraError('Izin kamera ditolak atau kamera tidak tersedia. Pastikan HTTPS aktif atau unggah foto struk.');
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      onNotify('Lampu kilat tidak didukung perangkat ini.', 'error');
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const page: QueuedScanPage = {
      id: `pg_${Date.now()}`,
      rawDataUrl,
      label: `Halaman ${queue.length + 1}`,
    };
    setQueue((prev) => [...prev, page]);
    setActivePageId(page.id);
    setRotationDeg(0);
    setHasDraft(false);
    setAiRationale(null);
    stopCamera();
    onNotify('Foto struk berhasil ditangkap. Klik "Jalankan OCR Lokal" untuk membaca teks.');
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const added: QueuedScanPage[] = [];
    for (const file of files.slice(0, 5)) {
      if (file.type === 'application/pdf') {
        onNotify('Pratinjau PDF otomatis belum didukung di browser ini. Ekspor halaman ke PNG/JPG untuk hasil OCR terbaik.', 'error');
        continue;
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        onNotify(`Format ${file.name} tidak didukung. Gunakan JPG, PNG, atau WEBP.`, 'error');
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        onNotify(`${file.name} melebihi batas 5 MB.`, 'error');
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (!dataUrl.startsWith('data:image/')) return;
        const page: QueuedScanPage = {
          id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          rawDataUrl: dataUrl,
          label: file.name.slice(0, 22),
        };
        setQueue((prev) => {
          const next = [...prev, page];
          return next.slice(-6);
        });
        setActivePageId(page.id);
        setRotationDeg(0);
        setHasDraft(false);
        setAiRationale(null);
      };
      reader.readAsDataURL(file);
      added.push({ id: file.name, rawDataUrl: '', label: file.name });
    }
    if (added.length > 0) {
      stopCamera();
    }
  };

  const applyParsedFields = (parsed: ReturnType<typeof parseIndonesianReceiptText>) => {
    setRawOcrText(parsed.rawText);
    setMerchant(parsed.merchant || '');
    setAmountRaw(parsed.grandTotal ? String(parsed.grandTotal) : '');
    setDate(parsed.date || getTodayJakarta());
    setTime(parsed.time || '');
    setRefNo(parsed.referenceNumber || '');
    setPaymentMethod(parsed.paymentMethod || '');
    setCurrency(parsed.currency || 'IDR');
    setTxType(parsed.suggestedType);
    setCategoryName(parsed.suggestedCategory);
    setUncertainFields(parsed.uncertainFields);
    setHasDraft(true);
  };

  const runLocalTesseractOcr = async () => {
    if (!processedDataUrl) return;
    setOcrRunning(true);
    setOcrProgress(5);
    setOcrStage('Memuat mesin OCR lokal (Tesseract.js)...');
    setAiRationale(null);
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng+ind', 1, {
        logger: (m: { status: string; progress: number }) => {
          if (m.status === 'recognizing text') {
            setOcrStage('Membaca karakter & angka pada struk...');
            setOcrProgress(Math.max(15, Math.min(96, Math.round(m.progress * 100))));
          } else {
            setOcrStage('Menyiapkan model bahasa OCR...');
          }
        },
      });
      const result = await worker.recognize(processedDataUrl);
      await worker.terminate();

      const text = result.data.text || '';
      const parsed = parseIndonesianReceiptText(text);
      setOcrEngineUsed('tesseract_local');
      applyParsedFields(parsed);
      setOcrProgress(100);
      onNotify(
        text.trim().length > 0
          ? 'OCR lokal selesai. Periksa dan koreksi hasil sebelum menyimpan.'
          : 'Teks pada struk kurang jelas. Coba putar gambar, aktifkan Grayscale, atau gunakan Vision Assist.',
      );
    } catch {
      onNotify('OCR lokal gagal dimuat (periksa koneksi internet untuk mengunduh model bahasa pertama kali).', 'error');
    } finally {
      setOcrRunning(false);
    }
  };

  const runStructuredAiClassify = async () => {
    if (!rawOcrText.trim()) {
      onNotify('Jalankan OCR lokal terlebih dahulu sebelum klasifikasi teks AI.', 'error');
      return;
    }
    setAiClassifying(true);
    try {
      const res = await authFetch('/api/ai/classify-receipt', {
        method: 'POST',
        body: JSON.stringify({
          ocrText: rawOcrText.slice(0, 4000),
          expenseCategories: categories.filter((c) => c.type === 'expense').map((c) => c.name),
          incomeCategories: categories.filter((c) => c.type === 'income').map((c) => c.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengklasifikasikan teks OCR.');
      const cls = data.classification as {
        transactionType: 'income' | 'expense' | 'transfer';
        category: string;
        merchantHint: string | null;
        reasoning: string;
        confidence: string;
      };
      setTxType(cls.transactionType);
      setCategoryName(cls.category);
      if (cls.merchantHint && !merchant.trim()) setMerchant(cls.merchantHint);
      setAiRationale(`${cls.reasoning} (Keyakinan: ${cls.confidence})`);
      setOcrEngineUsed('hybrid_ocr_ai');
      onNotify('Klasifikasi AI terstruktur selesai (hanya teks OCR yang dikirim).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menjalankan klasifikasi AI.', 'error');
    } finally {
      setAiClassifying(false);
    }
  };

  const runGeminiVisionFallback = async () => {
    if (!processedDataUrl) return;
    setOcrRunning(true);
    setOcrStage('Mengirim gambar sementara ke Gemini Vision (store: false)...');
    setOcrProgress(55);
    try {
      const base64 = processedDataUrl.split(',')[1] || '';
      const res = await authFetch('/api/ai/scan-receipt', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: 'image/jpeg',
          todayDate: getTodayJakarta(),
          categoryNames: categories.filter((c) => c.type === 'expense').map((c) => c.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membaca struk via Vision.');
      const ext = data.extraction;
      setMerchant(ext.merchant || '');
      setAmountRaw(ext.grandTotal ? String(ext.grandTotal) : '');
      setDate(ext.date || getTodayJakarta());
      setPaymentMethod(ext.paymentMethod || '');
      setCategoryName(ext.suggestedCategory || 'Belanja Kebutuhan');
      setTxType('expense');
      setUncertainFields(Array.isArray(ext.uncertainFields) ? ext.uncertainFields : []);
      setRawOcrText(
        `Merchant: ${ext.merchant || '-'}\nTotal: ${ext.grandTotal ?? '-'}\nItem: ${(ext.items || []).map((i: { name: string; qty: number; price: number }) => `${i.name} (${i.qty}x ${i.price})`).join(', ')}`,
      );
      setOcrEngineUsed('gemini_vision');
      setAiRationale(`Diekstrak melalui Gemini Vision Assist (Keyakinan: ${ext.confidence}). Tetap periksa manual.`);
      setHasDraft(true);
      setOcrProgress(100);
      onNotify('Ekstraksi Vision selesai. Wajib tinjau sebelum disimpan.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menjalankan Vision Assist.', 'error');
    } finally {
      setOcrRunning(false);
    }
  };

  const duplicateCheck = useMemo(() => {
    const amt = parseIndonesianAmount(amountRaw);
    if (!hasDraft) return { isDuplicate: false, reasons: [] as string[] };
    return detectDuplicateReceipt(
      {
        merchant,
        amount: amt,
        date,
        referenceNumber: refNo || null,
        imageFingerprint: fingerprint,
      },
      transactions,
      evidence,
    );
  }, [hasDraft, merchant, amountRaw, date, refNo, fingerprint, transactions, evidence]);

  const handleSaveScannedTx = async (e: FormEvent) => {
    e.preventDefault();
    const amt = parseIndonesianAmount(amountRaw);
    if (!amt || amt <= 0) {
      onNotify('Masukkan nominal yang valid sebelum menyimpan.', 'error');
      return;
    }
    const targetWallet = walletId || activeWallets[0]?.id;
    if (!targetWallet) {
      onNotify('Buat minimal satu dompet terlebih dahulu di menu Dompet.', 'error');
      return;
    }
    if (txType === 'transfer' && (!toWalletId || toWalletId === targetWallet)) {
      onNotify('Pilih dompet tujuan berbeda untuk transaksi transfer.', 'error');
      return;
    }

    setSaving(true);
    try {
      const idemKey = `scan_${fingerprint || Date.now()}_${amt}_${date}`;
      const txId = await recordTransaction(uid, {
        type: txType,
        amount: amt,
        walletId: targetWallet,
        toWalletId: txType === 'transfer' ? toWalletId : undefined,
        categoryName: txType === 'transfer' ? 'Transfer Internal' : categoryName || 'Belanja Kebutuhan',
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : getTodayJakarta(),
        time: time || undefined,
        merchant: merchant.trim(),
        description: notes.trim() || (merchant.trim() ? `${txType === 'income' ? 'Penerimaan' : 'Transaksi'} ${merchant.trim()}` : 'Transaksi dari Scan Struk'),
        paymentMethod: paymentMethod.trim() || undefined,
        source: 'receipt_ocr',
        idempotencyKey: idemKey,
      });

      await saveReceiptEvidence(uid, {
        linkedTxId: txId,
        merchant: merchant.trim() || 'Tidak terbaca',
        docDate: date || null,
        docTime: time || null,
        referenceNumber: refNo.trim() || null,
        currency: currency || 'IDR',
        subtotal: null,
        tax: null,
        discount: null,
        serviceFee: null,
        grandTotal: amt,
        paymentMethod: paymentMethod.trim() || null,
        suggestedType: txType,
        suggestedCategory: categoryName || 'Belanja Kebutuhan',
        ocrEngine: ocrEngineUsed,
        rawTextExcerpt: rawOcrText.slice(0, 1500),
        imageFingerprint: fingerprint || `manual_${Date.now()}`,
        verificationState: 'user_confirmed',
      });

      const refreshed = await fetchReceiptEvidence(uid);
      setEvidence(refreshed);
      setHasDraft(false);
      setQueue((prev) => prev.filter((p) => p.id !== activePageId));
      setActivePageId(null);
      setRawOcrText('');
      setNotes('');
      onNotify('Transaksi terkonfirmasi & metadata bukti tersimpan di arsip pribadi.');
    } catch {
      onNotify('Gagal menyimpan transaksi hasil scan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportEvidenceJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), items: evidence }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uang-kas-arsip-struk-${getTodayJakarta()}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify('Arsip metadata struk diekspor ke JSON.');
  };

  const handleDownloadActiveImage = () => {
    if (!processedDataUrl) return;
    const a = document.createElement('a');
    a.href = processedDataUrl;
    a.download = `uang-kas-scan-${getTodayJakarta()}.jpg`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider uk-muted">
            UANG KAS V4 · OCR Hibrida + AI Terstruktur
          </p>
          <h1 className="mt-1 text-2xl font-bold uk-font-brutal">Scan Intelligence</h1>
        </div>
        <div className="flex items-center gap-1 border uk-border p-1 uk-surface-muted rounded-[var(--uk-radius)]">
          {[
            { id: 'scan' as const, label: 'Pemindai Struk', icon: ScanLine },
            { id: 'archive' as const, label: `Arsip Bukti (${evidence.length})`, icon: Archive },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-[calc(var(--uk-radius)-2px)] cursor-pointer transition-colors ${
                  tab === t.id ? 'uk-accent-btn' : 'uk-muted hover:opacity-80'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Honest Privacy & Architecture Banner */}
      <div className="flex items-start gap-3 px-4 py-3 border uk-border uk-surface-muted text-xs rounded-[var(--uk-radius)]">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#287A52]" />
        <p className="leading-relaxed">
          <strong>Pendekatan Hibrida & Privasi Terjaga:</strong> OCR berjalan lokal di browser menggunakan Tesseract.js. Foto struk <strong>tidak</strong> diunggah ke server atau database kecuali Anda menekan tombol <em>Vision Assist</em> secara eksplisit. Setiap hasil wajib ditinjau & tidak otomatis dianggap bukti transfer bank terverifikasi.
        </p>
      </div>

      {tab === 'scan' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Camera & Enhanced Image Preview */}
          <section className="xl:col-span-6 space-y-4">
            <div className="uk-surface border p-4 space-y-4">
              <div className="relative w-full aspect-[4/3] bg-[#171614] overflow-hidden border border-[#262626] rounded-[var(--uk-radius)] flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />

                {!cameraActive && processedDataUrl && (
                  <img
                    src={processedDataUrl}
                    alt="Pratinjau dokumen hasil tangkapan"
                    className="w-full h-full object-contain"
                  />
                )}

                {!cameraActive && !processedDataUrl && (
                  <div className="text-center px-6 space-y-3 text-neutral-300">
                    <Camera className="w-10 h-10 mx-auto text-[#F06432]" />
                    <p className="text-sm font-semibold">Siap Memindai Struk atau Bukti Pembayaran</p>
                    <p className="text-[11px] text-neutral-400 max-w-xs mx-auto">
                      Mendukung struk belanja, restoran, supermarket, invoice online, dan bukti transfer bank/e-wallet.
                    </p>
                  </div>
                )}

                {/* Scanner Frame Overlay */}
                {(cameraActive || ocrRunning) && (
                  <div className="pointer-events-none absolute inset-6">
                    <span className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-[#F06432]" />
                    <span className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-[#F06432]" />
                    <span className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-[#F06432]" />
                    <span className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-[#F06432]" />
                    {ocrRunning && (
                      <div className="uk-scanline absolute inset-x-0 top-0 h-0.5 bg-[#F06432]" />
                    )}
                  </div>
                )}
              </div>

              {cameraError && (
                <p className="text-xs text-[#B9382A] bg-[#B9382A]/10 border border-[#B9382A]/30 px-3 py-2 rounded-[var(--uk-radius)]">
                  {cameraError}
                </p>
              )}

              {/* Camera & Upload Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uk-accent-btn rounded-[var(--uk-radius)] cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    Buka Kamera
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uk-accent-btn rounded-[var(--uk-radius)] cursor-pointer"
                    >
                      <ScanLine className="w-4 h-4" />
                      Ambil Foto
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = facingMode === 'environment' ? 'user' : 'environment';
                        setFacingMode(next);
                        startCamera(next);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border uk-border rounded-[var(--uk-radius)] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Ganti Kamera
                    </button>
                    {torchSupported && (
                      <button
                        type="button"
                        onClick={toggleTorch}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border uk-border rounded-[var(--uk-radius)] cursor-pointer ${
                          torchOn ? 'bg-[#F06432] text-white border-[#F06432]' : ''
                        }`}
                      >
                        <Flashlight className="w-3.5 h-3.5" />
                        Flash
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border uk-border rounded-[var(--uk-radius)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Tutup
                    </button>
                  </>
                )}

                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  multiple
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border uk-border rounded-[var(--uk-radius)] cursor-pointer hover:opacity-80"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Unggah Galeri
                </button>

                {processedDataUrl && (
                  <button
                    type="button"
                    onClick={handleDownloadActiveImage}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border uk-border rounded-[var(--uk-radius)] cursor-pointer"
                    title="Simpan gambar yang sudah diproses ke perangkat Anda"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Image Enhancement Controls */}
              {activePage && (
                <div className="pt-3 border-t uk-border space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setRotationDeg((d) => (d + 90) % 360)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border uk-border rounded-[var(--uk-radius)] cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Putar 90° ({rotationDeg}°)
                    </button>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grayscale}
                        onChange={(e) => setGrayscale(e.target.checked)}
                      />
                      Hitam-Putih
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <span className="uk-muted">Kontras</span>
                      <input
                        type="range"
                        min={0.9}
                        max={1.8}
                        step={0.05}
                        value={contrast}
                        onChange={(e) => setContrast(Number(e.target.value))}
                        className="w-24"
                      />
                    </label>
                  </div>

                  {/* OCR Pipeline Action Buttons */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={ocrRunning}
                      onClick={runLocalTesseractOcr}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uk-accent-btn rounded-[var(--uk-radius)] cursor-pointer disabled:opacity-50"
                    >
                      <ScanLine className="w-4 h-4" />
                      {ocrRunning ? `Memproses ${ocrProgress}%...` : '1. Jalankan OCR Lokal'}
                    </button>
                    <button
                      type="button"
                      disabled={ocrRunning}
                      onClick={runGeminiVisionFallback}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border uk-border rounded-[var(--uk-radius)] cursor-pointer disabled:opacity-50"
                      title="Opsional: kirim gambar sementara ke server Gemini (store: false) bila struk sangat buram"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Opsional: Vision Assist
                    </button>
                  </div>

                  {ocrRunning && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px] font-mono uk-muted">
                        <span>{ocrStage}</span>
                        <span>{ocrProgress}%</span>
                      </div>
                      <div className="h-1.5 uk-surface-muted overflow-hidden rounded-full">
                        <div
                          className="h-full bg-[#F06432] transition-[width] duration-200"
                          style={{ width: `${ocrProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Multi-page Scan Queue */}
              {queue.length > 0 && (
                <div className="pt-3 border-t uk-border space-y-2">
                  <div className="text-[10px] font-mono uppercase tracking-wider uk-muted">
                    Antrean Halaman ({queue.length}/6)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {queue.map((p) => (
                      <div
                        key={p.id}
                        className={`flex items-center gap-2 px-2.5 py-1 border text-xs rounded-[var(--uk-radius)] cursor-pointer ${
                          p.id === activePageId ? 'border-[#F06432] bg-[#F06432]/10 font-semibold' : 'uk-border'
                        }`}
                        onClick={() => {
                          setActivePageId(p.id);
                          setRotationDeg(0);
                        }}
                      >
                        <span className="truncate max-w-[120px]">{p.label}</span>
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setQueue((prev) => prev.filter((x) => x.id !== p.id));
                            if (activePageId === p.id) setActivePageId(null);
                          }}
                          className="uk-muted hover:text-[#B9382A]"
                          aria-label="Hapus halaman"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Right: Structured Classification & Editable Transaction Review */}
          <section className="xl:col-span-6 space-y-4">
            <div className="uk-surface border p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold">Validasi & Klasifikasi Transaksi</h2>
                  <p className="text-[11px] uk-muted mt-0.5">
                    Status: <span className="font-mono">Dokumen Ekstraksi — Belum Terverifikasi Bank</span>
                  </p>
                </div>
                {rawOcrText && (
                  <button
                    type="button"
                    disabled={aiClassifying}
                    onClick={runStructuredAiClassify}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold border uk-border rounded-[var(--uk-radius)] cursor-pointer disabled:opacity-50"
                    title="Hanya teks OCR yang dikirim ke Gemini untuk menentukan kategori"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiClassifying ? 'Mengklasifikasi...' : '2. Klasifikasi AI (Teks Saja)'}
                  </button>
                )}
              </div>

              {duplicateCheck.isDuplicate && (
                <div className="flex items-start gap-2.5 p-3 border border-[#C49A50] bg-[#C49A50]/10 text-xs rounded-[var(--uk-radius)]">
                  <AlertTriangle className="w-4 h-4 text-[#C49A50] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Peringatan Potensi Duplikat</div>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5">
                      {duplicateCheck.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {aiRationale && (
                <div className="px-3 py-2 border uk-border uk-surface-muted text-xs rounded-[var(--uk-radius)]">
                  <strong>Catatan AI:</strong> {aiRationale}
                </div>
              )}

              {uncertainFields.length > 0 && hasDraft && (
                <div className="text-[11px] text-[#C49A50] font-medium">
                  Kolom perlu diperiksa manual: {uncertainFields.join(', ')}
                </div>
              )}

              {!hasDraft && (
                <button
                  type="button"
                  onClick={() => setHasDraft(true)}
                  className="w-full py-2.5 border border-dashed uk-border text-xs font-medium uk-muted hover:opacity-80 rounded-[var(--uk-radius)] cursor-pointer"
                >
                  Atau isi formulir transaksi manual dari dokumen di samping
                </button>
              )}

              {hasDraft && (
                <form onSubmit={handleSaveScannedTx} className="space-y-3 text-xs">
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'expense' as const, label: 'Pengeluaran' },
                      { id: 'income' as const, label: 'Pemasukan' },
                      { id: 'transfer' as const, label: 'Transfer' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTxType(opt.id)}
                        className={`py-2 font-semibold border rounded-[var(--uk-radius)] cursor-pointer ${
                          txType === opt.id ? 'uk-accent-btn border-transparent' : 'uk-border'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="uk-muted">Merchant / Pengirim</span>
                      <input
                        value={merchant}
                        onChange={(e) => setMerchant(e.target.value)}
                        placeholder="Tidak terbaca — isi manual"
                        className="w-full px-3 py-2 border uk-border bg-transparent rounded-[var(--uk-radius)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="uk-muted">Total Nominal (IDR) *</span>
                      <input
                        required
                        value={amountRaw}
                        onChange={(e) => setAmountRaw(e.target.value)}
                        placeholder="Contoh: 125000"
                        className="w-full px-3 py-2 border uk-border bg-transparent font-mono tabular-nums rounded-[var(--uk-radius)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="uk-muted">Tanggal Dokumen</span>
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full px-3 py-2 border uk-border bg-transparent font-mono rounded-[var(--uk-radius)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="uk-muted">Waktu</span>
                      <input
                        type="time"
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                        className="w-full px-3 py-2 border uk-border bg-transparent font-mono rounded-[var(--uk-radius)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="uk-muted">Dompet Sumber *</span>
                      <select
                        required
                        value={walletId}
                        onChange={(e) => setWalletId(e.target.value)}
                        className="w-full px-3 py-2 border uk-border bg-transparent rounded-[var(--uk-radius)]"
                      >
                        {activeWallets.length === 0 && <option value="">Belum ada dompet</option>}
                        {activeWallets.map((w) => (
                          <option key={w.id} value={w.id}>{w.name}</option>
                        ))}
                      </select>
                    </label>
                    {txType === 'transfer' ? (
                      <label className="space-y-1">
                        <span className="uk-muted">Dompet Tujuan *</span>
                        <select
                          required
                          value={toWalletId}
                          onChange={(e) => setToWalletId(e.target.value)}
                          className="w-full px-3 py-2 border uk-border bg-transparent rounded-[var(--uk-radius)]"
                        >
                          <option value="">Pilih dompet tujuan</option>
                          {activeWallets.filter((w) => w.id !== walletId).map((w) => (
                            <option key={w.id} value={w.id}>{w.name}</option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <label className="space-y-1">
                        <span className="uk-muted">Kategori</span>
                        <input
                          value={categoryName}
                          onChange={(e) => setCategoryName(e.target.value)}
                          placeholder="Makanan & Minuman"
                          className="w-full px-3 py-2 border uk-border bg-transparent rounded-[var(--uk-radius)]"
                        />
                      </label>
                    )}
                    <label className="space-y-1">
                      <span className="uk-muted">No. Referensi / Struk</span>
                      <input
                        value={refNo}
                        onChange={(e) => setRefNo(e.target.value)}
                        placeholder="Opsional"
                        className="w-full px-3 py-2 border uk-border bg-transparent font-mono rounded-[var(--uk-radius)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="uk-muted">Metode Bayar & Mata Uang</span>
                      <div className="flex gap-2">
                        <input
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          placeholder="QRIS / Tunai"
                          className="flex-1 min-w-0 px-3 py-2 border uk-border bg-transparent rounded-[var(--uk-radius)]"
                        />
                        <select
                          value={currency}
                          onChange={(e) => setCurrency(e.target.value as 'IDR' | 'JPY' | 'USD')}
                          className="w-20 px-2 py-2 border uk-border bg-transparent font-mono rounded-[var(--uk-radius)]"
                        >
                          <option value="IDR">IDR</option>
                          <option value="JPY">JPY</option>
                          <option value="USD">USD</option>
                        </select>
                      </div>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="uk-muted">Catatan</span>
                    <input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Keterangan tambahan untuk buku besar"
                      className="w-full px-3 py-2 border uk-border bg-transparent rounded-[var(--uk-radius)]"
                    />
                  </label>

                  {rawOcrText && (
                    <details className="border uk-border rounded-[var(--uk-radius)] p-2.5">
                      <summary className="cursor-pointer font-semibold uk-muted">Lihat Teks Mentah OCR Lokal</summary>
                      <pre className="mt-2 text-[10px] font-mono whitespace-pre-wrap max-h-36 overflow-y-auto uk-muted">
                        {rawOcrText}
                      </pre>
                    </details>
                  )}

                  <div className="pt-2 flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold uk-accent-btn rounded-[var(--uk-radius)] cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {saving ? 'Menyimpan...' : 'Konfirmasi & Simpan Transaksi'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHasDraft(false)}
                      className="px-4 py-2.5 text-xs font-medium border uk-border rounded-[var(--uk-radius)] cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'archive' && (
        <section className="uk-surface border p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Arsip Bukti & Metadata OCR Pribadi</h2>
              <p className="text-xs uk-muted mt-0.5">
                Hanya metadata, sidik jari SHA-256, dan ringkasan teks OCR yang disimpan privat di akun Anda (tanpa mempublikasikan foto struk).
              </p>
            </div>
            {evidence.length > 0 && (
              <button
                type="button"
                onClick={handleExportEvidenceJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border uk-border rounded-[var(--uk-radius)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor JSON
              </button>
            )}
          </div>

          {loadingArchive ? (
            <p className="text-xs uk-muted py-6 text-center">Memuat arsip...</p>
          ) : evidence.length === 0 ? (
            <p className="text-xs uk-muted py-8 text-center border border-dashed uk-border rounded-[var(--uk-radius)]">
              Belum ada arsip bukti transaksi hasil scan.
            </p>
          ) : (
            <div className="divide-y uk-border text-xs">
              {evidence.map((item) => (
                <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold flex items-center gap-2 flex-wrap">
                      <span>{item.merchant}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 border uk-border uk-surface-muted rounded">
                        {item.ocrEngine === 'tesseract_local'
                          ? 'OCR Lokal'
                          : item.ocrEngine === 'hybrid_ocr_ai'
                          ? 'OCR + AI Teks'
                          : 'Vision Assist'}
                      </span>
                    </div>
                    <p className="uk-muted font-mono">
                      {item.docDate || '-'} {item.docTime || ''} · {item.suggestedCategory} · Ref: {item.referenceNumber || '-'} · FP: {item.imageFingerprint.slice(0, 10)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-bold tabular-nums">
                      {item.grandTotal ? formatIDR(item.grandTotal) : '-'}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteReceiptEvidence(uid, item.id);
                        setEvidence((prev) => prev.filter((x) => x.id !== item.id));
                        onNotify('Metadata bukti dihapus.');
                      }}
                      className="p-1.5 uk-muted hover:text-[#B9382A] cursor-pointer"
                      aria-label="Hapus arsip bukti"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
