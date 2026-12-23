import { useEffect, useRef, useState } from 'react';
import { BookPlus, Bot, Send, Sparkles, Square, Trash2, Volume2 } from 'lucide-react';
import { authFetch } from '../lib/authFetch';
import { formatIDR, type FinancialSummary } from '../lib/financialEngine';
import { clearAiMessages, saveAiMessage } from '../services/financeStore';
import { logAiUsage, saveResearchNote } from '../services/v2Store';
import { AI_AGENT_REGISTRY, ORCHESTRATOR_PIPELINE } from '../integrations/ai/agents/registry';
import { speakBriefingText, stopSpeaking } from '../integrations/ai/providers/adapters';
import { AiProcessingBanner } from './motion/MotionPrimitives';
import type {
  AiMessage,
  AiRecommendationItem,
  AiSpecialist,
  AnimationQuality,
  Budget,
  FxRatesResponse,
  SavingsGoal,
  SavingsGroup,
  StructuredAiAdvice,
  UserProfile,
} from '../types/finance';

interface AiAssistantViewProps {
  uid: string;
  profile: UserProfile;
  summary: FinancialSummary;
  goals: SavingsGoal[];
  budgets: Budget[];
  messages: AiMessage[];
  fxRates?: FxRatesResponse | null;
  sharedGroups?: SavingsGroup[];
  animationQuality?: AnimationQuality;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const SUGGESTED_QUESTIONS = [
  'Bagaimana kondisi arus kas saya bulan ini?',
  'Kategori apa yang paling banyak menghabiskan uang?',
  'Berapa jumlah tabungan yang realistis untuk saya?',
  'Apa prioritas keuangan yang harus saya perbaiki?',
];

const SPECIALISTS: Array<{ id: AiSpecialist; label: string }> = [
  { id: 'auto', label: 'Otomatis' },
  { id: 'cashflow', label: 'Arus Kas' },
  { id: 'savings', label: 'Tabungan' },
  { id: 'budget', label: 'Anggaran' },
  { id: 'forecast', label: 'Proyeksi' },
  { id: 'fx', label: 'Kurs FX' },
  { id: 'market', label: 'Pasar Global' },
  { id: 'education', label: 'Edukasi' },
];

export function AiAssistantView({
  uid,
  profile,
  summary,
  goals,
  budgets,
  messages,
  fxRates,
  sharedGroups = [],
  animationQuality = 'standard',
  onNotify,
}: AiAssistantViewProps) {
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [recs, setRecs] = useState<AiRecommendationItem[] | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(false);

  // Orchestrator state
  const [specialist, setSpecialist] = useState<AiSpecialist>('auto');
  const [orchPrompt, setOrchPrompt] = useState('Susun analisis 7 bagian & 3 skenario tabungan 6 bulan dari data saya.');
  const [advice, setAdvice] = useState<StructuredAiAdvice | null>(null);
  const [loadingOrch, setLoadingOrch] = useState(false);
  const [showAgents, setShowAgents] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const buildSnapshot = () => ({
    monthKey: summary.monthKey,
    totalBalance: summary.totalBalance,
    liquidBalance: summary.liquidBalance,
    monthlyIncome: summary.monthlyIncome,
    monthlyExpense: summary.monthlyExpense,
    monthlyEssentialExpense: summary.monthlyEssentialExpense,
    monthlyNetCashFlow: summary.monthlyNetCashFlow,
    savingsRate: summary.savingsRate,
    postedTxCount: summary.postedTxCount,
    topCategories: summary.categoryBreakdown.slice(0, 6).map((c) => ({
      name: c.name,
      amount: c.amount,
      share: c.share,
    })),
    goalsSummary: goals.slice(0, 6).map((g) => ({
      name: g.name,
      current: g.currentAmount,
      target: g.targetAmount,
      targetDate: g.targetDate,
    })),
    budgetSummary: budgets
      .filter((b) => b.monthKey === summary.monthKey)
      .slice(0, 8)
      .map((b) => ({
        name: b.name,
        limit: b.limitAmount,
        spent: b.categoryName
          ? summary.categoryBreakdown.find((c) => c.name === b.categoryName)?.amount || 0
          : summary.monthlyExpense,
      })),
    savingsStrategy: profile.savingsStrategy,
    fxContext: fxRates?.rates.IDR
      ? `USD/IDR=${Math.round(fxRates.rates.IDR)}, USD/JPY=${fxRates.rates.JPY?.toFixed(2) || '-'} (${fxRates.status})`
      : undefined,
    sharedSavingsContext:
      sharedGroups.length > 0
        ? `${sharedGroups.length} grup aktif, total saldo disetujui tercatat.`
        : undefined,
  });

  const handleAsk = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || sending) return;
    setQuestion('');
    setSending(true);
    try {
      await saveAiMessage(uid, 'user', clean);
      const history = messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
      const res = await authFetch('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({
          question: clean,
          history,
          snapshot: buildSnapshot(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mendapatkan analisis AI.');
      await saveAiMessage(uid, 'assistant', data.answer);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Asisten AI belum dapat menjawab.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleGenerateRecs = async () => {
    setLoadingRecs(true);
    try {
      const res = await authFetch('/api/ai/recommendations', {
        method: 'POST',
        body: JSON.stringify({ snapshot: buildSnapshot() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membuat rekomendasi.');
      setRecs(data.recommendations || []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat rekomendasi AI.', 'error');
    } finally {
      setLoadingRecs(false);
    }
  };

  const handleOrchestrate = async () => {
    if (!orchPrompt.trim() || loadingOrch) return;
    setLoadingOrch(true);
    try {
      const res = await authFetch('/api/ai/orchestrate', {
        method: 'POST',
        body: JSON.stringify({
          specialist,
          prompt: orchPrompt.trim(),
          snapshot: buildSnapshot(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menjalankan orchestrator AI.');
      setAdvice(data.advice || null);
      void logAiUsage(uid, {
        agentId: specialist,
        provider: 'gemini-helium',
        dataScope: `snapshot:${summary.monthKey}`,
        status: 'ok',
      });
      onNotify('Analisis terstruktur 7 bagian selesai.');
    } catch (err) {
      void logAiUsage(uid, {
        agentId: specialist,
        provider: 'gemini-helium',
        dataScope: `snapshot:${summary.monthKey}`,
        status: 'error',
      });
      onNotify(err instanceof Error ? err.message : 'Gagal memproses analisis spesialis.', 'error');
    } finally {
      setLoadingOrch(false);
    }
  };

  const handleSaveAdviceToNotebook = async () => {
    if (!advice || savingNote) return;
    setSavingNote(true);
    try {
      await saveResearchNote(uid, {
        title: `${advice.specialist} — ${summary.monthKey}`,
        category: specialist === 'fx' ? 'fx' : specialist === 'market' ? 'market' : specialist === 'cashflow' ? 'cashflow' : specialist === 'education' ? 'education' : 'savings',
        agentId: specialist,
        period: summary.monthKey,
        summary: advice.summary,
        verifiedFacts: advice.verifiedFacts,
        calculatedMetrics: advice.calculatedMetrics,
        estimates: advice.estimates,
        risks: advice.risksAndConstraints,
        recommendations: advice.actionPlan,
        sources: fxRates?.sourceDate
          ? [{ label: fxRates.provider, url: 'https://www.frankfurter.app/', verification: 'VERIFIED', timestamp: fxRates.sourceDate }]
          : [],
        tags: [specialist, summary.monthKey, 'ai-advisor'],
        confidence: advice.confidence,
        modelVersion: 'gemini-helium',
      });
      onNotify('Analisis berhasil disimpan ke Research Notebook.');
    } catch {
      onNotify('Gagal menyimpan ke Research Notebook.', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleToggleSpeak = () => {
    if (!advice) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const text = `${advice.specialist}. ${advice.summary}. Rencana aksi: ${advice.actionPlan.join('. ')}`;
    const res = speakBriefingText(text, { lang: 'id-ID', onEnd: () => setSpeaking(false) });
    if (!res.supported) {
      onNotify('Browser Anda tidak mendukung pemutaran suara lokal.', 'error');
      return;
    }
    setSpeaking(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Kecerdasan Finansial · Orchestrator Multi-Spesialis · Berbasis Data Nyata
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#171614] dark:text-white">
            AI Financial Advisor
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateRecs}
            disabled={loadingRecs}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#6D001A] hover:bg-[#520014] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loadingRecs ? 'Menyusun...' : 'Buat Rekomendasi'}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => clearAiMessages(uid).then(() => onNotify('Riwayat chat dibersihkan.'))}
              className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-[#E11D48] cursor-pointer"
              aria-label="Hapus riwayat chat"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Multi-Specialist Orchestrator Panel */}
      <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#6D001A] dark:text-rose-400" />
            <h2 className="text-sm font-semibold">Analisis Spesialis 7 Bagian & Simulator 3 Skenario</h2>
          </div>
          <span className="text-[11px] text-neutral-500">Keluaran proyeksi ditandai ESTIMASI</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SPECIALISTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSpecialist(s.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                specialist === s.id
                  ? 'border-[#6D001A] bg-[#FDF2F4] dark:bg-[#6D001A]/20 text-[#6D001A] dark:text-rose-300'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={orchPrompt}
            onChange={(e) => setOrchPrompt(e.target.value)}
            placeholder="Fokus analisis untuk spesialis AI..."
            className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
          />
          <button
            type="button"
            disabled={loadingOrch}
            onClick={handleOrchestrate}
            className="px-4 py-2 rounded-lg bg-[#171614] dark:bg-neutral-800 hover:opacity-90 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {loadingOrch ? 'Menganalisis...' : 'Jalankan Spesialis'}
          </button>
        </div>

        {loadingOrch && (
          <AiProcessingBanner
            active
            quality={animationQuality}
            stageLabel="Orchestrator memvalidasi snapshot terotorisasi & menyusun 7 bagian laporan..."
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] uk-muted pt-1">
          <span>Alur: {ORCHESTRATOR_PIPELINE.join(' → ')}</span>
          <button
            type="button"
            onClick={() => setShowAgents((v) => !v)}
            className="underline cursor-pointer"
          >
            {showAgents ? 'Sembunyikan 10 Agen' : 'Lihat 10 Agen Spesialis'}
          </button>
        </div>

        {showAgents && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2">
            {AI_AGENT_REGISTRY.map((ag) => (
              <button
                key={ag.id}
                type="button"
                onClick={() => {
                  setSpecialist(ag.backendSpecialist);
                  setShowAgents(false);
                  onNotify(`Fokus diarahkan ke ${ag.name}.`);
                }}
                className="text-left p-3 border uk-border uk-surface-muted rounded-md hover:opacity-85 cursor-pointer"
              >
                <div className="text-[10px] font-mono uk-muted">Agen {ag.number}</div>
                <div className="text-xs font-semibold mt-0.5 leading-snug">{ag.name}</div>
                <p className="text-[10px] uk-muted mt-1 line-clamp-2">{ag.scope}</p>
              </button>
            ))}
          </div>
        )}

        {advice && (
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold">{advice.specialist}</div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-medium text-[#6D001A] dark:text-rose-300">
                  Keyakinan: {advice.confidence}
                </span>
                <button
                  type="button"
                  onClick={handleToggleSpeak}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border uk-border rounded-md cursor-pointer"
                >
                  {speaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  {speaking ? 'Hentikan' : 'Baca Suara'}
                </button>
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={handleSaveAdviceToNotebook}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium uk-accent-btn rounded-md cursor-pointer disabled:opacity-50"
                >
                  <BookPlus className="w-3 h-3" />
                  {savingNote ? 'Menyimpan...' : 'Simpan ke Notebook'}
                </button>
              </div>
            </div>
            <p className="text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed">{advice.summary}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-[#171614] space-y-1.5">
                <div className="font-semibold">1. Fakta Terverifikasi</div>
                <ul className="list-disc pl-4 space-y-0.5 text-neutral-600 dark:text-neutral-300">
                  {advice.verifiedFacts.map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-[#171614] space-y-1.5">
                <div className="font-semibold">2. Metrik Terhitung</div>
                <ul className="list-disc pl-4 space-y-0.5 text-neutral-600 dark:text-neutral-300">
                  {advice.calculatedMetrics.map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className="p-3.5 rounded-lg bg-[#F1E8D5]/45 dark:bg-[#171614] space-y-1.5">
                <div className="font-semibold">3. Estimasi (Proyeksi Bersyarat)</div>
                <ul className="list-disc pl-4 space-y-0.5 text-neutral-700 dark:text-neutral-300">
                  {advice.estimates.map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-[#171614] space-y-1.5">
                <div className="font-semibold">4. Risiko & Kendala</div>
                <ul className="list-disc pl-4 space-y-0.5 text-neutral-600 dark:text-neutral-300">
                  {advice.risksAndConstraints.map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className="md:col-span-2 p-3.5 rounded-lg bg-neutral-50 dark:bg-[#171614] space-y-1.5">
                <div className="font-semibold">5. Rencana Aksi Praktis</div>
                <ul className="list-disc pl-4 space-y-0.5 text-neutral-600 dark:text-neutral-300">
                  {advice.actionPlan.map((x, i) => <li key={i}>{x}</li>)}
                </ul>
                <p className="pt-2 text-[11px] text-neutral-500">
                  <strong>6. Asumsi:</strong> {advice.assumptions}
                </p>
              </div>
            </div>

            {advice.scenarios && advice.scenarios.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold">7. Simulator 3 Skenario Tabungan (ESTIMASI 6 Bulan)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {advice.scenarios.map((sc) => (
                    <div key={sc.name} className="rounded-lg border border-neutral-200 dark:border-neutral-700 p-3.5 text-xs space-y-1">
                      <div className="font-semibold text-[#6D001A] dark:text-rose-300">{sc.name}</div>
                      <div className="font-mono font-bold tabular-nums">{formatIDR(sc.monthlySavingsIDR)} / bln</div>
                      <div className="text-[11px] font-mono tabular-nums text-neutral-500">
                        6 bln: {formatIDR(sc.projected6MonthsIDR)}
                      </div>
                      <p className="text-[11px] text-neutral-500 pt-1">{sc.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Structured Recommendations */}
      {recs && recs.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {recs.map((r, i) => (
            <div key={i} className="bg-white dark:bg-[#1F1E1B] border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <p className="text-[11px] text-[#6D001A] dark:text-rose-400 font-medium">
                  Keyakinan {r.confidence} · {r.timeHorizon}
                </p>
                <h2 className="mt-1.5 text-sm font-semibold">{r.title}</h2>
                <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  <strong>Situasi:</strong> {r.situation}
                </p>
                <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  <strong>Aksi:</strong> {r.suggestedAction}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 text-[11px] text-neutral-500 space-y-1">
                <p><strong>Data pendukung:</strong> {r.supportingData}</p>
                <p><strong>Asumsi:</strong> {r.assumptions}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Chat Container */}
      <div className="bg-white dark:bg-[#1F1E1B] border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col h-[480px]">
        <div className="px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400">
          Sumber data otoritatif tetap buku besar UANG KAS. Jawaban AI memisahkan fakta terverifikasi, metrik terhitung, estimasi, dan saran.
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium">Tanyakan apa saja tentang keuangan Anda</p>
              <p className="mt-1 text-xs text-neutral-500 max-w-md">
                Asisten hanya menerima ringkasan data keuangan terotorisasi milik Anda untuk bulan {summary.monthKey}.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2 max-w-xl">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleAsk(q)}
                    className="px-3.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-[#6D001A] hover:text-[#6D001A] dark:hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] md:max-w-[75%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#6D001A] text-white'
                      : 'bg-neutral-100 dark:bg-[#171614] text-[#171614] dark:text-neutral-100'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-xl px-4 py-3 text-xs text-neutral-500 bg-neutral-100 dark:bg-[#171614]">
                Sedang menganalisis data keuangan Anda...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(question);
          }}
          className="p-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center gap-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Tulis pertanyaan finansial Anda..."
            className="flex-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#171614] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#6D001A]"
          />
          <button
            type="submit"
            disabled={sending || !question.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#6D001A] hover:bg-[#520014] disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
      </div>
    </div>
  );
}
