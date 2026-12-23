import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Cpu, Layers, Plus, Smartphone, Trash2, WifiOff } from 'lucide-react';
import { fetchProviderStatuses } from '../../integrations/ai/providers/adapters';
import { DESIGN_PLATFORM_ADAPTERS } from '../../integrations/design/assetAdapters';
import { clearOfflineDrafts, loadOfflineDrafts, removeOfflineDraft } from '../../lib/offlineQueue';
import { createAlertRule, deleteAlertRule, fetchAlertRules, toggleAlertRule } from '../../services/v2Store';
import { formatIDR } from '../../lib/financialEngine';
import type { AiProviderStatus, AlertRule, OfflineDraftTx } from '../../types/finance';

interface CreativeAndOssLabViewProps {
  uid: string;
  monitoringPaused: boolean;
  onToggleMonitoring: () => void;
  onCommitOfflineDraft: (draft: OfflineDraftTx) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const OSS_REGISTER = [
  { name: 'react / react-dom', version: '^19.0.1', license: 'MIT', role: 'UI runtime inti', status: 'Aktif' },
  { name: 'motion', version: 'terpasang', license: 'MIT', role: 'UANG KAS Motion Engine', status: 'Aktif' },
  { name: 'recharts', version: '^3.11.3', license: 'MIT', role: 'Visualisasi arus kas & prediksi', status: 'Aktif' },
  { name: 'exceljs', version: '^4.4.0', license: 'MIT', role: 'Ekspor workbook .xlsx 5 sheet (write-only)', status: 'Aktif' },
  { name: 'zod', version: '^4.6.7', license: 'MIT', role: 'Validasi skema API & tema JSON', status: 'Aktif' },
  { name: 'firebase', version: '^13.5.1', license: 'Apache-2.0', role: 'Auth & Firestore Enterprise realtime', status: 'Aktif' },
  { name: 'tailwindcss', version: '^4.3.3', license: 'MIT', role: 'Sistem token & utilitas CSS', status: 'Aktif' },
  { name: 'vite-plugin-pwa', version: '^2.0.0', license: 'MIT', role: 'Manifest, ikon & service worker PWA', status: 'Aktif' },
  { name: 'three / @react-three/fiber', version: 'ditunda', license: 'MIT', role: 'Objek 3D opsional', status: 'Ditunda (bundle & GPU)' },
  { name: 'capacitor / tauri', version: 'eksternal', license: 'MIT/Apache', role: 'Packaging Android/iOS/Desktop', status: 'Memerlukan SDK lokal' },
];

export function CreativeAndOssLabView({
  uid,
  monitoringPaused,
  onToggleMonitoring,
  onCommitOfflineDraft,
  onNotify,
}: CreativeAndOssLabViewProps) {
  const [providers, setProviders] = useState<AiProviderStatus[]>([]);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [drafts, setDrafts] = useState<OfflineDraftTx[]>(() => loadOfflineDrafts());
  const [ruleName, setRuleName] = useState('');
  const [ruleKind, setRuleKind] = useState<AlertRule['kind']>('fx_above');
  const [rulePair, setRulePair] = useState<'USDIDR' | 'JPYIDR' | 'USDJPY'>('USDIDR');
  const [ruleThreshold, setRuleThreshold] = useState('17000');

  useEffect(() => {
    fetchProviderStatuses().then(setProviders).catch(() => {});
    fetchAlertRules(uid)
      .then(setRules)
      .catch(() => onNotify('Gagal memuat aturan alert.', 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const handleAddRule = async (e: FormEvent) => {
    e.preventDefault();
    const val = Number(ruleThreshold);
    if (!ruleName.trim() || !Number.isFinite(val) || val <= 0) return;
    try {
      await createAlertRule(uid, {
        name: ruleName.trim(),
        kind: ruleKind,
        pair: ruleKind.startsWith('fx_') ? rulePair : undefined,
        thresholdValue: val,
        enabled: true,
      });
      setRuleName('');
      setRules(await fetchAlertRules(uid));
      onNotify('Aturan peringatan berhasil disimpan.');
    } catch {
      onNotify('Gagal menyimpan aturan peringatan.', 'error');
    }
  };

  return (
    <div className="space-y-8 max-w-6xl">
      <div>
        <p className="text-xs uk-muted">Riset Kreatif · Open-Source · Multi-Model · Multi-Device · Alert Rules</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Creative & Engineering Lab</h1>
      </div>

      {/* 1. Multi-Model & Platform Provider Status */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold inline-flex items-center gap-2">
          <Cpu className="w-4 h-4" />
          Status Penyedia AI & Platform (Terverifikasi Server)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {providers.map((p) => (
            <div key={p.id} className="border uk-border uk-surface p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{p.name}</span>
                <span className={`text-[11px] font-mono ${p.available ? 'text-[#16A36A]' : 'uk-muted'}`}>
                  {p.available ? 'AKTIF' : p.mode === 'fallback' ? 'FALLBACK' : 'BELUM KONFIG'}
                </span>
              </div>
              <div className="text-xs uk-muted">{p.role}</div>
              <p className="text-[11px] uk-muted pt-1">{p.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Threshold Monitoring & Alert Rules */}
      <section className="border uk-border uk-surface uk-card-pad space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold inline-flex items-center gap-2">
              <Bell className="w-4 h-4" />
              Aturan Peringatan & Monitoring Terkendali
            </h2>
            <p className="text-xs uk-muted mt-0.5">
              Peringatan dijalankan tanpa memanggil AI terus-menerus agar kuota tetap aman.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleMonitoring}
            className={`px-3.5 py-1.5 text-xs font-medium border rounded-md cursor-pointer ${
              monitoringPaused ? 'uk-border uk-muted' : 'uk-accent-btn border-transparent'
            }`}
          >
            {monitoringPaused ? 'Monitoring Dijeda — Aktifkan' : 'Monitoring Aktif — Jeda'}
          </button>
        </div>

        <form onSubmit={handleAddRule} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input required value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="Nama aturan (mis: Alert USD/IDR)" className="px-3 py-2 text-xs border uk-border uk-surface rounded-md" />
          <select value={ruleKind} onChange={(e) => setRuleKind(e.target.value as AlertRule['kind'])} className="px-3 py-2 text-xs border uk-border uk-surface rounded-md">
            <option value="fx_above">Kurs di atas ambang</option>
            <option value="fx_below">Kurs di bawah ambang</option>
            <option value="budget_pct">Anggaran mencapai (%)</option>
            <option value="savings_behind">Target tabungan tertinggal</option>
          </select>
          <div className="flex gap-2">
            {ruleKind.startsWith('fx_') && (
              <select value={rulePair} onChange={(e) => setRulePair(e.target.value as 'USDIDR' | 'JPYIDR' | 'USDJPY')} className="px-2 py-2 text-xs border uk-border uk-surface rounded-md">
                <option value="USDIDR">USD/IDR</option>
                <option value="JPYIDR">JPY/IDR</option>
                <option value="USDJPY">USD/JPY</option>
              </select>
            )}
            <input type="number" min={1} value={ruleThreshold} onChange={(e) => setRuleThreshold(e.target.value)} className="flex-1 min-w-0 px-3 py-2 text-xs font-mono border uk-border uk-surface rounded-md" />
          </div>
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium uk-accent-btn rounded-md cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            Tambah Aturan
          </button>
        </form>

        {rules.length > 0 && (
          <div className="divide-y uk-border text-xs">
            {rules.map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{r.name}</span>
                  <span className="uk-muted ml-2 font-mono">
                    {r.pair ? `${r.pair} ` : ''}{r.kind} · {r.thresholdValue.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleAlertRule(uid, r.id, !r.enabled);
                      setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x)));
                    }}
                    className="px-2.5 py-1 border uk-border rounded cursor-pointer"
                  >
                    {r.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAlertRule(uid, r.id);
                      setRules((prev) => prev.filter((x) => x.id !== r.id));
                    }}
                    className="p-1 uk-muted hover:text-[#D93649] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Offline Draft Queue */}
      <section className="border uk-border uk-surface uk-card-pad space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold inline-flex items-center gap-2">
            <WifiOff className="w-4 h-4" />
            Antrean Draf Offline ({drafts.length})
          </h2>
          {drafts.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearOfflineDrafts();
                setDrafts([]);
              }}
              className="text-xs uk-muted underline cursor-pointer"
            >
              Bersihkan semua
            </button>
          )}
        </div>
        <p className="text-xs uk-muted">
          Transaksi yang dibuat saat luring disimpan sementara sebagai draf dan tidak pernah memengaruhi saldo utama sebelum Anda mengonfirmasi saat online.
        </p>
        {drafts.length > 0 && (
          <div className="divide-y uk-border text-xs">
            {drafts.map((d) => (
              <div key={d.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{d.description}</div>
                  <div className="uk-muted font-mono">{d.date} · {d.type} · {formatIDR(d.amount)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onCommitOfflineDraft(d);
                      setDrafts(removeOfflineDraft(d.id));
                    }}
                    className="px-3 py-1 uk-accent-btn rounded cursor-pointer"
                  >
                    Posting Sekarang
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrafts(removeOfflineDraft(d.id))}
                    className="px-2 py-1 border uk-border rounded cursor-pointer"
                  >
                    Buang
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Multi-Device Distribution Readiness */}
      <section className="border uk-border uk-surface uk-card-pad space-y-3">
        <h2 className="text-sm font-semibold inline-flex items-center gap-2">
          <Smartphone className="w-4 h-4" />
          Distribusi Multi-Perangkat
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { platform: 'Web & PWA', status: 'SIAP', note: 'Installable manifest, ikon, dan service worker aktif.' },
            { platform: 'Android APK / AAB', status: 'BLOCKED', note: 'Memerlukan Capacitor + Android SDK + keystore lokal di luar sandbox web.' },
            { platform: 'iOS App Store', status: 'BLOCKED', note: 'PWA Safari tersedia; kompilasi native memerlukan macOS & Xcode.' },
            { platform: 'Desktop (Tauri)', status: 'BLOCKED', note: 'Memerlukan Rust/Cargo; mode web fullscreen siap dipakai.' },
          ].map((item) => (
            <div key={item.platform} className="p-3 border uk-border uk-surface-muted space-y-1">
              <div className="font-semibold">{item.platform}</div>
              <div className="font-mono text-[11px] uk-muted">{item.status}</div>
              <p className="uk-muted">{item.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Open-Source Register & Creative Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 border uk-border uk-surface uk-card-pad space-y-3">
          <h2 className="text-sm font-semibold inline-flex items-center gap-2">
            <Layers className="w-4 h-4" />
            Daftar Dependensi Open-Source Terverifikasi
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b uk-border text-left uk-muted">
                  <th className="py-2 pr-3 font-medium">Paket</th>
                  <th className="py-2 pr-3 font-medium">Lisensi</th>
                  <th className="py-2 pr-3 font-medium">Peran</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y uk-border">
                {OSS_REGISTER.map((pkg) => (
                  <tr key={pkg.name}>
                    <td className="py-2 pr-3 font-mono font-medium">{pkg.name}</td>
                    <td className="py-2 pr-3 uk-muted">{pkg.license}</td>
                    <td className="py-2 pr-3 uk-muted">{pkg.role}</td>
                    <td className="py-2 font-mono text-[11px]">{pkg.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 border uk-border uk-surface uk-card-pad space-y-3">
          <h2 className="text-sm font-semibold">Matriks Riset Kreatif</h2>
          <p className="text-xs uk-muted">
            Prinsip orisinalitas: referensi publik dari Pinterest, Canva, Photoshop, Figma, X, dan Threads dipelajari untuk pola grid & tipografi tanpa menyalin aset berhak cipta.
          </p>
          <div className="divide-y uk-border text-xs">
            {DESIGN_PLATFORM_ADAPTERS.map((a) => (
              <div key={a.id} className="py-2.5">
                <div className="font-semibold">{a.name} · <span className="font-mono font-normal uk-muted">{a.integrationStatus}</span></div>
                <div className="uk-muted mt-0.5">{a.honestNote}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
