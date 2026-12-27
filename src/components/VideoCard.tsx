import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bookmark, Check, Heart, MessageCircle, Music2, Play, Plus, VolumeX } from 'lucide-react';
import { formatCount } from '@/lib/format';
import { coverUrl, playbackUrl } from '@/lib/cloudinary';
import { filterCss } from '@/lib/filters';
import { playSafely, releaseIfRemoved, warmUp } from '@/lib/playback';
import { justUnlocked, playMusicWith, registerActiveVideo, setMuted, unlockSound, useMuted } from '@/lib/sound';
import { soundSrc, soundVolume } from '@/lib/tracks';
import { reportVideoWait, timed } from '@/lib/stall-probe';
import { createTapHandler } from '@/lib/taps';
import type { Video } from '@/lib/types';

type Props = {
  video: Video;
  active: boolean;
  /** 'auto' for the current and the next slide, 'none' for the rest. */
  preload: 'auto' | 'none';
  liked: boolean;
  saved: boolean;
  isOwn: boolean;
  following: boolean;
  onLike: (video: Video) => void;
  onSave: (video: Video) => void;
  onOpenComments: (video: Video) => void;
  onTagClick: (tag: string) => void;
  /** Returns false when the follow could not start (for example, the visitor is signed out). */
  onFollow: (authorId: string) => boolean;
  onOpenProfile: (authorId: string) => void;
  extraAction?: ReactNode | undefined;
};

type FollowAnim = 'idle' | 'done' | 'fading';

export default function VideoCard({
  video,
  active,
  preload,
  liked,
  saved,
  isOwn,
  following,
  onLike,
  onSave,
  onOpenComments,
  onTagClick,
  onFollow,
  onOpenProfile,
  extraAction,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const muted = useMuted();
  const [userPaused, setUserPaused] = useState(false);
  const [loaded, setLoaded] = useState(false);
  /** True while the video on screen has run out of downloaded footage and waits for more. */
  const [buffering, setBuffering] = useState(false);
  const [landscape, setLandscape] = useState(false);
  /** When the video on screen began to wait for footage; 0 while it plays. */
  const waitingSince = useRef(0);
  const [burst, setBurst] = useState(0);
  const [followAnim, setFollowAnim] = useState<FollowAnim>('idle');
  /** Id of the video that is on screen in this card; null while the card waits. */
  const activeId = useRef<string | null>(null);
  const userPausedRef = useRef(false);
  userPausedRef.current = userPaused;
  // The feed reuses its cards, so everything about the previous video is forgotten.
  const [shownId, setShownId] = useState(video.id);
  if (shownId !== video.id) {
    setShownId(video.id);
    setUserPaused(false);
    setLoaded(false);
    setBuffering(false);
    setLandscape(false);
    setBurst(0);
    setFollowAnim('idle');
  }
  // A video with a chosen track plays silently: the track replaces its own sound.
  const hasMusic = Boolean(video.audio_url);

  // Latest values for the tap handler, which is created once.
  const latest = useRef({ liked, video, onLike });
  latest.current = { liked, video, onLike };

  const taps = useMemo(
    () =>
      createTapHandler({
        onSingle: () => {
          const el = videoRef.current;
          if (!el) return;
          if (el.paused) {
            void el.play().catch(() => {});
            setUserPaused(false);
          } else {
            el.pause();
            setUserPaused(true);
          }
        },
        onDouble: () => {
          // Double tap only likes: it never pauses and never removes a like.
          const current = latest.current;
          if (!current.liked) current.onLike(current.video);
          setBurst((value) => value + 1);
        },
      }),
    []
  );

  useEffect(() => () => taps.cancel(), [taps, video.id]);

  useEffect(() => {
    const el = videoRef.current;
    return () => {
      if (el) releaseIfRemoved(el);
    };
  }, []);

  useEffect(() => timed('card', () => {
    const el = videoRef.current;
    if (!el) return;
    if (!active) {
      activeId.current = null;
      waitingSince.current = 0;
      el.pause();
      el.muted = true;
      return;
    }
    const fresh = activeId.current !== video.id;
    if (fresh) {
      activeId.current = video.id;
      userPausedRef.current = false;
      setUserPaused(false);
      try {
        // A video the swipe has already started is left alone: rewinding it now, while it
        // plays on screen, would blank the picture. Only one that still stands is rewound.
        if (el.paused && el.currentTime > 0.3) el.currentTime = 0;
      } catch {
        // not seekable yet
      }
      // Every new slide tries to start with sound, even if the previous one was refused.
      setMuted(false);
    }
    el.muted = hasMusic || (!fresh && muted);
    if (!fresh && userPausedRef.current) return;
    playSafely(el);
  }), [active, muted, hasMusic, video.id]);

  // The next slide is loaded ahead, so the swipe to it does not wait on its cover.
  useEffect(() => {
    const el = videoRef.current;
    if (active || preload !== 'auto' || !el) return;
    const cancel = timed('warm', () => warmUp(el));
    return () => {
      cancel();
      // Still off screen: a warm-up cut short must not keep playing there.
      if (el.dataset['active'] !== 'true' && !el.paused) el.pause();
    };
  }, [active, preload, video.id]);

  // iPhone stops the video when the app goes to the background: start it again on return.
  useEffect(() => {
    if (!active) return;
    const resume = () => {
      const el = videoRef.current;
      if (el && !document.hidden && el.paused && !userPausedRef.current) playSafely(el);
    };
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [active]);

  // The first touch anywhere gives the video on screen its sound back.
  useEffect(() => {
    const el = videoRef.current;
    if (!active || !el) return;
    return registerActiveVideo({ el, hasMusic, mayPlay: () => !userPausedRef.current });
  }, [active, hasMusic]);

  useEffect(() => {
    const el = videoRef.current;
    if (!active || !el || !video.audio_url) return;
    return playMusicWith(el, soundSrc(video.audio_url), soundVolume(video.audio_url));
  }, [active, video.audio_url]);

  useEffect(() => {
    if (burst === 0) return;
    const timer = setTimeout(() => setBurst(0), 800);
    return () => clearTimeout(timer);
  }, [burst]);

  useEffect(() => {
    if (followAnim === 'idle') return;
    const timer = setTimeout(() => setFollowAnim(followAnim === 'done' ? 'fading' : 'idle'), followAnim === 'done' ? 700 : 300);
    return () => clearTimeout(timer);
  }, [followAnim]);

  function handleTap() {
    timed('tap', respondToTap);
  }

  function respondToTap() {
    if (muted) unlockSound();
    const el = videoRef.current;
    if (el && el.paused && !userPausedRef.current) {
      // A stuck video starts on the touch itself; it must not wait for the double-tap delay.
      playSafely(el);
      taps.tap(true);
      return;
    }
    if (justUnlocked()) {
      // The touch that turned the sound on does not also pause the video.
      taps.tap(true);
      return;
    }
    taps.tap();
  }

  function handleFollow() {
    if (followAnim !== 'idle') return;
    if (onFollow(video.user_id)) setFollowAnim('done');
  }

  const showFollowBadge = !isOwn && (followAnim !== 'idle' || !following);
  const parts = (video.description ?? '').split(/(#[^\s#]+)/g);
  const poster = video.thumb_url ?? coverUrl(video.video_url) ?? undefined;
  const css = filterCss(video.video_url);

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" data-testid="video-card" data-active={active}>
      {!loaded && !poster && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-white/80" />
        </div>
      )}
      <video
        ref={videoRef}
        src={playbackUrl(video.video_url)}
        poster={poster}
        playsInline
        webkit-playsinline="true"
        // Only the slide on screen: autoplay on a neighbour would override preload="none".
        autoPlay={active}
        loop
        muted={!active || muted || hasMusic}
        preload={preload}
        data-feed
        data-active={active}
        data-music={hasMusic}
        onWaiting={() => {
          setBuffering(true);
          if (active && !waitingSince.current) waitingSince.current = performance.now();
        }}
        onPlaying={(event) => {
          setBuffering(false);
          if (waitingSince.current) reportVideoWait(event.currentTarget, performance.now() - waitingSince.current);
          waitingSince.current = 0;
        }}
        onPause={() => setBuffering(false)}
        onCanPlay={(event) => {
          setBuffering(false);
          if (active && !userPausedRef.current && event.currentTarget.paused) playSafely(event.currentTarget);
        }}
        onLoadedData={(event) => {
          setLoaded(true);
          setLandscape(event.currentTarget.videoWidth > event.currentTarget.videoHeight);
        }}
        onLoadedMetadata={(event) => setLandscape(event.currentTarget.videoWidth > event.currentTarget.videoHeight)}
        onResize={(event) => setLandscape(event.currentTarget.videoWidth > event.currentTarget.videoHeight)}
        className={`absolute inset-0 h-full w-full ${landscape ? 'object-contain' : 'object-cover'}`}
        style={css ? { filter: css } : undefined}
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-black/50 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-linear-to-t from-black/70 via-black/30 to-transparent" />

      <div className="absolute inset-0" data-testid="video-tap-area" onClick={handleTap} />

      {active && muted && (
        <button
          type="button"
          onClick={unlockSound}
          className="absolute left-4 top-16 flex items-center gap-2 rounded-full bg-black/60 py-2 pl-3 pr-4 text-sm font-semibold text-white backdrop-blur-sm active:scale-95"
        >
          <VolumeX className="h-4 w-4" />
          Включить звук
        </button>
      )}

      {active && buffering && !userPaused && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" data-testid="buffering">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-white/80" />
        </div>
      )}

      {active && userPaused && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" data-testid="pause-icon">
          <Play className="h-20 w-20 fill-white/70 text-white/70" />
        </div>
      )}

      {burst > 0 && (
        <div key={burst} className="pointer-events-none absolute inset-0 flex items-center justify-center" data-testid="like-burst">
          <Heart className="h-32 w-32 animate-[likeBurst_0.8s_ease-out_forwards] fill-rose-500 text-rose-500 drop-shadow-2xl" />
        </div>
      )}

      <div className="pointer-events-none absolute bottom-20 left-4 right-20 text-white">
        <p className="mb-1 text-[15px] font-semibold">@{video.profiles.username}</p>
        <p className="mb-2 text-sm leading-snug">
          {parts.map((part, i) =>
            part.startsWith('#') ? (
              <button key={i} onClick={() => onTagClick(part.slice(1))} className="pointer-events-auto font-semibold hover:underline">
                {part}
              </button>
            ) : (
              <span key={i}>{part}</span>
            )
          )}
        </p>
        <div className="flex items-center gap-2 text-sm">
          <Music2 className="h-4 w-4 shrink-0" />
          <span className="truncate">{video.music_name}</span>
        </div>
      </div>

      <div className="absolute bottom-20 right-3 flex flex-col items-center gap-5 text-white">
        <div className="relative mb-2 h-12 w-12">
          <button
            onClick={() => onOpenProfile(video.user_id)}
            aria-label={`Профиль @${video.profiles.username}`}
            className="h-12 w-12 overflow-hidden rounded-full border-2 border-white bg-neutral-700"
          >
            {video.profiles.avatar_url && <img src={video.profiles.avatar_url} alt="" className="h-full w-full object-cover" />}
          </button>
          {showFollowBadge && (
            <button
              onClick={handleFollow}
              aria-label={followAnim === 'idle' ? 'Подписаться' : 'Вы подписаны'}
              className={`absolute -bottom-2.5 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full bg-rose-500 text-white shadow-md transition-all duration-300 ${
                followAnim === 'fading' ? 'scale-50 opacity-0' : 'scale-100 opacity-100'
              }`}
            >
              {followAnim === 'idle' ? <Plus className="h-3.5 w-3.5" strokeWidth={3} /> : <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </button>
          )}
        </div>
        <button onClick={() => onLike(video)} aria-label="Нравится" className="flex flex-col items-center gap-1 transition-transform active:scale-90">
          <Heart className={`h-8 w-8 transition-colors ${liked ? 'fill-rose-500 text-rose-500' : 'text-white'}`} />
          <span className="text-xs font-medium">{formatCount(video.likes_count)}</span>
        </button>
        <button onClick={() => onOpenComments(video)} aria-label="Комментарии" className="flex flex-col items-center gap-1 transition-transform active:scale-90">
          <MessageCircle className="h-8 w-8" />
          <span className="text-xs font-medium">{formatCount(video.comments_count)}</span>
        </button>
        <button onClick={() => onSave(video)} className="flex flex-col items-center gap-1 transition-transform active:scale-90">
          <Bookmark className={`h-8 w-8 transition-colors ${saved ? 'fill-amber-400 text-amber-400' : 'text-white'}`} />
          <span className="text-xs font-medium">Сохранить</span>
        </button>
        {extraAction}
      </div>
    </div>
  );
}
