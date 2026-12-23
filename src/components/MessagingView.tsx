import { useEffect, useState, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { MessageCircle, Plus, Send } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  createGroupConversation,
  sendChatMessage,
} from '../services/ecosystemStore';
import { Modal } from './Modal';
import type { ChatMessage, Conversation, Friendship } from '../types/finance';

interface MessagingViewProps {
  uid: string;
  displayName: string;
  initialConvId?: string | null;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function MessagingView({ uid, displayName, initialConvId, onNotify }: MessagingViewProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConvId || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);

  useEffect(() => {
    if (initialConvId) setActiveConvId(initialConvId);
  }, [initialConvId]);

  useEffect(() => {
    const q = query(
      collection(db, 'conversations'),
      where('memberIds', 'array-contains', uid),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) }));
        setConversations(list);
        if (!activeConvId && list.length > 0) setActiveConvId(list[0].id);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations'),
    );
  }, [uid]);

  useEffect(() => {
    const q = query(collection(db, 'friendships'), where('memberIds', 'array-contains', uid), limit(50));
    return onSnapshot(
      q,
      (snap) => setFriendships(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Friendship, 'id'>) }))),
      (err) => console.warn('Friendships list error:', err),
    );
  }, [uid]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, `conversations/${activeConvId}/messages`),
      where('conversationId', '==', activeConvId),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    return onSnapshot(
      q,
      (snap) => setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${activeConvId}/messages`),
    );
  }, [activeConvId]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  const getConvLabel = (conv: Conversation) => {
    if (conv.type === 'group') return conv.title;
    const peerUid = conv.memberIds.find((id) => id !== uid) || uid;
    return conv.memberNames[peerUid] || conv.title;
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeConvId || !draft.trim()) return;
    try {
      await sendChatMessage(activeConvId, uid, displayName, draft, replyTo || undefined);
      setDraft('');
      setReplyTo(null);
    } catch {
      onNotify('Gagal mengirim pesan.', 'error');
    }
  };

  const handleCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!groupTitle.trim() || selectedFriends.length === 0) {
      onNotify('Masukkan nama grup dan pilih minimal 1 teman.', 'error');
      return;
    }
    const peers = selectedFriends.map((fUid) => {
      const f = friendships.find((x) => x.memberIds.includes(fUid));
      return { uid: fUid, name: f?.names[fUid] || 'Pengguna' };
    });
    try {
      const convId = await createGroupConversation(uid, displayName, groupTitle, peers);
      setActiveConvId(convId);
      setNewGroupOpen(false);
      setGroupTitle('');
      setSelectedFriends([]);
      onNotify('Obrolan grup berhasil dibuat.');
    } catch {
      onNotify('Gagal membuat obrolan grup.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Pesan Realtime</h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Percakapan 1:1 dan grup terisolasi khusus untuk anggota yang diundang.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewGroupOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#6D001A] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Grup Chat
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1F1E1B] overflow-hidden min-h-[480px]">
        {/* Conversation list */}
        <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-neutral-200 dark:border-neutral-800 flex flex-col">
          <div className="p-3 border-b border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-500">
            Daftar Percakapan ({conversations.length})
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
            {conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-neutral-500">
                Belum ada percakapan. Mulai pesan dari daftar Teman di menu Komunitas.
              </div>
            ) : (
              conversations.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveConvId(conv.id)}
                  className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                    activeConvId === conv.id
                      ? 'bg-[#FDF2F4]/70 dark:bg-[#6D001A]/20'
                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">{getConvLabel(conv)}</span>
                    <span className="text-[10px] text-neutral-400">{conv.type === 'group' ? 'Grup' : 'DM'}</span>
                  </div>
                  <p className="text-xs text-neutral-500 truncate mt-1">
                    {conv.lastMessageText || 'Belum ada pesan'}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Message thread */}
        <div className="md:col-span-8 flex flex-col h-[520px]">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center text-xs text-neutral-500 gap-2 p-6">
              <MessageCircle className="w-7 h-7 text-neutral-400" />
              <span>Pilih percakapan untuk mulai mengirim pesan realtime.</span>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold">{getConvLabel(activeConv)}</div>
                  <div className="text-[11px] text-neutral-500">{activeConv.memberIds.length} peserta</div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8F9FA]/60 dark:bg-[#171614]/60">
                {messages.map((m) => {
                  const mine = m.senderId === uid;
                  return (
                    <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[80%] rounded-xl px-3.5 py-2.5 text-sm ${
                          mine
                            ? 'bg-[#6D001A] text-white'
                            : 'bg-white dark:bg-[#262522] border border-neutral-200 dark:border-neutral-700'
                        }`}
                      >
                        {!mine && <div className="text-[10px] font-semibold opacity-75 mb-0.5">{m.senderName}</div>}
                        {m.replyToText && (
                          <div className="text-[11px] opacity-75 border-l-2 border-current pl-2 mb-1 truncate">
                            {m.replyToText}
                          </div>
                        )}
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTo(m.text.slice(0, 120))}
                        className="text-[10px] text-neutral-400 hover:text-neutral-600 mt-1 cursor-pointer"
                      >
                        Balas
                      </button>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSend} className="p-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                {replyTo && (
                  <div className="flex items-center justify-between text-[11px] bg-neutral-100 dark:bg-neutral-800 px-3 py-1.5 rounded-lg">
                    <span className="truncate">Membalas: {replyTo}</span>
                    <button type="button" onClick={() => setReplyTo(null)} className="text-neutral-500 ml-2 cursor-pointer">×</button>
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Tulis pesan..."
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="px-4 py-2 rounded-lg bg-[#6D001A] hover:bg-[#520014] text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      <Modal open={newGroupOpen} onClose={() => setNewGroupOpen(false)} title="Buat Obrolan Grup">
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Nama Grup</label>
            <input required value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} placeholder="Contoh: Diskusi Tabungan Liburan" className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-2">Pilih Teman</label>
            {friendships.length === 0 ? (
              <p className="text-xs text-neutral-500">Tambahkan teman di menu Komunitas terlebih dahulu.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {friendships.map((f) => {
                  const pUid = f.memberIds.find((id) => id !== uid) || '';
                  const checked = selectedFriends.includes(pUid);
                  return (
                    <label key={f.id} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedFriends((prev) => (checked ? prev.filter((x) => x !== pUid) : [...prev, pUid]))
                        }
                      />
                      {f.names[pUid] || 'Pengguna'}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#6D001A] text-white text-sm font-semibold cursor-pointer">
            Buat Grup
          </button>
        </form>
      </Modal>
    </div>
  );
}
