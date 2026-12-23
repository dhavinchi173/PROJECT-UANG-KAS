import type { Transaction } from '../types/finance';

export interface MonthlyNetPoint {
  monthKey: string;
  income: number;
  expense: number;
  net: number;
}

export interface ForecastScenario {
  name: 'Konservatif' | 'Seimbang' | 'Optimistis';
  monthlySavings: number;
  annualSavings: number;
  projected6Months: number;
  note: string;
}

export interface StatisticalForecastResult {
  dataMonths: number;
  hasEnoughHistory: boolean;
  confidence: 'Tinggi' | 'Sedang' | 'Rendah';
  baselineAvgNet: number;
  sma3Net: number | null;
  emaNet: number | null;
  volatilityStdDev: number;
  consistencyPct: number;
  trendPerMonth: number;
  scenarios: ForecastScenario[];
  sensitivity: Array<{ label: string; deltaMonthly: number; annualImpact: number }>;
  assumptions: string[];
  monthlySeries: MonthlyNetPoint[];
}

export function computeMonthlySeries(transactions: Transaction[], monthsBack = 6): MonthlyNetPoint[] {
  const map = new Map<string, { income: number; expense: number }>();
  for (const tx of transactions) {
    if (tx.status !== 'posted') continue;
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    const mk = tx.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(mk)) continue;
    const cur = map.get(mk) ?? { income: 0, expense: 0 };
    if (tx.type === 'income') cur.income += tx.amount;
    else cur.expense += tx.amount;
    map.set(mk, cur);
  }

  const keys = Array.from(map.keys()).sort();
  if (keys.length === 0) return [];
  const sliced = keys.slice(-monthsBack);
  return sliced.map((monthKey) => {
    const row = map.get(monthKey)!;
    return { monthKey, income: row.income, expense: row.expense, net: row.income - row.expense };
  });
}

/** Simple Moving Average over last window points */
export function computeSMA(values: number[], windowSize = 3): number | null {
  if (values.length === 0) return null;
  const slice = values.slice(-Math.min(windowSize, values.length));
  return Math.round(slice.reduce((a, b) => a + b, 0) / slice.length);
}

/** Exponential Moving Average (alpha = 0.5 weights recent months more strongly) */
export function computeEMA(values: number[], alpha = 0.5): number | null {
  if (values.length === 0) return null;
  let ema = values[0];
  for (let i = 1; i < values.length; i += 1) {
    ema = alpha * values[i] + (1 - alpha) * ema;
  }
  return Math.round(ema);
}

/** Ordinary least-squares slope for monthly net trend */
function computeSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const xMean = (n - 1) / 2;
  const yMean = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i += 1) {
    num += (i - xMean) * (values[i] - yMean);
    den += (i - xMean) * (i - xMean);
  }
  return den === 0 ? 0 : Math.round(num / den);
}

/** Deterministic Statistical Savings Prediction Engine (Zero LLM numeric fabrication) */
export function runStatisticalForecast(transactions: Transaction[]): StatisticalForecastResult {
  const monthlySeries = computeMonthlySeries(transactions, 12);
  const nets = monthlySeries.map((m) => m.net);
  const incomes = monthlySeries.map((m) => m.income);
  const expenses = monthlySeries.map((m) => m.expense);
  const n = nets.length;

  if (n === 0) {
    return {
      dataMonths: 0,
      hasEnoughHistory: false,
      confidence: 'Rendah',
      baselineAvgNet: 0,
      sma3Net: null,
      emaNet: null,
      volatilityStdDev: 0,
      consistencyPct: 0,
      trendPerMonth: 0,
      scenarios: [
        { name: 'Konservatif', monthlySavings: 0, annualSavings: 0, projected6Months: 0, note: 'Belum ada transaksi pemasukan/pengeluaran terposting.' },
        { name: 'Seimbang', monthlySavings: 0, annualSavings: 0, projected6Months: 0, note: 'Catat transaksi aktual minimal 1 bulan untuk mengaktifkan proyeksi.' },
        { name: 'Optimistis', monthlySavings: 0, annualSavings: 0, projected6Months: 0, note: 'Tidak ada angka fiktif yang dibuat sebelum data tersedia.' },
      ],
      sensitivity: [],
      assumptions: [
        'Model tidak mengarang pemasukan, pengeluaran, ataupun bunga/imbal hasil investasi.',
        'Semua angka bernilai Rp0 sampai riwayat transaksi aktual tercatat.',
      ],
      monthlySeries: [],
    };
  }

  const avgNet = Math.round(nets.reduce((a, b) => a + b, 0) / n);
  const avgIncome = Math.round(incomes.reduce((a, b) => a + b, 0) / n);
  const avgExpense = Math.round(expenses.reduce((a, b) => a + b, 0) / n);
  const sma3 = computeSMA(nets, 3);
  const ema = computeEMA(nets, 0.5);
  const variance = nets.reduce((s, v) => s + (v - avgNet) ** 2, 0) / n;
  const stdDev = Math.round(Math.sqrt(variance));
  const positiveMonths = nets.filter((v) => v > 0).length;
  const consistencyPct = Math.round((positiveMonths / n) * 100);
  const trendPerMonth = computeSlope(nets);

  const anchor = Math.max(0, ema ?? avgNet);
  const conservativeMonthly = Math.max(0, Math.round(anchor * 0.6));
  const balancedMonthly = Math.max(0, Math.round(anchor * 0.85));
  const optimisticMonthly = Math.max(0, Math.round(anchor * 1.0 + Math.round(avgExpense * 0.08)));

  const confidence: StatisticalForecastResult['confidence'] =
    n >= 6 && consistencyPct >= 66 ? 'Tinggi' : n >= 3 ? 'Sedang' : 'Rendah';

  return {
    dataMonths: n,
    hasEnoughHistory: n >= 2,
    confidence,
    baselineAvgNet: avgNet,
    sma3Net: sma3,
    emaNet: ema,
    volatilityStdDev: stdDev,
    consistencyPct,
    trendPerMonth,
    scenarios: [
      {
        name: 'Konservatif',
        monthlySavings: conservativeMonthly,
        annualSavings: conservativeMonthly * 12,
        projected6Months: conservativeMonthly * 6,
        note: 'Menyisihkan 60% dari estimasi arus kas bersih (EMA) sebagai margin pengaman.',
      },
      {
        name: 'Seimbang',
        monthlySavings: balancedMonthly,
        annualSavings: balancedMonthly * 12,
        projected6Months: balancedMonthly * 6,
        note: 'Menyisihkan 85% dari estimasi arus kas bersih (EMA) dengan ruang fleksibilitas 15%.',
      },
      {
        name: 'Optimistis',
        monthlySavings: optimisticMonthly,
        annualSavings: optimisticMonthly * 12,
        projected6Months: optimisticMonthly * 6,
        note: '100% arus kas bersih + potensi efisiensi 8% dari rata-rata pengeluaran bulanan.',
      },
    ],
    sensitivity: [
      { label: 'Pangkas pengeluaran 10%', deltaMonthly: Math.round(avgExpense * 0.1), annualImpact: Math.round(avgExpense * 0.1) * 12 },
      { label: 'Kenaikan pengeluaran 10%', deltaMonthly: -Math.round(avgExpense * 0.1), annualImpact: -Math.round(avgExpense * 0.1) * 12 },
      { label: 'Tambahan pemasukan 10%', deltaMonthly: Math.round(avgIncome * 0.1), annualImpact: Math.round(avgIncome * 0.1) * 12 },
    ],
    assumptions: [
      `Perhitungan deterministik murni dari ${n} bulan transaksi berstatus posted (tanpa asumsi bunga/imbal hasil).`,
      'EMA menggunakan bobot α = 0,5 agar bulan terbaru lebih memengaruhi estimasi.',
      'Proyeksi tidak menjamin arus kas masa depan; perubahan pendapatan atau biaya mendadak dapat mengubah hasil.',
    ],
    monthlySeries,
  };
}

export function simulateGoalCompletion(
  targetAmount: number,
  currentAmount: number,
  monthlyContribution: number,
): { remaining: number; monthsNeeded: number | null; estimatedDateLabel: string } {
  const remaining = Math.max(0, Math.round(targetAmount - currentAmount));
  if (remaining === 0) {
    return { remaining: 0, monthsNeeded: 0, estimatedDateLabel: 'Sudah tercapai' };
  }
  if (!Number.isFinite(monthlyContribution) || monthlyContribution <= 0) {
    return { remaining, monthsNeeded: null, estimatedDateLabel: 'Belum dapat dihitung (setoran ≤ Rp0)' };
  }
  const monthsNeeded = Math.ceil(remaining / Math.round(monthlyContribution));
  const target = new Date();
  target.setMonth(target.getMonth() + monthsNeeded);
  const estimatedDateLabel = target.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  return { remaining, monthsNeeded, estimatedDateLabel };
}
