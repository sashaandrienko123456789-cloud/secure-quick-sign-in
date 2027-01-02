import { useState } from 'react';
import { Check, Music2, Pause, Play, Scissors, Trash2, Upload, X } from 'lucide-react';
import SoundTrimmer from '@/components/SoundTrimmer';
import { audioTypeOf } from '@/lib/audioFile';
import { getBuiltInTrackFile } from '@/lib/builtInAudio';
import { MAX_UPLOAD_SIZE } from '@/lib/storage';
import { BUILT_IN_TRACKS, type BuiltInTrack, type Sound } from '@/lib/tracks';
import { formatTrackTime } from '@/lib/trim';

type Props = {
  sound: Sound | null;
  audio: HTMLAudioElement;
  wantedSeconds: number;
  /** Gives the player this track; must run inside the tap. */
  onLoad: (track: Sound) => void;
  /** Makes a link for a file from the phone; the screen forgets it when it closes. */
  onOwnFile: (file: File) => string;
  onPick: (sound: Sound | null) => void;
  onClose: () => void;
};

const COVERS: Record<string, string> = {
  energy: 'from-amber-400 to-rose-500',
  lofi: 'from-indigo-400 to-violet-600',
  summer: 'from-lime-300 to-cyan-500',
  night: 'from-blue-500 to-fuchsia-600',
};

/** Choice of music for a post: built-in tracks or a track from the phone, with trimming. */
export default function SoundSheet({ sound, audio, wantedSeconds, onLoad, onOwnFile, onPick, onClose }: Props) {
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [trimming, setTrimming] = useState<Sound | null>(null);
  const [error, setError] = useState<string | null>(null);

  function listen(track: BuiltInTrack) {
    if (previewingId === track.id) {
      audio.pause();
      setPreviewingId(null);
      return;
    }
    setError(null);
    audio.pause();
    onLoad(materializeTrack(track));
    setPreviewingId(track.id);
    void audio.play().catch((cause: unknown) => {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      setPreviewingId(null);
      setError('Не удалось включить трек. Попробуйте ещё раз.');
    });
  }

  function materializeTrack(track: BuiltInTrack): Sound {
    const file = getBuiltInTrackFile(track.id);
    return { ...track, file, url: onOwnFile(file) };
  }

  function trim(track: Sound) {
    setError(null);
    audio.pause();
    setPreviewingId(null);
    const builtIn = BUILT_IN_TRACKS.find((item) => item.id === track.id);
    const playable = builtIn ? materializeTrack(builtIn) : track;
    onLoad(playable);
    setTrimming(playable);
  }

  function chooseFile(file: File | undefined) {
    if (!file) return;
    const type = audioTypeOf(file);
    if (!type) {
      setError('Это не музыка. Выберите аудиофайл: MP3, M4A, WAV или AAC.');
      return;
    }
    if (file.size > MAX_UPLOAD_SIZE) {
      setError('Трек должен быть меньше 100 МБ.');
      return;
    }
    // Without a type the phone may refuse to play the file, so it always gets one.
    const track = file.type === type ? file : new File([file], file.name, { type });
    trim({ id: 'own', name: file.name.replace(/\.[^.]+$/, '') || 'Мой звук', url: onOwnFile(track), file: track });
  }

  return (
    <div className="absolute inset-0 z-10 flex flex-col justify-end bg-black/60" onClick={onClose} data-testid="sound-sheet">
      <div
        className="max-h-[88%] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/15 bg-[#12121a]/95 px-4 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-3 backdrop-blur-xl animate-[slideUp_0.25s_ease-out]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />
        {trimming ? (
          <SoundTrimmer
            key={trimming.url}
            sound={trimming}
            audio={audio}
            wantedSeconds={wantedSeconds}
            onBack={() => {
              audio.pause();
              setTrimming(null);
            }}
            onDone={onPick}
          />
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-lg font-bold text-white">Музыка</p>
              <button onClick={onClose} aria-label="Закрыть выбор звука" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* No `accept` here: with it iPhones show MP3 and M4A files greyed out. The file is checked after it is picked. */}
            <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl bg-linear-to-r from-cyan-500 via-violet-500 to-fuchsia-500 p-3 text-white active:opacity-90">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/25"><Upload className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-bold">Загрузить свою музыку</span>
                <span className="block text-xs">MP3 или M4A с телефона, можно обрезать</span>
              </span>
              <input
                type="file"
                className="hidden"
                data-testid="sound-input"
                onChange={(event) => {
                  chooseFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </label>

            {error && <p role="alert" className="mt-3 rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p>}

            {sound && (
              <div className="mt-3 rounded-2xl border border-cyan-300/40 bg-cyan-400/10 p-3">
                <p className="text-xs text-cyan-200">Сейчас выбран</p>
                <p className="truncate text-sm font-semibold text-white" data-testid="current-sound">{sound.name}</p>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => trim(sound)} className="flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-bold text-neutral-950">
                    <Scissors className="h-3.5 w-3.5" /> {sound.segment ? `${formatTrackTime(sound.segment.start)} – ${formatTrackTime(sound.segment.end)}` : 'Обрезать'}
                  </button>
                  <button onClick={() => onPick(null)} className="flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-xs font-bold text-white">
                    <Trash2 className="h-3.5 w-3.5" /> Убрать звук
                  </button>
                </div>
              </div>
            )}

            <p className="mb-1 mt-4 text-sm font-semibold text-white/70">Треки Flash</p>
            <ul>
              {BUILT_IN_TRACKS.map((track) => {
                const chosen = sound?.id === track.id;
                const on = previewingId === track.id;
                return (
                  <li key={track.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2">
                    <button
                      onClick={() => listen(track)}
                      aria-label={on ? `Остановить «${track.name}»` : `Прослушать «${track.name}»`}
                      className={`flex h-12 w-12 items-center justify-center rounded-xl bg-linear-to-br text-white ${COVERS[track.id] ?? 'from-cyan-500 to-fuchsia-500'}`}
                    >
                      {on ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
                    </button>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
                        <span className="truncate">{track.name}</span>
                        {on && <Music2 className="h-3.5 w-3.5 shrink-0 animate-bounce text-cyan-300" />}
                      </p>
                      <p className="truncate text-xs text-white/55">{track.mood} · 30 с</p>
                    </div>
                    <button
                      onClick={() => onPick(materializeTrack(track))}
                      aria-label={`${chosen ? 'Выбран' : sound ? 'Заменить на' : 'Выбрать'} «${track.name}»`}
                      className={`flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-bold ${chosen ? 'bg-cyan-300 text-neutral-950' : 'bg-white/10 text-white'}`}
                    >
                      {chosen && <Check className="h-3.5 w-3.5" />}
                      {chosen ? 'Выбран' : sound ? 'Заменить' : 'Выбрать'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
