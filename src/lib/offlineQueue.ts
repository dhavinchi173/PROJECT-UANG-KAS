import type { OfflineDraftTx } from '../types/finance';

const DRAFT_KEY = 'uang_kas_offline_drafts_v2';

export function loadOfflineDrafts(): OfflineDraftTx[] {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineDraft(draft: Omit<OfflineDraftTx, 'id' | 'createdAtIso'>): OfflineDraftTx[] {
  const current = loadOfflineDrafts();
  const next: OfflineDraftTx[] = [
    {
      ...draft,
      id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAtIso: new Date().toISOString(),
    },
    ...current,
  ].slice(0, 50);
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
  } catch {
    // ignore quota
  }
  return next;
}

export function removeOfflineDraft(id: string): OfflineDraftTx[] {
  const next = loadOfflineDrafts().filter((d) => d.id !== id);
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearOfflineDrafts(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}
