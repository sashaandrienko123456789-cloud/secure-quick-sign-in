import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Eye, Heart, Mic, MicOff, Send, SwitchCamera, Volume2, VolumeX, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import StoryAvatar from '@/components/StoryAvatar';
import { formatCount } from '@/lib/format';
import { LIVE_PING_MS, IFRAME_INLINE, VDO_IFRAME_ALLOW, countLiveViewers, createLikeBatcher, createRapidTap, joiningLiveViewers, VDO_ORIGIN, isEmbeddedPage, isInAppBrowser, pickCameraIndex, pushUrl, viewUrl, type CameraFacing, type LiveStream } from '@/lib/live';

type Props = {
  stream: LiveStream;
  /** `host` broadcasts from the camera; `viewer` watches. */
  role: 'host' | 'viewer';
  me: string | null;
  onClose: () => void;
  onLogin: () => void;
};

type ChatLine = { id: string; username: string; content: string; system?: boolean };
type FlyingHeart = { id: number; kind: 'tap' | 'float'; x: number; y: number; tilt: number; size: number; drift: number; color: string };

const HEART_COLORS = ['#ff2d95', '#ff5fd2', '#22d3ee', '#a855f7', '#ff3b6b'];
const NAME_COLORS = ['text-sky-300', 'text-cyan-300', 'text-fuchsia-300', 'text-pink-300', 'text-violet-300'];
const PILL = 'flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3 text-xs font-bold text-white backdrop-blur-md';
const MAX_HEARTS = 40;
const SHOWN_LINES = 5;

function nameColor(username: string): string {
  let sum = 0;
  for (const char of username) sum += char.charCodeAt(0);
  return NAME_COLORS[sum % NAME_COLORS.length] ?? 'text-sky-300';
}

/** Full-screen live stream: the video fills the screen, with likes, viewers, chat and hearts on top. */
export default function LiveStreamView({ stream, role, me, onClose, onLogin }: Props) {
  const host = role === 'host';
  const [likes, setLikes] = useState(stream.likes_count);
  const [viewers, setViewers] = useState(0);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [hearts, setHearts] = useState<FlyingHeart[]>([]);
  const [muted, setMuted] = useState(true);
  const [ended, setEnded] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [ending, setEnding] = useState(false);
  const [viewerAttempt, setViewerAttempt] = useState(0);
  const [viewerLoading, setViewerLoading] = useState(!host);
  const [viewerRetryVisible, setViewerRetryVisible] = useState(false);
  // One hint at a time for the broadcaster: a built-in app browser first, then the embedded preview.
  const [hint, setHint] = useState<string | null>(() => {
    if (isInAppBrowser(navigator.userAgent, 'TelegramWebviewProxy' in window)) return 'Откройте сайт в Safari (иконка компаса внизу), чтобы браузер запомнил доступ к камере';
    return isEmbeddedPage() ? 'Для запуска эфира с камеры откройте сайт в отдельной вкладке браузера' : null;
  });
  const [micOn, setMicOn] = useState(true);
  // The camera page is never reloaded during a stream: camera and microphone are switched by messages to it.
  const [facing, setFacing] = useState<CameraFacing>('user');
  const wantedFacing = useRef<CameraFacing | null>(null);
  const pushFrame = useRef<HTMLIFrameElement>(null);
  const pushSrc = useMemo(() => pushUrl(stream), [stream]);

  useEffect(() => {
    if (host || ended) return;
    setViewerLoading(true);
    setViewerRetryVisible(false);
    const retryHint = window.setTimeout(() => setViewerRetryVisible(true), 8_000);
    return () => window.clearTimeout(retryHint);
  }, [host, ended, viewerAttempt]);

  function retryViewer() {
    setViewerAttempt((current) => current + 1);
  }

  function toggleMic() {
    const next = !micOn;
    setMicOn(next);
    pushFrame.current?.contentWindow?.postMessage({ mic: next }, VDO_ORIGIN);
  }

  /** Asks the camera page for its cameras; the answer below picks the other one and switches to it. */
  function switchCamera() {
    wantedFacing.current = facing === 'environment' ? 'user' : 'environment';
    pushFrame.current?.contentWindow?.postMessage({ getDeviceList: true }, VDO_ORIGIN);
  }

  useEffect(() => {
    if (!host) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== VDO_ORIGIN || event.source !== pushFrame.current?.contentWindow) return;
      const wanted = wantedFacing.current;
      const devices = (event.data as { deviceList?: unknown } | null)?.deviceList;
      if (!wanted || !Array.isArray(devices)) return;
      wantedFacing.current = null;
      const index = pickCameraIndex(devices as Array<{ kind?: string; label?: string }>, wanted);
      if (index === null) return;
      pushFrame.current?.contentWindow?.postMessage({ changeVideoDevice: index }, VDO_ORIGIN);
      setFacing(wanted);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [host]);
  const rootRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<RealtimeChannel | null>(null);
  const announcedViewers = useRef(new Set<string>());
  const exitRequestSent = useRef(false);
  const heartSeq = useRef(0);
  const names = useRef(new Map<string, string>([[stream.author.id, stream.author.username]]));
  const rapidTap = useMemo(() => createRapidTap(), []);

  const batcher = useMemo(
    () =>
      createLikeBatcher((amount) => {
        supabase.rpc('increment_stream_likes', { stream_row_id: stream.id, amount }).then(({ data, error }) => {
          if (error) console.error('stream likes were not saved', error);
          else if (typeof data === 'number') setLikes((current) => Math.max(current, data));
        });
      }),
    [stream.id]
  );
  // Taps still waiting for their batch are sent when the screen closes.
  useEffect(() => () => batcher.flush(), [batcher]);

  const addHeart = useCallback((kind: FlyingHeart['kind'], x: number, y: number) => {
    const heart: FlyingHeart = {
      id: ++heartSeq.current,
      kind,
      x,
      y,
      tilt: Math.round(Math.random() * 50 - 25),
      size: kind === 'tap' ? 1 + Math.random() * 0.6 : 0.7 + Math.random() * 0.7,
      drift: Math.round(Math.random() * 60 - 30),
      color: HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)] ?? '#ff2d95',
    };
    setHearts((current) => [...current.slice(-(MAX_HEARTS - 1)), heart]);
    window.setTimeout(() => setHearts((current) => current.filter((item) => item.id !== heart.id)), kind === 'tap' ? 900 : 2400);
  }, []);

  /** Hearts rising along the right edge, for everyone in the stream. */
  const floatHearts = useCallback(
    (count: number) => {
      for (let i = 0; i < Math.min(Math.max(count, 1), 5); i += 1) addHeart('float', Math.round(Math.random() * 28), Math.round(Math.random() * 24));
    },
    [addHeart]
  );

  const usernameOf = useCallback(async (userId: string): Promise<string> => {
    const known = names.current.get(userId);
    if (known) return known;
    const { data } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle();
    const username = data?.username ?? 'user';
    names.current.set(userId, username);
    return username;
  }, []);

  const addLine = useCallback((line: ChatLine) => {
    setLines((current) => (current.some((item) => item.id === line.id) ? current : [...current.slice(-49), line]));
  }, []);

  // Shared room: instant hearts, viewer count, and join notices in the chat.
  useEffect(() => {
    let alive = true;
    const room = supabase.channel(`live-room-${stream.id}`, { config: { broadcast: { self: false } } });
    roomRef.current = room;
    room
      .on('broadcast', { event: 'heart' }, ({ payload }) => floatHearts(Number((payload as { count?: number } | undefined)?.count ?? 1)))
      .on<{ role?: string; user_id?: string | null }>('presence', { event: 'join' }, ({ newPresences }) => {
        const joinedViewers = joiningLiveViewers(newPresences, stream.author.id);
        for (const presence of joinedViewers) {
          const { userId, presenceRef } = presence;
          if (userId && userId === me) continue;
          const identity = userId ? `user:${userId}` : `presence:${presenceRef}`;
          if (announcedViewers.current.has(identity)) continue;
          announcedViewers.current.add(identity);
          const addJoinLine = (username: string) => {
            if (!alive) return;
            addLine({
              id: `join:${identity}`,
              username: userId && username !== 'user' ? `@${username}` : 'Новый зритель',
              content: 'присоединился(-ась) к эфиру',
              system: true,
            });
          };
          if (userId) void usernameOf(userId).then(addJoinLine);
          else addJoinLine('Новый зритель');
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const people = Object.values(room.presenceState<{ role?: string; user_id?: string | null; presence_ref?: string }>()).flat();
        setViewers(countLiveViewers(people, stream.author.id));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void room.track({ role, user_id: me });
      });
    return () => {
      alive = false;
      roomRef.current = null;
      void supabase.removeChannel(room);
    };
  }, [stream.id, stream.author.id, role, me, host, floatHearts, usernameOf, addLine]);

  // Chat messages and the stream row (likes, end of the stream) arrive without reloading.
  useEffect(() => {
    let alive = true;
    supabase
      .from('live_comments')
      .select('id, user_id, content, author:profiles!live_comments_user_id_fkey(username)')
      .eq('stream_id', stream.id)
      .order('created_at', { ascending: false })
      .limit(30)
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) {
          console.error('live chat load failed', error);
          return;
        }
        const loaded = (data ?? []).reverse().map((row): ChatLine => {
          const username = row.author?.username ?? 'user';
          names.current.set(row.user_id, username);
          return { id: row.id, username, content: row.content };
        });
        setLines((current) => [...loaded, ...current.filter((item) => !loaded.some((row) => row.id === item.id))]);
      });
    const changes = supabase
      .channel(`live-db-${stream.id}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_comments', filter: `stream_id=eq.${stream.id}` }, (payload) => {
        const row = payload.new as { id: string; user_id: string; content: string };
        void usernameOf(row.user_id).then((username) => {
          if (alive) addLine({ id: row.id, username, content: row.content });
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_streams', filter: `id=eq.${stream.id}` }, (payload) => {
        const row = payload.new as { likes_count: number; is_live: boolean };
        setLikes((current) => Math.max(current, row.likes_count + batcher.pending()));
        if (!row.is_live) setEnded(true);
      })
      .subscribe();
    return () => {
      alive = false;
      void supabase.removeChannel(changes);
    };
  }, [stream.id, usernameOf, addLine, batcher]);

  // The broadcaster signals every 10 seconds that the stream is still on.
  useEffect(() => {
    if (!host || ended) return;
    const ping = () => {
      supabase.rpc('ping_live_stream', { stream_row_id: stream.id }).then(({ error }) => {
        if (error) console.error('live heartbeat failed', error);
      });
    };
    ping();
    const id = window.setInterval(ping, LIVE_PING_MS);
    return () => window.clearInterval(id);
  }, [host, ended, stream.id]);

  const markStreamEnded = useCallback(() => {
    if (!host || exitRequestSent.current) return;
    exitRequestSent.current = true;
    void supabase.from('live_streams').update({ is_live: false }).eq('id', stream.id).then(({ error }) => {
      if (error) console.error('stream was not ended on page exit', error);
    });
  }, [host, stream.id]);

  useEffect(() => {
    if (!host || ended) return;
    window.addEventListener('pagehide', markStreamEnded);
    window.addEventListener('beforeunload', markStreamEnded);
    return () => {
      window.removeEventListener('pagehide', markStreamEnded);
      window.removeEventListener('beforeunload', markStreamEnded);
    };
  }, [host, ended, markStreamEnded]);

  function like(point?: { x: number; y: number }) {
    if (ended) return;
    if (!me) {
      onLogin();
      return;
    }
    if (point) addHeart('tap', point.x, point.y);
    floatHearts(1);
    setLikes((current) => current + 1);
    batcher.add();
    void roomRef.current?.send({ type: 'broadcast', event: 'heart', payload: { count: 1 } });
  }

  function onScreenTap(event: MouseEvent<HTMLDivElement>) {
    if (!rapidTap(Date.now())) return;
    const box = rootRef.current?.getBoundingClientRect();
    like({ x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) });
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = text.trim().slice(0, 300);
    if (!content || sending || ended) return;
    if (!me) {
      onLogin();
      return;
    }
    setSending(true);
    const { data, error } = await supabase.from('live_comments').insert({ stream_id: stream.id, user_id: me, content }).select('id, user_id, content').single();
    setSending(false);
    if (error) {
      console.error('live chat message was not sent', error);
      return;
    }
    setText('');
    addLine({ id: data.id, username: await usernameOf(data.user_id), content: data.content });
  }

  async function endStream() {
    if (ending) return;
    setEnding(true);
    exitRequestSent.current = true;
    const { error } = await supabase.from('live_streams').update({ is_live: false }).eq('id', stream.id);
    if (error) console.error('stream was not ended', error);
    onClose();
  }

  const shown = lines.slice(-SHOWN_LINES);

  return (
    <div ref={rootRef} className="absolute inset-0 z-[60] overflow-hidden bg-black" data-testid="live-screen" data-role={role}>
      {host ? (
        <iframe ref={pushFrame} title="Эфир: камера" src={pushSrc} allow={VDO_IFRAME_ALLOW} {...IFRAME_INLINE} className="pointer-events-none fixed inset-0 h-full w-full border-0 object-cover" />
      ) : (
        !ended && (
          <iframe
            key={`${stream.id}-${viewerAttempt}`}
            title={`Эфир @${stream.author.username}`}
            src={viewUrl(stream, muted)}
            allow={VDO_IFRAME_ALLOW}
            {...IFRAME_INLINE}
            style={{ pointerEvents: 'none' }}
            className="absolute inset-0 h-full w-full border-0"
            onLoad={() => window.setTimeout(() => setViewerLoading(false), 700)}
          />
        )
      )}

      {!host && !ended && viewerLoading && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-neutral-950/70 px-8 text-center">
          <span className="h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-white" />
          <p className="text-sm font-bold text-white">Подключаемся к эфиру…</p>
          {viewerRetryVisible && (
            <button type="button" onClick={retryViewer} className="pointer-events-auto mt-1 rounded-full border border-white/20 bg-black/60 px-5 py-2 text-sm font-bold text-white">
              Перезагрузить видео
            </button>
          )}
        </div>
      )}

      {/* Quick taps anywhere on the video are likes; taps never reach the video page, so it cannot be paused. */}
      <div className="absolute inset-0 touch-manipulation select-none" onClick={onScreenTap} data-testid="live-tap-area" />

      <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-linear-to-b from-black/60 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-linear-to-t from-black/70 to-transparent" />

      {/* Top: broadcaster, LIVE, viewers, likes; sound and close on the right. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-4 pt-[calc(env(safe-area-inset-top)+14px)]">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <StoryAvatar avatarUrl={stream.author.avatar_url} story={false} className="h-9 w-9 shrink-0 ring-2 ring-white/30" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white drop-shadow">@{stream.author.username}</p>
              {stream.title && <p className="truncate text-xs text-white/75">{stream.title}</p>}
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            <span className="live-badge rounded-full px-2.5 py-1 text-[11px] font-black tracking-wide text-white">LIVE</span>
            <span className="flex h-6 items-center gap-1 rounded-full bg-black/45 px-2 text-xs font-bold text-white backdrop-blur-md" aria-label={`Зрителей: ${viewers}`} data-testid="live-viewers">
              <Eye className="h-3.5 w-3.5" />
              {formatCount(viewers)}
            </span>
            <span className="flex h-6 items-center gap-1 rounded-full bg-black/45 px-2 text-xs font-bold text-white backdrop-blur-md" aria-label={`Лайков: ${likes}`} data-testid="live-likes">
              <Heart className="h-3.5 w-3.5 fill-[#ff2d95] text-[#ff2d95]" />
              {formatCount(likes)}
            </span>
          </div>
        </div>
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          {host ? (
            <button onClick={() => void endStream()} disabled={ending} className="live-badge h-9 rounded-full px-4 text-xs font-black text-white active:scale-95 disabled:opacity-60">
              Завершить эфир
            </button>
          ) : (
            <>
              <button onClick={() => setMuted((value) => !value)} aria-pressed={!muted} aria-label={muted ? 'Включить звук' : 'Выключить звук'} className={`${PILL} active:scale-95`}>
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {muted ? 'Вкл. звук' : 'Выкл. звук'}
              </button>
              <button onClick={onClose} aria-label="Закрыть эфир" className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md active:scale-95">
                <X className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Hearts: at the tapped point, and rising along the right edge for everyone. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" data-testid="live-hearts">
        {hearts.map((heart) => {
          const vars = { '--tilt': `${heart.tilt}deg`, '--size': heart.size, '--drift': `${heart.drift}px`, color: heart.color } as CSSProperties;
          return heart.kind === 'tap' ? (
            <Heart key={heart.id} data-heart="tap" className="live-heart live-heart-tap h-16 w-16 fill-current" style={{ ...vars, left: heart.x, top: heart.y }} />
          ) : (
            <Heart key={heart.id} data-heart="float" className="live-heart live-heart-float h-7 w-7 fill-current" style={{ ...vars, right: 14 + heart.x, bottom: 84 + heart.y }} />
          );
        })}
      </div>

      {/* Bottom: chat lines, message field and the heart button. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 px-4 pb-[calc(env(safe-area-inset-bottom)+14px)]">
        <ul className="mb-3 flex max-w-[82%] flex-col items-start gap-1.5" aria-label="Чат эфира" aria-live="polite" data-testid="live-chat">
          {shown.map((line, index) => (
            <li key={line.id} className="max-w-full rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-sm text-white backdrop-blur-md" style={{ opacity: 0.55 + (0.45 * (index + 1)) / shown.length }}>
              {line.system ? (
                <span className="break-words font-semibold text-cyan-100">{line.username} {line.content}</span>
              ) : (
                <><span className={`font-semibold ${nameColor(line.username)}`}>@{line.username}:</span> <span className="break-words">{line.content}</span></>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={(event) => void sendMessage(event)} className="pointer-events-auto grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <div className="flex h-11 min-w-0 items-center rounded-full border border-white/15 bg-black/45 pl-4 pr-1.5 backdrop-blur-md">
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={300}
              disabled={ended}
              placeholder="Напишите сообщение…"
              aria-label="Сообщение в чат эфира"
              className="min-w-0 flex-1 bg-transparent text-sm text-white outline-hidden placeholder:text-white/55"
            />
            <button type="submit" disabled={sending || ended || !text.trim()} aria-label="Отправить сообщение" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-cyan-300 drop-shadow-[0_0_6px_rgba(34,211,238,0.9)] disabled:opacity-40">
              <Send className="h-[18px] w-[18px]" />
            </button>
          </div>
          {host && (
            <span className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={switchCamera} aria-label={facing === 'environment' ? 'Включить фронтальную камеру' : 'Включить тыловую камеру'} className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md active:scale-90">
                <SwitchCamera className="h-5 w-5" />
              </button>
              <button type="button" onClick={toggleMic} aria-pressed={!micOn} aria-label={micOn ? 'Выключить микрофон' : 'Включить микрофон'} className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md active:scale-90 ${micOn ? 'border-white/15 bg-black/45 text-white' : 'border-rose-400/60 bg-rose-500/80 text-white'}`}>
                {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
              </button>
              <button type="button" onClick={() => like()} disabled={ended} aria-label="Отправить сердечко" className="flex h-11 w-11 items-center justify-center rounded-full bg-linear-to-br from-[#ff2d95] to-fuchsia-500 text-white shadow-[0_0_14px_rgba(255,45,149,0.75)] active:scale-90 disabled:opacity-40">
                <Heart className="h-5 w-5 fill-current" />
              </button>
            </span>
          )}
          {!host && (
            <button type="button" onClick={() => like()} disabled={ended} aria-label="Отправить сердечко" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/45 text-[#ff2d95] backdrop-blur-md active:scale-90 disabled:opacity-40">
              <Heart className="h-5 w-5 fill-current drop-shadow-[0_0_6px_rgba(255,45,149,0.9)]" />
            </button>
          )}
        </form>
      </div>

      {host && hint && (
        <div role="note" data-testid="live-embed-hint" className="pointer-events-auto absolute inset-x-4 top-[calc(env(safe-area-inset-top)+104px)] flex items-start gap-2 rounded-2xl border border-white/15 bg-black/60 px-3.5 py-2.5 text-xs font-semibold text-white backdrop-blur-md">
          <span className="min-w-0 flex-1">{hint}</span>
          <button onClick={() => setHint(null)} aria-label="Скрыть подсказку" className="shrink-0 text-white/70"><X className="h-4 w-4" /></button>
        </div>
      )}

      {ended && !host && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 px-8 text-center backdrop-blur-sm" role="status">
          <p className="text-lg font-black text-white">Эфир завершён</p>
          <p className="text-sm text-white/60">@{stream.author.username} закончил трансляцию.</p>
          <button onClick={onClose} className="rounded-full bg-white px-6 py-2.5 text-sm font-bold text-neutral-950">Закрыть</button>
        </div>
      )}
    </div>
  );
}
