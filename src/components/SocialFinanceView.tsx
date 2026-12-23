import { useEffect, useState, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Flag,
  Heart,
  MessageSquare,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  addPostComment,
  blockUser,
  createSocialPost,
  deleteSocialPost,
  getOrCreateDirectConversation,
  likeSocialPost,
  removeFriendship,
  respondFriendRequest,
  searchPublicProfiles,
  sendFriendRequest,
  submitContentReport,
  upsertPublicProfile,
} from '../services/ecosystemStore';
import { Modal } from './Modal';
import type {
  FriendRequest,
  Friendship,
  PostComment,
  PublicProfile,
  SocialPost,
} from '../types/finance';

interface SocialFinanceViewProps {
  uid: string;
  displayName: string;
  publicProfile: PublicProfile | null;
  onStartChat: (convId: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const CATEGORY_LABELS: Record<SocialPost['category'], string> = {
  tips: 'Tips Hemat',
  milestone: 'Pencapaian',
  diskusi: 'Diskusi',
  edukasi: 'Edukasi',
};

export function SocialFinanceView({
  uid,
  displayName,
  publicProfile,
  onStartChat,
  onNotify,
}: SocialFinanceViewProps) {
  const [tab, setTab] = useState<'feed' | 'friends' | 'profile'>('feed');
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState('');

  const [incomingReqs, setIncomingReqs] = useState<FriendRequest[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FriendRequest[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [discoverTerm, setDiscoverTerm] = useState('');
  const [discoverResults, setDiscoverResults] = useState<PublicProfile[]>([]);

  // Post composer
  const [postContent, setPostContent] = useState('');
  const [postCategory, setPostCategory] = useState<SocialPost['category']>('tips');
  const [postVisibility, setPostVisibility] = useState<SocialPost['visibility']>('public');
  const [submitting, setSubmitting] = useState(false);

  // Public profile editor (Split Collection — zero PII/balances!)
  const [username, setUsername] = useState(publicProfile?.username || '');
  const [pName, setPName] = useState(publicProfile?.displayName || displayName);
  const [bio, setBio] = useState(publicProfile?.bio || '');
  const [showStatus, setShowStatus] = useState(publicProfile?.showActivityStatus ?? true);

  // Report modal
  const [reportTarget, setReportTarget] = useState<{ type: 'post' | 'user'; id: string } | null>(null);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    if (publicProfile) {
      setUsername(publicProfile.username);
      setPName(publicProfile.displayName);
      setBio(publicProfile.bio || '');
      setShowStatus(publicProfile.showActivityStatus);
    }
  }, [publicProfile]);

  // Public & own posts
  useEffect(() => {
    const q = query(
      collection(db, 'posts'),
      where('visibility', '==', 'public'),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    return onSnapshot(
      q,
      (snap) => setPosts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SocialPost, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts'),
    );
  }, []);

  // Comments for expanded post
  useEffect(() => {
    if (!openCommentsPostId) {
      setComments([]);
      return;
    }
    const q = query(
      collection(db, `posts/${openCommentsPostId}/comments`),
      where('postId', '==', openCommentsPostId),
      orderBy('createdAt', 'asc'),
      limit(40),
    );
    return onSnapshot(
      q,
      (snap) => setComments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostComment, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `posts/${openCommentsPostId}/comments`),
    );
  }, [openCommentsPostId]);

  // Friend requests & friendships
  useEffect(() => {
    const unsubIn = onSnapshot(
      query(collection(db, 'friend_requests'), where('toUid', '==', uid), where('status', '==', 'pending'), limit(25)),
      (snap) => setIncomingReqs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }))),
      (err) => console.warn('Incoming friend reqs:', err),
    );
    const unsubOut = onSnapshot(
      query(collection(db, 'friend_requests'), where('fromUid', '==', uid), where('status', '==', 'pending'), limit(25)),
      (snap) => setOutgoingReqs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }))),
      (err) => console.warn('Outgoing friend reqs:', err),
    );
    const unsubFriends = onSnapshot(
      query(collection(db, 'friendships'), where('memberIds', 'array-contains', uid), limit(50)),
      (snap) => setFriendships(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Friendship, 'id'>) }))),
      (err) => console.warn('Friendships:', err),
    );
    return () => {
      unsubIn();
      unsubOut();
      unsubFriends();
    };
  }, [uid]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await upsertPublicProfile(uid, {
        username,
        displayName: pName || displayName,
        bio,
        showActivityStatus: showStatus,
      });
      onNotify('Profil sosial publik diperbarui. Data saldo & email tetap privat.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan profil publik.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishPost = async (e: FormEvent) => {
    e.preventDefault();
    if (!postContent.trim()) return;
    setSubmitting(true);
    try {
      await createSocialPost(uid, publicProfile?.displayName || displayName, {
        authorUsername: publicProfile?.username,
        content: postContent,
        category: postCategory,
        visibility: postVisibility,
      });
      setPostContent('');
      onNotify(postVisibility === 'public' ? 'Postingan dibagikan ke komunitas.' : 'Catatan disimpan secara privat.');
    } catch {
      onNotify('Gagal memublikasikan postingan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddComment = async (postId: string) => {
    if (!commentText.trim()) return;
    try {
      await addPostComment(postId, uid, publicProfile?.displayName || displayName, commentText);
      setCommentText('');
    } catch {
      onNotify('Gagal menambahkan komentar.', 'error');
    }
  };

  const handleDiscover = async () => {
    try {
      const results = await searchPublicProfiles(discoverTerm);
      setDiscoverResults(results.filter((r) => r.uid !== uid));
    } catch {
      onNotify('Gagal memuat daftar profil publik.', 'error');
    }
  };

  const handleDirectChat = async (peerUid: string, peerName: string) => {
    try {
      const convId = await getOrCreateDirectConversation(uid, publicProfile?.displayName || displayName, peerUid, peerName);
      onStartChat(convId);
    } catch {
      onNotify('Gagal membuka percakapan.', 'error');
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportTarget || reportReason.trim().length < 3) return;
    try {
      await submitContentReport(uid, reportTarget.type, reportTarget.id, reportReason);
      setReportTarget(null);
      setReportReason('');
      onNotify('Laporan moderasi telah dikirim.');
    } catch {
      onNotify('Gagal mengirim laporan.', 'error');
    }
  };

  const friendUidSet = new Set(
    friendships.flatMap((f) => f.memberIds.filter((id) => id !== uid)),
  );
  const pendingOutSet = new Set(outgoingReqs.map((r) => r.toUid));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Komunitas & Sosial Finansial</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Berbagi tips & pencapaian secara sukarela · saldo pribadi, email, dan riwayat transaksi tidak pernah dibagikan otomatis.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 overflow-x-auto">
        {[
          { id: 'feed', label: 'Feed Komunitas' },
          { id: 'friends', label: `Teman (${friendships.length}${incomingReqs.length ? ` · +${incomingReqs.length}` : ''})` },
          { id: 'profile', label: publicProfile ? `Profil (@${publicProfile.username})` : 'Aktifkan Profil Publik' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap cursor-pointer ${
              tab === item.id
                ? 'border-[#6D001A] text-[#6D001A] dark:text-rose-300'
                : 'border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'feed' && (
        <div className="max-w-3xl space-y-5">
          {/* Composer */}
          <form
            onSubmit={handlePublishPost}
            className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-4 space-y-3"
          >
            <textarea
              rows={3}
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Bagikan strategi hemat, pengalaman dana darurat, atau pertanyaan literasi finansial..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent resize-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <select
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value as SocialPost['category'])}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent"
                  aria-label="Kategori postingan"
                >
                  <option value="tips">Tips Hemat</option>
                  <option value="milestone">Pencapaian</option>
                  <option value="diskusi">Diskusi</option>
                  <option value="edukasi">Edukasi</option>
                </select>
                <select
                  value={postVisibility}
                  onChange={(e) => setPostVisibility(e.target.value as SocialPost['visibility'])}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent"
                  aria-label="Visibilitas postingan"
                >
                  <option value="public">Publik (Komunitas)</option>
                  <option value="private">Pribadi (Catatan)</option>
                </select>
              </div>
              <button
                disabled={submitting || !postContent.trim()}
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6D001A] hover:bg-[#520014] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Bagikan
              </button>
            </div>
          </form>

          {/* Feed list */}
          {posts.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-10 text-center text-xs text-neutral-500">
              Belum ada postingan komunitas. Jadilah yang pertama berbagi wawasan finansial yang bermanfaat.
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => (
                <article
                  key={post.id}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap text-sm">
                        <span className="font-semibold">{post.authorName}</span>
                        {post.authorUsername && (
                          <span className="text-xs text-neutral-500">@{post.authorUsername}</span>
                        )}
                        <span className="text-xs text-neutral-400">·</span>
                        <span className="text-xs text-[#6D001A] dark:text-rose-300 font-medium">
                          {CATEGORY_LABELS[post.category]}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {post.authorId === uid ? (
                        <button
                          type="button"
                          onClick={() => deleteSocialPost(post.id).then(() => onNotify('Postingan dihapus.'))}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-[#E11D48] cursor-pointer"
                          aria-label="Hapus postingan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReportTarget({ type: 'post', id: post.id })}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-amber-600 cursor-pointer"
                          aria-label="Laporkan postingan"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap leading-relaxed">
                    {post.content}
                  </p>

                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-5 text-xs text-neutral-500">
                    <button
                      type="button"
                      onClick={() => likeSocialPost(post.id)}
                      className="inline-flex items-center gap-1.5 hover:text-[#E11D48] cursor-pointer"
                    >
                      <Heart className="w-3.5 h-3.5" />
                      <span className="tabular-nums">{post.likesCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenCommentsPostId(openCommentsPostId === post.id ? null : post.id)}
                      className="inline-flex items-center gap-1.5 hover:text-[#171614] dark:hover:text-white cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span className="tabular-nums">{post.commentsCount} Komentar</span>
                    </button>
                  </div>

                  {openCommentsPostId === post.id && (
                    <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
                      {comments.map((c) => (
                        <div key={c.id} className="text-xs bg-neutral-50 dark:bg-neutral-900/50 rounded-lg p-2.5">
                          <span className="font-semibold">{c.authorName}</span>
                          <p className="text-neutral-600 dark:text-neutral-300 mt-0.5">{c.content}</p>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <input
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Tulis komentar..."
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddComment(post.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#171614] dark:bg-neutral-800 text-white text-xs font-medium cursor-pointer"
                        >
                          Kirim
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'friends' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Incoming Requests & Current Friends */}
          <div className="space-y-4">
            {incomingReqs.length > 0 && (
              <div className="rounded-xl border border-amber-300/60 dark:border-amber-700/60 bg-[#F1E8D5]/50 dark:bg-[#1F1E1B] p-4 space-y-3">
                <h2 className="text-xs font-semibold">Permintaan Pertemanan Masuk ({incomingReqs.length})</h2>
                {incomingReqs.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium">{r.fromName}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => respondFriendRequest(r, true).then(() => onNotify(`${r.fromName} ditambahkan sebagai teman.`))}
                        className="px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white font-medium cursor-pointer"
                      >
                        Terima
                      </button>
                      <button
                        type="button"
                        onClick={() => respondFriendRequest(r, false).then(() => onNotify('Permintaan ditolak.'))}
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 font-medium cursor-pointer"
                      >
                        Tolak
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-4 space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Users className="w-4 h-4 text-[#6D001A] dark:text-rose-400" />
                Daftar Teman ({friendships.length})
              </h2>
              {friendships.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4 text-center">Belum ada teman terhubung.</p>
              ) : (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {friendships.map((f) => {
                    const peerUid = f.memberIds.find((id) => id !== uid) || '';
                    const peerName = f.names[peerUid] || 'Pengguna';
                    return (
                      <div key={f.id} className="py-3 flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{peerName}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDirectChat(peerUid, peerName)}
                            className="px-3 py-1.5 rounded-lg bg-[#6D001A] text-white text-xs font-medium cursor-pointer"
                          >
                            Pesan
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFriendship(f.id).then(() => onNotify('Pertemanan dihapus.'))}
                            className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-500 cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Discover Public Users */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-4 space-y-4">
            <h2 className="text-sm font-semibold">Cari Pengguna Publik</h2>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={discoverTerm}
                  onChange={(e) => setDiscoverTerm(e.target.value)}
                  placeholder="Cari nama atau username..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                />
              </div>
              <button
                type="button"
                onClick={handleDiscover}
                className="px-4 py-2 rounded-lg bg-[#171614] dark:bg-neutral-800 text-white text-xs font-medium cursor-pointer"
              >
                Cari
              </button>
            </div>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-72 overflow-y-auto">
              {discoverResults.length === 0 ? (
                <p className="text-xs text-neutral-500 py-6 text-center">
                  Tekan &ldquo;Cari&rdquo; untuk menampilkan pengguna yang mengaktifkan profil publik.
                </p>
              ) : (
                discoverResults.map((p) => (
                  <div key={p.uid} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{p.displayName}</div>
                      <div className="text-xs text-neutral-500">@{p.username}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {friendUidSet.has(p.uid) ? (
                        <span className="inline-flex items-center gap-1 text-xs text-[#16A34A] font-medium">
                          <UserCheck className="w-3.5 h-3.5" />
                          Teman
                        </span>
                      ) : pendingOutSet.has(p.uid) ? (
                        <span className="text-xs text-neutral-500">Menunggu</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            sendFriendRequest(uid, publicProfile?.displayName || displayName, p.uid, p.displayName).then(
                              () => onNotify(`Permintaan dikirim ke @${p.username}`),
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#6D001A] text-white text-xs font-medium cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Tambah
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => blockUser(uid, p.uid).then(() => onNotify('Pengguna diblokir.'))}
                        className="p-1.5 text-neutral-400 hover:text-[#E11D48] cursor-pointer"
                        aria-label="Blokir pengguna"
                        title="Blokir"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-xl rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] p-6 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold">Profil Sosial Publik (Terpisah dari Data Keuangan)</h2>
            <p className="text-xs text-neutral-500 mt-1">
              Hanya informasi di bawah ini yang dapat ditemukan pengguna lain. Email, saldo dompet, anggaran, dan transaksi Anda tidak pernah muncul di profil ini.
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Username (huruf kecil, angka, garis bawah)</label>
            <input
              required
              minLength={3}
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              placeholder="contoh: abi_keuangan"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nama Tampilan</label>
            <input
              required
              maxLength={80}
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Bio Singkat</label>
            <textarea
              rows={2}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Minat keuangan, target menabung, atau fokus belajar..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
            />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={showStatus}
              onChange={(e) => setShowStatus(e.target.checked)}
              className="rounded"
            />
            Tampilkan status aktivitas singkat kepada teman
          </label>
          <button
            disabled={submitting}
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#6D001A] hover:bg-[#520014] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Profil Publik'}
          </button>
        </form>
      )}

      {/* Report Modal */}
      <Modal open={Boolean(reportTarget)} onClose={() => setReportTarget(null)} title="Laporkan Konten / Pengguna">
        <form onSubmit={handleSubmitReport} className="space-y-4">
          <textarea
            rows={3}
            required
            minLength={3}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="Jelaskan alasan pelaporan (spam, penipuan, konten tidak pantas)..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
          />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-semibold cursor-pointer">
            Kirim Laporan
          </button>
        </form>
      </Modal>
    </div>
  );
}
