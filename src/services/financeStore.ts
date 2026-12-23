import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  increment,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  addFrequencyToDate,
  getTimeJakarta,
  toSafeIntegerIDR,
} from '../lib/financialEngine';
import {
  DEFAULT_VISIBLE_WIDGETS,
  type AiMessage,
  type Budget,
  type Category,
  type RecurringRule,
  type SavingsGoal,
  type SavingsStrategy,
  type ThemeMode,
  type Transaction,
  type TransactionSource,
  type UserProfile,
  type Wallet,
  type WalletType,
} from '../types/finance';

export const DEFAULT_CATEGORIES: Array<{ name: string; type: 'income' | 'expense'; isEssential: boolean }> = [
  { name: 'Gaji', type: 'income', isEssential: false },
  { name: 'Freelance', type: 'income', isEssential: false },
  { name: 'Usaha', type: 'income', isEssential: false },
  { name: 'Bonus', type: 'income', isEssential: false },
  { name: 'Pemasukan Lain', type: 'income', isEssential: false },
  { name: 'Makanan & Minuman', type: 'expense', isEssential: true },
  { name: 'Transportasi', type: 'expense', isEssential: true },
  { name: 'Hunian & Sewa', type: 'expense', isEssential: true },
  { name: 'Utilitas & Listrik', type: 'expense', isEssential: true },
  { name: 'Kesehatan', type: 'expense', isEssential: true },
  { name: 'Pendidikan', type: 'expense', isEssential: true },
  { name: 'Belanja Kebutuhan', type: 'expense', isEssential: true },
  { name: 'Hiburan', type: 'expense', isEssential: false },
  { name: 'Langganan', type: 'expense', isEssential: false },
  { name: 'Cicilan & Utang', type: 'expense', isEssential: true },
  { name: 'Keluarga', type: 'expense', isEssential: true },
  { name: 'Lainnya', type: 'expense', isEssential: false },
];

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function ensureUserProfile(uid: string, email: string, displayName: string): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const cleanName = (displayName || email.split('@')[0] || 'Pengguna').slice(0, 100);
    const profilePayload = {
      uid,
      email,
      displayName: cleanName,
      theme: 'light' as ThemeMode,
      savingsStrategy: 'balanced' as SavingsStrategy,
      monthlyReserveTarget: 0,
      developerCredit: 'Dikembangkan oleh ABI',
      visibleWidgets: [...DEFAULT_VISIBLE_WIDGETS],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);

    // Seed category definitions ONLY (zero fake money / zero fake transactions!)
    const catBatch = writeBatch(db);
    DEFAULT_CATEGORIES.slice(0, 10).forEach((cat, idx) => {
      const catRef = doc(db, 'users', uid, 'categories', `cat_${idx}_${cat.type}`);
      catBatch.set(catRef, {
        ownerId: uid,
        name: cat.name,
        type: cat.type,
        isEssential: cat.isEssential,
        createdAt: serverTimestamp(),
      });
    });
    await catBatch.commit();

    return {
      uid,
      email,
      displayName: cleanName,
      theme: 'light',
      savingsStrategy: 'balanced',
      monthlyReserveTarget: 0,
      developerCredit: 'Dikembangkan oleh ABI',
      visibleWidgets: [...DEFAULT_VISIBLE_WIDGETS],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'theme' | 'savingsStrategy' | 'monthlyReserveTarget' | 'visibleWidgets' | 'developerCredit'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const safePatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.displayName !== undefined) safePatch.displayName = patch.displayName.trim().slice(0, 100);
    if (patch.theme !== undefined) safePatch.theme = patch.theme;
    if (patch.savingsStrategy !== undefined) safePatch.savingsStrategy = patch.savingsStrategy;
    if (patch.monthlyReserveTarget !== undefined) safePatch.monthlyReserveTarget = Math.max(0, toSafeIntegerIDR(patch.monthlyReserveTarget));
    if (patch.visibleWidgets !== undefined) safePatch.visibleWidgets = patch.visibleWidgets.slice(0, 10);
    if (patch.developerCredit !== undefined) safePatch.developerCredit = patch.developerCredit.trim().slice(0, 100);
    await updateDoc(doc(db, 'users', uid), safePatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createWallet(
  uid: string,
  input: { name: string; type: WalletType; institution?: string; openingBalance?: number; date?: string },
): Promise<string> {
  const walletId = makeId('wlt');
  const path = `users/${uid}/wallets/${walletId}`;
  try {
    const opening = Math.max(0, toSafeIntegerIDR(input.openingBalance || 0));
    const batch = writeBatch(db);
    const walletRef = doc(db, 'users', uid, 'wallets', walletId);

    const payload: Record<string, unknown> = {
      ownerId: uid,
      name: input.name.trim().slice(0, 60),
      type: input.type,
      balance: opening,
      openingBalance: opening,
      isArchived: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.institution?.trim()) {
      payload.institution = input.institution.trim().slice(0, 60);
    }
    batch.set(walletRef, payload);

    // Distinct opening_balance ledger entry (never counted as income!)
    if (opening > 0 && input.date) {
      const txId = makeId('tx');
      const txRef = doc(db, 'users', uid, 'transactions', txId);
      batch.set(txRef, {
        ownerId: uid,
        type: 'opening_balance',
        status: 'posted',
        amount: opening,
        walletId,
        categoryName: 'Saldo Awal',
        date: input.date,
        time: getTimeJakarta(),
        description: `Saldo awal terverifikasi untuk ${input.name.trim().slice(0, 40)}`,
        source: 'manual',
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return walletId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWalletMeta(
  uid: string,
  walletId: string,
  patch: { name: string; type: WalletType; institution?: string; isArchived: boolean },
): Promise<void> {
  const path = `users/${uid}/wallets/${walletId}`;
  try {
    const payload: Record<string, unknown> = {
      name: patch.name.trim().slice(0, 60),
      type: patch.type,
      isArchived: patch.isArchived,
      updatedAt: serverTimestamp(),
    };
    if (patch.institution !== undefined) payload.institution = patch.institution.trim().slice(0, 60);
    await updateDoc(doc(db, 'users', uid, 'wallets', walletId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCategory(
  uid: string,
  input: { name: string; type: 'income' | 'expense'; isEssential: boolean },
): Promise<string> {
  const catId = makeId('cat');
  const path = `users/${uid}/categories/${catId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'categories', catId), {
      ownerId: uid,
      name: input.name.trim().slice(0, 50),
      type: input.type,
      isEssential: input.isEssential,
      createdAt: serverTimestamp(),
    });
    return catId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCategory(uid: string, categoryId: string): Promise<void> {
  const path = `users/${uid}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateTxInput {
  type: 'income' | 'expense' | 'transfer' | 'opening_balance' | 'savings_contribution' | 'savings_withdrawal';
  amount: number;
  walletId: string;
  toWalletId?: string;
  goalId?: string;
  categoryId?: string;
  categoryName?: string;
  date: string;
  time?: string;
  merchant?: string;
  description: string;
  paymentMethod?: string;
  source: TransactionSource;
  tags?: string[];
  idempotencyKey?: string;
}

/** Atomic double-safe ledger posting via Firestore writeBatch */
export async function recordTransaction(uid: string, input: CreateTxInput): Promise<string> {
  const amount = toSafeIntegerIDR(input.amount);
  if (amount <= 0) throw new Error('Nominal transaksi harus lebih dari Rp0.');
  if (input.type === 'transfer' && (!input.toWalletId || input.toWalletId === input.walletId)) {
    throw new Error('Dompet tujuan transfer harus berbeda dari dompet asal.');
  }

  const txId = makeId('tx');
  const path = `users/${uid}/transactions/${txId}`;
  try {
    // Idempotency duplicate guard before posting atomic batch
    if (input.idempotencyKey && input.idempotencyKey.trim()) {
      const cleanKey = input.idempotencyKey.trim().slice(0, 100);
      const dupSnap = await getDocs(
        query(
          collection(db, `users/${uid}/transactions`),
          where('ownerId', '==', uid),
          where('idempotencyKey', '==', cleanKey),
          limit(1),
        ),
      );
      if (!dupSnap.empty) {
        return dupSnap.docs[0].id;
      }
    }

    const batch = writeBatch(db);
    const txRef = doc(db, 'users', uid, 'transactions', txId);

    const payload: Record<string, unknown> = {
      ownerId: uid,
      type: input.type,
      status: 'posted',
      amount,
      walletId: input.walletId,
      date: input.date,
      time: input.time || getTimeJakarta(),
      description: input.description.trim().slice(0, 240),
      source: input.source,
      createdAt: serverTimestamp(),
    };

    if (input.toWalletId) payload.toWalletId = input.toWalletId;
    if (input.goalId) payload.goalId = input.goalId;
    if (input.categoryId) payload.categoryId = input.categoryId;
    if (input.categoryName) payload.categoryName = input.categoryName.trim().slice(0, 60);
    if (input.merchant?.trim()) payload.merchant = input.merchant.trim().slice(0, 80);
    if (input.paymentMethod?.trim()) payload.paymentMethod = input.paymentMethod.trim().slice(0, 40);
    if (input.tags?.length) payload.tags = input.tags.slice(0, 8).map((t) => t.trim().slice(0, 30));
    if (input.idempotencyKey) payload.idempotencyKey = input.idempotencyKey.slice(0, 100);

    batch.set(txRef, payload);

    const sourceWalletRef = doc(db, 'users', uid, 'wallets', input.walletId);

    if (input.type === 'income' || input.type === 'opening_balance') {
      const patch: Record<string, unknown> = {
        balance: increment(amount),
        updatedAt: serverTimestamp(),
      };
      if (input.type === 'opening_balance') {
        patch.openingBalance = increment(amount);
      }
      batch.update(sourceWalletRef, patch);
    } else if (input.type === 'expense') {
      batch.update(sourceWalletRef, {
        balance: increment(-amount),
        updatedAt: serverTimestamp(),
      });
    } else if (input.type === 'transfer' && input.toWalletId) {
      batch.update(sourceWalletRef, {
        balance: increment(-amount),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', uid, 'wallets', input.toWalletId), {
        balance: increment(amount),
        updatedAt: serverTimestamp(),
      });
    } else if (input.type === 'savings_contribution' && input.goalId) {
      // Reserve inside goal tracker; move wallet balance ONLY if toWalletId differs
      if (input.toWalletId && input.toWalletId !== input.walletId) {
        batch.update(sourceWalletRef, {
          balance: increment(-amount),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', uid, 'wallets', input.toWalletId), {
          balance: increment(amount),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'users', uid, 'goals', input.goalId), {
        currentAmount: increment(amount),
        updatedAt: serverTimestamp(),
      });
    } else if (input.type === 'savings_withdrawal' && input.goalId) {
      if (input.toWalletId && input.toWalletId !== input.walletId) {
        batch.update(sourceWalletRef, {
          balance: increment(-amount),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', uid, 'wallets', input.toWalletId), {
          balance: increment(amount),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'users', uid, 'goals', input.goalId), {
        currentAmount: increment(-amount),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return txId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** Traceable reversal — never deletes or silently edits posted transactions */
export async function reverseTransaction(uid: string, tx: Transaction): Promise<void> {
  if (tx.status !== 'posted') return;
  const path = `users/${uid}/transactions/${tx.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'transactions', tx.id), {
      status: 'reversed',
      reversedAt: serverTimestamp(),
    });

    const sourceRef = doc(db, 'users', uid, 'wallets', tx.walletId);
    const amt = toSafeIntegerIDR(tx.amount);

    if (tx.type === 'income') {
      batch.update(sourceRef, { balance: increment(-amt), updatedAt: serverTimestamp() });
    } else if (tx.type === 'opening_balance') {
      batch.update(sourceRef, { balance: increment(-amt), openingBalance: increment(-amt), updatedAt: serverTimestamp() });
    } else if (tx.type === 'expense') {
      batch.update(sourceRef, { balance: increment(amt), updatedAt: serverTimestamp() });
    } else if (tx.type === 'transfer' && tx.toWalletId) {
      batch.update(sourceRef, { balance: increment(amt), updatedAt: serverTimestamp() });
      batch.update(doc(db, 'users', uid, 'wallets', tx.toWalletId), { balance: increment(-amt), updatedAt: serverTimestamp() });
    } else if (tx.type === 'savings_contribution' && tx.goalId) {
      if (tx.toWalletId && tx.toWalletId !== tx.walletId) {
        batch.update(sourceRef, { balance: increment(amt), updatedAt: serverTimestamp() });
        batch.update(doc(db, 'users', uid, 'wallets', tx.toWalletId), { balance: increment(-amt), updatedAt: serverTimestamp() });
      }
      batch.update(doc(db, 'users', uid, 'goals', tx.goalId), { currentAmount: increment(-amt), updatedAt: serverTimestamp() });
    } else if (tx.type === 'savings_withdrawal' && tx.goalId) {
      if (tx.toWalletId && tx.toWalletId !== tx.walletId) {
        batch.update(sourceRef, { balance: increment(amt), updatedAt: serverTimestamp() });
        batch.update(doc(db, 'users', uid, 'wallets', tx.toWalletId), { balance: increment(-amt), updatedAt: serverTimestamp() });
      }
      batch.update(doc(db, 'users', uid, 'goals', tx.goalId), { currentAmount: increment(amt), updatedAt: serverTimestamp() });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveBudget(
  uid: string,
  input: Omit<Budget, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const budgetId = existingId || makeId('bdg');
  const path = `users/${uid}/budgets/${budgetId}`;
  try {
    const cleanLimit = Math.max(1, toSafeIntegerIDR(input.limitAmount));
    const cleanThreshold = Math.min(100, Math.max(10, Math.round(input.alertThreshold)));
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'budgets', budgetId), {
        name: input.name.trim().slice(0, 60),
        categoryId: input.categoryId || '',
        categoryName: input.categoryName || '',
        period: input.period,
        monthKey: input.monthKey,
        limitAmount: cleanLimit,
        alertThreshold: cleanThreshold,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'budgets', budgetId), {
        ownerId: uid,
        name: input.name.trim().slice(0, 60),
        categoryId: input.categoryId || '',
        categoryName: input.categoryName || '',
        period: input.period,
        monthKey: input.monthKey,
        limitAmount: cleanLimit,
        alertThreshold: cleanThreshold,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return budgetId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteBudget(uid: string, budgetId: string): Promise<void> {
  const path = `users/${uid}/budgets/${budgetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'budgets', budgetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSavingsGoal(
  uid: string,
  input: Omit<SavingsGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const goalId = existingId || makeId('goal');
  const path = `users/${uid}/goals/${goalId}`;
  try {
    const targetAmount = Math.max(1, toSafeIntegerIDR(input.targetAmount));
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'goals', goalId), {
        name: input.name.trim().slice(0, 80),
        targetAmount,
        targetDate: input.targetDate,
        priority: input.priority,
        scheduleType: input.scheduleType,
        walletId: input.walletId || '',
        description: (input.description || '').trim().slice(0, 240),
        status: input.status,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'goals', goalId), {
        ownerId: uid,
        name: input.name.trim().slice(0, 80),
        targetAmount,
        currentAmount: Math.max(0, toSafeIntegerIDR(input.currentAmount || 0)),
        targetDate: input.targetDate,
        priority: input.priority,
        scheduleType: input.scheduleType,
        walletId: input.walletId || '',
        description: (input.description || '').trim().slice(0, 240),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return goalId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSavingsGoal(uid: string, goalId: string): Promise<void> {
  const path = `users/${uid}/goals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'goals', goalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createRecurringRule(
  uid: string,
  input: Omit<RecurringRule, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const ruleId = makeId('rec');
  const path = `users/${uid}/recurring/${ruleId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'recurring', ruleId), {
      ownerId: uid,
      name: input.name.trim().slice(0, 80),
      type: input.type,
      amount: Math.max(1, toSafeIntegerIDR(input.amount)),
      walletId: input.walletId,
      categoryId: input.categoryId || '',
      categoryName: input.categoryName || '',
      frequency: input.frequency,
      nextDueDate: input.nextDueDate,
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ruleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function confirmRecurringRule(uid: string, rule: RecurringRule): Promise<void> {
  // User explicitly confirms posting the scheduled rule, then advances nextDueDate
  await recordTransaction(uid, {
    type: rule.type,
    amount: rule.amount,
    walletId: rule.walletId,
    categoryId: rule.categoryId,
    categoryName: rule.categoryName,
    date: rule.nextDueDate,
    description: `${rule.name} (berulang)`,
    source: 'recurring',
  });
  const path = `users/${uid}/recurring/${rule.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'recurring', rule.id), {
      nextDueDate: addFrequencyToDate(rule.nextDueDate, rule.frequency),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleRecurringRule(uid: string, rule: RecurringRule): Promise<void> {
  const path = `users/${uid}/recurring/${rule.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'recurring', rule.id), {
      status: rule.status === 'active' ? 'paused' : 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRecurringRule(uid: string, ruleId: string): Promise<void> {
  const path = `users/${uid}/recurring/${ruleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'recurring', ruleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAiMessage(uid: string, role: 'user' | 'assistant', content: string): Promise<string> {
  const msgId = makeId('ai');
  const path = `users/${uid}/ai_messages/${msgId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'ai_messages', msgId), {
      ownerId: uid,
      role,
      content: content.slice(0, 4000),
      createdAt: serverTimestamp(),
    });
    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearAiMessages(uid: string): Promise<void> {
  const path = `users/${uid}/ai_messages`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllUserDataOnce(uid: string): Promise<{
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  recurring: RecurringRule[];
  aiMessages: AiMessage[];
}> {
  const ownerFilter = where('ownerId', '==', uid);
  try {
    const [wSnap, cSnap, tSnap, bSnap, gSnap, rSnap, mSnap] = await Promise.all([
      getDocs(query(collection(db, `users/${uid}/wallets`), ownerFilter, limit(50))),
      getDocs(query(collection(db, `users/${uid}/categories`), ownerFilter, limit(100))),
      getDocs(query(collection(db, `users/${uid}/transactions`), ownerFilter, orderBy('date', 'desc'), limit(250))),
      getDocs(query(collection(db, `users/${uid}/budgets`), ownerFilter, limit(100))),
      getDocs(query(collection(db, `users/${uid}/goals`), ownerFilter, limit(50))),
      getDocs(query(collection(db, `users/${uid}/recurring`), ownerFilter, limit(50))),
      getDocs(query(collection(db, `users/${uid}/ai_messages`), ownerFilter, orderBy('createdAt', 'asc'), limit(60))),
    ]);

    return {
      wallets: wSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Wallet, 'id'>) })),
      categories: cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) })),
      transactions: tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) })),
      budgets: bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Budget, 'id'>) })),
      goals: gSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavingsGoal, 'id'>) })),
      recurring: rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RecurringRule, 'id'>) })),
      aiMessages: mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiMessage, 'id'>) })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }
}

export async function fetchTransactionsPage(
  uid: string,
  pageSize = 100,
  cursor?: QueryDocumentSnapshot<DocumentData> | null,
): Promise<{
  items: Transaction[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const path = `users/${uid}/transactions`;
  try {
    const constraints = cursor
      ? [where('ownerId', '==', uid), orderBy('date', 'desc'), orderBy(documentId(), 'desc'), startAfter(cursor), limit(pageSize + 1)]
      : [where('ownerId', '==', uid), orderBy('date', 'desc'), orderBy(documentId(), 'desc'), limit(pageSize + 1)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) })),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function exportFullUserBackup(uid: string): Promise<string> {
  const data = await fetchAllUserDataOnce(uid);
  return JSON.stringify(
    {
      app: 'UANG KAS',
      version: 2,
      exportedAt: new Date().toISOString(),
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      data,
    },
    null,
    2,
  );
}
