import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Play, SendHorizonal, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { timeAgo } from '@/lib/format';
import { SHARED_VIDEO_TEXT } from '@/lib/share';
import type { ChatPeer } from '@/lib/chats';
import { resolveMediaUrl } from '@/lib/storage';
import VideoThumb from '@/components/VideoThumb';

type SharedVideo = { id: string; video_url: string; thumb_url: string | null };
type Message = { id: string; body: string; created_at: string; sender_id: string; video_id: string | null; video: SharedVideo | null };

const MESSAGE_FIELDS = 'id, body, created_at, sender_id, video_id, video:videos(id, video_url, thumb_url)';

/** A shared video's stored paths become links the player can load. */
async function withVideoLinks(message: Message): Promise<Message> {
  if (!message.video) return message;
  const [videoUrl, thumbUrl] = await Promise.all([resolveMediaUrl(message.video.video_url), resolveMediaUrl(message.video.thumb_url)]);
  return { ...message, video: { ...message.video, video_url: videoUrl ?? message.video.video_url, thumb_url: thumbUrl } };
}

type Props = {
  me: string;
  peer: ChatPeer;
  onClose: () => void;
  /** Opens a video that was shared in the chat. */
  onOpenVideo: (videoId: string) => void;
};

export default function ChatView({ me, peer, onClose, onOpenVideo }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      // A chat the user deleted shows only what was written after that.
      const clearRes = await supabase.from('chat_clears').select('cleared_at').eq('user_id', me).eq('peer_id', peer.id).maybeSingle();
      let query = supabase
        .from('messages')
        .select(MESSAGE_FIELDS)
        .or(`and(sender_id.eq.${me},recipient_id.eq.${peer.id}),and(sender_id.eq.${peer.id},recipient_id.eq.${me})`);
      if (clearRes.data) query = query.gt('created_at', clearRes.data.cleared_at);
      const { data, error: loadError } = await query.order('created_at', { ascending: false }).limit(200);
      const failure = clearRes.error ?? loadError;
      // Without the deletion mark a deleted chat could reappear, so nothing is shown on a failed read.
      const rows = failure ? [] : await Promise.all(((data ?? []) as unknown as Message[]).map(withVideoLinks));
      if (cancelled) return;
      if (failure) {
        console.error('messages load failed', failure);
        setError('Не удалось загрузить сообщения.');
      }
      setMessages(rows.reverse());
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [me, peer.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    const { data, error: sendError } = await supabase
      .from('messages')
      .insert({ sender_id: me, recipient_id: peer.id, body })
      .select(MESSAGE_FIELDS)
      .single();
    if (sendError || !data) {
      console.error('message send failed', sendError);
      setError('Не удалось отправить сообщение.');
    } else {
      setMessages((current) => [...current, data as unknown as Message]);
      setText('');
    }
    setSending(false);
  }

  async function deleteChat() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    const { error: clearError } = await supabase.rpc('clear_chat', { p_peer_id: peer.id });
    if (clearError) {
      console.error('chat delete failed', clearError);
      setDeleteError('Не удалось удалить чат. Попробуйте ещё раз.');
      setDeleting(false);
      return;
    }
    onClose();
  }

  return (
    <div className="absolute inset-0 z-50 flex flex-col bg-neutral-950" data-testid="chat">
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-3">
        <button onClick={onClose} aria-label="Назад к сообщениям" className="rounded-full p-1 text-white">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-neutral-700">
          {peer.avatar_url && <img src={peer.avatar_url} alt="" className="h-full w-full object-cover" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{peer.display_name}</p>
          <p className="truncate text-xs text-neutral-400">@{peer.username}</p>
        </div>
        <button onClick={() => { setDeleteError(null); setConfirmDelete(true); }} aria-label="Удалить чат" className="shrink-0 rounded-full p-2 text-neutral-300 active:scale-90">
          <Trash2 className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {loading && <p className="py-6 text-center text-sm text-neutral-500">Загрузка…</p>}
        {!loading && messages.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">Напишите первое сообщение.</p>}
        {messages.map((message) => {
          const mine = message.sender_id === me;
          return (
            <div key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[78%] rounded-2xl ${message.video ? 'p-1.5' : 'px-3.5 py-2'} ${mine ? 'rounded-br-sm bg-rose-500 text-white' : 'rounded-bl-sm bg-neutral-800 text-white'}`} data-testid={message.video ? 'chat-video' : undefined}>
                {message.video ? (
                  <button onClick={() => message.video && onOpenVideo(message.video.id)} aria-label="Открыть видео" className="relative block h-56 w-36 overflow-hidden rounded-xl bg-neutral-900">
                    <VideoThumb videoUrl={message.video.video_url} thumbUrl={message.video.thumb_url} />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55"><Play className="h-5 w-5 fill-white text-white" /></span>
                    </span>
                  </button>
                ) : (
                  <p className="text-sm break-words whitespace-pre-wrap">{message.video_id === null && message.body === SHARED_VIDEO_TEXT ? 'Видео удалено' : message.body}</p>
                )}
                <p className={`mt-0.5 text-[10px] ${message.video ? 'px-2 pb-0.5' : ''} ${mine ? 'text-white/70' : 'text-neutral-400'}`}>{timeAgo(message.created_at)}</p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {error && <p className="px-4 pb-1 text-xs text-rose-400">{error}</p>}
      <div className="flex items-center gap-2 border-t border-white/10 px-3 py-3">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && void send()}
          maxLength={2000}
          placeholder="Сообщение…"
          aria-label="Сообщение"
          className="flex-1 rounded-full bg-neutral-800 px-4 py-2.5 text-sm text-white outline-hidden placeholder:text-neutral-500 focus:ring-2 focus:ring-rose-400"
        />
        <button onClick={() => void send()} disabled={!text.trim() || sending} aria-label="Отправить сообщение" className="rounded-full bg-rose-500 p-2.5 text-white transition-opacity disabled:opacity-40">
          <SendHorizonal className="h-5 w-5" />
        </button>
      </div>
      {confirmDelete && (
        <div className="absolute inset-0 z-10 flex items-end bg-black/60 p-4 sm:items-center sm:justify-center" data-testid="chat-delete-confirm">
          <div className="w-full rounded-3xl bg-white p-5 sm:max-w-sm">
            <h2 className="text-lg font-black text-neutral-950">Удалить чат?</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-600">Переписка с @{peer.username} исчезнет у вас. У собеседника она останется.</p>
            {deleteError && <p className="mt-3 text-sm text-rose-500">{deleteError}</p>}
            <div className="mt-5 flex gap-2">
              <button onClick={() => setConfirmDelete(false)} disabled={deleting} className="flex-1 rounded-xl bg-neutral-100 py-3 text-sm font-bold text-neutral-800">Отмена</button>
              <button onClick={() => void deleteChat()} disabled={deleting} className="flex-1 rounded-xl bg-rose-500 py-3 text-sm font-bold text-white disabled:opacity-50">{deleting ? 'Удаляем…' : 'Удалить'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
