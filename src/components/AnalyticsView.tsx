import { useState } from 'react';
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { AlertTriangle, BookOpen } from 'lucide-react';
import {
  formatIDR,
  getMonthLabel,
  parseIndonesianAmount,
  type FinancialSummary,
  type ForecastResult,
  type HealthAssessment,
  type SpendingAnomaly,
} from '../lib/financialEngine';

import { SavingsForecastLab } from './forecast/SavingsForecastLab';
import type { Transaction } from '../types/finance';

interface AnalyticsViewProps {
  summary: FinancialSummary;
  health: HealthAssessment;
  forecast: ForecastResult;
  anomalies: SpendingAnomaly[];
  transactions?: Transaction[];
}

const EDUCATION_TOPICS = [
  {
    title: 'Dana Darurat & Likuiditas',
    body: 'Simpan cadangan biaya pokok 3–12 bulan pada instrumen likuid terpisah agar pengeluaran mendadak tidak memaksa Anda berutang.',
  },
  {
    title: 'Perbedaan Transfer Internal & Pengeluaran',
    body: 'Memindahkan uang dari rekening bank ke e-wallet bukan pengeluaran. Pemisahan ini menjaga akurasi rasio tabungan Anda.',
  },
  {
    title: 'Inflasi & Pertumbuhan Majemuk',
    body: 'Uang tunai tanpa bunga mengalami penurunan daya beli seiring inflasi tahunan. Informasi ini bersifat edukatif dan bukan nasihat investasi berizin.',
  },
  {
    title: 'Evaluasi Langganan Rutin',
    body: 'Memangkas langganan Rp150.000/bulan berarti menghemat Rp1.800.000 dalam setahun yang dapat dialihkan ke target prioritas.',
  },
];

export function AnalyticsView({ summary, health, forecast, anomalies, transactions = [] }: AnalyticsViewProps) {
  const [cutRaw, setCutRaw] = useState('150000');
  const cutMonthly = parseIndonesianAmount(cutRaw) || 0;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Analitik Deterministik & Proyeksi · {getMonthLabel(summary.monthKey)}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111111] dark:text-white">
          Analisis & Kesehatan Keuangan
        </h1>
      </div>

      {/* Financial Health Assessment */}
      <section className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-5">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Evaluasi Kesehatan Keuangan
            </p>
            <h2 className="mt-1 text-2xl font-bold text-[#111111] dark:text-white">
              {health.overallLabel}
              {health.overallScore !== null && (
                <span className="ml-2 text-lg font-mono tabular-nums text-[#6D001A] dark:text-rose-400">
                  ({health.overallScore}/100)
                </span>
              )}
            </h2>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md leading-relaxed">
            {health.methodologyNote}
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {health.dimensions.map((d) => (
            <div key={d.key} className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#111111] dark:text-neutral-100">{d.label}</span>
                <span className="font-mono tabular-nums text-neutral-500">Bobot {d.weight}%</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-[#6D001A] dark:text-rose-400">
                {d.status}{d.score !== null ? ` · ${d.score}` : ''}
              </p>
              <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {d.explanation}
              </p>
              <p className="mt-2 text-[11px] font-mono text-neutral-400">
                Rumus: {d.formula}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Daily Trend & 6-Month Balance Forecast */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
            Pengeluaran Harian Bulan Ini
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 mb-5">
            Pergerakan aktual sepanjang {getMonthLabel(summary.monthKey)}
          </p>
          {summary.monthTxCount === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-neutral-500 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-lg">
              Belum ada aktivitas transaksi bulan ini.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={summary.dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => formatIDR(Number(v), true)} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={64} />
                  <Tooltip formatter={(value) => formatIDR(Number(value))} />
                  <Area type="monotone" dataKey="expense" name="Pengeluaran" stroke="#E11D48" fill="#E11D48" fillOpacity={0.12} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-[#111111] dark:text-white">
            Proyeksi Saldo 6 Bulan (Estimasi)
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 mb-5">
            Berdasarkan rata-rata {forecast.monthsSampled} bulan aktif terakhir
          </p>
          {!forecast.hasEnoughData ? (
            <div className="h-56 flex items-center justify-center text-sm text-neutral-500 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-lg px-4 text-center">
              Tambahkan transaksi pemasukan dan pengeluaran untuk melihat proyeksi saldo.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={forecast.projectionSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => formatIDR(Number(v), true)} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={68} />
                  <Tooltip formatter={(value) => formatIDR(Number(value))} />
                  <Line type="monotone" dataKey="projectedBalance" name="Estimasi Saldo" stroke="#6D001A" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            {forecast.assumptions.map((a, i) => (
              <p key={i}>· {a}</p>
            ))}
          </div>
        </div>
      </section>

      {/* Anomaly Detection */}
      <section className="bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#111111] dark:text-white">
          Deteksi Pola Tidak Biasa & Duplikasi
        </h2>
        {anomalies.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">
            Tidak ada lonjakan kategori atau potensi transaksi ganda yang terdeteksi dari data saat ini.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
            {anomalies.map((a) => (
              <div key={a.id} className="py-3 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-[#111111] dark:text-white">{a.title}</p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{a.reason}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Financial Education & Quick Scenario */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#111111] dark:text-white">
            Simulasi Penghematan Cepat
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Lihat dampak jika Anda memangkas pengeluaran rutin bulanan.
          </p>
          <div className="mt-4">
            <label className="block text-xs text-neutral-500 mb-1.5">Penghematan per bulan (IDR)</label>
            <input
              type="text"
              value={cutRaw}
              onChange={(e) => setCutRaw(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#0D0D0F] px-3.5 py-2.5 text-sm font-mono tabular-nums"
            />
          </div>
          <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-500">Dalam 1 tahun</span>
              <span className="font-mono tabular-nums font-semibold text-[#10B981]">{formatIDR(cutMonthly * 12)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Dalam 3 tahun</span>
              <span className="font-mono tabular-nums font-semibold text-[#10B981]">{formatIDR(cutMonthly * 36)}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#161619] border border-neutral-200 dark:border-neutral-800 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <BookOpen className="w-4 h-4 text-[#6D001A] dark:text-rose-400" />
            <h2 className="text-base font-semibold text-[#111111] dark:text-white">
              Literasi Keuangan Praktis
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {EDUCATION_TOPICS.map((t) => (
              <div key={t.title} className="border-t border-neutral-200 dark:border-neutral-800 pt-3">
                <h3 className="text-sm font-semibold text-[#111111] dark:text-white">{t.title}</h3>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">{t.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Deterministic Statistical Savings Prediction Engine */}
      <section className="border uk-border uk-surface uk-card-pad">
        <SavingsForecastLab transactions={transactions} />
      </section>
    </div>
  );
}
