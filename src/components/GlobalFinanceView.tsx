import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeftRight,
  Bookmark,
  Globe,
  Info,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  CURRENCY_LABELS,
  convertBetweenCurrencies,
  formatCurrencyAmount,
  getFreshnessColor,
} from '../lib/currency';
import {
  addWatchlistItem,
  removeWatchlistItem,
} from '../services/ecosystemStore';
import { OFFICIAL_ECONOMIC_SOURCES } from '../lib/economicSources';
import { sanitizeExternalUrl } from '../lib/currency';
import { ExternalLink, Maximize2, Minimize2, Printer } from 'lucide-react';
import type {
  DisplayCurrency,
  FxHistoryPoint,
  FxRatesResponse,
  MacroFeedItem,
  WatchlistItem,
} from '../types/finance';

interface GlobalFinanceViewProps {
  uid: string;
  fxRates: FxRatesResponse | null;
  fxLoading: boolean;
  onRefreshFx: () => void;
  watchlist: WatchlistItem[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const PRESET_SYMBOLS: Array<Omit<WatchlistItem, 'id' | 'ownerId' | 'createdAt'>> = [
  { symbol: 'FX_IDC:USDIDR', displayName: 'USD / IDR', exchange: 'FX_IDC', category: 'fx' },
  { symbol: 'FX_IDC:JPYIDR', displayName: 'JPY / IDR', exchange: 'FX_IDC', category: 'fx' },
  { symbol: 'FX:USDJPY', displayName: 'USD / JPY', exchange: 'FX', category: 'fx' },
  { symbol: 'IDX:COMPOSITE', displayName: 'IHSG (IDX Composite)', exchange: 'IDX', category: 'index' },
  { symbol: 'TVC:NI225', displayName: 'Nikkei 225', exchange: 'TVC', category: 'index' },
  { symbol: 'AMEX:SPY', displayName: 'S&P 500 ETF (SPY)', exchange: 'AMEX', category: 'index' },
  { symbol: 'TVC:GOLD', displayName: 'Emas Spot (XAU/USD)', exchange: 'TVC', category: 'commodity' },
];

/** Official TradingView Advanced Chart embed widget (zero scraping, script-based official widget) */
function TradingViewChart({ symbol, isDark }: { symbol: string; isDark: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = '';

    const widgetContainer = document.createElement('div');
    widgetContainer.className = 'tradingview-widget-container__widget';
    widgetContainer.style.height = '100%';
    widgetContainer.style.width = '100%';
    el.appendChild(widgetContainer);

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.type = 'text/javascript';
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol,
      interval: 'D',
      timezone: 'Asia/Jakarta',
      theme: isDark ? 'dark' : 'light',
      style: '1',
      locale: 'id',
      allow_symbol_change: true,
      hide_volume: false,
      support_host: 'https://www.tradingview.com',
    });
    el.appendChild(script);

    return () => {
      el.innerHTML = '';
    };
  }, [symbol, isDark]);

  return (
    <div
      ref={containerRef}
      className="tradingview-widget-container w-full h-[440px] rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B]"
    />
  );
}

export function GlobalFinanceView({
  uid,
  fxRates,
  fxLoading,
  onRefreshFx,
  watchlist,
  onNotify,
}: GlobalFinanceViewProps) {
  const [fromCur, setFromCur] = useState<DisplayCurrency>('USD');
  const [toCur, setToCur] = useState<DisplayCurrency>('IDR');
  const [rawAmount, setRawAmount] = useState('100');
  const [history, setHistory] = useState<FxHistoryPoint[]>([]);
  const [historyStatus, setHistoryStatus] = useState<string>('Memuat...');
  const [activeSymbol, setActiveSymbol] = useState<string>('FX_IDC:USDIDR');

  const [customSym, setCustomSym] = useState('');
  const [customName, setCustomName] = useState('');
  const [terminalMode, setTerminalMode] = useState<'compact' | 'standard' | 'advanced' | 'fullscreen'>('standard');
  const [macroItems, setMacroItems] = useState<MacroFeedItem[]>([]);
  const [macroStatus, setMacroStatus] = useState<string>('Memuat feed resmi...');
  const [macroErrors, setMacroErrors] = useState<string[]>([]);
  const [loadingMacro, setLoadingMacro] = useState(false);
  const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  const fetchMacroFeeds = async () => {
    setLoadingMacro(true);
    try {
      const res = await fetch('/api/macro/feeds');
      const data = (await res.json()) as { items?: MacroFeedItem[]; status?: string; errors?: string[] };
      setMacroItems(Array.isArray(data.items) ? data.items : []);
      setMacroStatus(data.status || 'Offline');
      setMacroErrors(Array.isArray(data.errors) ? data.errors : []);
    } catch {
      setMacroStatus('Offline');
      setMacroErrors(['Gagal memuat feed institusi resmi dari server.']);
    } finally {
      setLoadingMacro(false);
    }
  };

  useEffect(() => {
    fetchMacroFeeds();
  }, []);

  useEffect(() => {
    let active = true;
    if (fromCur === toCur) {
      setHistory([]);
      setHistoryStatus('Mata uang sama');
      return;
    }
    setHistoryStatus('Memuat histori...');
    fetch(`/api/fx/history?base=${fromCur}&quote=${toCur}&days=30`)
      .then(async (res) => {
        const data = (await res.json()) as { points?: FxHistoryPoint[]; status?: string };
        if (!active) return;
        setHistory(data.points || []);
        setHistoryStatus(data.status || (res.ok ? 'Delayed' : 'Offline'));
      })
      .catch(() => {
        if (!active) return;
        setHistory([]);
        setHistoryStatus('Offline');
      });
    return () => {
      active = false;
    };
  }, [fromCur, toCur]);

  const numericAmount = Math.max(0, Number(rawAmount.replace(/,/g, '.')) || 0);
  const converted = convertBetweenCurrencies(numericAmount, fromCur, toCur, fxRates);

  const handleSwap = () => {
    setFromCur(toCur);
    setToCur(fromCur);
  };

  const handleAddWatchlist = async (e: FormEvent) => {
    e.preventDefault();
    if (!customSym.trim()) return;
    try {
      await addWatchlistItem(uid, {
        symbol: customSym.trim().toUpperCase(),
        displayName: (customName.trim() || customSym.trim()).toUpperCase(),
        exchange: customSym.includes(':') ? customSym.split(':')[0].toUpperCase() : 'GLOBAL',
        category: 'stock',
      });
      setCustomSym('');
      setCustomName('');
      onNotify('Simbol ditambahkan ke watchlist.');
    } catch {
      onNotify('Gagal menyimpan simbol watchlist.', 'error');
    }
  };

  const handleTogglePreset = async (item: Omit<WatchlistItem, 'id' | 'ownerId' | 'createdAt'>) => {
    const existing = watchlist.find((w) => w.symbol === item.symbol);
    try {
      if (existing) {
        await removeWatchlistItem(uid, existing.id);
        onNotify(`${item.displayName} dihapus dari watchlist.`);
      } else {
        await addWatchlistItem(uid, item);
        onNotify(`${item.displayName} disimpan ke watchlist.`);
      }
    } catch {
      onNotify('Gagal memperbarui watchlist.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Global Finance Terminal & Kurs Mata Uang</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Kurs referensi resmi IDR / JPY / USD (Frankfurter ECB) · Grafik resmi TradingView · Edukasi pasar terpisah dari Tabungan.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshFx}
          disabled={fxLoading}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${fxLoading ? 'animate-spin' : ''}`} />
          Perbarui Kurs
        </button>
      </div>

      {/* Transparent Data Freshness & Scope Bar */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <Globe className="w-4 h-4 text-[#6D001A] dark:text-rose-400" />
          <span className="font-semibold">Status Kurs FX:</span>
          <span className={`font-semibold ${fxRates ? getFreshnessColor(fxRates.status) : 'text-neutral-500'}`}>
            {fxRates ? fxRates.status : 'Memuat...'}
          </span>
          {fxRates?.provider && <span className="text-neutral-500">· Sumber: {fxRates.provider}</span>}
          {fxRates?.sourceDate && <span className="font-mono text-neutral-500">· Tanggal: {fxRates.sourceDate}</span>}
        </div>
        <span className="text-neutral-500">Zona Waktu: Asia/Jakarta</span>
      </div>

      {/* FX Summary + Converter + 30-day Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-4">
          <h2 className="text-sm font-semibold">Konverter IDR · JPY · USD</h2>

          <div className="grid grid-cols-2 gap-3 pb-3 border-b border-neutral-100 dark:border-neutral-800 text-xs">
            <div>
              <div className="text-neutral-500">1 USD → IDR</div>
              <div className="font-mono font-bold tabular-nums mt-0.5">
                {fxRates?.rates.IDR ? formatCurrencyAmount(fxRates.rates.IDR, 'IDR') : 'Tidak tersedia'}
              </div>
            </div>
            <div>
              <div className="text-neutral-500">1 USD → JPY</div>
              <div className="font-mono font-bold tabular-nums mt-0.5">
                {fxRates?.rates.JPY ? formatCurrencyAmount(fxRates.rates.JPY, 'JPY') : 'Tidak tersedia'}
              </div>
            </div>
            <div className="col-span-2">
              <div className="text-neutral-500">1 JPY → IDR</div>
              <div className="font-mono font-bold tabular-nums mt-0.5">
                {fxRates?.rates.IDR && fxRates?.rates.JPY
                  ? formatCurrencyAmount(fxRates.rates.IDR / fxRates.rates.JPY, 'IDR')
                  : 'Tidak tersedia'}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Jumlah ({CURRENCY_LABELS[fromCur].name})</label>
              <div className="flex gap-2">
                <input
                  value={rawAmount}
                  onChange={(e) => setRawAmount(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                  inputMode="decimal"
                />
                <select
                  value={fromCur}
                  onChange={(e) => setFromCur(e.target.value as DisplayCurrency)}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                >
                  <option value="USD">USD</option>
                  <option value="IDR">IDR</option>
                  <option value="JPY">JPY</option>
                </select>
              </div>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleSwap}
                className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                aria-label="Tukar mata uang"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-neutral-500 mb-1">Hasil Konversi ({CURRENCY_LABELS[toCur].name})</label>
              <div className="flex items-center gap-2">
                <div className="flex-1 px-3 py-2.5 text-base font-mono font-bold tabular-nums rounded-lg bg-[#F1E8D5]/55 dark:bg-[#171614] border border-neutral-200 dark:border-neutral-800">
                  {converted !== null ? formatCurrencyAmount(converted, toCur) : 'Menunggu kurs valid'}
                </div>
                <select
                  value={toCur}
                  onChange={(e) => setToCur(e.target.value as DisplayCurrency)}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                >
                  <option value="IDR">IDR</option>
                  <option value="JPY">JPY</option>
                  <option value="USD">USD</option>
                </select>
              </div>
            </div>
          </div>

          {fxRates?.error && (
            <p className="text-[11px] text-[#E11D48] dark:text-rose-400">{fxRates.error}</p>
          )}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Histori 30 Hari: {fromCur} / {toCur}</h2>
            <span className="text-[11px] text-neutral-500">{historyStatus}</span>
          </div>
          {history.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-neutral-500 text-center px-4">
              {fromCur === toCur
                ? 'Pilih dua mata uang berbeda untuk melihat tren kurs.'
                : 'Data histori belum tersedia atau koneksi penyedia sedang terbatas.'}
            </div>
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fxGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6D001A" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#6D001A" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(d) => d.slice(5)} />
                  <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10 }} width={64} />
                  <Tooltip
                    formatter={(val) => [Number(val || 0).toLocaleString('id-ID', { maximumFractionDigits: 4 }), `${fromCur}/${toCur}`]}
                  />
                  <Area type="monotone" dataKey="rate" stroke="#6D001A" strokeWidth={2} fill="url(#fxGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* TradingView Official Embed + Saved Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Chart Pasar Interaktif (TradingView Resmi)</h2>
            <span className="font-mono text-xs text-neutral-500">Simbol aktif: {activeSymbol}</span>
          </div>
          <TradingViewChart symbol={activeSymbol} isDark={isDark} />
        </div>

        <div className="lg:col-span-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-4 space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#6D001A] dark:text-rose-400" />
            Watchlist Saya ({watchlist.length})
          </h2>

          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-neutral-500">Pilihan Populer</div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_SYMBOLS.map((item) => {
                const saved = watchlist.some((w) => w.symbol === item.symbol);
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => {
                      setActiveSymbol(item.symbol);
                      if (!saved) handleTogglePreset(item);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                      activeSymbol === item.symbol
                        ? 'border-[#6D001A] bg-[#FDF2F4] dark:bg-[#6D001A]/20 text-[#6D001A] dark:text-rose-300'
                        : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {item.displayName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-52 overflow-y-auto">
            {watchlist.map((w) => (
              <div key={w.id} className="py-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSymbol(w.symbol)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="text-xs font-semibold truncate">{w.displayName}</div>
                  <div className="text-[10px] font-mono text-neutral-500">{w.symbol}</div>
                </button>
                <button
                  type="button"
                  onClick={() => removeWatchlistItem(uid, w.id).then(() => onNotify('Simbol dihapus.'))}
                  className="p-1 text-neutral-400 hover:text-[#E11D48] cursor-pointer"
                  aria-label="Hapus dari watchlist"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddWatchlist} className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
            <input
              value={customSym}
              onChange={(e) => setCustomSym(e.target.value)}
              placeholder="Simbol TradingView (mis. NASDAQ:AAPL)"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
            />
            <div className="flex gap-2">
              <input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Label tampilan (opsional)"
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
              />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#171614] dark:bg-neutral-800 text-white text-xs font-medium cursor-pointer">
                Simpan
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Global Terminal Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t uk-border no-print">
        <div className="flex items-center gap-1 p-1 border uk-border uk-surface-muted rounded-md">
          {(['compact', 'standard', 'advanced', 'fullscreen'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTerminalMode(mode)}
              className={`px-3 py-1.5 text-xs font-medium rounded capitalize cursor-pointer ${
                terminalMode === mode ? 'uk-accent-btn' : 'uk-muted'
              }`}
            >
              {mode === 'fullscreen' ? (
                <span className="inline-flex items-center gap-1">
                  <Maximize2 className="w-3 h-3" /> Fullscreen
                </span>
              ) : mode}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {terminalMode === 'fullscreen' && (
            <button
              type="button"
              onClick={() => setTerminalMode('standard')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border uk-border rounded-md cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" /> Keluar Fullscreen
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border uk-border uk-surface rounded-md cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak Daily Briefing PDF
          </button>
        </div>
      </div>

      {/* Live Verified Institutional RSS Feed + Official Source Registry */}
      {terminalMode !== 'compact' && (
        <div className={`grid grid-cols-1 ${terminalMode === 'fullscreen' ? 'fixed inset-0 z-50 overflow-y-auto p-6 uk-canvas' : 'lg:grid-cols-12'} gap-5`}>
          <section className="lg:col-span-7 border uk-border uk-surface uk-card-pad space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Rilis Resmi Bank Sentral & Makro Global</h2>
                <p className="text-[11px] uk-muted font-mono">
                  Status: {macroStatus} · Sumber: Federal Reserve & Bank of Japan RSS resmi
                </p>
              </div>
              <button
                type="button"
                disabled={loadingMacro}
                onClick={fetchMacroFeeds}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border uk-border rounded-md cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingMacro ? 'animate-spin' : ''}`} />
                Muat Ulang
              </button>
            </div>

            {macroItems.length === 0 ? (
              <div className="p-4 border border-dashed uk-border text-xs uk-muted space-y-1">
                <div>Belum ada rilis berita RSS yang dapat dijangkau saat ini. UANG KAS tidak menampilkan berita fiktif.</div>
                {macroErrors.map((err, i) => <div key={i} className="font-mono text-[11px]">· {err}</div>)}
              </div>
            ) : (
              <div className="divide-y uk-border">
                {macroItems.map((item) => {
                  const href = sanitizeExternalUrl(item.url);
                  return (
                    <article key={item.id} className="py-3 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uk-muted">
                        <span>{item.publisher}</span>
                        <span>·</span>
                        <span>{item.country}</span>
                        <span>·</span>
                        <span>{item.impact}</span>
                        <span>·</span>
                        <span>{item.verification}</span>
                      </div>
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-semibold hover:underline inline-flex items-center gap-1"
                        >
                          {item.title}
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <div className="text-sm font-semibold">{item.title}</div>
                      )}
                      <p className="uk-muted leading-relaxed">{item.summary}</p>
                      {item.publishedAt && (
                        <div className="text-[10px] font-mono uk-muted">Terbit: {item.publishedAt}</div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 border uk-border uk-surface uk-card-pad space-y-3">
            <h2 className="text-sm font-semibold">Registri Sumber Institusi Resmi ({OFFICIAL_ECONOMIC_SOURCES.length})</h2>
            <div className="divide-y uk-border max-h-[380px] overflow-y-auto text-xs">
              {OFFICIAL_ECONOMIC_SOURCES.map((src) => (
                <div key={src.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{src.name}</div>
                    <div className="text-[11px] uk-muted">{src.country} · {src.category} · {src.feedHint}</div>
                  </div>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 border uk-border rounded hover:opacity-80 shrink-0"
                    aria-label={`Kunjungi ${src.name}`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Honest Licensing & Investment Separation Notice */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#F1E8D5]/45 dark:bg-[#1F1E1B] p-4 flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300">
        <Info className="w-4 h-4 text-[#6D001A] dark:text-rose-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p>
            <strong>Pemisahan Tabungan & Pasar Modal:</strong> Seluruh data grafik TradingView bersifat edukasi & pemantauan pasar (dapat mengalami jeda sesuai bursa). Fitur berita pasar berlisensi & feed harga tick real-time belum aktif karena memerlukan API key penyedia berlisensi.
          </p>
          <p>
            Jangan menganggap data terminal pasar sebagai rekomendasi beli/jual atau jaminan keuntungan investasi.
          </p>
        </div>
      </div>
    </div>
  );
}
