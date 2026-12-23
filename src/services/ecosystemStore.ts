import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { toSafeIntegerIDR } from '../lib/financialEngine';
import type {
  AppNotification,
  DisplayCurrency,
  ExportRecord,
  GroupRole,
  ContributionKind,
  SavingsGroup,
  GroupContribution,
  FriendRequest,
  GroupInvitation,
  WatchlistItem,
  SocialPost,
  PublicProfile,
  Transaction,
  Wallet,
  Budget,
  SavingsGoal,
} from '../types/finance';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function makeDeterministicPairId(uidA: string, uidB: string): string {
  const [first, second] = [uidA, uidB].sort();
  return `${first}_${second}`;
}

// --- Notifications ---
export async function createNotification(
  uid: string,
  input: Omit<AppNotification, 'id' | 'ownerId' | 'isRead' | 'createdAt'>,
): Promise<string> {
  const notifId = makeId('ntf');
  const path = `users/${uid}/notifications/${notifId}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      title: input.title.trim().slice(0, 100),
      body: input.body.trim().slice(0, 300),
      category: input.category,
      isRead: false,
      createdAt: serverTimestamp(),
    };
    if (input.linkView) payload.linkView = input.linkView.slice(0, 40);
    await setDoc(doc(db, path), payload);
    return notifId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, path), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(uid: string, items: AppNotification[]): Promise<void> {
  const unread = items.filter((n) => !n.isRead);
  if (!unread.length) return;
  try {
    const batch = writeBatch(db);
    unread.slice(0, 50).forEach((n) => {
      batch.update(doc(db, `users/${uid}/notifications/${n.id}`), { isRead: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications`);
  }
}

export async function deleteNotification(uid: string, notifId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notifId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Export History ---
export async function recordExportHistory(
  uid: string,
  input: Omit<ExportRecord, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const exportId = makeId('exp');
  const path = `users/${uid}/exports/${exportId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      format: input.format,
      scope: input.scope.trim().slice(0, 80),
      itemCount: Math.max(0, Math.round(input.itemCount)),
      fileName: input.fileName.trim().slice(0, 120),
      createdAt: serverTimestamp(),
    });
    return exportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Global Finance Watchlist ---
export async function addWatchlistItem(
  uid: string,
  item: Omit<WatchlistItem, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const symbolId = item.symbol.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || makeId('sym');
  const path = `users/${uid}/watchlists/${symbolId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      symbol: item.symbol.trim().slice(0, 40),
      displayName: item.displayName.trim().slice(0, 80),
      exchange: item.exchange.trim().slice(0, 30),
      category: item.category,
      createdAt: serverTimestamp(),
    });
    return symbolId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeWatchlistItem(uid: string, symbolId: string): Promise<void> {
  const path = `users/${uid}/watchlists/${symbolId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Public Social Profiles (Split Collection: ZERO PII / balances!) ---
export async function upsertPublicProfile(
  uid: string,
  input: {
    username: string;
    displayName: string;
    bio?: string;
    interests?: string[];
    showActivityStatus: boolean;
  },
): Promise<void> {
  const cleanUsername = input.username.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
  if (cleanUsername.length < 3) {
    throw new Error('Username minimal 3 karakter (huruf kecil, angka, atau garis bawah).');
  }
  const path = `public_profiles/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      uid,
      username: cleanUsername,
      displayName: input.displayName.trim().slice(0, 80),
      showActivityStatus: Boolean(input.showActivityStatus),
      updatedAt: serverTimestamp(),
    };
    if (input.bio !== undefined) payload.bio = input.bio.trim().slice(0, 240);
    if (input.interests !== undefined) {
      payload.interests = input.interests.slice(0, 8).map((t) => t.trim().slice(0, 30)).filter(Boolean);
    }
    await setDoc(doc(db, path), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function searchPublicProfiles(searchTerm: string): Promise<PublicProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'public_profiles'), limit(40)));
    const all = snap.docs.map((d) => d.data() as PublicProfile);
    const term = searchTerm.trim().toLowerCase();
    if (!term) return all;
    return all.filter(
      (p) =>
        p.username.toLowerCase().includes(term) ||
        p.displayName.toLowerCase().includes(term) ||
        (p.bio || '').toLowerCase().includes(term),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'public_profiles');
  }
}

// --- Friend Requests, Friendships, Blocks ---
export async function sendFriendRequest(
  fromUid: string,
  fromName: string,
  toUid: string,
  toName: string,
): Promise<string> {
  if (fromUid === toUid) throw new Error('Tidak dapat menambahkan diri sendiri sebagai teman.');
  const reqId = makeId('frq');
  const path = `friend_requests/${reqId}`;
  try {
    await setDoc(doc(db, path), {
      fromUid,
      toUid,
      fromName: fromName.trim().slice(0, 80),
      toName: toName.trim().slice(0, 80),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reqId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondFriendRequest(
  req: FriendRequest,
  accept: boolean,
): Promise<void> {
  const path = `friend_requests/${req.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, path), {
      status: accept ? 'accepted' : 'declined',
      updatedAt: serverTimestamp(),
    });
    if (accept) {
      const pairId = makeDeterministicPairId(req.fromUid, req.toUid);
      const sorted = [req.fromUid, req.toUid].sort();
      batch.set(doc(db, `friendships/${pairId}`), {
        memberIds: sorted,
        names: {
          [req.fromUid]: req.fromName,
          [req.toUid]: req.toName,
        },
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriendship(pairId: string): Promise<void> {
  const path = `friendships/${pairId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function blockUser(blockerUid: string, blockedUid: string): Promise<void> {
  const blockId = makeDeterministicPairId(blockerUid, blockedUid) + '_' + blockerUid.slice(0, 6);
  const path = `user_blocks/${blockId}`;
  try {
    await setDoc(doc(db, path), {
      blockerUid,
      blockedUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Realtime Messaging ---
export async function getOrCreateDirectConversation(
  myUid: string,
  myName: string,
  peerUid: string,
  peerName: string,
): Promise<string> {
  const convId = `dm_${makeDeterministicPairId(myUid, peerUid)}`;
  const path = `conversations/${convId}`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'conversations'), where('memberIds', 'array-contains', myUid), limit(30)),
    );
    const match = existingSnap.docs.find((d) => d.id === convId);
    if (match) return convId;

    const sorted = [myUid, peerUid].sort();
    await setDoc(doc(db, path), {
      type: 'direct',
      title: `${myName} & ${peerName}`.slice(0, 80),
      memberIds: sorted,
      memberNames: {
        [myUid]: myName.slice(0, 80),
        [peerUid]: peerName.slice(0, 80),
      },
      lastMessageText: '',
      lastMessageSenderId: myUid,
      createdBy: myUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createGroupConversation(
  creatorUid: string,
  creatorName: string,
  title: string,
  peers: Array<{ uid: string; name: string }>,
): Promise<string> {
  const convId = makeId('grpchat');
  const path = `conversations/${convId}`;
  const memberIds = Array.from(new Set([creatorUid, ...peers.map((p) => p.uid)])).slice(0, 25);
  const memberNames: Record<string, string> = { [creatorUid]: creatorName.slice(0, 80) };
  peers.forEach((p) => {
    memberNames[p.uid] = p.name.slice(0, 80);
  });
  try {
    await setDoc(doc(db, path), {
      type: 'group',
      title: title.trim().slice(0, 80),
      memberIds,
      memberNames,
      lastMessageText: '',
      lastMessageSenderId: creatorUid,
      createdBy: creatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function sendChatMessage(
  convId: string,
  senderId: string,
  senderName: string,
  text: string,
  replyToText?: string,
): Promise<void> {
  const cleanText = text.trim().slice(0, 2000);
  if (!cleanText) return;
  const msgId = makeId('msg');
  const path = `conversations/${convId}/messages/${msgId}`;
  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      conversationId: convId,
      senderId,
      senderName: senderName.trim().slice(0, 80),
      text: cleanText,
      createdAt: serverTimestamp(),
    };
    if (replyToText) payload.replyToText = replyToText.slice(0, 200);
    batch.set(doc(db, path), payload);
    batch.update(doc(db, `conversations/${convId}`), {
      lastMessageText: cleanText.slice(0, 160),
      lastMessageSenderId: senderId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Community Feed, Comments & Reports ---
export async function createSocialPost(
  authorId: string,
  authorName: string,
  input: {
    authorUsername?: string;
    content: string;
    category: SocialPost['category'];
    visibility: SocialPost['visibility'];
    tags?: string[];
  },
): Promise<string> {
  const postId = makeId('post');
  const path = `posts/${postId}`;
  try {
    const payload: Record<string, unknown> = {
      authorId,
      authorName: authorName.trim().slice(0, 80),
      content: input.content.trim().slice(0, 2000),
      category: input.category,
      visibility: input.visibility,
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.authorUsername) payload.authorUsername = input.authorUsername.slice(0, 32);
    if (input.tags?.length) payload.tags = input.tags.slice(0, 8).map((t) => t.trim().slice(0, 30)).filter(Boolean);
    await setDoc(doc(db, path), payload);
    return postId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function likeSocialPost(postId: string): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await updateDoc(doc(db, path), {
      likesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSocialPost(postId: string): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addPostComment(
  postId: string,
  authorId: string,
  authorName: string,
  content: string,
): Promise<void> {
  const clean = content.trim().slice(0, 600);
  if (!clean) return;
  const commentId = makeId('cmt');
  const path = `posts/${postId}/comments/${commentId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, path), {
      postId,
      authorId,
      authorName: authorName.trim().slice(0, 80),
      content: clean,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, `posts/${postId}`), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitContentReport(
  reporterId: string,
  targetType: 'post' | 'comment' | 'user' | 'message',
  targetId: string,
  reason: string,
): Promise<void> {
  const reportId = makeId('rpt');
  const path = `content_reports/${reportId}`;
  try {
    await setDoc(doc(db, path), {
      reporterId,
      targetType,
      targetId,
      reason: reason.trim().slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- UANG KAS SHARED SAVINGS ---
export async function createSavingsGroup(
  ownerUid: string,
  ownerName: string,
  input: {
    name: string;
    description?: string;
    currency: DisplayCurrency;
    targetAmount: number;
    targetDate: string;
  },
): Promise<string> {
  const groupId = makeId('sg');
  const path = `savings_groups/${groupId}`;
  try {
    const batch = writeBatch(db);
    const groupPayload: Record<string, unknown> = {
      name: input.name.trim().slice(0, 80),
      ownerId: ownerUid,
      currency: input.currency,
      targetAmount: Math.max(1, toSafeIntegerIDR(input.targetAmount)),
      approvedBalance: 0,
      committedTotal: 0,
      targetDate: input.targetDate,
      memberIds: [ownerUid],
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.description?.trim()) {
      groupPayload.description = input.description.trim().slice(0, 300);
    }
    batch.set(doc(db, path), groupPayload);
    batch.set(doc(db, `${path}/members/${ownerUid}`), {
      groupId,
      uid: ownerUid,
      displayName: ownerName.trim().slice(0, 80),
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, `${path}/audit_logs/${makeId('log')}`), {
      groupId,
      actorUid: ownerUid,
      actorName: ownerName.trim().slice(0, 80),
      action: 'GROUP_CREATED',
      detail: `Membuat grup "${input.name.trim().slice(0, 60)}" (${input.currency})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return groupId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function inviteMemberToGroup(
  group: SavingsGroup,
  fromUid: string,
  fromName: string,
  toUid: string,
  role: Exclude<GroupRole, 'owner'>,
): Promise<void> {
  // Deterministic invitation ID = toUid (enforced by security rules!)
  const path = `savings_groups/${group.id}/invitations/${toUid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, path), {
      groupId: group.id,
      groupName: group.name.slice(0, 80),
      fromUid,
      fromName: fromName.trim().slice(0, 80),
      toUid,
      role,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `savings_groups/${group.id}/audit_logs/${makeId('log')}`), {
      groupId: group.id,
      actorUid: fromUid,
      actorName: fromName.trim().slice(0, 80),
      action: 'INVITE_SENT',
      detail: `Mengundang pengguna (${role})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondGroupInvitation(
  inv: GroupInvitation,
  myUid: string,
  myName: string,
  accept: boolean,
): Promise<void> {
  const invPath = `savings_groups/${inv.groupId}/invitations/${inv.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, invPath), {
      status: accept ? 'accepted' : 'declined',
      updatedAt: serverTimestamp(),
    });
    if (accept) {
      batch.set(doc(db, `savings_groups/${inv.groupId}/members/${myUid}`), {
        groupId: inv.groupId,
        uid: myUid,
        displayName: myName.trim().slice(0, 80),
        role: inv.role,
        joinedAt: serverTimestamp(),
      });
      batch.update(doc(db, `savings_groups/${inv.groupId}`), {
        memberIds: arrayUnion(myUid),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, `savings_groups/${inv.groupId}/audit_logs/${makeId('log')}`), {
        groupId: inv.groupId,
        actorUid: myUid,
        actorName: myName.trim().slice(0, 80),
        action: 'MEMBER_JOINED',
        detail: `${myName} bergabung sebagai ${inv.role}`,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, invPath);
  }
}

export async function submitGroupContribution(
  groupId: string,
  memberUid: string,
  memberName: string,
  input: {
    kind: ContributionKind;
    amount: number;
    note: string;
    date: string;
  },
): Promise<void> {
  const amount = Math.max(1, toSafeIntegerIDR(input.amount));
  const contribId = makeId('ctb');
  const path = `savings_groups/${groupId}/contributions/${contribId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, path), {
      groupId,
      memberUid,
      memberName: memberName.trim().slice(0, 80),
      kind: input.kind,
      amount,
      note: input.note.trim().slice(0, 240),
      date: input.date,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    if (input.kind === 'commitment') {
      batch.update(doc(db, `savings_groups/${groupId}`), {
        committedTotal: increment(amount),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, `savings_groups/${groupId}/audit_logs/${makeId('log')}`), {
      groupId,
      actorUid: memberUid,
      actorName: memberName.trim().slice(0, 80),
      action: `CONTRIB_${input.kind.toUpperCase()}_SUBMITTED`,
      detail: `${input.kind} sebesar ${amount.toLocaleString('id-ID')} menunggu tinjauan`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reviewGroupContribution(
  groupId: string,
  contrib: GroupContribution,
  reviewerUid: string,
  reviewerName: string,
  nextStatus: 'approved' | 'rejected' | 'reversed',
): Promise<void> {
  const path = `savings_groups/${groupId}/contributions/${contrib.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, path), {
      status: nextStatus,
      reviewedBy: reviewerUid,
      reviewedAt: serverTimestamp(),
    });

    const groupRef = doc(db, `savings_groups/${groupId}`);
    if (contrib.kind === 'deposit') {
      if (contrib.status === 'pending' && nextStatus === 'approved') {
        batch.update(groupRef, { approvedBalance: increment(contrib.amount), updatedAt: serverTimestamp() });
      } else if (contrib.status === 'approved' && nextStatus === 'reversed') {
        batch.update(groupRef, { approvedBalance: increment(-contrib.amount), updatedAt: serverTimestamp() });
      }
    } else if (contrib.kind === 'withdrawal') {
      if (contrib.status === 'pending' && nextStatus === 'approved') {
        batch.update(groupRef, { approvedBalance: increment(-contrib.amount), updatedAt: serverTimestamp() });
      } else if (contrib.status === 'approved' && nextStatus === 'reversed') {
        batch.update(groupRef, { approvedBalance: increment(contrib.amount), updatedAt: serverTimestamp() });
      }
    } else if (contrib.kind === 'commitment' && nextStatus === 'rejected') {
      batch.update(groupRef, { committedTotal: increment(-contrib.amount), updatedAt: serverTimestamp() });
    }

    batch.set(doc(db, `savings_groups/${groupId}/audit_logs/${makeId('log')}`), {
      groupId,
      actorUid: reviewerUid,
      actorName: reviewerName.trim().slice(0, 80),
      action: `CONTRIB_${nextStatus.toUpperCase()}`,
      detail: `${contrib.memberName} (${contrib.kind}) ${contrib.amount.toLocaleString('id-ID')} -> ${nextStatus}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateGroupMemberRole(
  groupId: string,
  memberUid: string,
  actorUid: string,
  actorName: string,
  newRole: Exclude<GroupRole, 'owner'>,
): Promise<void> {
  const path = `savings_groups/${groupId}/members/${memberUid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, path), { role: newRole });
    batch.set(doc(db, `savings_groups/${groupId}/audit_logs/${makeId('log')}`), {
      groupId,
      actorUid,
      actorName: actorName.trim().slice(0, 80),
      action: 'ROLE_UPDATED',
      detail: `Peran anggota diperbarui ke ${newRole}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- JSON Backup Validation & Safe Restore (Data Center) ---
export interface BackupRestorePreview {
  valid: boolean;
  error?: string;
  exportedAt?: string;
  counts: {
    wallets: number;
    transactions: number;
    budgets: number;
    goals: number;
  };
  duplicateTxCount: number;
  payload?: {
    wallets: Wallet[];
    transactions: Transaction[];
    budgets: Budget[];
    goals: SavingsGoal[];
  };
}

export function validateBackupJson(
  rawJson: string,
  existingTx: Transaction[],
): BackupRestorePreview {
  try {
    const parsed = JSON.parse(rawJson) as {
      app?: string;
      exportedAt?: string;
      data?: {
        wallets?: Wallet[];
        transactions?: Transaction[];
        budgets?: Budget[];
        goals?: SavingsGoal[];
      };
    };
    if (parsed?.app !== 'UANG KAS' || !parsed?.data) {
      return {
        valid: false,
        error: 'Berkas bukan format cadangan resmi UANG KAS.',
        counts: { wallets: 0, transactions: 0, budgets: 0, goals: 0 },
        duplicateTxCount: 0,
      };
    }

    const wallets = Array.isArray(parsed.data.wallets) ? parsed.data.wallets.filter((w) => w && w.id && w.name) : [];
    const transactions = Array.isArray(parsed.data.transactions)
      ? parsed.data.transactions.filter((t) => t && t.id && t.date && Number(t.amount) > 0)
      : [];
    const budgets = Array.isArray(parsed.data.budgets) ? parsed.data.budgets.filter((b) => b && b.id && b.name) : [];
    const goals = Array.isArray(parsed.data.goals) ? parsed.data.goals.filter((g) => g && g.id && g.name) : [];

    const existingIds = new Set(existingTx.map((t) => t.id));
    const existingKeys = new Set(
      existingTx
        .filter((t) => t.status === 'posted')
        .map((t) => `${t.date}|${t.amount}|${t.description.toLowerCase()}`),
    );
    const duplicateTxCount = transactions.filter(
      (t) => existingIds.has(t.id) || existingKeys.has(`${t.date}|${t.amount}|${(t.description || '').toLowerCase()}`),
    ).length;

    return {
      valid: true,
      exportedAt: parsed.exportedAt,
      counts: {
        wallets: wallets.length,
        transactions: transactions.length,
        budgets: budgets.length,
        goals: goals.length,
      },
      duplicateTxCount,
      payload: { wallets, transactions, budgets, goals },
    };
  } catch {
    return {
      valid: false,
      error: 'Format JSON tidak valid atau berkas rusak.',
      counts: { wallets: 0, transactions: 0, budgets: 0, goals: 0 },
      duplicateTxCount: 0,
    };
  }
}

export async function executeSafeBackupRestore(
  uid: string,
  preview: BackupRestorePreview,
  existingWallets: Wallet[],
  existingTx: Transaction[],
): Promise<{ walletsAdded: number; txAdded: number }> {
  if (!preview.valid || !preview.payload) throw new Error('Data cadangan tidak valid.');

  const existingWalletIds = new Set(existingWallets.map((w) => w.id));
  const existingTxIds = new Set(existingTx.map((t) => t.id));
  const existingTxKeys = new Set(
    existingTx.map((t) => `${t.date}|${t.amount}|${t.description.toLowerCase()}`),
  );

  let walletsAdded = 0;
  let txAdded = 0;
  const batch = writeBatch(db);

  preview.payload.wallets.slice(0, 20).forEach((w) => {
    if (existingWalletIds.has(w.id)) return;
    batch.set(doc(db, `users/${uid}/wallets/${w.id}`), {
      ownerId: uid,
      name: String(w.name).slice(0, 60),
      type: ['cash', 'bank', 'ewallet', 'savings', 'custom'].includes(w.type) ? w.type : 'custom',
      balance: Math.round(Number(w.balance) || 0),
      openingBalance: Math.max(0, Math.round(Number(w.openingBalance) || 0)),
      institution: String(w.institution || '').slice(0, 60),
      isArchived: Boolean(w.isArchived),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    walletsAdded++;
  });

  // Restore non-duplicate transactions (skipping existing IDs/keys to avoid duplicate inflation)
  const validWalletIds = new Set([...existingWalletIds, ...preview.payload.wallets.map((w) => w.id)]);
  preview.payload.transactions.slice(0, 100).forEach((t) => {
    const key = `${t.date}|${t.amount}|${String(t.description || '').toLowerCase()}`;
    if (existingTxIds.has(t.id) || existingTxKeys.has(key)) return;
    if (!validWalletIds.has(t.walletId)) return;
    const payload: Record<string, unknown> = {
      ownerId: uid,
      type: ['income', 'expense', 'transfer', 'opening_balance', 'savings_contribution', 'savings_withdrawal'].includes(t.type)
        ? t.type
        : 'expense',
      status: 'posted',
      amount: Math.max(1, Math.round(Number(t.amount) || 0)),
      walletId: t.walletId,
      date: /^\d{4}-\d{2}-\d{2}$/.test(t.date) ? t.date : new Date().toISOString().slice(0, 10),
      description: String(t.description || 'Pulihkan cadangan').slice(0, 240),
      source: 'csv_import',
      createdAt: serverTimestamp(),
    };
    if (t.categoryName) payload.categoryName = String(t.categoryName).slice(0, 60);
    if (t.merchant) payload.merchant = String(t.merchant).slice(0, 80);
    if (t.toWalletId && t.toWalletId !== t.walletId && validWalletIds.has(t.toWalletId)) {
      payload.toWalletId = t.toWalletId;
    }
    batch.set(doc(db, `users/${uid}/transactions/${t.id}`), payload);
    txAdded++;
  });

  if (walletsAdded > 0 || txAdded > 0) {
    await batch.commit();
  }
  return { walletsAdded, txAdded };
}

export { orderBy };
