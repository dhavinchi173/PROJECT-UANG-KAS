import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calculator, TrendingUp } from 'lucide-react';
import { formatIDR, parseIndonesianAmount } from '../../lib/financialEngine';
import { runStatisticalForecast, simulateGoalCompletion } from '../../lib/forecastingEngine';
import type { Transaction } from '../../types/finance';

export function SavingsForecastLab({ transactions }: { transactions: Transaction[] }) {
  const forecast = useMemo(() => runStatisticalForecast(transactions), [transactions]);
  const [simTargetRaw, setSimTargetRaw] = useState('12000000');
  const [simCurrentRaw, setSimCurrentRaw] = useState('0');
  const [simMonthlyRaw, setSimMonthlyRaw] = useState('750000');

  const simTarget = parseIndonesianAmount(simTargetRaw) ?? 0;
  const simCurrent = parseIndonesianAmount(simCurrentRaw) ?? 0;
  const simMonthly = parseIndonesianAmount(simMonthlyRaw) ?? 0;
  const simResult = simulateGoalCompletion(simTarget, simCurrent, simMonthly);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-xs uk-muted">Deterministic Statistical Engine · Tanpa Tebakan LLM</p>
          <h2 className="text-lg font-bold tracking-tight inline-flex items-center gap-2 mt-0.5">
            <TrendingUp className="w-4 h-4" />
            Smart Savings Prediction Engine
          </h2>
        </div>
        <span className="text-xs font-mono uk-muted">
          Data: {forecast.dataMonths} bln · Keyakinan: {forecast.confidence}
        </span>
      </div>

      {/* Statistical Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Rata-rata Arus Kas / bln', value: formatIDR(forecast.baselineAvgNet) },
          { label: 'SMA (3 bln terakhir)', value: forecast.sma3Net !== null ? formatIDR(forecast.sma3Net) : 'Belum cukup data' },
          { label: 'EMA (α = 0,5)', value: forecast.emaNet !== null ? formatIDR(forecast.emaNet) : 'Belum cukup data' },
          { label: 'Konsistensi Surplus', value: `${forecast.consistencyPct}%` },
        ].map((kpi) => (
          <div key={kpi.label} className="border uk-border uk-surface p-4">
            <div className="text-[11px] uk-muted">{kpi.label}</div>
            <div className="mt-1 text-base font-bold font-mono tabular-nums">{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* 3 Scenarios */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {forecast.scenarios.map((sc) => (
          <div key={sc.name} className="border uk-border uk-surface p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{sc.name}</span>
              <span className="text-[11px] font-mono uk-muted">ESTIMASI</span>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums">{formatIDR(sc.monthlySavings)}<span className="text-xs font-normal uk-muted"> / bln</span></div>
            <div className="text-xs font-mono uk-muted tabular-nums">
              6 bln: {formatIDR(sc.projected6Months)} · 1 thn: {formatIDR(sc.annualSavings)}
            </div>
            <p className="text-xs uk-muted leading-relaxed">{sc.note}</p>
          </div>
        ))}
      </div>

      {/* Monthly Series Chart + Sensitivity */}
      {forecast.monthlySeries.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 border uk-border uk-surface p-4">
            <h3 className="text-sm font-semibold mb-3">Deret Arus Kas Bersih Aktual</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={forecast.monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--uk-border)" />
                  <XAxis dataKey="monthKey" tick={{ fontSize: 11, fill: 'var(--uk-muted)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--uk-muted)' }} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
                  <Tooltip formatter={(v) => formatIDR(Number(v || 0))} />
                  <Bar dataKey="net" name="Arus Kas Bersih" fill="var(--uk-accent)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="lg:col-span-4 border uk-border uk-surface p-4 space-y-3">
            <h3 className="text-sm font-semibold">Analisis Sensitivitas (±10%)</h3>
            <div className="divide-y uk-border text-xs">
              {forecast.sensitivity.map((s) => (
                <div key={s.label} className="py-2.5 flex justify-between gap-2">
                  <span className="uk-muted">{s.label}</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {s.deltaMonthly >= 0 ? '+' : ''}{formatIDR(s.deltaMonthly)}/bln
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Custom Contribution Goal Simulator */}
      <div className="border uk-border uk-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4" />
          <h3 className="text-sm font-semibold">Simulasi Pencapaian Target Tabungan</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs uk-muted mb-1">Target Tabungan (IDR)</label>
            <input value={simTargetRaw} onChange={(e) => setSimTargetRaw(e.target.value)} className="w-full px-3 py-2 text-xs font-mono tabular-nums border uk-border uk-surface rounded-md" />
          </div>
          <div>
            <label className="block text-xs uk-muted mb-1">Saldo Awal Terkumpul (IDR)</label>
            <input value={simCurrentRaw} onChange={(e) => setSimCurrentRaw(e.target.value)} className="w-full px-3 py-2 text-xs font-mono tabular-nums border uk-border uk-surface rounded-md" />
          </div>
          <div>
            <label className="block text-xs uk-muted mb-1">Setoran Bulanan (IDR)</label>
            <input value={simMonthlyRaw} onChange={(e) => setSimMonthlyRaw(e.target.value)} className="w-full px-3 py-2 text-xs font-mono tabular-nums border uk-border uk-surface rounded-md" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {['500000', '750000', '1000000', '2000000'].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setSimMonthlyRaw(amt)}
              className={`px-3 py-1 text-xs font-mono border rounded-md cursor-pointer ${
                simMonthlyRaw === amt ? 'uk-accent-btn border-transparent' : 'uk-border uk-muted'
              }`}
            >
              {formatIDR(Number(amt))}
            </button>
          ))}
        </div>
        <div className="pt-3 border-t uk-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
          <span className="uk-muted">
            Sisa target: <strong className="font-mono text-[var(--uk-text)]">{formatIDR(simResult.remaining)}</strong>
          </span>
          <span className="font-mono font-bold">
            {simResult.monthsNeeded !== null
              ? `${simResult.monthsNeeded} bulan · Estimasi ${simResult.estimatedDateLabel}`
              : simResult.estimatedDateLabel}
          </span>
        </div>
      </div>

      {/* Assumptions */}
      <div className="text-xs uk-muted space-y-1">
        <div className="font-semibold text-[var(--uk-text)]">Asumsi Model</div>
        {forecast.assumptions.map((a, i) => <div key={i}>· {a}</div>)}
      </div>
    </div>
  );
}
