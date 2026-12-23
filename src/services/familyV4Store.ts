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
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  FamilyFeedPost,
  FamilyMemberPermissions,
  ReceiptEvidenceRecord,
} from '../types/finance';

// --- V4 Receipt Evidence Metadata Archive (NO raw base64 images stored in Firestore) ---
export async function fetchReceiptEvidence(uid: string): Promise<ReceiptEvidenceRecord[]> {
  const path = `users/${uid}/receipt_evidence`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(60),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReceiptEvidenceRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveReceiptEvidence(
  uid: string,
  entry: Omit<ReceiptEvidenceRecord, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const path = `users/${uid}/receipt_evidence`;
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      ...(entry.linkedTxId ? { linkedTxId: entry.linkedTxId.slice(0, 100) } : {}),
      merchant: (entry.merchant || 'Tidak terbaca').slice(0, 100),
      docDate: entry.docDate,
      docTime: entry.docTime,
      referenceNumber: entry.referenceNumber ? entry.referenceNumber.slice(0, 60) : null,
      currency: entry.currency,
      subtotal: entry.subtotal,
      tax: entry.tax,
      discount: entry.discount,
      serviceFee: entry.serviceFee,
      grandTotal: entry.grandTotal,
      paymentMethod: entry.paymentMethod ? entry.paymentMethod.slice(0, 40) : null,
      suggestedType: entry.suggestedType,
      suggestedCategory: entry.suggestedCategory.slice(0, 60),
      ocrEngine: entry.ocrEngine,
      rawTextExcerpt: entry.rawTextExcerpt.slice(0, 1500),
      imageFingerprint: entry.imageFingerprint.slice(0, 64),
      verificationState: entry.verificationState,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function deleteReceiptEvidence(uid: string, evidenceId: string): Promise<void> {
  const path = `users/${uid}/receipt_evidence/${evidenceId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

// --- V4 Family Finance Granular Sharing Permissions & Immediate Revocation ---
export const DEFAULT_FAMILY_PERMISSIONS: Omit<FamilyMemberPermissions, 'uid' | 'groupId' | 'updatedAt'> = {
  privacyScope: 'shared_goal',
  canViewGoals: true,
  canViewContributions: true,
  canContribute: true,
  canViewDashboard: true,
  canComment: true,
  canReceiveNotifications: true,
  canExportReport: false,
  sharePersonalBalanceSummary: false,
  revokedAt: null,
};

export async function fetchFamilyPermissions(groupId: string): Promise<FamilyMemberPermissions[]> {
  const path = `savings_groups/${groupId}/member_permissions`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('groupId', '==', groupId), limit(40)),
    );
    return snap.docs.map((d) => d.data() as FamilyMemberPermissions);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveFamilyMemberPermissions(
  groupId: string,
  memberUid: string,
  actorName: string,
  perms: Omit<FamilyMemberPermissions, 'uid' | 'groupId' | 'updatedAt' | 'revokedAt'>,
): Promise<void> {
  const path = `savings_groups/${groupId}/member_permissions/${memberUid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, path), {
      uid: memberUid,
      groupId,
      privacyScope: perms.privacyScope,
      canViewGoals: Boolean(perms.canViewGoals),
      canViewContributions: Boolean(perms.canViewContributions),
      canContribute: Boolean(perms.canContribute),
      canViewDashboard: Boolean(perms.canViewDashboard),
      canComment: Boolean(perms.canComment),
      canReceiveNotifications: Boolean(perms.canReceiveNotifications),
      canExportReport: Boolean(perms.canExportReport),
      sharePersonalBalanceSummary: Boolean(perms.sharePersonalBalanceSummary),
      revokedAt: null,
      updatedAt: serverTimestamp(),
    });
    const auditRef = doc(collection(db, `savings_groups/${groupId}/audit_logs`));
    batch.set(auditRef, {
      groupId,
      actorUid: memberUid,
      actorName: actorName.slice(0, 80),
      action: 'permission_updated',
      detail: `Memperbarui izin privasi (${perms.privacyScope}).`.slice(0, 200),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

/** Immediate revocation of sharing permissions (preserves underlying personal records!) */
export async function revokeFamilyMemberPermissions(
  groupId: string,
  targetUid: string,
  actorUid: string,
  actorName: string,
): Promise<void> {
  const path = `savings_groups/${groupId}/member_permissions/${targetUid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, path), {
      uid: targetUid,
      groupId,
      privacyScope: 'private',
      canViewGoals: false,
      canViewContributions: false,
      canContribute: false,
      canViewDashboard: false,
      canComment: false,
      canReceiveNotifications: false,
      canExportReport: false,
      sharePersonalBalanceSummary: false,
      revokedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const auditRef = doc(collection(db, `savings_groups/${groupId}/audit_logs`));
    batch.set(auditRef, {
      groupId,
      actorUid,
      actorName: actorName.slice(0, 80),
      action: 'permission_revoked',
      detail: `Izin berbagi anggota dicabut segera; data pribadi tetap aman.`.slice(0, 200),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

// --- V4 Private Family Activity Feed ---
export async function fetchFamilyPosts(groupId: string): Promise<FamilyFeedPost[]> {
  const path = `savings_groups/${groupId}/family_posts`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('groupId', '==', groupId),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyFeedPost, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function createFamilyPost(
  groupId: string,
  authorUid: string,
  authorName: string,
  kind: FamilyFeedPost['kind'],
  content: string,
): Promise<string> {
  const path = `savings_groups/${groupId}/family_posts`;
  try {
    const ref = await addDoc(collection(db, path), {
      groupId,
      authorUid,
      authorName: authorName.slice(0, 80),
      kind,
      content: content.trim().slice(0, 800),
      likesCount: 0,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function deleteFamilyPost(groupId: string, postId: string): Promise<void> {
  const path = `savings_groups/${groupId}/family_posts/${postId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export async function likeFamilyPost(groupId: string, postId: string, currentLikes: number): Promise<void> {
  const path = `savings_groups/${groupId}/family_posts/${postId}`;
  try {
    await setDoc(doc(db, path), { likesCount: currentLikes + 1 }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}
