import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AiUsageLog,
  AlertRule,
  ResearchNote,
  StudioThemeRecord,
} from '../types/finance';

// --- Financial Research Notebook ---
export async function fetchResearchNotes(uid: string): Promise<ResearchNote[]> {
  const path = `users/${uid}/research_notes`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(100),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResearchNote, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveResearchNote(
  uid: string,
  note: Omit<ResearchNote, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = `users/${uid}/research_notes`;
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      title: note.title.slice(0, 120),
      category: note.category,
      agentId: note.agentId.slice(0, 60),
      period: note.period.slice(0, 40),
      summary: note.summary.slice(0, 2000),
      verifiedFacts: note.verifiedFacts.slice(0, 15).map((s) => s.slice(0, 300)),
      calculatedMetrics: note.calculatedMetrics.slice(0, 15).map((s) => s.slice(0, 300)),
      estimates: note.estimates.slice(0, 15).map((s) => s.slice(0, 300)),
      risks: note.risks.slice(0, 15).map((s) => s.slice(0, 300)),
      recommendations: note.recommendations.slice(0, 15).map((s) => s.slice(0, 300)),
      sources: note.sources.slice(0, 12).map((s) => ({
        label: s.label.slice(0, 80),
        url: s.url.slice(0, 260),
        verification: s.verification,
        ...(s.timestamp ? { timestamp: s.timestamp.slice(0, 40) } : {}),
      })),
      tags: note.tags.slice(0, 10).map((t) => t.slice(0, 30)),
      confidence: note.confidence,
      modelVersion: note.modelVersion.slice(0, 60),
      personalNotes: (note.personalNotes || '').slice(0, 1500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function updateResearchPersonalNote(uid: string, noteId: string, personalNotes: string): Promise<void> {
  const path = `users/${uid}/research_notes/${noteId}`;
  try {
    await updateDoc(doc(db, path), {
      personalNotes: personalNotes.slice(0, 1500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function deleteResearchNote(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/research_notes/${noteId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

// --- Studio Saved Themes & Layouts ---
export async function fetchStudioThemes(uid: string): Promise<StudioThemeRecord[]> {
  const path = `users/${uid}/studio_themes`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('ownerId', '==', uid),
        orderBy('updatedAt', 'desc'),
        limit(40),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioThemeRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveStudioTheme(
  uid: string,
  item: Omit<StudioThemeRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = `users/${uid}/studio_themes`;
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      name: item.name.slice(0, 60),
      basePreset: item.basePreset,
      category: item.category.slice(0, 40),
      tokens: item.tokens,
      widgetLayout: item.widgetLayout.slice(0, 12),
      density: item.density,
      isFavorite: Boolean(item.isFavorite),
      schemaVersion: 2,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function deleteStudioTheme(uid: string, themeId: string): Promise<void> {
  const path = `users/${uid}/studio_themes/${themeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

// --- Threshold Alert Rules ---
export async function fetchAlertRules(uid: string): Promise<AlertRule[]> {
  const path = `users/${uid}/alert_rules`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(30),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlertRule, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function createAlertRule(
  uid: string,
  rule: Omit<AlertRule, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = `users/${uid}/alert_rules`;
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      name: rule.name.slice(0, 80),
      kind: rule.kind,
      ...(rule.pair ? { pair: rule.pair } : {}),
      thresholdValue: Math.round(rule.thresholdValue),
      enabled: rule.enabled,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function toggleAlertRule(uid: string, ruleId: string, enabled: boolean): Promise<void> {
  const path = `users/${uid}/alert_rules/${ruleId}`;
  try {
    await updateDoc(doc(db, path), { enabled, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function deleteAlertRule(uid: string, ruleId: string): Promise<void> {
  const path = `users/${uid}/alert_rules/${ruleId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

// --- AI Usage Logs (Lightweight audit metadata, zero raw sensitive transactions) ---
export async function logAiUsage(
  uid: string,
  entry: Omit<AiUsageLog, 'id' | 'ownerId' | 'createdAt'>,
): Promise<void> {
  const path = `users/${uid}/ai_usage_logs`;
  try {
    await addDoc(collection(db, path), {
      ownerId: uid,
      agentId: entry.agentId.slice(0, 60),
      provider: entry.provider.slice(0, 40),
      dataScope: entry.dataScope.slice(0, 100),
      status: entry.status,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit write
  }
}

export async function fetchAiUsageLogs(uid: string): Promise<AiUsageLog[]> {
  const path = `users/${uid}/ai_usage_logs`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiUsageLog, 'id'>) }));
  } catch {
    return [];
  }
}
