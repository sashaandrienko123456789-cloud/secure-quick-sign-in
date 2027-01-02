import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ArrowLeft, LoaderCircle, Pause, Play } from 'lucide-react';
import { readWave } from '@/lib/audioFile';
import { loopSegment } from '@/lib/sound';
import type { Sound } from '@/lib/tracks';
import { formatTrackTime, moveEnd, moveStart, segmentOfLength, slideSegment, type Segment } from '@/lib/trim';

type Props = {
  sound: Sound;
  /** The screen's only music player: once a tap has started it, the phone lets it keep playing. */
  audio: HTMLAudioElement;
  /** Length offered first, normally the length of the video. */
  wantedSeconds: number;
  onBack: () => void;
  onDone: (sound: Sound) => void;
};

type Grip = 'start' | 'end' | 'body';

const BARS = 64;
const LENGTHS = [15, 30, 60];
const QUIET_WAVE = Array.from({ length: BARS }, (_, index) => 0.35 + 0.25 * Math.abs(Math.sin(index * 0.7)));

/** Lets the person pick the part of a track that will sound in the post. */
export default function SoundTrimmer({ sound, audio, wantedSeconds, onBack, onDone }: Props) {
  const [duration, setDuration] = useState(0);
  const [segment, setSegment] = useState<Segment | null>(sound.segment ?? null);
  const [wave, setWave] = useState<number[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [failed, setFailed] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ grip: Grip; x: number; from: Segment; moved: boolean } | null>(null);

  useEffect(() => {
    const ready = () => {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
      setDuration(audio.duration);
      setSegment((current) => current ?? segmentOfLength(0, wantedSeconds, audio.duration));
    };
    const broken = () => setFailed(true);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    audio.addEventListener('loadedmetadata', ready);
    audio.addEventListener('durationchange', ready);
    audio.addEventListener('error', broken);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    setPlaying(!audio.paused);
    if (audio.error) broken();
    ready();
    return () => {
      audio.removeEventListener('loadedmetadata', ready);
      audio.removeEventListener('durationchange', ready);
      audio.removeEventListener('error', broken);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, [audio, wantedSeconds]);

  useEffect(() => {
    let cancelled = false;
    void readWave(sound.file ?? sound.url, BARS).then((levels) => {
      if (!cancelled) setWave(levels ?? QUIET_WAVE);
    });
    return () => {
      cancelled = true;
    };
  }, [sound.file, sound.url]);

  useEffect(() => loopSegment(audio, segment), [audio, segment]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setPosition(audio.currentTime), 60);
    return () => window.clearInterval(id);
  }, [audio, playing]);

  const playFrom = useCallback((start: number) => {
    audio.currentTime = start;
    setPosition(start);
    void audio.play().catch(() => undefined);
  }, [audio]);

  function toggle() {
    if (!segment) return;
    if (!audio.paused) audio.pause();
    else playFrom(segment.start);
  }

  function grab(grip: Grip, event: PointerEvent<HTMLElement>) {
    if (!segment) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { grip, x: event.clientX, from: segment, moved: false };
  }

  function drag(event: PointerEvent<HTMLElement>) {
    const state = dragRef.current;
    const width = railRef.current?.clientWidth ?? 0;
    if (!state || width === 0) return;
    event.stopPropagation();
    state.moved = true;
    const shift = ((event.clientX - state.x) / width) * duration;
    if (state.grip === 'start') setSegment(moveStart(state.from, state.from.start + shift, duration));
    else if (state.grip === 'end') setSegment(moveEnd(state.from, state.from.end + shift, duration));
    else setSegment(slideSegment(state.from, state.from.start + shift, duration));
  }

  function release(event: PointerEvent<HTMLElement>) {
    event.stopPropagation();
    const state = dragRef.current;
    dragRef.current = null;
    // The new part is heard at once, without another tap.
    if (state?.moved && segment) playFrom(state.grip === 'end' ? Math.max(segment.start, segment.end - 3) : segment.start);
  }

  function nudge(grip: Grip, event: KeyboardEvent<HTMLElement>) {
    const step = event.key === 'ArrowRight' ? 0.5 : event.key === 'ArrowLeft' ? -0.5 : 0;
    if (!step || !segment) return;
    event.preventDefault();
    event.stopPropagation();
    setSegment(grip === 'end' ? moveEnd(segment, segment.end + step, duration) : moveStart(segment, segment.start + step, duration));
  }

  const left = segment && duration ? (segment.start / duration) * 100 : 0;
  const right = segment && duration ? (segment.end / duration) * 100 : 100;
  const length = segment ? segment.end - segment.start : 0;
  const whole = Boolean(segment && duration && length >= duration - 0.05);
  const lengths = LENGTHS.filter((seconds) => seconds < duration);
  const shift = (step: number) => {
    if (!segment) return;
    const next = slideSegment(segment, segment.start + step, duration);
    setSegment(next);
    playFrom(next.start);
  };

  const handle = (grip: 'start' | 'end') => (
    <div
      role="slider"
      tabIndex={0}
      aria-label={grip === 'start' ? 'Начало отрывка' : 'Конец отрывка'}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round((grip === 'start' ? segment?.start : segment?.end) ?? 0)}
      aria-valuetext={formatTrackTime((grip === 'start' ? segment?.start : segment?.end) ?? 0)}
      onPointerDown={(event) => grab(grip, event)}
      onPointerMove={drag}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={(event) => nudge(grip, event)}
      // The grips sit outside the chosen part, so they never cover each other on a long song.
      className={`absolute inset-y-0 flex w-7 cursor-ew-resize touch-none items-center ${grip === 'start' ? '-translate-x-full justify-end' : 'justify-start'}`}
      style={{ left: `${grip === 'start' ? left : right}%` }}
    >
      <span className={`flex h-full w-4 items-center justify-center bg-linear-to-b from-cyan-300 to-fuchsia-500 ${grip === 'start' ? 'rounded-l-lg' : 'rounded-r-lg'}`}>
        <span className="h-6 w-0.5 rounded-full bg-white" />
      </span>
    </div>
  );

  return (
    <div data-testid="sound-trimmer">
      <div className="mb-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
        <button onClick={onBack} aria-label="Назад к списку треков" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="text-base font-bold text-white">Выберите отрывок</p>
          <p className="truncate text-xs text-white/60">{sound.name}</p>
        </div>
      </div>

      {failed ? (
        <p role="alert" className="rounded-2xl bg-rose-500/15 px-4 py-5 text-center text-sm text-rose-200">Не получилось открыть этот файл. Выберите другой трек, лучше MP3 или M4A.</p>
      ) : !segment || duration === 0 ? (
        <p role="status" className="flex h-40 items-center justify-center gap-2 text-sm text-white/70"><LoaderCircle className="h-4 w-4 animate-spin" /> Открываем трек…</p>
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between">
            <button onClick={() => shift(-1)} className="h-9 rounded-full bg-white/10 px-3 text-xs font-bold text-white active:scale-95">− 1 с</button>
            <p className="text-center text-sm font-bold tabular-nums text-white" data-testid="trim-range">
              {formatTrackTime(segment.start)} – {formatTrackTime(segment.end)}
              <span className="ml-2 font-semibold text-cyan-300">{Math.round(length)} с</span>
            </p>
            <button onClick={() => shift(1)} className="h-9 rounded-full bg-white/10 px-3 text-xs font-bold text-white active:scale-95">+ 1 с</button>
          </div>

          <div className="rounded-2xl bg-white/5 px-7 py-3">
            <div ref={railRef} className="relative h-20" data-testid="trim-rail">
              <div className="absolute inset-0 flex items-center gap-[2px]" aria-hidden="true">
                {(wave ?? QUIET_WAVE).map((level, index) => {
                  const at = ((index + 0.5) / BARS) * 100;
                  const inside = at >= left && at <= right;
                  return (
                    <span
                      key={index}
                      className={`min-w-0 flex-1 rounded-full ${inside ? 'bg-linear-to-t from-cyan-400 to-fuchsia-400' : 'bg-white/20'} ${wave ? '' : 'animate-pulse'}`}
                      style={{ height: `${Math.max(8, level * 88)}%` }}
                    />
                  );
                })}
              </div>
              <div
                data-testid="trim-body"
                onPointerDown={(event) => grab('body', event)}
                onPointerMove={drag}
                onPointerUp={release}
                onPointerCancel={release}
                className="absolute inset-y-0 cursor-grab touch-none border-y-2 border-fuchsia-400/80 bg-white/5"
                style={{ left: `${left}%`, width: `${right - left}%` }}
              />
              {handle('start')}
              {handle('end')}
              {playing && position >= segment.start && position <= segment.end && (
                <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${(position / duration) * 100}%` }} />
              )}
            </div>
            <div className="mt-2 flex justify-between text-[11px] tabular-nums text-white/50"><span>0:00</span><span>{formatTrackTime(duration)}</span></div>
          </div>

          <div className="mt-3 flex flex-wrap justify-center gap-2" role="group" aria-label="Длина отрывка">
            {[...lengths, duration].map((seconds) => {
              const full = seconds === duration;
              const chosen = full ? whole : !whole && Math.abs(length - seconds) < 0.05;
              return (
                <button
                  key={seconds}
                  aria-pressed={chosen}
                  onClick={() => {
                    const next = segmentOfLength(segment.start, seconds, duration);
                    setSegment(next);
                    playFrom(next.start);
                  }}
                  className={`h-9 rounded-full px-4 text-xs font-bold ${chosen ? 'bg-white text-neutral-950' : 'bg-white/10 text-white'}`}
                >
                  {full ? 'Весь трек' : `${seconds} с`}
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            <button onClick={toggle} aria-label={playing ? 'Остановить отрывок' : 'Прослушать отрывок'} className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-neutral-950 active:scale-95">
              {playing ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
            </button>
            <button
              onClick={() => {
                const { segment: _old, ...rest } = sound;
                onDone(whole ? rest : { ...rest, segment });
              }}
              className="h-12 rounded-full bg-linear-to-r from-cyan-500 via-violet-500 to-fuchsia-500 text-sm font-bold text-white active:scale-[0.98]"
            >
              Использовать отрывок
            </button>
          </div>
        </>
      )}
    </div>
  );
}
