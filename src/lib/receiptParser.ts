import type { ReceiptEvidenceRecord, Transaction } from '../types/finance';

export interface ParsedReceiptFields {
  merchant: string | null;
  date: string | null;
  time: string | null;
  referenceNumber: string | null;
  currency: 'IDR' | 'JPY' | 'USD' | null;
  items: Array<{ name: string; qty: number; price: number }>;
  subtotal: number | null;
  tax: number | null;
  discount: number | null;
  serviceFee: number | null;
  grandTotal: number | null;
  paymentMethod: string | null;
  suggestedType: 'income' | 'expense' | 'transfer';
  suggestedCategory: string;
  uncertainFields: string[];
  rawText: string;
}

export interface DuplicateMatchResult {
  isDuplicate: boolean;
  reasons: string[];
  matchedTxId?: string;
}

/** Rotate, optionally grayscale, and boost contrast on an image before OCR */
export async function preprocessImageCanvas(
  sourceDataUrl: string,
  options: { rotationDeg?: number; grayscale?: boolean; contrast?: number } = {},
): Promise<{ dataUrl: string; width: number; height: number }> {
  const { rotationDeg = 0, grayscale = false, contrast = 1.15 } = options;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gambar tidak dapat diproses.'));
    el.src = sourceDataUrl;
  });

  const rad = ((rotationDeg % 360) * Math.PI) / 180;
  const swap = Math.abs(rotationDeg % 180) === 90;
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: sourceDataUrl, width: w, height: h };

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.filter = `${grayscale ? 'grayscale(1) ' : ''}contrast(${Math.max(0.8, Math.min(2, contrast))})`;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.9),
    width: canvas.width,
    height: canvas.height,
  };
}

/** Deterministic SHA-256 fingerprint for duplicate receipt detection */
export async function computeImageFingerprint(dataUrl: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(dataUrl.slice(0, 64000));
      const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(hashBuffer))
        .slice(0, 16)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback lightweight hash if subtle crypto unavailable
  }
  let hash = 2166136261;
  const sample = dataUrl.slice(0, 8000);
  for (let i = 0; i < sample.length; i += 1) {
    hash ^= sample.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function parseAmountToken(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.,]/g, '');
  if (!cleaned) return null;
  // Handle Indonesian formatting like 125.000 or 125.000,00
  const noTrailingDec = cleaned.replace(/,\d{2}$/, '').replace(/\.\d{2}$/, (m) => {
    const digitsBefore = cleaned.length - m.length;
    return digitsBefore > 3 ? '' : m;
  });
  const digits = noTrailingDec.replace(/[.,]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const num = Number(digits);
  if (!Number.isSafeInteger(num) || num <= 0 || num > 500_000_000) return null;
  return num;
}

function normalizeDate(raw: string): string | null {
  // Match YYYY-MM-DD
  let m = raw.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    const [, y, mo, d] = m;
    const yy = Number(y);
    const mm = Number(mo);
    const dd = Number(d);
    if (yy >= 2000 && yy <= 2035 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }
  // Match DD/MM/YYYY or DD-MM-YY
  m = raw.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    let [, d, mo, y] = m;
    let yy = Number(y);
    if (yy < 100) yy += 2000;
    const mm = Number(mo);
    const dd = Number(d);
    if (yy >= 2000 && yy <= 2035 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }
  return null;
}

/** Pure deterministic receipt text parser (never fabricates missing fields) */
export function parseIndonesianReceiptText(rawText: string): ParsedReceiptFields {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const fullLower = rawText.toLowerCase();

  // Currency detection
  let currency: 'IDR' | 'JPY' | 'USD' | null = null;
  if (/\b(rp|idr|rupiah)\b/i.test(rawText)) currency = 'IDR';
  else if (/[¥￥]|\bjpy\b/i.test(rawText)) currency = 'JPY';
  else if (/\$\s?\d|\busd\b/i.test(rawText)) currency = 'USD';

  // Merchant candidate: first meaningful non-numeric header line
  const merchant =
    lines.find((l) => l.length >= 3 && !/^\d[\d\s\-/:.]+$/.test(l) && !/^(struk|receipt|nota|invoice|tanggal|date)/i.test(l)) ||
    null;

  // Date & Time
  let date: string | null = null;
  let time: string | null = null;
  for (const line of lines) {
    if (!date) date = normalizeDate(line);
    if (!time) {
      const tm = line.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/);
      if (tm) time = `${tm[1].padStart(2, '0')}:${tm[2]}`;
    }
  }

  // Reference / Receipt ID
  let referenceNumber: string | null = null;
  for (const line of lines) {
    const rm = line.match(/(?:no\.?\s*(?:ref|transaksi|struk|inv|invoice|order)|ref(?:\s*id)?|kode\s*bayar)[:\s#]*([A-Z0-9\-/]{4,32})/i);
    if (rm) {
      referenceNumber = rm[1].toUpperCase();
      break;
    }
  }

  // Monetary totals
  const findAmount = (patterns: RegExp[]): number | null => {
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i];
      if (patterns.some((p) => p.test(line))) {
        const nums = line.match(/(?:rp\.?\s*)?[\d.,]{3,}/gi);
        if (nums && nums.length > 0) {
          const val = parseAmountToken(nums[nums.length - 1]);
          if (val !== null) return val;
        }
      }
    }
    return null;
  };

  const grandTotal =
    findAmount([/grand\s*total/i, /total\s*bayar/i, /total\s*belanja/i, /jumlah\s*bayar/i, /^total\b/i, /\btotal\s*[:=]/i, /\bnominal\b/i, /nilai\s*transfer/i]) ??
    findAmount([/^jumlah\s*(?:[:=]|rp\.?|idr|\d)/i]);
  const subtotal = findAmount([/sub\s*-?\s*total/i]);
  const tax = findAmount([/\bppn\b/i, /\btax\b/i, /\bpajak\b/i]);
  const discount = findAmount([/\bdiskon\b/i, /\bdiscount\b/i, /\bhemat\b/i, /\bpotongan\b/i]);
  const serviceFee = findAmount([/service/i, /biaya\s*admin/i, /biaya\s*layanan/i, /\badmin\b/i]);

  // Payment method detection
  let paymentMethod: string | null = null;
  if (/qris/i.test(rawText)) paymentMethod = 'QRIS';
  else if (/gopay/i.test(rawText)) paymentMethod = 'GoPay';
  else if (/\bovo\b/i.test(rawText)) paymentMethod = 'OVO';
  else if (/\bdana\b/i.test(rawText)) paymentMethod = 'DANA';
  else if (/shopeepay/i.test(rawText)) paymentMethod = 'ShopeePay';
  else if (/\bbca\b/i.test(rawText)) paymentMethod = 'BCA';
  else if (/\bmandiri\b/i.test(rawText)) paymentMethod = 'Mandiri';
  else if (/\bbri\b/i.test(rawText)) paymentMethod = 'BRI';
  else if (/\bbni\b/i.test(rawText)) paymentMethod = 'BNI';
  else if (/debit|kartu|visa|mastercard/i.test(rawText)) paymentMethod = 'Kartu Debit/Kredit';
  else if (/tunai|cash/i.test(rawText)) paymentMethod = 'Tunai';

  // Type classification (deterministic baseline; can be refined by /api/ai/classify-receipt)
  let suggestedType: 'income' | 'expense' | 'transfer' = 'expense';
  if (/transfer\s*berhasil|kirim\s*uang|sesama\s*bank|antar\s*bank|top\s*up/i.test(fullLower)) {
    suggestedType = 'transfer';
  } else if (/gaji|salary|honorarium|refund|pengembalian\s*dana|dana\s*masuk/i.test(fullLower)) {
    suggestedType = 'income';
  }

  let suggestedCategory = suggestedType === 'transfer' ? 'Transfer Internal' : suggestedType === 'income' ? 'Pemasukan Lainnya' : 'Belanja Kebutuhan';
  if (suggestedType === 'expense') {
    if (/restoran|resto|cafe|kopi|coffee|bakmi|warung|makan|bread|bakery|mcd|kfc|starbucks|indomaret|alfamart|superindo/i.test(fullLower)) {
      suggestedCategory = /indomaret|alfamart|superindo|mart|pasar|grocery/i.test(fullLower) ? 'Belanja Kebutuhan' : 'Makanan & Minuman';
    } else if (/grab|gojek|taxi|mrt|krl|transjakarta|bensin|pertamina|shell|parkir|tol/i.test(fullLower)) {
      suggestedCategory = 'Transportasi';
    } else if (/pln|listrik|pdam|telkom|indihome|internet|bpjs|pulsa|paket\s*data/i.test(fullLower)) {
      suggestedCategory = 'Utilitas & Listrik';
    } else if (/apotek|kimia\s*farma|rumah\s*sakit|klinik|dokter|obat/i.test(fullLower)) {
      suggestedCategory = 'Kesehatan';
    }
  }

  // Extract simple line items matching "Name ... 25.000"
  const items: Array<{ name: string; qty: number; price: number }> = [];
  for (const line of lines) {
    if (/(total|subtotal|ppn|tax|diskon|tunai|kembali|change|bayar|admin|kembalian)/i.test(line)) continue;
    const im = line.match(/^([A-Za-z][A-Za-z0-9\s\-./]{2,36}?)\s+(\d{1,2})\s*[xX*]?\s+([\d.,]{3,12})$/);
    if (im) {
      const price = parseAmountToken(im[3]);
      const qty = Number(im[2]);
      if (price && qty > 0 && qty < 100) {
        items.push({ name: im[1].trim(), qty, price });
      }
    }
    if (items.length >= 12) break;
  }

  const uncertainFields: string[] = [];
  if (!merchant) uncertainFields.push('merchant');
  if (!date) uncertainFields.push('date');
  if (!grandTotal) uncertainFields.push('grandTotal');
  if (!paymentMethod) uncertainFields.push('paymentMethod');

  return {
    merchant,
    date,
    time,
    referenceNumber,
    currency,
    items,
    subtotal,
    tax,
    discount,
    serviceFee,
    grandTotal,
    paymentMethod,
    suggestedType,
    suggestedCategory,
    uncertainFields,
    rawText: rawText.slice(0, 4000),
  };
}

/** Detect potential duplicate receipts before posting */
export function detectDuplicateReceipt(
  candidate: {
    merchant?: string | null;
    amount?: number | null;
    date?: string | null;
    referenceNumber?: string | null;
    imageFingerprint?: string;
  },
  existingTransactions: Transaction[],
  existingEvidence: ReceiptEvidenceRecord[] = [],
): DuplicateMatchResult {
  const reasons: string[] = [];
  let matchedTxId: string | undefined;

  if (candidate.imageFingerprint) {
    const fpMatch = existingEvidence.find((e) => e.imageFingerprint === candidate.imageFingerprint);
    if (fpMatch) {
      reasons.push('Sidik jari gambar struk identik dengan dokumen yang pernah diarsipkan.');
      matchedTxId = fpMatch.linkedTxId;
    }
  }

  if (candidate.referenceNumber) {
    const normRef = candidate.referenceNumber.trim().toUpperCase();
    const refMatch = existingEvidence.find((e) => e.referenceNumber?.toUpperCase() === normRef);
    if (refMatch) {
      reasons.push(`Nomor referensi ${normRef} sudah pernah tercatat.`);
      matchedTxId = matchedTxId || refMatch.linkedTxId;
    }
  }

  if (candidate.amount && candidate.amount > 0 && candidate.date) {
    const normMerchant = (candidate.merchant || '').trim().toLowerCase();
    const txMatch = existingTransactions.find((tx) => {
      if (tx.status !== 'posted') return false;
      if (tx.amount !== Math.round(candidate.amount!)) return false;
      if (tx.date !== candidate.date) return false;
      if (!normMerchant) return true;
      return (tx.merchant || tx.description).toLowerCase().includes(normMerchant.slice(0, 6));
    });
    if (txMatch) {
      reasons.push(`Nominal & tanggal identik dengan transaksi "${txMatch.description}" (${txMatch.date}).`);
      matchedTxId = matchedTxId || txMatch.id;
    }
  }

  return {
    isDuplicate: reasons.length > 0,
    reasons,
    matchedTxId,
  };
}
