import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, Download, GitCompare, Plus, Printer, Search, Trash2 } from 'lucide-react';
import {
  deleteResearchNote,
  fetchResearchNotes,
  saveResearchNote,
  updateResearchPersonalNote,
} from '../../services/v2Store';
import { getTodayJakarta } from '../../lib/financialEngine';
import type { ResearchNote } from '../../types/finance';

interface ResearchNotebookViewProps {
  uid: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

function escapeCsvCell(val: string): string {
  const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function ResearchNotebookView({ uid, onNotify }: ResearchNotebookViewProps) {
  const [notes, setNotes] = useState<ResearchNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [queryText, setQueryText] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftPersonal, setDraftPersonal] = useState('');

  // Quick manual note creation
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ResearchNote['category']>('savings');
  const [summary, setSummary] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchResearchNotes(uid);
      setNotes(list);
    } catch {
      onNotify('Gagal memuat catatan riset.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return notes.filter((n) => {
      if (catFilter !== 'all' && n.category !== catFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [notes, queryText, catFilter]);

  const selected = notes.find((n) => n.id === selectedId) || null;
  const comparePair = compareIds
    .map((id) => notes.find((n) => n.id === id))
    .filter((x): x is ResearchNote => Boolean(x));

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) return;
    try {
      await saveResearchNote(uid, {
        title: title.trim(),
        category,
        agentId: 'manual-note',
        period: getTodayJakarta().slice(0, 7),
        summary: summary.trim(),
        verifiedFacts: [],
        calculatedMetrics: [],
        estimates: [],
        risks: [],
        recommendations: [],
        sources: [],
        tags: tagsRaw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8),
        confidence: 'Sedang',
        modelVersion: 'user-authored',
      });
      setTitle('');
      setSummary('');
      setTagsRaw('');
      setShowCreate(false);
      await load();
      onNotify('Catatan riset berhasil disimpan ke Notebook.');
    } catch {
      onNotify('Gagal menyimpan catatan riset.', 'error');
    }
  };

  const handleExportCsv = () => {
    const header = ['Judul', 'Kategori', 'Periode', 'Agen', 'Keyakinan', 'Ringkasan', 'Tag'];
    const rows = filtered.map((n) =>
      [n.title, n.category, n.period, n.agentId, n.confidence, n.summary, n.tags.join('; ')]
        .map(escapeCsvCell)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uang-kas-research-notebook-${getTodayJakarta()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Arsip Research Notebook diekspor sebagai CSV.');
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 2 ? [prev[1], id] : [...prev, id],
    );
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <p className="text-xs uk-muted">Arsip Analisis Permanen · Sumber & Timestamp</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Research Notebook</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleExportCsv} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border uk-border uk-surface cursor-pointer">
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border uk-border uk-surface cursor-pointer">
            <Printer className="w-3.5 h-3.5" />
            Cetak PDF
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium uk-accent-btn rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Catatan Baru
          </button>
        </div>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="border uk-border uk-surface uk-card-pad space-y-3 no-print">
          <h2 className="text-sm font-semibold">Buat Catatan Riset Keuangan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul analisis" className="sm:col-span-2 px-3 py-2 text-xs border uk-border uk-surface rounded-md" />
            <select value={category} onChange={(e) => setCategory(e.target.value as ResearchNote['category'])} className="px-3 py-2 text-xs border uk-border uk-surface rounded-md">
              <option value="savings">Tabungan</option>
              <option value="cashflow">Arus Kas</option>
              <option value="fx">Nilai Tukar (FX)</option>
              <option value="macro">Makroekonomi</option>
              <option value="micro">Mikroekonomi</option>
              <option value="market">Pasar Global</option>
              <option value="education">Edukasi</option>
              <option value="briefing">Briefing Harian</option>
            </select>
          </div>
          <textarea required rows={3} maxLength={2000} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Ringkasan temuan, asumsi, dan rencana tindak lanjut..." className="w-full px-3 py-2 text-xs border uk-border uk-surface rounded-md" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="Tag dipisah koma (mis: USD/IDR, dana darurat)" className="flex-1 min-w-[200px] px-3 py-2 text-xs border uk-border uk-surface rounded-md" />
            <button type="submit" className="px-4 py-2 text-xs font-medium uk-accent-btn rounded-md cursor-pointer">
              Simpan
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 uk-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Cari judul, ringkasan, atau tag riset..."
            className="w-full pl-9 pr-3 py-2 text-xs border uk-border uk-surface rounded-md"
          />
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 text-xs border uk-border uk-surface rounded-md">
          <option value="all">Semua Kategori</option>
          <option value="cashflow">Arus Kas</option>
          <option value="savings">Tabungan</option>
          <option value="fx">Valas (FX)</option>
          <option value="macro">Makro</option>
          <option value="market">Pasar</option>
          <option value="briefing">Briefing</option>
        </select>
      </div>

      {/* Side-by-side comparison */}
      {comparePair.length === 2 && (
        <section className="border uk-border uk-surface uk-card-pad space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold inline-flex items-center gap-2">
              <GitCompare className="w-4 h-4" />
              Perbandingan 2 Laporan
            </h2>
            <button type="button" onClick={() => setCompareIds([])} className="text-xs uk-muted underline cursor-pointer">
              Tutup perbandingan
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {comparePair.map((item) => (
              <div key={item.id} className="p-4 border uk-border uk-surface-muted space-y-2 text-xs">
                <div className="font-semibold text-sm">{item.title}</div>
                <div className="uk-muted font-mono">{item.period} · {item.agentId} · Keyakinan: {item.confidence}</div>
                <p className="leading-relaxed">{item.summary}</p>
                {item.recommendations.length > 0 && (
                  <div>
                    <div className="font-semibold mt-2">Rekomendasi:</div>
                    <ul className="list-disc pl-4 space-y-0.5 uk-muted">
                      {item.recommendations.slice(0, 4).map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {loading ? (
        <div className="border uk-border uk-surface p-8 text-center text-xs uk-muted">Memuat arsip riset...</div>
      ) : filtered.length === 0 ? (
        <div className="border uk-border uk-surface p-10 text-center space-y-2">
          <BookOpen className="w-6 h-6 uk-muted mx-auto" />
          <div className="text-sm font-semibold">Belum ada analisis tersimpan</div>
          <p className="text-xs uk-muted max-w-md mx-auto">
            Simpan hasil analisis dari menu AI Advisor ke Research Notebook, atau tambahkan catatan riset manual di atas.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 divide-y uk-border border uk-surface overflow-hidden">
            {filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  setSelectedId(item.id);
                  setDraftPersonal(item.personalNotes || '');
                }}
                className={`p-4 cursor-pointer transition-colors ${selectedId === item.id ? 'uk-surface-muted' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{item.title}</div>
                    <div className="text-[11px] uk-muted font-mono mt-0.5">
                      {item.category} · {item.period} · {item.confidence}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCompare(item.id);
                    }}
                    className={`px-2 py-1 text-[10px] border rounded no-print cursor-pointer ${
                      compareIds.includes(item.id) ? 'uk-accent-btn border-transparent' : 'uk-border uk-muted'
                    }`}
                  >
                    Bandingkan
                  </button>
                </div>
                <p className="text-xs uk-muted mt-1.5 line-clamp-2">{item.summary}</p>
              </div>
            ))}
          </div>

          <div className="lg:col-span-7 border uk-border uk-surface uk-card-pad">
            {!selected ? (
              <p className="text-xs uk-muted py-12 text-center">Pilih salah satu catatan di kiri untuk melihat detail lengkap, sumber, dan catatan pribadi.</p>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">{selected.title}</h2>
                    <p className="uk-muted font-mono mt-0.5">
                      Agen: {selected.agentId} · Model: {selected.modelVersion} · Periode: {selected.period} · Keyakinan: {selected.confidence}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteResearchNote(uid, selected.id);
                      setSelectedId(null);
                      await load();
                      onNotify('Catatan riset dihapus.');
                    }}
                    className="p-2 uk-muted hover:text-[#D93649] no-print cursor-pointer"
                    aria-label="Hapus catatan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-sm leading-relaxed">{selected.summary}</p>

                {selected.verifiedFacts.length > 0 && (
                  <div>
                    <div className="font-semibold mb-1">Fakta Terverifikasi</div>
                    <ul className="list-disc pl-4 space-y-1 uk-muted">{selected.verifiedFacts.map((f, i) => <li key={i}>{f}</li>)}</ul>
                  </div>
                )}
                {selected.calculatedMetrics.length > 0 && (
                  <div>
                    <div className="font-semibold mb-1">Metrik Terhitung</div>
                    <ul className="list-disc pl-4 space-y-1 uk-muted">{selected.calculatedMetrics.map((f, i) => <li key={i}>{f}</li>)}</ul>
                  </div>
                )}
                {selected.estimates.length > 0 && (
                  <div>
                    <div className="font-semibold mb-1">Estimasi & Proyeksi</div>
                    <ul className="list-disc pl-4 space-y-1 uk-muted">{selected.estimates.map((f, i) => <li key={i}>{f}</li>)}</ul>
                  </div>
                )}
                {selected.risks.length > 0 && (
                  <div>
                    <div className="font-semibold mb-1">Risiko & Batasan</div>
                    <ul className="list-disc pl-4 space-y-1 uk-muted">{selected.risks.map((f, i) => <li key={i}>{f}</li>)}</ul>
                  </div>
                )}
                {selected.recommendations.length > 0 && (
                  <div>
                    <div className="font-semibold mb-1">Rekomendasi Praktis</div>
                    <ul className="list-disc pl-4 space-y-1 uk-muted">{selected.recommendations.map((f, i) => <li key={i}>{f}</li>)}</ul>
                  </div>
                )}

                {selected.sources.length > 0 && (
                  <div className="pt-2 border-t uk-border">
                    <div className="font-semibold mb-1">Sumber & Status Verifikasi</div>
                    <div className="space-y-1">
                      {selected.sources.map((s, i) => (
                        <div key={i} className="uk-muted font-mono">
                          [{s.verification}] {s.label} {s.timestamp ? `· ${s.timestamp}` : ''}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t uk-border space-y-2 no-print">
                  <label className="block font-semibold">Catatan Pribadi</label>
                  <textarea
                    rows={3}
                    value={draftPersonal}
                    onChange={(e) => setDraftPersonal(e.target.value)}
                    placeholder="Tambahkan evaluasi pribadi atau tindak lanjut aktual..."
                    className="w-full px-3 py-2 text-xs border uk-border uk-surface rounded-md"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await updateResearchPersonalNote(uid, selected.id, draftPersonal);
                      await load();
                      onNotify('Catatan pribadi diperbarui.');
                    }}
                    className="px-3.5 py-1.5 text-xs font-medium uk-accent-btn rounded-md cursor-pointer"
                  >
                    Simpan Catatan Pribadi
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
