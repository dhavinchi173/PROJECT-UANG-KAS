import type { AiProviderStatus } from '../../../types/finance';

export async function fetchProviderStatuses(): Promise<AiProviderStatus[]> {
  try {
    const res = await fetch('/api/providers/status');
    if (!res.ok) throw new Error('Status unavailable');
    const data = (await res.json()) as { providers?: AiProviderStatus[] };
    return Array.isArray(data.providers) ? data.providers : [];
  } catch {
    return [];
  }
}

/**
 * Opt-in browser Text-to-Speech helper for user-initiated briefings only.
 * Never automatically speaks private financial balances aloud.
 */
export function speakBriefingText(
  text: string,
  options?: { lang?: string; rate?: number; onEnd?: () => void },
): { supported: boolean; cancel: () => void } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { supported: false, cancel: () => {} };
  }
  window.speechSynthesis.cancel();
  const clean = text.replace(/[*#`]/g, '').slice(0, 1800);
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = options?.lang || 'id-ID';
  utter.rate = options?.rate ?? 1;
  utter.onend = () => options?.onEnd?.();
  utter.onerror = () => options?.onEnd?.();
  window.speechSynthesis.speak(utter);
  return {
    supported: true,
    cancel: () => window.speechSynthesis.cancel(),
  };
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
