import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns2,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  History,
  Image as ImageIcon,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { authFetch } from '../../lib/authFetch';
import {
  BUILT_IN_THEMES,
  CustomThemeSchema,
  DEFAULT_WIDGET_LAYOUT,
  FONT_PRESETS,
  THEME_MARKETPLACE,
  WORKSPACE_PRESETS,
  parseImportedThemeJson,
} from '../../lib/themeEngine';
import { MOTION_SPECS } from '../../lib/motionConfig';
import {
  DESIGN_PLATFORM_ADAPTERS,
  clearLocalBrandLogo,
  loadLocalBrandLogoDataUrl,
  saveLocalBrandLogoDataUrl,
  validateLocalBrandAsset,
} from '../../integrations/design/assetAdapters';
import {
  deleteStudioTheme,
  fetchStudioThemes,
  saveStudioTheme,
} from '../../services/v2Store';
import type {
  AnimationQuality,
  CustomThemeTokens,
  DashboardDensity,
  DesignProposalVersion,
  StudioThemeRecord,
  ThemePresetId,
  WidgetLayoutItem,
} from '../../types/finance';

const DESIGN_VERSIONS_KEY = 'uang_kas_design_versions_v4';

function loadDesignVersions(): DesignProposalVersion[] {
  try {
    const raw = localStorage.getItem(DESIGN_VERSIONS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveDesignVersions(versions: DesignProposalVersion[]) {
  try {
    localStorage.setItem(DESIGN_VERSIONS_KEY, JSON.stringify(versions.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0;
  const rgb = [0, 2, 4].map((i) => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

const WIDGET_LABELS: Record<string, string> = {
  summary_cards: 'Kartu Ringkasan Saldo & Arus Kas',
  daily_limit: 'Batas Pengeluaran Harian Aman',
  priorities: 'Daftar Prioritas & Peringatan',
  cashflow_chart: 'Grafik Arus Kas 6 Bulan',
  category_chart: 'Grafik Distribusi Pengeluaran',
  recent_transactions: 'Daftar Transaksi Terbaru',
  goals_preview: 'Ringkasan Target Tabungan',
};

interface StudioViewProps {
  uid: string;
  themePreset: ThemePresetId;
  customTokens: CustomThemeTokens;
  widgetLayout: WidgetLayoutItem[];
  density: DashboardDensity;
  sidebarCollapsed: boolean;
  animationQuality: AnimationQuality;
  onApplyStudio: (patch: {
    themePreset?: ThemePresetId;
    customTokens?: CustomThemeTokens;
    widgetLayout?: WidgetLayoutItem[];
    density?: DashboardDensity;
    sidebarCollapsed?: boolean;
    animationQuality?: AnimationQuality;
  }) => void;
  onBrandLogoChanged: (url: string | null) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function StudioView({
  uid,
  themePreset,
  customTokens,
  widgetLayout,
  density,
  sidebarCollapsed,
  animationQuality,
  onApplyStudio,
  onBrandLogoChanged,
  onNotify,
}: StudioViewProps) {
  const [tab, setTab] = useState<'workspace' | 'marketplace' | 'editor' | 'agent' | 'motion' | 'assets'>('workspace');
  const [draftTokens, setDraftTokens] = useState<CustomThemeTokens>(customTokens);
  const [themeName, setThemeName] = useState('Tema Kustom Saya');
  const [savedThemes, setSavedThemes] = useState<StudioThemeRecord[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(() => loadLocalBrandLogoDataUrl());
  const [marketFilter, setMarketFilter] = useState('Semua');

  // V4 Creative Design Agent state (isolated preview before applying)
  const [agentCommand, setAgentCommand] = useState('');
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentProposal, setAgentProposal] = useState<DesignProposalVersion | null>(null);
  const [designVersions, setDesignVersions] = useState<DesignProposalVersion[]>(() => loadDesignVersions());

  useEffect(() => {
    setDraftTokens(customTokens);
  }, [customTokens]);

  useEffect(() => {
    fetchStudioThemes(uid).then(setSavedThemes).catch(() => {});
  }, [uid]);

  const moveWidget = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= widgetLayout.length) return;
    const copy = [...widgetLayout];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onApplyStudio({ widgetLayout: copy });
  };

  const handleDropWidget = (targetIdx: number, e: DragEvent) => {
    e.preventDefault();
    if (dragIdx === null || dragIdx === targetIdx) return;
    const copy = [...widgetLayout];
    const [moved] = copy.splice(dragIdx, 1);
    copy.splice(targetIdx, 0, moved);
    onApplyStudio({ widgetLayout: copy });
    setDragIdx(null);
  };

  const updateWidget = (id: string, patch: Partial<WidgetLayoutItem>) => {
    onApplyStudio({
      widgetLayout: widgetLayout.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    });
  };

  const handleSaveThemeToCloud = async () => {
    if (!themeName.trim()) return;
    try {
      await saveStudioTheme(uid, {
        name: themeName.trim(),
        basePreset: 'custom',
        category: 'Custom',
        tokens: draftTokens,
        widgetLayout,
        density,
        schemaVersion: 2,
      });
      onApplyStudio({ themePreset: 'custom', customTokens: draftTokens });
      const list = await fetchStudioThemes(uid);
      setSavedThemes(list);
      onNotify(`Tema "${themeName.trim()}" disimpan dan diterapkan.`);
    } catch {
      onNotify('Gagal menyimpan tema kustom ke cloud.', 'error');
    }
  };

  const handleExportThemeJson = () => {
    const payload = JSON.stringify({ name: themeName, schemaVersion: 2, tokens: draftTokens }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uang-kas-theme-${themeName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'custom'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Konfigurasi tema JSON berhasil diunduh.');
  };

  const handleImportThemeJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = parseImportedThemeJson(text);
    if (!res.ok) {
      onNotify(res.error, 'error');
      return;
    }
    setDraftTokens(res.tokens);
    if (res.name) setThemeName(res.name);
    onApplyStudio({ themePreset: 'custom', customTokens: res.tokens });
    onNotify('Tema JSON berhasil diimpor dan diterapkan.');
    e.target.value = '';
  };

  const handleImportBrandAsset = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateLocalBrandAsset(file);
    if (!check.ok) {
      onNotify(check.error, 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.startsWith('data:image/')) {
        saveLocalBrandLogoDataUrl(dataUrl);
        setLogoPreview(dataUrl);
        onBrandLogoChanged(dataUrl);
        onNotify('Aset logo lokal berhasil diperbarui.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const categories = ['Semua', ...Array.from(new Set(THEME_MARKETPLACE.map((t) => t.category)))];
  const filteredTemplates =
    marketFilter === 'Semua'
      ? THEME_MARKETPLACE
      : THEME_MARKETPLACE.filter((t) => t.category === marketFilter);

  const handleGenerateDesignProposal = async () => {
    const trimmed = agentCommand.trim();
    if (trimmed.length < 4) {
      setAgentError('Tuliskan arahan desain minimal 4 karakter.');
      return;
    }
    setAgentBusy(true);
    setAgentError(null);
    try {
      const res = await authFetch('/api/ai/design-proposal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAgentError(data?.error || 'Design Agent gagal membuat proposal.');
        return;
      }
      const p = data?.proposal;
      const validTokens = CustomThemeSchema.safeParse(p?.tokens);
      if (!validTokens.success) {
        setAgentError('Proposal AI ditolak karena format token warna tidak valid.');
        return;
      }
      const proposal: DesignProposalVersion = {
        id: `dp-${Date.now()}`,
        command: trimmed,
        title: typeof p?.title === 'string' ? p.title.slice(0, 60) : 'Proposal Desain AI',
        rationale: typeof p?.rationale === 'string' ? p.rationale.slice(0, 400) : '',
        tokens: validTokens.data,
        density: p?.density === 'compact' ? 'compact' : 'comfortable',
        createdAtIso: new Date().toISOString(),
      };
      setAgentProposal(proposal);
    } catch {
      setAgentError('Tidak dapat terhubung ke layanan Design Agent saat ini.');
    } finally {
      setAgentBusy(false);
    }
  };

  const handleApplyProposal = (proposal: DesignProposalVersion) => {
    const currentSnapshot: DesignProposalVersion = {
      id: `snap-${Date.now() - 1}`,
      command: 'Snapshot sebelum perubahan AI',
      title: `Backup: ${BUILT_IN_THEMES[themePreset].label}`,
      rationale: 'Titik pemulihan otomatis sebelum proposal AI diterapkan.',
      tokens: themePreset === 'custom' ? customTokens : BUILT_IN_THEMES[themePreset].tokens,
      density,
      createdAtIso: new Date().toISOString(),
    };
    const nextVersions = [proposal, currentSnapshot, ...designVersions.filter((v) => v.id !== proposal.id)].slice(0, 12);
    setDesignVersions(nextVersions);
    saveDesignVersions(nextVersions);
    setDraftTokens(proposal.tokens);
    setThemeName(proposal.title);
    onApplyStudio({
      themePreset: 'custom',
      customTokens: proposal.tokens,
      density: proposal.density,
    });
    onNotify(`Proposal "${proposal.title}" diterapkan. Anda dapat melakukan rollback kapan saja.`);
  };

  const handleRollbackVersion = (version: DesignProposalVersion) => {
    const valid = CustomThemeSchema.safeParse(version.tokens);
    if (!valid.success) {
      onNotify('Versi tema tersimpan tidak valid.', 'error');
      return;
    }
    setDraftTokens(valid.data);
    setThemeName(version.title);
    onApplyStudio({
      themePreset: 'custom',
      customTokens: valid.data,
      density: version.density,
    });
    onNotify(`Tema dikembalikan ke "${version.title}".`);
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs uk-muted">Personal Workspace Designer · Tanpa Kode</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">UANG KAS Studio</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            onApplyStudio({
              themePreset: 'light',
              density: 'comfortable',
              widgetLayout: DEFAULT_WIDGET_LAYOUT,
              sidebarCollapsed: false,
            });
            onNotify('Tampilan dan tata letak dikembalikan ke default.');
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border uk-border uk-surface hover:opacity-85 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Default
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 border uk-border uk-surface-muted rounded-[var(--uk-radius)]">
        {[
          { id: 'workspace', label: 'Tata Letak & Widget' },
          { id: 'marketplace', label: 'Template Tema' },
          { id: 'editor', label: 'Editor Tema' },
          { id: 'agent', label: 'Design Agent AI' },
          { id: 'motion', label: 'Motion & Kepadatan' },
          { id: 'assets', label: 'Impor Aset Desain' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id ? 'uk-accent-btn' : 'uk-muted hover:opacity-90'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 1. Workspace Presets & Drag/Resize Widgets */}
      {tab === 'workspace' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Preset Ruang Kerja (7 Pilihan)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {WORKSPACE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onApplyStudio({
                      themePreset: preset.themePreset,
                      density: preset.density,
                      widgetLayout: preset.layout,
                    });
                    onNotify(`Preset "${preset.name}" diterapkan.`);
                  }}
                  className="text-left p-4 border uk-border uk-surface hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <div className="text-sm font-semibold">{preset.name}</div>
                  <p className="mt-1 text-xs uk-muted">{preset.desc}</p>
                  <div className="mt-2.5 text-[11px] uk-muted font-mono">
                    {BUILT_IN_THEMES[preset.themePreset].label} · {preset.density === 'compact' ? 'Rapat' : 'Lega'}
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="border uk-border uk-surface uk-card-pad space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Urutan, Ukuran & Tipe Grafik Widget Beranda</h2>
                <p className="text-xs uk-muted mt-0.5">
                  Seret baris (drag & drop) atau gunakan panah atas/bawah untuk menyusun ulang dasbor.
                </p>
              </div>
            </div>
            <div className="divide-y uk-border">
              {widgetLayout.map((item, idx) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDropWidget(idx, e)}
                  className={`py-3 flex flex-wrap items-center justify-between gap-3 ${
                    dragIdx === idx ? 'opacity-50' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-[200px]">
                    <GripVertical className="w-4 h-4 uk-muted cursor-grab shrink-0" />
                    <span className="text-xs font-mono uk-muted w-5">{String(idx + 1).padStart(2, '0')}</span>
                    <span className={`text-sm font-medium ${!item.visible ? 'line-through uk-muted' : ''}`}>
                      {WIDGET_LABELS[item.id] || item.id}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.id === 'cashflow_chart' && (
                      <select
                        value={item.chartType || 'bar'}
                        onChange={(e) => updateWidget(item.id, { chartType: e.target.value as 'bar' | 'area' })}
                        className="px-2.5 py-1.5 text-xs border uk-border uk-surface rounded-md"
                        aria-label="Tipe grafik arus kas"
                      >
                        <option value="bar">Grafik Batang</option>
                        <option value="area">Grafik Area</option>
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => updateWidget(item.id, { span: item.span === 2 ? 1 : 2 })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border uk-border rounded-md hover:opacity-80 cursor-pointer"
                    >
                      <Columns2 className="w-3.5 h-3.5" />
                      {item.span === 2 ? 'Lebar Penuh' : 'Setengah'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateWidget(item.id, { visible: !item.visible })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border uk-border rounded-md hover:opacity-80 cursor-pointer"
                    >
                      {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {item.visible ? 'Tampil' : 'Sembunyi'}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveWidget(idx, -1)}
                      className="p-1.5 border uk-border rounded-md disabled:opacity-30 cursor-pointer"
                      aria-label="Pindah ke atas"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === widgetLayout.length - 1}
                      onClick={() => moveWidget(idx, 1)}
                      className="p-1.5 border uk-border rounded-md disabled:opacity-30 cursor-pointer"
                      aria-label="Pindah ke bawah"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* 2. Theme Marketplace */}
      {tab === 'marketplace' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setMarketFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium border rounded-md cursor-pointer ${
                  marketFilter === cat ? 'uk-accent-btn border-transparent' : 'uk-border uk-surface uk-muted'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredTemplates.map((tpl) => (
              <div key={tpl.id} className="border uk-border uk-surface overflow-hidden flex flex-col">
                <div
                  className="h-24 p-3 flex flex-col justify-between border-b uk-border"
                  style={{ backgroundColor: tpl.tokens.canvas }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold" style={{ color: tpl.tokens.text }}>
                      Rp 12.500.000
                    </span>
                    <span
                      className="w-4 h-4 rounded-sm"
                      style={{ backgroundColor: tpl.tokens.accent }}
                    />
                  </div>
                  <div
                    className="h-8 border px-2 flex items-center text-[10px]"
                    style={{
                      backgroundColor: tpl.tokens.surface,
                      borderColor: tpl.tokens.border,
                      color: tpl.tokens.muted,
                      borderRadius: `${Math.min(8, tpl.tokens.radiusPx)}px`,
                    }}
                  >
                    {tpl.category}
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">{tpl.name}</div>
                    <p className="text-xs uk-muted mt-1">{tpl.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftTokens(tpl.tokens);
                        setThemeName(`${tpl.name} (Salinan)`);
                        onApplyStudio({
                          themePreset: 'custom',
                          customTokens: tpl.tokens,
                          density: tpl.density,
                        });
                        onNotify(`Template "${tpl.name}" diterapkan.`);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium uk-accent-btn rounded-md cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Terapkan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftTokens(tpl.tokens);
                        setThemeName(`${tpl.name} Custom`);
                        setTab('editor');
                      }}
                      className="px-2.5 py-1.5 text-xs border uk-border rounded-md hover:opacity-80 cursor-pointer"
                    >
                      Ubah
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Theme Editor */}
      {tab === 'editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 border uk-border uk-surface uk-card-pad space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-sm font-semibold inline-flex items-center gap-2">
                <Palette className="w-4 h-4" />
                Editor Token Tema
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportThemeJson}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border uk-border rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Ekspor JSON
                </button>
                <label className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border uk-border rounded-md cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Impor JSON
                  <input type="file" accept="application/json" onChange={handleImportThemeJson} className="hidden" />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium uk-muted mb-1">Nama Tema</label>
              <input
                type="text"
                maxLength={60}
                value={themeName}
                onChange={(e) => setThemeName(e.target.value)}
                className="w-full px-3 py-2 text-sm border uk-border uk-surface rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {([
                ['canvas', 'Latar Utama'],
                ['surface', 'Permukaan Kartu'],
                ['surfaceMuted', 'Latar Sekunder'],
                ['border', 'Garis Batas'],
                ['text', 'Teks Utama'],
                ['muted', 'Teks Sekunder'],
                ['accent', 'Aksen Utama'],
                ['accentText', 'Teks Tombol'],
              ] as const).map(([key, label]) => (
                <label key={key} className="text-xs space-y-1.5">
                  <span className="uk-muted block">{label}</span>
                  <div className="flex items-center gap-2 border uk-border rounded-md p-1.5">
                    <input
                      type="color"
                      value={draftTokens[key]}
                      onChange={(e) => setDraftTokens((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="w-6 h-6 border-0 bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-[11px]">{draftTokens[key]}</span>
                  </div>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="block text-xs uk-muted mb-1">Preset Tipografi</label>
                <select
                  value={draftTokens.fontPreset}
                  onChange={(e) => setDraftTokens((p) => ({ ...p, fontPreset: e.target.value as CustomThemeTokens['fontPreset'] }))}
                  className="w-full px-3 py-2 text-xs border uk-border uk-surface rounded-md"
                >
                  {Object.entries(FONT_PRESETS).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs uk-muted mb-1">Sudut Kartu ({draftTokens.radiusPx}px)</label>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={draftTokens.radiusPx}
                  onChange={(e) => setDraftTokens((p) => ({ ...p, radiusPx: Number(e.target.value) }))}
                  className="w-full mt-2 accent-[#6D001A]"
                />
              </div>
              <div>
                <label className="block text-xs uk-muted mb-1">Bayangan</label>
                <select
                  value={draftTokens.shadowStyle}
                  onChange={(e) => setDraftTokens((p) => ({ ...p, shadowStyle: e.target.value as CustomThemeTokens['shadowStyle'] }))}
                  className="w-full px-3 py-2 text-xs border uk-border uk-surface rounded-md"
                >
                  <option value="flat">Datar (Editorial)</option>
                  <option value="subtle">Halus</option>
                  <option value="elevated">Menonjol</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={draftTokens.isDarkBase}
                onChange={(e) => setDraftTokens((p) => ({ ...p, isDarkBase: e.target.checked }))}
                className="accent-[#6D001A]"
              />
              Gunakan basis mode gelap (untuk ikon & grafik adaptif)
            </label>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onApplyStudio({ themePreset: 'custom', customTokens: draftTokens });
                  onNotify('Pratinjau tema kustom diterapkan.');
                }}
                className="px-4 py-2 text-xs font-medium border uk-border rounded-md cursor-pointer"
              >
                Terapkan Langsung
              </button>
              <button
                type="button"
                onClick={handleSaveThemeToCloud}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium uk-accent-btn rounded-md cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan ke Cloud
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            {/* Live Preview */}
            <div
              className="p-5 border"
              style={{
                backgroundColor: draftTokens.canvas,
                borderColor: draftTokens.border,
                color: draftTokens.text,
                borderRadius: `${draftTokens.radiusPx}px`,
              }}
            >
              <div className="text-xs mb-3" style={{ color: draftTokens.muted }}>Pratinjau Langsung</div>
              <div
                className="p-4 border space-y-3"
                style={{
                  backgroundColor: draftTokens.surface,
                  borderColor: draftTokens.border,
                  borderRadius: `${draftTokens.radiusPx}px`,
                }}
              >
                <div className="text-xs" style={{ color: draftTokens.muted }}>Total Saldo Likuid</div>
                <div className="text-2xl font-bold font-mono tabular-nums">Rp 24.500.000</div>
                <button
                  type="button"
                  className="px-3.5 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: draftTokens.accent,
                    color: draftTokens.accentText,
                    borderRadius: `${Math.max(4, draftTokens.radiusPx - 2)}px`,
                  }}
                >
                  Catat Transaksi
                </button>
              </div>
            </div>

            {savedThemes.length > 0 && (
              <div className="border uk-border uk-surface uk-card-pad space-y-2.5">
                <h3 className="text-xs font-semibold">Tema Tersimpan Anda</h3>
                {savedThemes.map((st) => (
                  <div key={st.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b uk-border last:border-b-0">
                    <span className="font-medium truncate">{st.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setDraftTokens(st.tokens);
                          onApplyStudio({ themePreset: 'custom', customTokens: st.tokens, density: st.density });
                          onNotify(`Tema "${st.name}" dimuat.`);
                        }}
                        className="px-2.5 py-1 border uk-border rounded cursor-pointer"
                      >
                        Pakai
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteStudioTheme(uid, st.id);
                          setSavedThemes((prev) => prev.filter((x) => x.id !== st.id));
                        }}
                        className="p-1 uk-muted hover:text-[#D93649] cursor-pointer"
                        aria-label="Hapus tema"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3b. V4 Creative Design Agent (Isolated Proposal & Rollback) */}
      {tab === 'agent' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <section className="border uk-border uk-surface uk-card-pad space-y-4">
              <div>
                <h2 className="text-sm font-semibold inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#F06432]" />
                  Creative Design Agent (Proposal Terisolasi)
                </h2>
                <p className="text-xs uk-muted mt-1 leading-relaxed">
                  Ketik arahan visual dalam Bahasa Indonesia. AI hanya mengusulkan token palet warna, tipografi, dan kepadatan — tidak pernah mengubah kode sumber atau menerapkan perubahan tanpa persetujuan Anda.
                </p>
              </div>

              <div className="space-y-2">
                <textarea
                  rows={3}
                  maxLength={300}
                  value={agentCommand}
                  onChange={(e) => setAgentCommand(e.target.value)}
                  placeholder="Contoh: Tema editorial kertas hangat dengan kontras tinggi dan aksen oranye fintech yang tajam..."
                  className="w-full px-3 py-2.5 text-sm border uk-border uk-surface rounded-md focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Editorial kertas hangat aksen oranye tegas',
                    'Terminal gelap Bloomberg kontras tinggi',
                    'Minimalis Jepang tenang sudut tajam 4px',
                    'Burgundy institusional elegan dengan emas',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => setAgentCommand(prompt)}
                      className="px-2.5 py-1 text-[11px] border uk-border uk-surface-muted hover:opacity-85 rounded-md cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>

              {agentError && (
                <p className="text-xs text-[#B9382A] font-medium">{agentError}</p>
              )}

              <button
                type="button"
                disabled={agentBusy || agentCommand.trim().length < 4}
                onClick={handleGenerateDesignProposal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uk-accent-btn rounded-md disabled:opacity-50 cursor-pointer"
              >
                {agentBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {agentBusy ? 'Menyusun Proposal...' : 'Buat Proposal Desain'}
              </button>
            </section>

            {/* Version History & 1-click Rollback */}
            <section className="border uk-border uk-surface uk-card-pad space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold inline-flex items-center gap-2">
                  <History className="w-4 h-4 uk-muted" />
                  Riwayat Versi & Rollback ({designVersions.length})
                </h3>
                {designVersions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDesignVersions([]);
                      saveDesignVersions([]);
                      onNotify('Riwayat versi lokal dibersihkan.');
                    }}
                    className="text-[11px] uk-muted hover:text-[#B9382A] cursor-pointer"
                  >
                    Bersihkan
                  </button>
                )}
              </div>
              {designVersions.length === 0 ? (
                <p className="text-xs uk-muted">
                  Belum ada riwayat proposal diterapkan. Setiap penerapan otomatis menyimpan backup untuk rollback 1 klik.
                </p>
              ) : (
                <div className="divide-y uk-border">
                  {designVersions.map((ver) => (
                    <div key={ver.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{ver.title}</div>
                        <div className="text-[11px] uk-muted truncate">
                          {ver.command} · {new Date(ver.createdAtIso).toLocaleDateString('id-ID')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRollbackVersion(ver)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border uk-border rounded-md hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Rollback
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Isolated Preview Card */}
          <div className="lg:col-span-5">
            {!agentProposal ? (
              <div className="border border-dashed uk-border uk-surface-muted uk-card-pad text-center space-y-2">
                <Palette className="w-6 h-6 uk-muted mx-auto" />
                <div className="text-xs font-semibold">Area Pratinjau Terisolasi</div>
                <p className="text-[11px] uk-muted">
                  Proposal dari Design Agent akan tampil di sini lengkap dengan rasio kontras teks sebelum diterapkan ke seluruh aplikasi.
                </p>
              </div>
            ) : (() => {
              const t = agentProposal.tokens;
              const textContrast = contrastRatio(t.text, t.surface);
              const accentContrast = contrastRatio(t.accentText, t.accent);
              const fontSpec = FONT_PRESETS[t.fontPreset] ?? FONT_PRESETS.archivo_inter;
              return (
                <div className="border uk-border uk-surface uk-card-pad space-y-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase uk-muted">Proposal Menunggu Persetujuan</div>
                    <h3 className="text-sm font-bold mt-0.5">{agentProposal.title}</h3>
                    {agentProposal.rationale && (
                      <p className="text-xs uk-muted mt-1 leading-relaxed">{agentProposal.rationale}</p>
                    )}
                  </div>

                  {/* Mock preview card rendered strictly in isolated styles */}
                  <div
                    className="p-4 border space-y-3"
                    style={{
                      backgroundColor: t.canvas,
                      borderColor: t.border,
                      color: t.text,
                      borderRadius: `${t.radiusPx}px`,
                      fontFamily: fontSpec.body,
                    }}
                  >
                    <div
                      className="p-3.5 border space-y-2"
                      style={{
                        backgroundColor: t.surface,
                        borderColor: t.border,
                        borderRadius: `${t.radiusPx}px`,
                      }}
                    >
                      <div className="text-[11px]" style={{ color: t.muted }}>Saldo Terverifikasi (Simulasi Pratinjau)</div>
                      <div
                        className="text-xl font-bold font-mono tabular-nums"
                        style={{ fontFamily: fontSpec.display }}
                      >
                        Rp 12.500.000
                      </div>
                      <button
                        type="button"
                        className="px-3 py-1.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: t.accent,
                          color: t.accentText,
                          borderRadius: `${Math.max(2, t.radiusPx - 2)}px`,
                        }}
                      >
                        Tombol Aksi Utama
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[t.canvas, t.surface, t.border, t.accent].map((hex, i) => (
                        <div key={i} className="text-[10px] font-mono text-center">
                          <div className="h-5 border" style={{ backgroundColor: hex, borderColor: t.border }} />
                          <div className="mt-0.5 truncate">{hex}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono border-t uk-border pt-3">
                    <div>
                      <span className="uk-muted block">Kontras Teks</span>
                      <span className={textContrast >= 4.5 ? 'text-[#287A52] font-semibold' : 'text-[#B9382A] font-semibold'}>
                        {textContrast}:1 {textContrast >= 4.5 ? '(AA+)' : '(Rendah)'}
                      </span>
                    </div>
                    <div>
                      <span className="uk-muted block">Kontras Tombol</span>
                      <span className={accentContrast >= 4.5 ? 'text-[#287A52] font-semibold' : 'text-[#B9382A] font-semibold'}>
                        {accentContrast}:1 {accentContrast >= 4.5 ? '(AA+)' : '(Rendah)'}
                      </span>
                    </div>
                    <div>
                      <span className="uk-muted block">Sudut / Kepadatan</span>
                      <span>{t.radiusPx}px · {agentProposal.density === 'compact' ? 'Rapat' : 'Lega'}</span>
                    </div>
                    <div>
                      <span className="uk-muted block">Font Preset</span>
                      <span className="truncate block">{t.fontPreset}</span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyProposal(agentProposal)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold uk-accent-btn rounded-md cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Terapkan Proposal
                    </button>
                    <button
                      type="button"
                      onClick={() => setAgentProposal(null)}
                      className="px-3 py-2 text-xs border uk-border rounded-md cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* 4. Motion & Density */}
      {tab === 'motion' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="border uk-border uk-surface uk-card-pad space-y-3">
            <h2 className="text-sm font-semibold">Kualitas Animasi (Motion Engine)</h2>
            <p className="text-xs uk-muted">
              Secara otomatis menghormati preferensi reduced-motion pada sistem operasi perangkat Anda.
            </p>
            <div className="space-y-2 pt-1">
              {(Object.keys(MOTION_SPECS) as AnimationQuality[]).map((key) => {
                const spec = MOTION_SPECS[key];
                const active = animationQuality === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      onApplyStudio({ animationQuality: key });
                      onNotify(`Kualitas animasi diatur ke ${spec.label}.`);
                    }}
                    className={`w-full text-left p-3 border rounded-md transition-colors cursor-pointer ${
                      active ? 'uk-accent-btn border-transparent' : 'uk-border hover:opacity-85'
                    }`}
                  >
                    <div className="text-xs font-semibold">{spec.label}</div>
                    <div className={`text-[11px] mt-0.5 ${active ? 'opacity-85' : 'uk-muted'}`}>{spec.desc}</div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="border uk-border uk-surface uk-card-pad space-y-5">
            <div>
              <h2 className="text-sm font-semibold">Kepadatan Dasbor</h2>
              <div className="mt-3 flex gap-2">
                {([
                  { id: 'comfortable', label: 'Nyaman (Comfortable)' },
                  { id: 'compact', label: 'Rapat (Compact)' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onApplyStudio({ density: opt.id })}
                    className={`px-4 py-2 text-xs font-medium border rounded-md cursor-pointer ${
                      density === opt.id ? 'uk-accent-btn border-transparent' : 'uk-border'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t uk-border">
              <h2 className="text-sm font-semibold">Lebar Sidebar Navigasi</h2>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => onApplyStudio({ sidebarCollapsed: false })}
                  className={`px-4 py-2 text-xs font-medium border rounded-md cursor-pointer ${!sidebarCollapsed ? 'uk-accent-btn border-transparent' : 'uk-border'}`}
                >
                  Normal (240px)
                </button>
                <button
                  type="button"
                  onClick={() => onApplyStudio({ sidebarCollapsed: true })}
                  className={`px-4 py-2 text-xs font-medium border rounded-md cursor-pointer ${sidebarCollapsed ? 'uk-accent-btn border-transparent' : 'uk-border'}`}
                >
                  Ringkas (68px)
                </button>
              </div>
            </div>

            <div className="pt-3 border-t uk-border">
              <h2 className="text-sm font-semibold">Preset Tema Cepat (6 Pilihan)</h2>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(Object.keys(BUILT_IN_THEMES) as ThemePresetId[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onApplyStudio({ themePreset: key })}
                    className={`px-3 py-2 text-xs text-left border rounded-md cursor-pointer ${
                      themePreset === key ? 'uk-accent-btn border-transparent' : 'uk-border'
                    }`}
                  >
                    {BUILT_IN_THEMES[key].label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 5. Design Import Adapters */}
      {tab === 'assets' && (
        <div className="space-y-6">
          <section className="border uk-border uk-surface uk-card-pad space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold inline-flex items-center gap-2">
                  <ImageIcon className="w-4 h-4" />
                  Aset Brand Lokal (Canva / Photoshop / Figma Export)
                </h2>
                <p className="text-xs uk-muted mt-0.5">
                  Unggah ekspor PNG, JPG, WebP, atau SVG (maks 1,5 MB) untuk mengganti lambang visual lokal pada browser ini.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium uk-accent-btn rounded-md cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Unggah Logo
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={handleImportBrandAsset} className="hidden" />
                </label>
                {logoPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      clearLocalBrandLogo();
                      setLogoPreview(null);
                      onBrandLogoChanged(null);
                      onNotify('Logo dikembalikan ke default UANG KAS.');
                    }}
                    className="px-3 py-2 text-xs border uk-border rounded-md cursor-pointer"
                  >
                    Reset Logo
                  </button>
                )}
              </div>
            </div>
            {logoPreview && (
              <div className="flex items-center gap-3 pt-2 border-t uk-border">
                <img src={logoPreview} alt="Pratinjau logo kustom" className="w-10 h-10 object-contain rounded border uk-border p-1" />
                <span className="text-xs uk-muted">Logo kustom aktif tersimpan aman di penyimpanan lokal perangkat ini.</span>
              </div>
            )}
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {DESIGN_PLATFORM_ADAPTERS.map((ad) => (
              <div key={ad.id} className="border uk-border uk-surface uk-card-pad space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{ad.name}</h3>
                  <span className="text-[11px] font-mono uk-muted">{ad.integrationStatus}</span>
                </div>
                <p className="text-xs uk-muted">{ad.honestNote}</p>
                <div className="text-[11px] uk-muted pt-1">
                  Format didukung: {ad.supportedFormats.join(' · ')}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
