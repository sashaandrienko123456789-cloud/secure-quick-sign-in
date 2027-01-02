import { useEffect, useLayoutEffect, useState } from 'react';
import { Heart, Radio, Volume2, VolumeX } from 'lucide-react';
import StoryAvatar from '@/components/StoryAvatar';
import { formatCount } from '@/lib/format';
import { IFRAME_INLINE, VDO_IFRAME_ALLOW, viewUrl, type LiveStream } from '@/lib/live';

type Props = {
  stream: LiveStream;
  /** The card is the one on screen: only then the stream itself is connected. */
  active: boolean;
  onOpen: (stream: LiveStream) => void;
};

/** A running stream as a full-height 9:16 card of the main feed; a tap opens the stream. */
export default function LiveFeedCard({ stream, active, onOpen }: Props) {
  const [muted, setMuted] = useState(true);
  const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || !document.hidden);

  useEffect(() => {
    const updateVisibility = () => {
      const visible = !document.hidden;
      setPageVisible(visible);
      if (!visible) setMuted(true);
    };
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  useLayoutEffect(() => {
    if (!active) setMuted(true);
  }, [active]);

  const playing = active && pageVisible;

  return (
    <div className="relative h-full w-full overflow-hidden bg-neutral-950" data-testid="live-card">
      {playing ? (
        <iframe title={`Эфир @${stream.author.username}`} src={viewUrl(stream, muted)} allow={VDO_IFRAME_ALLOW} {...IFRAME_INLINE} style={{ pointerEvents: 'none' }} className="absolute inset-0 h-full w-full border-0" />
      ) : (
        <div className="absolute inset-0 bg-linear-to-b from-fuchsia-950 via-neutral-950 to-cyan-950" />
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-linear-to-t from-black/85 to-transparent" />
      <button onClick={() => onOpen(stream)} aria-label={`Смотреть эфир @${stream.author.username}`} className="absolute inset-0 flex flex-col justify-end px-4 pb-[calc(var(--nav-h)+20px)] text-left">
        <span className="mb-3 flex items-center gap-2">
          <span className="live-badge rounded-full px-2.5 py-1 text-[11px] font-black tracking-wide text-white">LIVE</span>
          <span className="flex h-6 items-center gap-1 rounded-full bg-black/45 px-2 text-xs font-bold text-white backdrop-blur-md">
            <Heart className="h-3.5 w-3.5 fill-[#ff2d95] text-[#ff2d95]" />
            {formatCount(stream.likes_count)}
          </span>
        </span>
        <span className="flex min-w-0 max-w-full items-center gap-3">
          <StoryAvatar avatarUrl={stream.author.avatar_url} story={false} live className="h-12 w-12 shrink-0" />
          <span className="min-w-0">
            <span className="block truncate text-base font-bold text-white">@{stream.author.username}</span>
            <span className="block truncate text-sm text-white/75">{stream.title || 'Прямой эфир'}</span>
          </span>
        </span>
        <span className="mt-4 flex h-11 items-center justify-center gap-2 self-stretch rounded-full bg-linear-to-r from-[#ff2d6f] to-[#ff00e5] text-sm font-black text-white shadow-[0_0_18px_rgba(255,45,111,0.7)]">
          <Radio className="h-4 w-4" />
          Смотреть эфир
        </span>
      </button>
      {playing && (
        <button
          type="button"
          onClick={() => setMuted((value) => !value)}
          aria-pressed={!muted}
          aria-label={muted ? 'Включить звук эфира' : 'Выключить звук эфира'}
          className="absolute right-4 top-[calc(env(safe-area-inset-top)+14px)] z-20 flex h-10 items-center gap-2 rounded-full border border-white/20 bg-black/55 px-3 text-xs font-bold text-white backdrop-blur-md"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          {muted ? 'Включить звук' : 'Выключить звук'}
        </button>
      )}
    </div>
  );
}
