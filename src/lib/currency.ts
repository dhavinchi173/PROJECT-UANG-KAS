import type { DisplayCurrency, FxFreshnessStatus, FxRatesResponse } from '../types/finance';

export const CURRENCY_LABELS: Record<DisplayCurrency, { code: DisplayCurrency; name: string; symbol: string }> = {
  IDR: { code: 'IDR', name: 'Rupiah Indonesia', symbol: 'Rp' },
  JPY: { code: 'JPY', name: 'Yen Jepang', symbol: '¥' },
  USD: { code: 'USD', name: 'Dolar AS', symbol: '$' },
};

/** Exact rounding rules per currency: IDR & JPY use 0 decimals, USD uses 2 decimals */
export function formatCurrencyAmount(amount: number, currency: DisplayCurrency): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'IDR') {
    const rounded = Math.round(safe);
    const sign = rounded < 0 ? '-' : '';
    return `${sign}Rp${Math.abs(rounded).toLocaleString('id-ID')}`;
  }
  if (currency === 'JPY') {
    const rounded = Math.round(safe);
    const sign = rounded < 0 ? '-' : '';
    return `${sign}¥${Math.abs(rounded).toLocaleString('ja-JP')}`;
  }
  const rounded = Math.round(safe * 100) / 100;
  const sign = rounded < 0 ? '-' : '';
  return `${sign}$${Math.abs(rounded).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Convert an integer IDR amount to a target display currency using a verified FX snapshot.
 * Returns null if rates are unavailable (never fabricates fallback exchange rates!).
 */
export function convertFromIDR(
  amountIDR: number,
  target: DisplayCurrency,
  fx: FxRatesResponse | null,
): number | null {
  if (target === 'IDR') return Math.round(amountIDR);
  if (!fx || !fx.rates.IDR || fx.rates.IDR <= 0) return null;
  if (target === 'USD') {
    return amountIDR / fx.rates.IDR;
  }
  if (target === 'JPY') {
    if (!fx.rates.JPY || fx.rates.JPY <= 0) return null;
    return (amountIDR / fx.rates.IDR) * fx.rates.JPY;
  }
  return null;
}

/** Convert between any two supported currencies using USD base rates. */
export function convertBetweenCurrencies(
  amount: number,
  from: DisplayCurrency,
  to: DisplayCurrency,
  fx: FxRatesResponse | null,
): number | null {
  if (!Number.isFinite(amount)) return null;
  if (from === to) return amount;
  if (!fx) return null;
  const getRateFromUSD = (c: DisplayCurrency): number | null => {
    if (c === 'USD') return 1;
    if (c === 'IDR') return fx.rates.IDR && fx.rates.IDR > 0 ? fx.rates.IDR : null;
    if (c === 'JPY') return fx.rates.JPY && fx.rates.JPY > 0 ? fx.rates.JPY : null;
    return null;
  };
  const rFrom = getRateFromUSD(from);
  const rTo = getRateFromUSD(to);
  if (!rFrom || !rTo) return null;
  return (amount / rFrom) * rTo;
}

export function getFreshnessColor(status: FxFreshnessStatus): string {
  switch (status) {
    case 'Live':
    case 'Updated recently':
      return 'text-[#16A34A] dark:text-emerald-400';
    case 'Delayed':
      return 'text-[#F59E0B] dark:text-amber-400';
    case 'Stale':
    case 'Offline':
    default:
      return 'text-[#E11D48] dark:text-rose-400';
  }
}

export function sanitizeExternalUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}
