import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  collection,
  collectionGroup,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  Download,
  Heart,
  History,
  Lock,
  MessageSquarePlus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatCurrencyAmount } from '../lib/currency';
import { getTodayJakarta, parseIndonesianAmount } from '../lib/financialEngine';
import {
  createSavingsGroup,
  inviteMemberToGroup,
  respondGroupInvitation,
  reviewGroupContribution,
  searchPublicProfiles,
  submitGroupContribution,
  updateGroupMemberRole,
} from '../services/ecosystemStore';
import {
  DEFAULT_FAMILY_PERMISSIONS,
  createFamilyPost,
  deleteFamilyPost,
  fetchFamilyPermissions,
  fetchFamilyPosts,
  likeFamilyPost,
  revokeFamilyMemberPermissions,
  saveFamilyMemberPermissions,
} from '../services/familyV4Store';
import { Modal } from './Modal';
import type {
  ContributionKind,
  DisplayCurrency,
  FamilyFeedPost,
  FamilyMemberPermissions,
  FamilyPrivacyScope,
  GroupAuditLog,
  GroupContribution,
  GroupInvitation,
  GroupMember,
  GroupRole,
  PublicProfile,
  SavingsGroup,
} from '../types/finance';

interface SharedSavingsViewProps {
  uid: string;
  displayName: string;
  groups: SavingsGroup[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const ROLE_LABELS: Record<GroupRole, string> = {
  owner: 'Pemilik',
  admin: 'Admin',
  treasurer: 'Bendahara',
  member: 'Anggota',
  viewer: 'Pengamat',
};

const KIND_LABELS: Record<ContributionKind, string> = {
  commitment: 'Komitmen Rencana',
  deposit: 'Setoran Tercatat',
  withdrawal: 'Penarikan Dana',
};

export function SharedSavingsView({ uid, displayName, groups, onNotify }: SharedSavingsViewProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(groups[0]?.id || null);
  const [invitations, setInvitations] = useState<GroupInvitation[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [contributions, setContributions] = useState<GroupContribution[]>([]);
  const [auditLogs, setAuditLogs] = useState<GroupAuditLog[]>([]);
  const [familyPerms, setFamilyPerms] = useState<FamilyMemberPermissions[]>([]);
  const [familyPosts, setFamilyPosts] = useState<FamilyFeedPost[]>([]);
  const [newPostKind, setNewPostKind] = useState<FamilyFeedPost['kind']>('update');
  const [newPostText, setNewPostText] = useState('');
  const [activeTab, setActiveTab] = useState<'ledger' | 'members' | 'permissions' | 'feed' | 'audit'>('ledger');

  const [createOpen, setCreateOpen] = useState(false);
  const [contribOpen, setContribOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  // Create group form
  const [gName, setGName] = useState('');
  const [gDesc, setGDesc] = useState('');
  const [gCurrency, setGCurrency] = useState<DisplayCurrency>('IDR');
  const [gTarget, setGTarget] = useState('');
  const [gDate, setGDate] = useState('2027-06-30');
  const [submitting, setSubmitting] = useState(false);

  // Contribution form
  const [cKind, setCKind] = useState<ContributionKind>('deposit');
  const [cAmount, setCAmount] = useState('');
  const [cNote, setCNote] = useState('');
  const [cDate, setCDate] = useState(getTodayJakarta());

  // Invite form
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<GroupRole, 'owner'>>('member');
  const [searchResults, setSearchResults] = useState<PublicProfile[]>([]);
  const [searching, setSearching] = useState(false);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) || groups[0] || null,
    [groups, selectedGroupId],
  );

  useEffect(() => {
    if (!activeGroup && groups.length > 0) {
      setSelectedGroupId(groups[0].id);
    }
  }, [groups, activeGroup]);

  // Listen to pending invitations directed strictly to current user
  useEffect(() => {
    const q = query(
      collectionGroup(db, 'invitations'),
      where('toUid', '==', uid),
      where('status', '==', 'pending'),
      limit(20),
    );
    return onSnapshot(
      q,
      (snap) => setInvitations(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupInvitation, 'id'>) }))),
      (err) => {
        console.warn('Invitations listener note:', err);
      },
    );
  }, [uid]);

  // Listen to selected group subcollections
  useEffect(() => {
    const gid = activeGroup?.id;
    if (!gid) {
      setMembers([]);
      setContributions([]);
      setAuditLogs([]);
      return;
    }

    const unsubMembers = onSnapshot(
      query(collection(db, `savings_groups/${gid}/members`), where('groupId', '==', gid), limit(30)),
      (snap) => setMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupMember, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `savings_groups/${gid}/members`),
    );

    const unsubContribs = onSnapshot(
      query(
        collection(db, `savings_groups/${gid}/contributions`),
        where('groupId', '==', gid),
        orderBy('date', 'desc'),
        limit(120),
      ),
      (snap) => setContributions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupContribution, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `savings_groups/${gid}/contributions`),
    );

    const unsubLogs = onSnapshot(
      query(
        collection(db, `savings_groups/${gid}/audit_logs`),
        where('groupId', '==', gid),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
      (snap) => setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroupAuditLog, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `savings_groups/${gid}/audit_logs`),
    );

    fetchFamilyPermissions(gid).then(setFamilyPerms).catch(() => {});
    fetchFamilyPosts(gid).then(setFamilyPosts).catch(() => {});

    return () => {
      unsubMembers();
      unsubContribs();
      unsubLogs();
    };
  }, [activeGroup?.id]);

  const myRole: GroupRole = useMemo(
    () => members.find((m) => m.uid === uid)?.role || (activeGroup?.ownerId === uid ? 'owner' : 'viewer'),
    [members, uid, activeGroup],
  );
  const myPermissions: Omit<FamilyMemberPermissions, 'uid' | 'groupId' | 'updatedAt'> = useMemo(() => {
    const found = familyPerms.find((p) => p.uid === uid);
    return found || DEFAULT_FAMILY_PERMISSIONS;
  }, [familyPerms, uid]);
  const canApprove = ['owner', 'admin', 'treasurer'].includes(myRole);
  const canAdmin = ['owner', 'admin'].includes(myRole);
  const canContribute = myRole !== 'viewer';

  const handleSaveMyPerm = async (
    patch: Partial<Omit<FamilyMemberPermissions, 'uid' | 'groupId' | 'updatedAt' | 'revokedAt'>>,
  ) => {
    if (!activeGroup) return;
    const next = {
      privacyScope: myPermissions.privacyScope,
      canViewGoals: myPermissions.canViewGoals,
      canViewContributions: myPermissions.canViewContributions,
      canContribute: myPermissions.canContribute,
      canViewDashboard: myPermissions.canViewDashboard,
      canComment: myPermissions.canComment,
      canReceiveNotifications: myPermissions.canReceiveNotifications,
      canExportReport: myPermissions.canExportReport,
      sharePersonalBalanceSummary: myPermissions.sharePersonalBalanceSummary,
      ...patch,
    };
    try {
      await saveFamilyMemberPermissions(activeGroup.id, uid, displayName, next);
      const updated = await fetchFamilyPermissions(activeGroup.id);
      setFamilyPerms(updated);
      onNotify('Pengaturan izin & privasi diperbarui.');
    } catch {
      onNotify('Gagal memperbarui izin privasi.', 'error');
    }
  };

  const handleRevokePerm = async (targetUid: string) => {
    if (!activeGroup) return;
    try {
      await revokeFamilyMemberPermissions(activeGroup.id, targetUid, uid, displayName);
      const updated = await fetchFamilyPermissions(activeGroup.id);
      setFamilyPerms(updated);
      onNotify('Izin berbagi dicabut segera. Data pribadi pemilik akun tetap aman.');
    } catch {
      onNotify('Gagal mencabut izin.', 'error');
    }
  };

  const handleCreatePost = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !newPostText.trim()) return;
    try {
      await createFamilyPost(activeGroup.id, uid, displayName, newPostKind, newPostText);
      setNewPostText('');
      const refreshed = await fetchFamilyPosts(activeGroup.id);
      setFamilyPosts(refreshed);
      onNotify('Aktivitas keluarga diterbitkan.');
    } catch {
      onNotify('Gagal mengirim pembaruan keluarga.', 'error');
    }
  };

  const handleExportAuthorizedCsv = () => {
    if (!activeGroup) return;
    if (!canAdmin && !myPermissions.canExportReport) {
      onNotify('Anda belum mengaktifkan izin ekspor laporan grup pada tab Izin & Privasi.', 'error');
      return;
    }
    const esc = (v: string) => {
      const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const header = ['Tanggal', 'Anggota', 'Jenis', 'Nominal', 'Status', 'Catatan'].join(',');
    const rows = contributions.map((c) =>
      [c.date, esc(c.memberName), c.kind, String(c.amount), c.status, esc(c.note || '')].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uang-kas-keluarga-${activeGroup.id}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify('Laporan kontribusi keluarga diunduh ke CSV.');
  };

  const memberBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; approved: number; pending: number; committed: number }>();
    members.forEach((m) => map.set(m.uid, { name: m.displayName, approved: 0, pending: 0, committed: 0 }));
    contributions.forEach((c) => {
      const row = map.get(c.memberUid) || { name: c.memberName, approved: 0, pending: 0, committed: 0 };
      if (c.kind === 'commitment' && c.status !== 'rejected') {
        row.committed += c.amount;
      } else if (c.kind === 'deposit') {
        if (c.status === 'approved') row.approved += c.amount;
        if (c.status === 'pending') row.pending += c.amount;
      } else if (c.kind === 'withdrawal' && c.status === 'approved') {
        row.approved -= c.amount;
      }
      map.set(c.memberUid, row);
    });
    return Array.from(map.entries()).map(([mUid, stats]) => ({ uid: mUid, ...stats }));
  }, [members, contributions]);

  const handleCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    const target = parseIndonesianAmount(gTarget) || 0;
    if (!gName.trim() || target <= 0) {
      onNotify('Nama grup dan target tabungan harus diisi dengan benar.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const id = await createSavingsGroup(uid, displayName, {
        name: gName,
        description: gDesc,
        currency: gCurrency,
        targetAmount: target,
        targetDate: gDate,
      });
      setSelectedGroupId(id);
      setCreateOpen(false);
      setGName('');
      setGDesc('');
      setGTarget('');
      onNotify('Grup Tabungan Bersama berhasil dibuat.');
    } catch {
      onNotify('Gagal membuat grup tabungan bersama.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddContrib = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const amt = parseIndonesianAmount(cAmount) || 0;
    if (amt <= 0) {
      onNotify('Nominal harus lebih dari 0.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitGroupContribution(activeGroup.id, uid, displayName, {
        kind: cKind,
        amount: amt,
        note: cNote || `${KIND_LABELS[cKind]} oleh ${displayName}`,
        date: cDate,
      });
      setContribOpen(false);
      setCAmount('');
      setCNote('');
      onNotify('Catatan dikirim dan menunggu verifikasi Bendahara/Admin.');
    } catch {
      onNotify('Gagal mengirim catatan kontribusi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (contrib: GroupContribution, next: 'approved' | 'rejected' | 'reversed') => {
    if (!activeGroup) return;
    try {
      await reviewGroupContribution(activeGroup.id, contrib, uid, displayName, next);
      onNotify(
        next === 'approved'
          ? 'Kontribusi disetujui dan saldo grup diperbarui.'
          : next === 'rejected'
          ? 'Kontribusi ditolak.'
          : 'Kontribusi dibatalkan (reversal).',
      );
    } catch {
      onNotify('Gagal memproses persetujuan.', 'error');
    }
  };

  const handleSearchInvite = async () => {
    setSearching(true);
    try {
      const results = await searchPublicProfiles(inviteQuery);
      const existingIds = new Set(activeGroup?.memberIds || []);
      setSearchResults(results.filter((r) => !existingIds.has(r.uid)));
    } catch {
      onNotify('Gagal mencari profil pengguna.', 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleInvite = async (target: PublicProfile) => {
    if (!activeGroup) return;
    try {
      await inviteMemberToGroup(activeGroup, uid, displayName, target.uid, inviteRole);
      onNotify(`Undangan dikirim ke @${target.username}.`);
      setInviteOpen(false);
    } catch {
      onNotify('Gagal mengirim undangan grup.', 'error');
    }
  };

  const progressPct =
    activeGroup && activeGroup.targetAmount > 0
      ? Math.min(100, Math.round((activeGroup.approvedBalance / activeGroup.targetAmount) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Tabungan Bersama</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Pencatatan dan koordinasi kontribusi grup secara transparan · bukan transfer dana bank otomatis.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#6D001A] hover:bg-[#520014] text-white text-xs font-semibold cursor-pointer min-h-[40px]"
        >
          <Plus className="w-4 h-4" />
          Buat Grup Baru
        </button>
      </div>

      {/* Incoming pending invitations */}
      {invitations.length > 0 && (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-[#F1E8D5]/60 dark:bg-[#1F1E1B] p-4 space-y-3">
          <div className="text-xs font-semibold text-[#171614] dark:text-[#F1E8D5]">
            Undangan Grup Menunggu Konfirmasi ({invitations.length})
          </div>
          {invitations.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-amber-200/60 dark:border-neutral-800">
              <div className="text-xs">
                <span className="font-semibold">{inv.groupName}</span>
                <span className="text-neutral-500"> · dari {inv.fromName} · peran {ROLE_LABELS[inv.role]}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => respondGroupInvitation(inv, uid, displayName, true).then(() => onNotify(`Bergabung ke ${inv.groupName}`))}
                  className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-medium cursor-pointer"
                >
                  Terima
                </button>
                <button
                  type="button"
                  onClick={() => respondGroupInvitation(inv, uid, displayName, false).then(() => onNotify('Undangan ditolak.'))}
                  className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
                >
                  Tolak
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Honest tracking disclaimer */}
      <div className="flex items-start gap-2.5 text-xs text-neutral-600 dark:text-neutral-400 bg-white dark:bg-[#1F1E1B] border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5">
        <ShieldCheck className="w-4 h-4 text-[#287A52] shrink-0 mt-0.5" />
        <p>
          <strong>Pemisahan Kepemilikan Uang (V4):</strong> Saldo dompet pribadi setiap anggota <strong>tidak pernah</strong> digabungkan secara otomatis. Tabungan keluarga menggunakan buku besar kontribusi tersendiri dengan izin berbagi granular, pencabutan akses instan, dan persetujuan peran. Sistem tidak menahan atau mentransfer dana riil antar bank tanpa mitra berlisensi OJK/BI.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-10 text-center space-y-3">
          <Users className="w-8 h-8 mx-auto text-neutral-400" />
          <h2 className="text-sm font-semibold">Belum Ada Grup Tabungan Bersama</h2>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Buat grup untuk merencanakan tabungan liburan, dana darurat keluarga, atau proyek bersama lengkap dengan persetujuan setoran dan log audit.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Group selector rail */}
          <div className="lg:col-span-4 space-y-2.5">
            {groups.map((g) => {
              const selected = activeGroup?.id === g.id;
              const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.approvedBalance / g.targetAmount) * 100)) : 0;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroupId(g.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#6D001A] bg-[#FDF2F4]/60 dark:bg-[#6D001A]/15'
                      : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">{g.name}</span>
                    <span className="text-[11px] font-mono text-neutral-500">{g.currency}</span>
                  </div>
                  <div className="mt-2 font-mono text-base font-bold tabular-nums">
                    {formatCurrencyAmount(g.approvedBalance, g.currency)}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-neutral-500">
                    <span>Target {formatCurrencyAmount(g.targetAmount, g.currency)}</span>
                    <span className="tabular-nums font-medium">{pct}%</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                    <div className="h-full bg-[#6D001A] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="mt-2 text-[11px] text-neutral-500">
                    {g.memberIds.length} anggota · Tenggat {g.targetDate}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected group workspace */}
          {activeGroup && (
            <div className="lg:col-span-8 space-y-5">
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold">{activeGroup.name}</h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      {activeGroup.description || 'Tabungan bersama terkoordinasi.'} · Peran Anda: <strong>{ROLE_LABELS[myRole]}</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setInviteOpen(true);
                          setSearchResults([]);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Undang
                      </button>
                    )}
                    {canContribute && (
                      <button
                        type="button"
                        onClick={() => setContribOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#6D001A] hover:bg-[#520014] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Catat Kontribusi
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                  <div>
                    <div className="text-[11px] text-neutral-500">Saldo Disetujui</div>
                    <div className="font-mono text-lg font-bold tabular-nums text-[#16A34A] dark:text-emerald-400">
                      {formatCurrencyAmount(activeGroup.approvedBalance, activeGroup.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-neutral-500">Komitmen Rencana</div>
                    <div className="font-mono text-lg font-bold tabular-nums">
                      {formatCurrencyAmount(activeGroup.committedTotal, activeGroup.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-neutral-500">Target ({progressPct}%)</div>
                    <div className="font-mono text-lg font-bold tabular-nums">
                      {formatCurrencyAmount(activeGroup.targetAmount, activeGroup.currency)}
                    </div>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                  <div className="h-full bg-[#6D001A] transition-all" style={{ width: `${progressPct}%` }} />
                </div>
              </div>

              {/* Sub-tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800">
                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { id: 'ledger', label: `Kontribusi (${contributions.length})` },
                    { id: 'members', label: `Anggota (${members.length})` },
                    { id: 'permissions', label: 'Izin & Privasi' },
                    { id: 'feed', label: `Aktivitas (${familyPosts.length})` },
                    { id: 'audit', label: `Log Audit (${auditLogs.length})` },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id as typeof activeTab)}
                      className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                        activeTab === t.id
                          ? 'border-[#F06432] text-[#F06432]'
                          : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {(canAdmin || myPermissions.canExportReport) && (
                  <button
                    type="button"
                    onClick={handleExportAuthorizedCsv}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 mb-1 rounded-lg border uk-border text-[11px] font-medium cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Ekspor CSV
                  </button>
                )}
              </div>

              {activeTab === 'ledger' && (
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] divide-y divide-neutral-200 dark:divide-neutral-800">
                  {contributions.length === 0 ? (
                    <div className="p-8 text-center text-xs text-neutral-500">
                      Belum ada catatan komitmen, setoran, atau penarikan pada grup ini.
                    </div>
                  ) : (
                    contributions.map((c) => (
                      <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold">{c.memberName}</span>
                            <span className="text-xs text-neutral-400">·</span>
                            <span className="text-xs text-neutral-600 dark:text-neutral-300">{KIND_LABELS[c.kind]}</span>
                            <span className="text-xs text-neutral-400">·</span>
                            <span className="text-xs font-mono text-neutral-500">{c.date}</span>
                          </div>
                          {c.note && <p className="text-xs text-neutral-500 mt-1">{c.note}</p>}
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium">
                            {c.status === 'pending' && <><Clock className="w-3.5 h-3.5 text-amber-500" /><span className="text-amber-600 dark:text-amber-400">Menunggu verifikasi</span></>}
                            {c.status === 'approved' && <><CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" /><span className="text-[#16A34A] dark:text-emerald-400">Disetujui</span></>}
                            {c.status === 'rejected' && <><XCircle className="w-3.5 h-3.5 text-[#E11D48]" /><span className="text-[#E11D48] dark:text-rose-400">Ditolak</span></>}
                            {c.status === 'reversed' && <><RotateCcw className="w-3.5 h-3.5 text-neutral-400" /><span className="text-neutral-500">Dibatalkan (Reversal)</span></>}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className={`font-mono text-sm font-bold tabular-nums ${c.kind === 'withdrawal' ? 'text-[#E11D48]' : 'text-[#16A34A] dark:text-emerald-400'}`}>
                            {c.kind === 'withdrawal' ? '-' : '+'}
                            {formatCurrencyAmount(c.amount, activeGroup.currency)}
                          </span>
                          {canApprove && c.status === 'pending' && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleReview(c, 'approved')}
                                className="px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-medium cursor-pointer"
                              >
                                Setujui
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReview(c, 'rejected')}
                                className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium cursor-pointer"
                              >
                                Tolak
                              </button>
                            </div>
                          )}
                          {canApprove && c.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleReview(c, 'reversed')}
                              className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 cursor-pointer"
                            >
                              Reversal
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'members' && (
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] divide-y divide-neutral-200 dark:divide-neutral-800">
                  {memberBreakdown.map((mb) => {
                    const mDoc = members.find((x) => x.uid === mb.uid);
                    return (
                      <div key={mb.uid} className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold">{mb.name}</div>
                          <div className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                            Disetujui: {formatCurrencyAmount(mb.approved, activeGroup.currency)} · Komitmen: {formatCurrencyAmount(mb.committed, activeGroup.currency)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {canAdmin && mDoc && mDoc.role !== 'owner' ? (
                            <select
                              value={mDoc.role}
                              onChange={(e) =>
                                updateGroupMemberRole(
                                  activeGroup.id,
                                  mDoc.uid,
                                  uid,
                                  displayName,
                                  e.target.value as Exclude<GroupRole, 'owner'>,
                                ).then(() => onNotify('Peran anggota diperbarui.'))
                              }
                              aria-label="Peran anggota"
                              className="text-xs px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                            >
                              <option value="admin">Admin</option>
                              <option value="treasurer">Bendahara</option>
                              <option value="member">Anggota</option>
                              <option value="viewer">Pengamat</option>
                            </select>
                          ) : (
                            <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                              {mDoc ? ROLE_LABELS[mDoc.role] : 'Anggota'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {activeTab === 'permissions' && (
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#F06432]" />
                        Kontrol Izin & Privasi Anda
                      </h3>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Atur apa yang boleh dibagikan ke grup keluarga ini. Anda dapat mencabut izin kapan saja secara instan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokePerm(uid)}
                      className="px-3 py-1.5 rounded-lg border border-[#B9382A] text-[#B9382A] text-xs font-semibold cursor-pointer hover:bg-[#B9382A]/10"
                    >
                      Cabut Izin Saya Sekarang
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="sm:col-span-2 space-y-1">
                      <span className="font-medium text-neutral-600 dark:text-neutral-300">Cakupan Privasi</span>
                      <select
                        value={myPermissions.privacyScope}
                        onChange={(e) => handleSaveMyPerm({ privacyScope: e.target.value as FamilyPrivacyScope })}
                        className="w-full px-3 py-2 rounded-lg border uk-border bg-transparent"
                      >
                        <option value="private">Privat (tidak membagikan aktivitas)</option>
                        <option value="shared_goal">Hanya Target Bersama (Direkomendasikan)</option>
                        <option value="family_visible">Terlihat oleh Anggota Keluarga</option>
                      </select>
                    </label>
                    {[
                      { key: 'canViewGoals' as const, label: 'Izinkan melihat target tabungan bersama' },
                      { key: 'canViewContributions' as const, label: 'Izinkan melihat riwayat kontribusi' },
                      { key: 'canContribute' as const, label: 'Izinkan pencatatan kontribusi bersama' },
                      { key: 'canViewDashboard' as const, label: 'Tampilkan pada dashboard keluarga' },
                      { key: 'canComment' as const, label: 'Izinkan komentar di aktivitas keluarga' },
                      { key: 'canReceiveNotifications' as const, label: 'Terima notifikasi target keluarga' },
                      { key: 'canExportReport' as const, label: 'Izinkan ekspor laporan CSV grup' },
                      { key: 'sharePersonalBalanceSummary' as const, label: 'Bagikan ringkasan saldo pribadi (default mati)' },
                    ].map((opt) => (
                      <label key={opt.key} className="flex items-center justify-between gap-2 p-2.5 rounded-lg border uk-border cursor-pointer">
                        <span>{opt.label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(myPermissions[opt.key])}
                          onChange={(e) => handleSaveMyPerm({ [opt.key]: e.target.checked })}
                        />
                      </label>
                    ))}
                  </div>

                  {canAdmin && familyPerms.length > 0 && (
                    <div className="pt-4 border-t uk-border space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                        Status Izin Anggota (Admin hanya dapat mencabut, tidak dapat membuka akun pribadi)
                      </div>
                      {familyPerms.map((fp) => {
                        const mName = members.find((m) => m.uid === fp.uid)?.displayName || fp.uid.slice(0, 8);
                        return (
                          <div key={fp.uid} className="flex items-center justify-between text-xs py-2 border-b uk-border last:border-b-0">
                            <div>
                              <span className="font-semibold">{mName}</span>
                              <span className="text-neutral-500"> · {fp.privacyScope}</span>
                            </div>
                            {fp.uid !== uid && fp.privacyScope !== 'private' && (
                              <button
                                type="button"
                                onClick={() => handleRevokePerm(fp.uid)}
                                className="text-[11px] text-[#B9382A] hover:underline cursor-pointer"
                              >
                                Cabut Berbagi
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'feed' && (
                <div className="space-y-4">
                  <form onSubmit={handleCreatePost} className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <MessageSquarePlus className="w-4 h-4 text-[#F06432]" />
                      <span className="font-semibold">Aktivitas Privat Keluarga</span>
                      <select
                        value={newPostKind}
                        onChange={(e) => setNewPostKind(e.target.value as FamilyFeedPost['kind'])}
                        className="ml-auto px-2.5 py-1 rounded-lg border uk-border bg-transparent text-[11px]"
                      >
                        <option value="update">Pembaruan</option>
                        <option value="contribution">Kontribusi</option>
                        <option value="milestone">Pencapaian</option>
                        <option value="reminder">Pengingat</option>
                      </select>
                    </div>
                    <textarea
                      value={newPostText}
                      onChange={(e) => setNewPostText(e.target.value)}
                      rows={2}
                      maxLength={800}
                      placeholder='Contoh: "Kontribusi tabungan liburan bulan ini sudah dicatat."'
                      className="w-full px-3 py-2 rounded-lg border uk-border bg-transparent"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={!newPostText.trim()}
                        className="px-4 py-1.5 rounded-lg bg-[#F06432] text-white font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Kirim ke Keluarga
                      </button>
                    </div>
                  </form>

                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] divide-y divide-neutral-200 dark:divide-neutral-800">
                    {familyPosts.length === 0 ? (
                      <div className="p-8 text-center text-xs text-neutral-500">
                        Belum ada pembaruan di feed privat keluarga ini.
                      </div>
                    ) : (
                      familyPosts.map((post) => (
                        <div key={post.id} className="p-4 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="font-semibold">{post.authorName}</span>
                              <span className="text-neutral-500 font-mono text-[10px] ml-2 uppercase">{post.kind}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await likeFamilyPost(activeGroup.id, post.id, post.likesCount || 0);
                                  setFamilyPosts((prev) =>
                                    prev.map((x) => (x.id === post.id ? { ...x, likesCount: (x.likesCount || 0) + 1 } : x)),
                                  );
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border uk-border cursor-pointer"
                              >
                                <Heart className="w-3 h-3 text-[#F06432]" />
                                {post.likesCount || 0}
                              </button>
                              {(post.authorUid === uid || canAdmin) && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteFamilyPost(activeGroup.id, post.id);
                                    setFamilyPosts((prev) => prev.filter((x) => x.id !== post.id));
                                    onNotify('Postingan dihapus.');
                                  }}
                                  className="p-1 text-neutral-400 hover:text-[#B9382A] cursor-pointer"
                                  aria-label="Hapus postingan"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-neutral-700 dark:text-neutral-200 whitespace-pre-wrap">{post.content}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'audit' && (
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] divide-y divide-neutral-200 dark:divide-neutral-800">
                  {auditLogs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-neutral-500">Belum ada log audit.</div>
                  ) : (
                    auditLogs.map((log) => (
                      <div key={log.id} className="p-3.5 flex items-start gap-2.5 text-xs">
                        <History className="w-3.5 h-3.5 text-neutral-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="font-semibold">{log.actorName}</span>
                          <span className="text-neutral-400"> · </span>
                          <span className="font-mono text-[11px] text-neutral-500">{log.action}</span>
                          <p className="text-neutral-600 dark:text-neutral-300 mt-0.5">{log.detail}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal: Create Group */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Buat Grup Tabungan Bersama">
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Nama Grup</label>
            <input required value={gName} onChange={(e) => setGName(e.target.value)} placeholder="Contoh: Dana Liburan Jepang 2027" className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Deskripsi Singkat</label>
            <input value={gDesc} onChange={(e) => setGDesc(e.target.value)} placeholder="Tujuan dan jadwal setoran rutin..." className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Mata Uang Grup</label>
              <select value={gCurrency} onChange={(e) => setGCurrency(e.target.value as DisplayCurrency)} className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent">
                <option value="IDR">IDR (Rupiah)</option>
                <option value="JPY">JPY (Yen)</option>
                <option value="USD">USD (Dolar AS)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target Nominal</label>
              <input required value={gTarget} onChange={(e) => setGTarget(e.target.value)} placeholder="15jt / 15000000" className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tenggat Target</label>
            <input type="date" required value={gDate} onChange={(e) => setGDate(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <button disabled={submitting} type="submit" className="w-full py-2.5 rounded-lg bg-[#6D001A] hover:bg-[#520014] text-white text-sm font-semibold cursor-pointer disabled:opacity-60">
            {submitting ? 'Membuat Grup...' : 'Buat Grup'}
          </button>
        </form>
      </Modal>

      {/* Modal: Submit Contribution */}
      <Modal open={contribOpen} onClose={() => setContribOpen(false)} title="Catat Komitmen / Setoran / Penarikan">
        <form onSubmit={handleAddContrib} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(['commitment', 'deposit', 'withdrawal'] as ContributionKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setCKind(k)}
                className={`py-2 px-2 rounded-lg text-[11px] font-medium border cursor-pointer ${
                  cKind === k
                    ? 'border-[#6D001A] bg-[#FDF2F4] dark:bg-[#6D001A]/20 text-[#6D001A] dark:text-rose-300'
                    : 'border-neutral-300 dark:border-neutral-700'
                }`}
              >
                {KIND_LABELS[k]}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nominal ({activeGroup?.currency || 'IDR'})</label>
            <input required value={cAmount} onChange={(e) => setCAmount(e.target.value)} placeholder="500rb / 500000" className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tanggal</label>
            <input type="date" required value={cDate} onChange={(e) => setCDate(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Catatan</label>
            <input value={cNote} onChange={(e) => setCNote(e.target.value)} placeholder="Bukti referensi / keterangan setoran..." className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <p className="text-[11px] text-neutral-500">
            Seluruh setoran & penarikan berstatus <strong>Menunggu verifikasi</strong> hingga disetujui Pemilik/Admin/Bendahara.
          </p>
          <button disabled={submitting} type="submit" className="w-full py-2.5 rounded-lg bg-[#6D001A] hover:bg-[#520014] text-white text-sm font-semibold cursor-pointer disabled:opacity-60">
            {submitting ? 'Mengirim...' : 'Kirim Catatan'}
          </button>
        </form>
      </Modal>

      {/* Modal: Invite Member */}
      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Undang Anggota Grup">
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              value={inviteQuery}
              onChange={(e) => setInviteQuery(e.target.value)}
              placeholder="Cari username atau nama publik..."
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
            />
            <button type="button" onClick={handleSearchInvite} className="px-4 py-2 rounded-lg bg-[#171614] dark:bg-neutral-800 text-white text-xs font-medium cursor-pointer">
              {searching ? 'Mencari...' : 'Cari'}
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Peran yang Diberikan</label>
            <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as Exclude<GroupRole, 'owner'>)} className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent">
              <option value="member">Anggota (Catat Kontribusi)</option>
              <option value="treasurer">Bendahara (Verifikasi Setoran)</option>
              <option value="admin">Admin (Kelola Anggota & Grup)</option>
              <option value="viewer">Pengamat (Lihat Saja)</option>
            </select>
          </div>
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-56 overflow-y-auto">
            {searchResults.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4 text-center">
                Cari pengguna yang sudah mengaktifkan profil publik di menu Komunitas.
              </p>
            ) : (
              searchResults.map((p) => (
                <div key={p.uid} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">{p.displayName}</div>
                    <div className="text-xs text-neutral-500">@{p.username}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleInvite(p)}
                    className="px-3 py-1.5 rounded-lg bg-[#6D001A] text-white text-xs font-medium cursor-pointer"
                  >
                    Kirim Undangan
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
