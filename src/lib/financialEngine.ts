import type {
  Budget,
  Category,
  RecurringRule,
  SavingsGoal,
  SavingsStrategy,
  Transaction,
  Wallet,
} from '../types/finance';

export const MAX_SAFE_IDR = 10_000_000_000_000;

/** Assert integer IDR arithmetic */
export function toSafeIntegerIDR(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.trunc(Math.round(value));
}

/** Format integer Rupiah cleanly with tabular compatibility */
export function formatIDR(amount: number, compact = false): string {
  const safe = toSafeIntegerIDR(amount);
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';

  if (compact) {
    if (abs >= 1_000_000_000) {
      const val = (abs / 1_000_000_000).toFixed(abs % 1_000_000_000 === 0 ? 0 : 1).replace('.', ',');
      return `${sign}Rp${val}M`;
    }
    if (abs >= 1_000_000) {
      const val = (abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1).replace('.', ',');
      return `${sign}Rp${val}jt`;
    }
    if (abs >= 1_000) {
      const val = (abs / 1_000).toFixed(0);
      return `${sign}Rp${val}rb`;
    }
  }

  return `${sign}Rp${abs.toLocaleString('id-ID')}`;
}

/** Parse Indonesian natural currency expressions into exact integer Rupiah */
export function parseIndonesianAmount(input: string): number | null {
  if (!input || typeof input !== 'string') return null;
  let clean = input.trim().toLowerCase();
  if (!clean) return null;

  clean = clean.replace(/rp\.?/gi, '').replace(/\s+/g, ' ').trim();

  // Handle "1,5jt", "1.5 juta", "2 jt", "500rb", "500 ribu", "500 rebu", "500k", "2m"
  const suffixMatch = clean.match(/^(\d+(?:[.,]\d+)?)\s*(juta|jt|miliar|milyar|ribu|rebu|rb|k|m)?$/i);
  if (suffixMatch) {
    const numRaw = suffixMatch[1];
    const unit = (suffixMatch[2] || '').toLowerCase();
    if (unit) {
      const normalized = numRaw.replace(',', '.');
      const parsed = Number(normalized);
      if (!Number.isFinite(parsed) || parsed <= 0) return null;
      let multiplier = 1;
      if (unit === 'juta' || unit === 'jt' || unit === 'm') multiplier = 1_000_000;
      else if (unit === 'miliar' || unit === 'milyar') multiplier = 1_000_000_000;
      else if (unit === 'ribu' || unit === 'rebu' || unit === 'rb' || unit === 'k') multiplier = 1_000;
      const result = Math.round(parsed * multiplier);
      return result > 0 && result <= MAX_SAFE_IDR ? result : null;
    }
  }

  // Handle formatted integer string like "1.250.000" or "1,250,000"
  const digitsOnly = clean.replace(/[.,\s]/g, '');
  if (/^\d+$/.test(digitsOnly)) {
    const result = Number(digitsOnly);
    if (Number.isSafeInteger(result) && result > 0 && result <= MAX_SAFE_IDR) {
      return result;
    }
  }

  return null;
}

/** Current date in Asia/Jakarta (YYYY-MM-DD) */
export function getTodayJakarta(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

/** Current time in Asia/Jakarta (HH:mm) */
export function getTimeJakarta(): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(new Date());
}

/** Current month key (YYYY-MM) in Asia/Jakarta */
export function getCurrentMonthKey(): string {
  return getTodayJakarta().slice(0, 7);
}

export function getMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function getDaysRemainingInMonth(monthKey: string): number {
  const today = getTodayJakarta();
  const currentMonth = today.slice(0, 7);
  if (monthKey < currentMonth) return 0;
  if (monthKey > currentMonth) return getDaysInMonth(monthKey);
  const total = getDaysInMonth(monthKey);
  const day = Number(today.slice(8, 10));
  return Math.max(1, total - day + 1);
}

export function addFrequencyToDate(dateStr: string, freq: RecurringRule['frequency']): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (freq === 'daily') date.setUTCDate(date.getUTCDate() + 1);
  else if (freq === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
  else if (freq === 'monthly') date.setUTCMonth(date.getUTCMonth() + 1);
  else if (freq === 'yearly') date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const e = new Date(`${endDate}T00:00:00Z`).getTime();
  return Math.ceil((e - s) / 86_400_000);
}

export interface FinancialSummary {
  monthKey: string;
  totalBalance: number;
  liquidBalance: number;
  savingsWalletBalance: number;
  totalGoalSaved: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlyEssentialExpense: number;
  monthlyVariableExpense: number;
  monthlyNetCashFlow: number;
  monthlySavingsContribution: number;
  monthlyTransfers: number;
  monthlyOpeningBalance: number;
  savingsRate: number | null; // %
  essentialRatio: number | null; // %
  postedTxCount: number;
  monthTxCount: number;
  categoryBreakdown: Array<{ name: string; amount: number; isEssential: boolean; share: number }>;
  dailySeries: Array<{ date: string; day: string; income: number; expense: number }>;
  monthlySeries: Array<{ monthKey: string; label: string; income: number; expense: number; net: number }>;
}

/** Deterministic core financial summary excluding internal transfers & opening balances from income/expense */
export function computeFinancialSummary(
  wallets: Wallet[],
  transactions: Transaction[],
  goals: SavingsGoal[],
  categories: Category[],
  monthKey: string,
): FinancialSummary {
  const activeWallets = wallets.filter((w) => !w.isArchived);
  const totalBalance = activeWallets.reduce((sum, w) => sum + toSafeIntegerIDR(w.balance), 0);
  const savingsWalletBalance = activeWallets
    .filter((w) => w.type === 'savings')
    .reduce((sum, w) => sum + toSafeIntegerIDR(w.balance), 0);
  const liquidBalance = totalBalance - savingsWalletBalance;
  const totalGoalSaved = goals.reduce((sum, g) => sum + toSafeIntegerIDR(g.currentAmount), 0);

  const essentialCatSet = new Set(
    categories.filter((c) => c.type === 'expense' && c.isEssential).map((c) => c.name.toLowerCase()),
  );

  const postedTx = transactions.filter((t) => t.status === 'posted');
  const monthTx = postedTx.filter((t) => t.date.startsWith(monthKey));

  let monthlyIncome = 0;
  let monthlyExpense = 0;
  let monthlyEssentialExpense = 0;
  let monthlySavingsContribution = 0;
  let monthlyTransfers = 0;
  let monthlyOpeningBalance = 0;

  const catTotals = new Map<string, { amount: number; isEssential: boolean }>();
  const dailyMap = new Map<string, { income: number; expense: number }>();

  for (const tx of monthTx) {
    const amt = toSafeIntegerIDR(tx.amount);
    if (tx.type === 'income') {
      monthlyIncome += amt;
      const cur = dailyMap.get(tx.date) || { income: 0, expense: 0 };
      cur.income += amt;
      dailyMap.set(tx.date, cur);
    } else if (tx.type === 'expense') {
      monthlyExpense += amt;
      const catName = tx.categoryName?.trim() || 'Lainnya';
      const isEss = essentialCatSet.has(catName.toLowerCase());
      if (isEss) monthlyEssentialExpense += amt;
      const prev = catTotals.get(catName) || { amount: 0, isEssential: isEss };
      prev.amount += amt;
      catTotals.set(catName, prev);
      const cur = dailyMap.get(tx.date) || { income: 0, expense: 0 };
      cur.expense += amt;
      dailyMap.set(tx.date, cur);
    } else if (tx.type === 'savings_contribution') {
      monthlySavingsContribution += amt;
    } else if (tx.type === 'transfer') {
      monthlyTransfers += amt;
    } else if (tx.type === 'opening_balance') {
      monthlyOpeningBalance += amt;
    }
  }

  const monthlyVariableExpense = Math.max(0, monthlyExpense - monthlyEssentialExpense);
  const monthlyNetCashFlow = monthlyIncome - monthlyExpense;
  const savingsRate = monthlyIncome > 0 ? Number(((monthlyNetCashFlow / monthlyIncome) * 100).toFixed(1)) : null;
  const essentialRatio = monthlyIncome > 0 ? Number(((monthlyEssentialExpense / monthlyIncome) * 100).toFixed(1)) : null;

  const categoryBreakdown = Array.from(catTotals.entries())
    .map(([name, info]) => ({
      name,
      amount: info.amount,
      isEssential: info.isEssential,
      share: monthlyExpense > 0 ? Number(((info.amount / monthlyExpense) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const daysInMonth = getDaysInMonth(monthKey);
  const dailySeries: FinancialSummary['dailySeries'] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dayStr = String(d).padStart(2, '0');
    const dateKey = `${monthKey}-${dayStr}`;
    const entry = dailyMap.get(dateKey) || { income: 0, expense: 0 };
    dailySeries.push({
      date: dateKey,
      day: String(d),
      income: entry.income,
      expense: entry.expense,
    });
  }

  // Last 6 months ending at monthKey
  const [y, m] = monthKey.split('-').map(Number);
  const monthlySeries: FinancialSummary['monthlySeries'] = [];
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1 - i, 1));
    const mk = dt.toISOString().slice(0, 7);
    const shortLabel = new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(dt);
    let inc = 0;
    let exp = 0;
    for (const tx of postedTx) {
      if (!tx.date.startsWith(mk)) continue;
      if (tx.type === 'income') inc += toSafeIntegerIDR(tx.amount);
      else if (tx.type === 'expense') exp += toSafeIntegerIDR(tx.amount);
    }
    monthlySeries.push({ monthKey: mk, label: shortLabel, income: inc, expense: exp, net: inc - exp });
  }

  return {
    monthKey,
    totalBalance,
    liquidBalance,
    savingsWalletBalance,
    totalGoalSaved,
    monthlyIncome,
    monthlyExpense,
    monthlyEssentialExpense,
    monthlyVariableExpense,
    monthlyNetCashFlow,
    monthlySavingsContribution,
    monthlyTransfers,
    monthlyOpeningBalance,
    savingsRate,
    essentialRatio,
    postedTxCount: postedTx.length,
    monthTxCount: monthTx.length,
    categoryBreakdown,
    dailySeries,
    monthlySeries,
  };
}

export interface DailyLimitResult {
  recommendedDailyLimit: number;
  availableDiscretionary: number;
  liquidBalance: number;
  upcomingRecurringCommitments: number;
  plannedSavingsAllocation: number;
  reserveBuffer: number;
  remainingDays: number;
  spentToday: number;
  remainingToday: number;
  hasEnoughData: boolean;
}

/** Smart daily spending limit — never derived from raw balance alone */
export function computeSmartDailyLimit(
  summary: FinancialSummary,
  recurringRules: RecurringRule[],
  transactions: Transaction[],
  monthlyReserveTarget: number,
  goals: SavingsGoal[],
): DailyLimitResult {
  const remainingDays = getDaysRemainingInMonth(summary.monthKey);
  const today = getTodayJakarta();
  const spentToday = transactions
    .filter((t) => t.status === 'posted' && t.type === 'expense' && t.date === today)
    .reduce((sum, t) => sum + toSafeIntegerIDR(t.amount), 0);

  const upcomingRecurringCommitments = recurringRules
    .filter((r) => r.status === 'active' && r.type === 'expense' && r.nextDueDate.startsWith(summary.monthKey) && r.nextDueDate >= today)
    .reduce((sum, r) => sum + toSafeIntegerIDR(r.amount), 0);

  const activeGoalsMonthlyNeed = goals
    .filter((g) => g.status === 'active')
    .reduce((sum, g) => {
      const rem = Math.max(0, g.targetAmount - g.currentAmount);
      const daysLeft = Math.max(1, daysBetween(today, g.targetDate));
      return sum + Math.ceil((rem / daysLeft) * 30);
    }, 0);

  const plannedSavingsAllocation = Math.max(
    0,
    Math.min(activeGoalsMonthlyNeed, Math.max(0, summary.monthlyNetCashFlow)),
  );

  const reserveBuffer = Math.max(0, toSafeIntegerIDR(monthlyReserveTarget));
  const rawDiscretionary = summary.liquidBalance - upcomingRecurringCommitments - plannedSavingsAllocation - reserveBuffer;
  const availableDiscretionary = Math.max(0, rawDiscretionary);
  const recommendedDailyLimit = remainingDays > 0 ? Math.floor(availableDiscretionary / remainingDays) : 0;

  return {
    recommendedDailyLimit,
    availableDiscretionary,
    liquidBalance: summary.liquidBalance,
    upcomingRecurringCommitments,
    plannedSavingsAllocation,
    reserveBuffer,
    remainingDays,
    spentToday,
    remainingToday: recommendedDailyLimit - spentToday,
    hasEnoughData: summary.liquidBalance > 0 || summary.monthlyIncome > 0,
  };
}

export interface StrategyRecommendation {
  key: SavingsStrategy;
  label: string;
  tagline: string;
  monthlyRecommendedSaving: number;
  liquidityBuffer: number;
  savingsSharePercent: number;
  consequence: string;
}

export function computeSavingsStrategies(summary: FinancialSummary): StrategyRecommendation[] {
  const surplus = Math.max(0, summary.monthlyNetCashFlow);
  const strategies: Array<{ key: SavingsStrategy; label: string; tagline: string; ratio: number; consequence: string }> = [
    {
      key: 'conservative',
      label: 'Konservatif',
      tagline: 'Utamakan likuiditas dan cadangan darurat.',
      ratio: 0.4,
      consequence: 'Target tercapai lebih bertahap, namun ruang gerak kas harian tetap lega dan aman.',
    },
    {
      key: 'balanced',
      label: 'Seimbang',
      tagline: 'Bagi rata antara dana darurat dan target aktif.',
      ratio: 0.6,
      consequence: 'Keseimbangan realistis antara pertumbuhan tabungan dan fleksibilitas kebutuhan bulanan.',
    },
    {
      key: 'goal_oriented',
      label: 'Berorientasi Target',
      tagline: 'Fokus percepatan menuju satu target utama.',
      ratio: 0.75,
      consequence: 'Progres target lebih cepat, namun memerlukan disiplin ketat atas pengeluaran variabel.',
    },
    {
      key: 'flexible',
      label: 'Fleksibel',
      tagline: 'Menyesuaikan arus kas yang tidak tetap.',
      ratio: 0.5,
      consequence: 'Ideal untuk freelancer atau pendapatan berfluktuasi tanpa menekan biaya kebutuhan pokok.',
    },
  ];

  return strategies.map((s) => {
    const monthlyRecommendedSaving = Math.floor(surplus * s.ratio);
    return {
      key: s.key,
      label: s.label,
      tagline: s.tagline,
      monthlyRecommendedSaving,
      liquidityBuffer: surplus - monthlyRecommendedSaving,
      savingsSharePercent: surplus > 0 ? Math.round(s.ratio * 100) : 0,
      consequence: s.consequence,
    };
  });
}

export interface EmergencyFundResult {
  monthlyEssential: number;
  monthsCoverage: number;
  targetAmount: number;
  currentEmergency: number;
  shortfall: number;
  progressPercent: number;
  monthsToTargetAtSurplus: number | null;
}

export function computeEmergencyFund(
  monthlyEssential: number,
  monthsCoverage: number,
  dependents: number,
  currentEmergency: number,
  monthlySurplus: number,
): EmergencyFundResult {
  const safeEssential = Math.max(0, toSafeIntegerIDR(monthlyEssential));
  const adjustedMonths = monthsCoverage + (dependents > 0 ? Math.min(3, dependents) : 0);
  const targetAmount = safeEssential * adjustedMonths;
  const safeCurrent = Math.max(0, toSafeIntegerIDR(currentEmergency));
  const shortfall = Math.max(0, targetAmount - safeCurrent);
  const progressPercent = targetAmount > 0 ? Math.min(100, Number(((safeCurrent / targetAmount) * 100).toFixed(1))) : 0;
  const monthsToTargetAtSurplus =
    shortfall === 0 ? 0 : monthlySurplus > 0 ? Math.ceil(shortfall / monthlySurplus) : null;

  return {
    monthlyEssential: safeEssential,
    monthsCoverage: adjustedMonths,
    targetAmount,
    currentEmergency: safeCurrent,
    shortfall,
    progressPercent,
    monthsToTargetAtSurplus,
  };
}

export interface HealthDimension {
  key: string;
  label: string;
  status: 'Sangat Baik' | 'Baik' | 'Perlu Perhatian' | 'Perlu Perbaikan' | 'Data Belum Cukup';
  score: number | null; // 0-100
  weight: number;
  explanation: string;
  formula: string;
}

export interface HealthAssessment {
  overallLabel: HealthDimension['status'];
  overallScore: number | null;
  methodologyNote: string;
  dimensions: HealthDimension[];
}

export function computeHealthAssessment(
  summary: FinancialSummary,
  budgets: Budget[],
  goals: SavingsGoal[],
): HealthAssessment {
  if (summary.postedTxCount === 0) {
    return {
      overallLabel: 'Data Belum Cukup',
      overallScore: null,
      methodologyNote:
        'Penilaian kesehatan keuangan dihitung secara deterministik dari arus kas, rasio kebutuhan pokok, tingkat tabungan, disiplin anggaran, dan progres target. Ini bukan skor kredit resmi.',
      dimensions: [
        { key: 'cashflow', label: 'Stabilitas Arus Kas', status: 'Data Belum Cukup', score: null, weight: 25, explanation: 'Catat pemasukan dan pengeluaran bulan ini terlebih dahulu.', formula: '(Pemasukan - Pengeluaran) / Pemasukan' },
        { key: 'expense', label: 'Kontrol Pengeluaran Pokok', status: 'Data Belum Cukup', score: null, weight: 20, explanation: 'Belum ada data transaksi untuk mengukur beban kebutuhan pokok.', formula: 'Pengeluaran Pokok / Pemasukan' },
        { key: 'savings', label: 'Konsistensi Tabungan', status: 'Data Belum Cukup', score: null, weight: 20, explanation: 'Catat pemasukan agar tingkat tabungan dapat dihitung.', formula: 'Arus Kas Bersih / Pemasukan' },
        { key: 'budget', label: 'Disiplin Anggaran', status: 'Data Belum Cukup', score: null, weight: 15, explanation: 'Buat minimal satu anggaran bulanan untuk pemantauan.', formula: 'Rata-rata kepatuhan anggaran terhadap batas' },
        { key: 'goals', label: 'Progres Target Keuangan', status: 'Data Belum Cukup', score: null, weight: 20, explanation: 'Tambahkan target tabungan untuk mengevaluasi pencapaian.', formula: 'Total Tabungan Target / Total Target Aktif' },
      ],
    };
  }

  const labelFromScore = (s: number | null): HealthDimension['status'] => {
    if (s === null) return 'Data Belum Cukup';
    if (s >= 80) return 'Sangat Baik';
    if (s >= 65) return 'Baik';
    if (s >= 45) return 'Perlu Perhatian';
    return 'Perlu Perbaikan';
  };

  // 1. Cash flow
  let cfScore: number | null = null;
  let cfExp = 'Belum ada pemasukan tercatat bulan ini.';
  if (summary.monthlyIncome > 0) {
    const ratio = summary.monthlyNetCashFlow / summary.monthlyIncome;
    cfScore = Math.max(0, Math.min(100, Math.round(50 + ratio * 150)));
    cfExp = summary.monthlyNetCashFlow >= 0
      ? `Arus kas bersih positif sebesar ${formatIDR(summary.monthlyNetCashFlow)} bulan ini.`
      : `Pengeluaran melebihi pemasukan sebesar ${formatIDR(Math.abs(summary.monthlyNetCashFlow))}.`;
  }

  // 2. Essential expense ratio
  let essScore: number | null = null;
  let essExp = 'Belum ada pemasukan tercatat untuk perbandingan rasio.';
  if (summary.monthlyIncome > 0) {
    const essPct = (summary.monthlyEssentialExpense / summary.monthlyIncome) * 100;
    essScore = essPct <= 50 ? 90 : essPct <= 65 ? 72 : essPct <= 80 ? 50 : 30;
    essExp = `Kebutuhan pokok menyerap ${essPct.toFixed(1)}% dari total pemasukan bulan ini.`;
  }

  // 3. Savings rate
  let savScore: number | null = null;
  let savExp = 'Belum ada pemasukan tercatat untuk mengukur tingkat tabungan.';
  if (summary.savingsRate !== null) {
    savScore = summary.savingsRate >= 25 ? 92 : summary.savingsRate >= 15 ? 76 : summary.savingsRate >= 5 ? 55 : 28;
    savExp = `Tingkat tabungan estimasi saat ini ${summary.savingsRate}% dari pemasukan.`;
  }

  // 4. Budget adherence
  let budScore: number | null = null;
  let budExp = 'Belum ada anggaran bulanan yang ditetapkan.';
  const monthBudgets = budgets.filter((b) => b.monthKey === summary.monthKey);
  if (monthBudgets.length > 0) {
    let within = 0;
    for (const b of monthBudgets) {
      const spent = b.categoryName
        ? summary.categoryBreakdown.find((c) => c.name === b.categoryName)?.amount || 0
        : summary.monthlyExpense;
      if (spent <= b.limitAmount) within++;
    }
    budScore = Math.round((within / monthBudgets.length) * 100);
    budExp = `${within} dari ${monthBudgets.length} anggaran bulan ini masih berada di bawah batas.`;
  }

  // 5. Goals progress
  let goalScore: number | null = null;
  let goalExp = 'Belum ada target tabungan aktif.';
  const activeGoals = goals.filter((g) => g.status === 'active');
  if (activeGoals.length > 0) {
    const totalTarget = activeGoals.reduce((s, g) => s + g.targetAmount, 0);
    const totalSaved = activeGoals.reduce((s, g) => s + Math.min(g.targetAmount, g.currentAmount), 0);
    const pct = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0;
    goalScore = Math.max(20, Math.min(100, pct));
    goalExp = `Progres gabungan target tabungan aktif telah mencapai ${pct}%.`;
  }

  const dimensions: HealthDimension[] = [
    { key: 'cashflow', label: 'Stabilitas Arus Kas', status: labelFromScore(cfScore), score: cfScore, weight: 25, explanation: cfExp, formula: '(Pemasukan - Pengeluaran) / Pemasukan' },
    { key: 'expense', label: 'Kontrol Pengeluaran Pokok', status: labelFromScore(essScore), score: essScore, weight: 20, explanation: essExp, formula: 'Pengeluaran Pokok / Pemasukan' },
    { key: 'savings', label: 'Konsistensi Tabungan', status: labelFromScore(savScore), score: savScore, weight: 20, explanation: savExp, formula: 'Arus Kas Bersih / Pemasukan' },
    { key: 'budget', label: 'Disiplin Anggaran', status: labelFromScore(budScore), score: budScore, weight: 15, explanation: budExp, formula: 'Anggaran patuh / Total anggaran periode' },
    { key: 'goals', label: 'Progres Target Keuangan', status: labelFromScore(goalScore), score: goalScore, weight: 20, explanation: goalExp, formula: 'Total Tabungan Target / Total Target Aktif' },
  ];

  const available = dimensions.filter((d) => d.score !== null);
  const totalWeight = available.reduce((s, d) => s + d.weight, 0);
  const overallScore = totalWeight > 0
    ? Math.round(available.reduce((s, d) => s + (d.score ?? 0) * d.weight, 0) / totalWeight)
    : null;

  return {
    overallLabel: labelFromScore(overallScore),
    overallScore,
    methodologyNote:
      'Metodologi transparan: skor berbobot hanya dihitung dari dimensi yang datanya tersedia (Arus Kas 25%, Pengeluaran Pokok 20%, Tabungan 20%, Anggaran 15%, Target 20%). Ini merupakan alat evaluasi pribadi, bukan peringkat kredit.',
    dimensions,
  };
}

export interface ForecastResult {
  hasEnoughData: boolean;
  avgMonthlyIncome: number;
  avgMonthlyExpense: number;
  projectedNetCashFlow: number;
  recurringMonthlyExpense: number;
  monthsSampled: number;
  projectionSeries: Array<{ label: string; projectedBalance: number; isActual: boolean }>;
  assumptions: string[];
}

export function computeForecast(summary: FinancialSummary, recurringRules: RecurringRule[]): ForecastResult {
  const activeMonths = summary.monthlySeries.filter((m) => m.income > 0 || m.expense > 0);
  const recurringMonthlyExpense = recurringRules
    .filter((r) => r.status === 'active' && r.type === 'expense')
    .reduce((sum, r) => {
      if (r.frequency === 'monthly') return sum + r.amount;
      if (r.frequency === 'weekly') return sum + r.amount * 4;
      if (r.frequency === 'daily') return sum + r.amount * 30;
      if (r.frequency === 'yearly') return sum + Math.round(r.amount / 12);
      return sum;
    }, 0);

  if (activeMonths.length === 0) {
    return {
      hasEnoughData: false,
      avgMonthlyIncome: 0,
      avgMonthlyExpense: recurringMonthlyExpense,
      projectedNetCashFlow: -recurringMonthlyExpense,
      recurringMonthlyExpense,
      monthsSampled: 0,
      projectionSeries: [],
      assumptions: [
        'Belum terdapat histori transaksi yang memadai untuk memproyeksikan rata-rata arus kas.',
        'Tambahkan pemasukan dan pengeluaran aktual agar proyeksi menjadi lebih relevan.',
      ],
    };
  }

  const avgMonthlyIncome = Math.round(activeMonths.reduce((s, m) => s + m.income, 0) / activeMonths.length);
  const historicalExpenseAvg = Math.round(activeMonths.reduce((s, m) => s + m.expense, 0) / activeMonths.length);
  const avgMonthlyExpense = Math.max(historicalExpenseAvg, recurringMonthlyExpense);
  const projectedNetCashFlow = avgMonthlyIncome - avgMonthlyExpense;

  const [y, m] = summary.monthKey.split('-').map(Number);
  const projectionSeries: ForecastResult['projectionSeries'] = [
    { label: 'Saat Ini', projectedBalance: summary.totalBalance, isActual: true },
  ];

  let running = summary.totalBalance;
  for (let i = 1; i <= 6; i++) {
    running += projectedNetCashFlow;
    const dt = new Date(Date.UTC(y, m - 1 + i, 1));
    const lbl = new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(dt);
    projectionSeries.push({ label: lbl, projectedBalance: running, isActual: false });
  }

  return {
    hasEnoughData: true,
    avgMonthlyIncome,
    avgMonthlyExpense,
    projectedNetCashFlow,
    recurringMonthlyExpense,
    monthsSampled: activeMonths.length,
    projectionSeries,
    assumptions: [
      `Estimasi menggunakan rata-rata bergerak dari ${activeMonths.length} bulan aktif terakhir.`,
      'Proyeksi bersifat indikatif dan belum memperhitungkan inflasi, bonus tak terduga, atau perubahan harga.',
      'Pengeluaran berulang aktif digunakan sebagai batas bawah apabila melebihi rata-rata historis.',
    ],
  };
}

export interface SpendingAnomaly {
  id: string;
  title: string;
  reason: string;
  severity: 'perhatian' | 'info';
  amount?: number;
}

export function detectSpendingAnomalies(transactions: Transaction[], monthKey: string): SpendingAnomaly[] {
  const anomalies: SpendingAnomaly[] = [];
  const posted = transactions.filter((t) => t.status === 'posted' && t.type === 'expense');

  // 1. Potential duplicate transactions (same amount, date, merchant/description)
  const seen = new Map<string, Transaction>();
  for (const tx of posted) {
    const key = `${tx.date}|${tx.amount}|${(tx.merchant || tx.description).toLowerCase().trim()}`;
    if (seen.has(key)) {
      anomalies.push({
        id: `dup-${tx.id}`,
        title: `Potensi Duplikasi: ${tx.description}`,
        reason: `Terdapat dua catatan pengeluaran sebesar ${formatIDR(tx.amount)} pada ${tx.date} dengan keterangan serupa.`,
        severity: 'perhatian',
        amount: tx.amount,
      });
    } else {
      seen.set(key, tx);
    }
  }

  // 2. Category spikes relative to previous months
  const currentCat = new Map<string, number>();
  const pastCats = new Map<string, Map<string, number>>();
  for (const tx of posted) {
    const cat = tx.categoryName || 'Lainnya';
    const mk = tx.date.slice(0, 7);
    if (mk === monthKey) {
      currentCat.set(cat, (currentCat.get(cat) || 0) + tx.amount);
    } else if (mk < monthKey) {
      const mMap = pastCats.get(cat) || new Map<string, number>();
      mMap.set(mk, (mMap.get(mk) || 0) + tx.amount);
      pastCats.set(cat, mMap);
    }
  }

  for (const [cat, curAmt] of currentCat.entries()) {
    const histMap = pastCats.get(cat);
    if (!histMap || histMap.size === 0) continue;
    const avg = Math.round(Array.from(histMap.values()).reduce((s, v) => s + v, 0) / histMap.size);
    if (avg > 0 && curAmt > avg * 1.4 && curAmt - avg >= 100_000) {
      const pct = Math.round(((curAmt - avg) / avg) * 100);
      anomalies.push({
        id: `spike-${cat}`,
        title: `Lonjakan Kategori ${cat}`,
        reason: `Pengeluaran ${formatIDR(curAmt)} meningkat +${pct}% dibanding rata-rata bulan sebelumnya (${formatIDR(avg)}).`,
        severity: 'perhatian',
        amount: curAmt - avg,
      });
    }
  }

  return anomalies.slice(0, 6);
}

/** Generate RFC 4180 CSV content for safe data export */
export function generateTransactionsCsv(transactions: Transaction[], wallets: Wallet[]): string {
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const escape = (val: string) => {
    const safe = val.replace(/"/g, '""');
    // Prevent spreadsheet formula injection
    const neutralized = /^[=+\-@\t\r]/.test(safe) ? `'${safe}` : safe;
    return `"${neutralized}"`;
  };

  const headers = ['Tanggal', 'Waktu', 'Jenis', 'Status', 'Dompet', 'Dompet Tujuan', 'Kategori', 'Nominal (IDR)', 'Merchant', 'Deskripsi', 'Sumber'];
  const rows = transactions.map((tx) => [
    escape(tx.date),
    escape(tx.time || ''),
    escape(tx.type),
    escape(tx.status),
    escape(walletMap.get(tx.walletId) || tx.walletId),
    escape(tx.toWalletId ? walletMap.get(tx.toWalletId) || tx.toWalletId : ''),
    escape(tx.categoryName || ''),
    String(tx.amount),
    escape(tx.merchant || ''),
    escape(tx.description),
    escape(tx.source),
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export interface CsvPreviewRow {
  date: string;
  type: 'income' | 'expense';
  amount: number;
  categoryName: string;
  description: string;
  isDuplicate: boolean;
}

/** True RFC 4180 CSV line parser supporting quoted commas and escaped double quotes */
export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim().replace(/^'/, ''));
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim().replace(/^'/, ''));
  return fields;
}

export function parseCsvPreview(rawCsv: string, existingTx: Transaction[]): CsvPreviewRow[] {
  const lines = rawCsv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const results: CsvPreviewRow[] = [];

  for (let i = 1; i < Math.min(lines.length, 201); i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 4) continue;
    const rawDate = /^\d{4}-\d{2}-\d{2}$/.test(cols[0]) ? cols[0] : getTodayJakarta();
    const rawType = cols[1]?.toLowerCase();
    const type: 'income' | 'expense' = rawType === 'income' || rawType === 'pemasukan' ? 'income' : 'expense';
    const amount = parseIndonesianAmount(cols[2]) || 0;
    const description = (cols[3] || 'Impor CSV').slice(0, 200);
    const categoryName = (cols[4] || (type === 'income' ? 'Pemasukan Lain' : 'Lainnya')).slice(0, 50);
    if (amount <= 0) continue;

    const isDuplicate = existingTx.some(
      (tx) => tx.status === 'posted' && tx.date === rawDate && tx.amount === amount && tx.description.toLowerCase() === description.toLowerCase(),
    );
    results.push({ date: rawDate, type, amount, categoryName, description, isDuplicate });
  }

  return results;
}
