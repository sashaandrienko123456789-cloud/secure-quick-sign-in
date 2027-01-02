import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Ban, Grid3x3, Images, LoaderCircle, Music, Scissors, Sparkles, SwitchCamera, Timer, Volume2, X, Zap } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { MAX_UPLOAD_SIZE } from '@/lib/storage';
import PhotoMontage from '@/components/PhotoMontage';
import { CAMERA_EFFECTS, EFFECT_TABS, createEffectRenderer, effectsForTab, type EffectId, type EffectRenderer, type EffectTabId } from '@/lib/cameraEffects';
import { uploadImageToCloudinary, uploadVideoToCloudinary } from '@/lib/cloudinary';
import { SLIDE_SECONDS, pickFromGallery, shrinkPhoto } from '@/lib/photos';
import { VIDEO_FILTERS, withFilter, type VideoFilterId } from '@/lib/filters';
import { CAMERA_VIDEO_BITS, CAMERA_AUDIO_BITS, cameraVideoConstraints, DURATION_OPTIONS, TIMER_DELAYS, formatClock, isVideoLengthAllowed, recordLimit, shouldStopRecording } from '@/lib/recording';
import { followVideo, loopSegment } from '@/lib/sound';
import { soundLink, type Sound } from '@/lib/tracks';
import { formatTrackTime } from '@/lib/trim';
import SoundSheet from '@/components/SoundSheet';
import { startLiveStream, type LiveStream } from '@/lib/live';

type Props = {
  profileId: string;
  onClose: () => void;
  onUploaded: () => void;
  /** Who goes live; null while the profile is still loading. */
  liveAuthor: LiveStream['author'] | null;
  /** The stream was created: the broadcaster screen opens. */
  onLiveStarted: (stream: LiveStream) => void;
};

type Stage = 'camera' | 'preview';
type Facing = 'user' | 'environment';

const RECORDER_TYPES = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const RING = 2 * Math.PI * 37;
/** Pink-violet neon capsule of the chosen shooting mode. */
const MODE_ON = 'bg-linear-to-r from-fuchsia-500 to-violet-500 text-white shadow-[0_0_14px_rgba(217,70,239,0.85)]';
const MODE_OFF = 'text-white/80';
const ROUND = 'flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/40 text-white backdrop-blur-md active:scale-95';

/** Length of a picked video in seconds; NaN when the phone does not report it within a few seconds. */
function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    let done = false;
    const finish = (value: number) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(value);
    };
    // iPhones often never report metadata for a video that is not on the page: do not wait forever.
    const timer = window.setTimeout(() => finish(Number.NaN), 4000);
    probe.preload = 'metadata';
    probe.muted = true;
    probe.playsInline = true;
    probe.onloadedmetadata = () => finish(probe.duration);
    probe.onerror = () => finish(Number.NaN);
    probe.src = url;
    probe.load();
  });
}

export default function UploadModal({ profileId, onClose, onUploaded, liveAuthor, onLiveStarted }: Props) {
  const [stage, setStage] = useState<Stage>('camera');
  const [facing, setFacing] = useState<Facing>('user');
  const [cameraRequested, setCameraRequested] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [light, setLight] = useState(false);
  const [screenLight, setScreenLight] = useState(false);
  const [grid, setGrid] = useState(false);
  const [timerDelay, setTimerDelay] = useState<number>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [limit, setLimit] = useState<number>(15);
  const [mode, setMode] = useState<'video' | 'photo' | 'live'>('video');
  const [liveTitle, setLiveTitle] = useState('');
  const [liveStarting, setLiveStarting] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  /** Live mode: creates the stream with a random name and password and opens the broadcaster screen. */
  async function startLive() {
    if (!liveAuthor || liveStarting) return;
    setLiveError(null);
    setLiveStarting(true);
    releaseCamera();
    try {
      const stream = await startLiveStream(liveAuthor, liveTitle);
      onLiveStarted(stream);
    } catch (cause) {
      console.error('live stream was not started', cause);
      setLiveError('Не удалось начать эфир. Попробуйте ещё раз.');
      setLiveStarting(false);
    }
  }
  const [effect, setEffect] = useState<EffectId>('none');
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [effectTab, setEffectTab] = useState<EffectTabId>('trend');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [filter, setFilter] = useState<VideoFilterId>('original');
  const [sound, setSound] = useState<Sound | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);
  const [volume, setVolume] = useState(100);
  const [wantedSeconds, setWantedSeconds] = useState(15);
  const [notice, setNotice] = useState<string | null>(null);
  /** A still frame of the camera, shown inside the round filter previews. */
  const [filterThumb, setFilterThumb] = useState<string | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [autoEdit, setAutoEdit] = useState(true);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const liveRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestIdRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingRef = useRef(false);
  const discardRef = useRef(false);
  const startedAtRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  /** The video taken from the gallery, while its length may still be unknown. */
  const pickedVideoRef = useRef<File | null>(null);
  /**
   * One player for the whole screen. A phone lets a player sound by itself only after a tap has
   * started that same player, so listening, filming and the preview all share it.
   */
  const [music] = useState(() => {
    const element = new Audio();
    element.loop = true;
    element.preload = 'auto';
    return element;
  });
  const ownSoundUrlsRef = useRef<string[]>([]);
  const ownSoundFileUrlsRef = useRef(new Map<File, string>());
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<EffectRenderer | null>(null);
  const fxTracksRef = useRef<MediaStreamTrack[]>([]);
  const effectRef = useRef<EffectId>(effect);
  effectRef.current = effect;
  const facingRef = useRef<Facing>(facing);
  facingRef.current = facing;
  const fxOn = effect !== 'none';

  const filterStyle = VIDEO_FILTERS.find((item) => item.id === filter)?.css ?? 'none';
  const activeLimit = recordLimit(limit);

  function releaseCamera() {
    cameraRequestIdRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const video = liveRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
    setCameraReady(false);
    setCameraRequested(false);
  }

  async function requestCamera(nextFacing = facing) {
    if (stage !== 'camera' || mode === 'live') return;
    setCameraError(null);
    setCameraRequested(true);
    setCameraReady(false);
    const requestId = ++cameraRequestIdRef.current;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const video = liveRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }

    if (!window.isSecureContext) {
      setCameraError('Камера доступна только через безопасное соединение HTTPS.');
      setCameraRequested(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Камера недоступна в этом браузере. Выберите видео из галереи.');
      setCameraRequested(false);
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: cameraVideoConstraints(nextFacing), audio: true });
    } catch (audioError) {
      if (requestId !== cameraRequestIdRef.current) return;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: nextFacing } } });
      } catch (cameraError) {
        if (requestId !== cameraRequestIdRef.current) return;
        console.error('camera access failed', { audioError, cameraError });
        const name = cameraError instanceof DOMException ? cameraError.name : '';
        setCameraError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Нет доступа к камере. Разрешите доступ к камере в настройках Safari и попробуйте ещё раз.'
            : name === 'NotFoundError'
              ? 'Камера не найдена. Выберите видео из галереи.'
              : 'Не удалось открыть камеру. Проверьте разрешения Safari и попробуйте ещё раз.',
        );
        setCameraRequested(false);
        return;
      }
    }

    if (requestId !== cameraRequestIdRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    if (!video) {
      stream.getTracks().forEach((track) => track.stop());
      setCameraError('Не удалось показать камеру. Закройте и снова откройте экран съёмки.');
      setCameraRequested(false);
      return;
    }

    streamRef.current = stream;
    setFacing(nextFacing);
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    try {
      await video.play();
    } catch (cause) {
      if (requestId !== cameraRequestIdRef.current) return;
      console.error('camera preview playback failed', cause);
      releaseCamera();
      setCameraError('Камера подключена, но Safari не запустил превью. Нажмите «Попробовать снова».');
      return;
    }
    if (requestId === cameraRequestIdRef.current) setCameraReady(true);
  }

  // Camera permission requests must start in the user's tap handler on iOS Safari.
  useEffect(() => {
    if (stage === 'camera' && mode !== 'live') return;
    cameraRequestIdRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (liveRef.current) {
      liveRef.current.pause();
      liveRef.current.srcObject = null;
    }
    setCameraReady(false);
    setCameraRequested(false);
  }, [stage, mode]);

  // Filter previews show what the camera sees: one small still frame, retaken once the picture has settled.
  useEffect(() => {
    const video = liveRef.current;
    if (!cameraReady || !video) {
      setFilterThumb(null);
      return;
    }
    const grab = () => {
      const side = Math.min(video.videoWidth, video.videoHeight);
      if (side === 0) return;
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const context = canvas.getContext('2d');
      if (!context) return;
      if (facing === 'user') {
        context.translate(128, 0);
        context.scale(-1, 1);
      }
      context.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, 128, 128);
      try {
        setFilterThumb(canvas.toDataURL('image/jpeg', 0.7));
      } catch {
        // the gradient swatch stays
      }
    };
    grab();
    video.addEventListener('loadeddata', grab);
    const later = window.setTimeout(grab, 1200);
    return () => {
      video.removeEventListener('loadeddata', grab);
      window.clearTimeout(later);
    };
  }, [cameraReady, facing]);

  // Leaving the screen stops everything that is still running.
  useEffect(() => {
    const liveVideo = liveRef.current;
    const ownedSoundUrls = ownSoundUrlsRef.current;
    return () => {
      discardRef.current = true;
      if (tickRef.current !== null) window.clearInterval(tickRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
      music.pause();
      cameraRequestIdRef.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (liveVideo) {
        liveVideo.pause();
        liveVideo.srcObject = null;
      }
      ownedSoundUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [music]);

  useEffect(() => {
    if (!videoFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(videoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  useEffect(() => {
    const urls = photoFiles.map((file) => URL.createObjectURL(file));
    setPhotoUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [photoFiles]);

  // The chosen effect is drawn over the camera on every frame.
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    const video = liveRef.current;
    if (stage !== 'camera' || mode === 'live' || !canvas || !video) return;
    const renderer = createEffectRenderer(
      canvas,
      video,
      () => ({ effect: effectRef.current, mirror: facingRef.current === 'user' }),
      () => setNotice('Распознавание лица недоступно. Закройте камеру и попробуйте снова.')
    );
    rendererRef.current = renderer;
    renderer.start();
    return () => {
      renderer.stop();
      rendererRef.current = null;
    };
  }, [stage, mode]);

  // Delayed start: 3 or 10 seconds counted down on screen.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      if (mode === 'photo') void takePhoto();
      else beginRecording();
      return;
    }
    const id = window.setTimeout(() => setCountdown((value) => (value === null ? null : value - 1)), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  function stopTrackAudio() {
    music.pause();
  }

  function loadTrack(track: Sound) {
    if (music.dataset['track'] === track.url) return;
    music.dataset['track'] = track.url;
    music.src = track.url;
  }

  /**
   * Runs inside the tap, so the phone lets the chosen track play once recording starts.
   * The track is only heard while filming; it stays a separate layer, so it can be replaced before publishing.
   */
  function prepareSound() {
    if (!sound) return;
    loadTrack(sound);
    void music
      .play()
      .then(() => {
        if (!recordingRef.current) music.pause();
      })
      .catch(() => undefined);
  }

  // While filming only the chosen part of the track repeats.
  useEffect(() => (recording ? loopSegment(music, sound?.segment) : undefined), [recording, music, sound]);

  // Preview: the chosen track plays in step with the video, or by itself under photos.
  useEffect(() => {
    if (stage !== 'preview' || !sound || soundOpen) return;
    const video = previewVideoRef.current;
    if (!video && photoFiles.length === 0) return;
    loadTrack(sound);
    const link = video ? followVideo(video, music, () => true, undefined, sound.segment) : null;
    const stopLoop = video ? undefined : loopSegment(music, sound.segment);
    if (!video) music.currentTime = sound.segment?.start ?? 0;
    const start = () => (link ? link.start() : void music.play().catch(() => undefined));
    // A phone may refuse the first start: the next touch anywhere brings the music back.
    const retry = () => {
      if (music.paused) start();
    };
    start();
    window.addEventListener('pointerup', retry, { capture: true });
    window.addEventListener('click', retry, { capture: true });
    return () => {
      window.removeEventListener('pointerup', retry, { capture: true });
      window.removeEventListener('click', retry, { capture: true });
      link?.dispose();
      stopLoop?.();
      music.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, sound, soundOpen, previewUrl, photoFiles.length, music]);

  useEffect(() => {
    music.volume = volume / 100;
  }, [volume, music]);

  function pressRecord() {
    if (recording) {
      stopRecording();
      return;
    }
    if (countdown !== null) {
      setCountdown(null);
      stopTrackAudio();
      return;
    }
    if (!streamRef.current) return;
    setNotice(null);
    setEffectsOpen(false);
    if (mode === 'photo') {
      if (timerDelay > 0) setCountdown(timerDelay);
      else void takePhoto();
      return;
    }
    prepareSound();
    if (timerDelay > 0) setCountdown(timerDelay);
    else beginRecording();
  }

  function beginRecording() {
    const camera = streamRef.current;
    if (!camera || typeof MediaRecorder === 'undefined') {
      setNotice('Запись видео недоступна в этом браузере. Выберите видео из галереи.');
      stopTrackAudio();
      return;
    }
    // With an effect the picture is recorded from the effects canvas, so the effect is in the video.
    const fxCanvas = fxCanvasRef.current;
    const maskSelected = effect === 'cat' || effect === 'dog';
    let fxTracks: MediaStreamTrack[] = [];
    try {
      if (effect !== 'none' && fxCanvas && fxCanvas.width > 0 && typeof fxCanvas.captureStream === 'function') {
        fxTracks = fxCanvas.captureStream(30).getVideoTracks();
      }
    } catch (cause) {
      console.error('camera effects stream could not start', cause);
    }
    if (maskSelected && fxTracks.length === 0) {
      setNotice('Маска ещё загружается. Попробуйте ещё раз.');
      stopTrackAudio();
      return;
    }
    fxTracksRef.current = fxTracks;
    const stream = new MediaStream([...(fxTracks.length > 0 ? fxTracks : camera.getVideoTracks()), ...camera.getAudioTracks()]);
    const mimeType = RECORDER_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: CAMERA_VIDEO_BITS, audioBitsPerSecond: CAMERA_AUDIO_BITS });
    } catch {
      fxTracks.forEach((track) => track.stop());
      setNotice('Не удалось начать запись. Попробуйте ещё раз.');
      stopTrackAudio();
      return;
    }
    chunksRef.current = [];
    discardRef.current = false;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      fxTracksRef.current.forEach((track) => track.stop());
      fxTracksRef.current = [];
      rendererRef.current?.lock(false);
      if (discardRef.current) return;
      const type = (recorder.mimeType || mimeType || 'video/webm').split(';')[0] ?? 'video/webm';
      const blob = new Blob(chunksRef.current, { type });
      if (blob.size === 0) {
        setNotice('Видео не записалось. Попробуйте ещё раз.');
        return;
      }
      setVideoFile(new File([blob], `flash-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type }));
      setStage('preview');
    };
    recorderRef.current = recorder;
    recordingRef.current = true;
    rendererRef.current?.lock(true);
    rendererRef.current?.spinQuiz();
    recorder.start(1000);
    if (sound) {
      music.currentTime = sound.segment?.start ?? 0;
      void music.play().catch(() => undefined);
    }
    startedAtRef.current = performance.now();
    setElapsed(0);
    setRecording(true);
    tickRef.current = window.setInterval(() => {
      const seconds = (performance.now() - startedAtRef.current) / 1000;
      setElapsed(seconds);
      if (shouldStopRecording(seconds, limit)) stopRecording();
    }, 100);
  }

  function stopRecording() {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    recordingRef.current = false;
    setRecording(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    stopTrackAudio();
  }

  async function toggleLight() {
    const next = !light;
    setLight(next);
    const track = streamRef.current?.getVideoTracks()[0];
    const capabilities = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
    if (track && capabilities?.torch) {
      try {
        await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
        setScreenLight(false);
        return;
      } catch {
        // fall through to the screen light
      }
    }
    setScreenLight(next);
  }

  function flipCamera() {
    if (recording || countdown !== null) return;
    setLight(false);
    setScreenLight(false);
    const nextFacing = facing === 'user' ? 'environment' : 'user';
    if (cameraReady || cameraRequested) void requestCamera(nextFacing);
    else setFacing(nextFacing);
  }

  function cycleTimer() {
    const index = TIMER_DELAYS.indexOf(timerDelay as (typeof TIMER_DELAYS)[number]);
    setTimerDelay(TIMER_DELAYS[(index + 1) % TIMER_DELAYS.length] ?? 0);
  }

  /** Photo mode: the shutter saves what is on screen, with the chosen effect. */
  async function takePhoto() {
    const video = liveRef.current;
    const fxCanvas = fxCanvasRef.current;
    const out = document.createElement('canvas');
    const context = out.getContext('2d');
    if (!context) return;
    if ((effect === 'cat' || effect === 'dog') && (!fxCanvas || fxCanvas.width === 0)) {
      setNotice('Маска ещё загружается. Попробуйте ещё раз.');
      return;
    }
    if (effect !== 'none' && fxCanvas && fxCanvas.width > 0) {
      out.width = fxCanvas.width;
      out.height = fxCanvas.height;
      context.drawImage(fxCanvas, 0, 0);
    } else if (video && video.videoWidth > 0 && video.clientWidth > 0 && video.clientHeight > 0) {
      // Same crop as on screen.
      const aspect = video.clientWidth / video.clientHeight;
      let sw = video.videoWidth;
      let sh = sw / aspect;
      if (sh > video.videoHeight) {
        sh = video.videoHeight;
        sw = sh * aspect;
      }
      out.width = Math.round(sw);
      out.height = Math.round(sh);
      if (facing === 'user') {
        context.translate(out.width, 0);
        context.scale(-1, 1);
      }
      context.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) / 2, sw, sh, 0, 0, out.width, out.height);
    } else {
      setNotice('Камера ещё не готова. Попробуйте ещё раз.');
      return;
    }
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) {
      setNotice('Не удалось сделать фото. Попробуйте ещё раз.');
      return;
    }
    setVideoFile(null);
    setPhotoFiles([new File([blob], `flash-${Date.now()}.jpg`, { type: 'image/jpeg' })]);
    setAutoEdit(true);
    setStage('preview');
  }

  function chooseEffect(next: EffectId) {
    setEffect(next);
    if (next === 'quiz') rendererRef.current?.spinQuiz();
  }

  async function chooseFromGallery(files: File[]) {
    if (files.length === 0) return;
    setNotice(null);
    const picked = pickFromGallery(files);
    if (picked.kind === 'error') {
      setNotice(picked.message);
      return;
    }
    if (picked.kind === 'photos') {
      try {
        const photos = await Promise.all(picked.files.map((file) => shrinkPhoto(file)));
        setVideoFile(null);
        setPhotoFiles(photos);
        setAutoEdit(true);
        setStage('preview');
        if (picked.trimmed) setNotice('В публикации до 5 фото — взяли первые пять.');
      } catch {
        setNotice('Не удалось открыть фото. Выберите JPG, PNG или WebP.');
      }
      return;
    }
    const file = picked.file;
    if (file.size > MAX_UPLOAD_SIZE) {
      setNotice('Видео должно быть меньше 100 МБ.');
      return;
    }
    // Show the preview at once; the length is checked as soon as the phone reports it.
    pickedVideoRef.current = file;
    setPhotoFiles([]);
    setVideoFile(file);
    setStage('preview');
    const duration = await readVideoDuration(file);
    if (pickedVideoRef.current === file) rejectIfTooLong(duration);
  }

  /** Sends a picked video back to the camera screen once its length is known and above the limit. */
  function rejectIfTooLong(duration: number) {
    if (!pickedVideoRef.current || !Number.isFinite(duration) || isVideoLengthAllowed(duration)) return;
    pickedVideoRef.current = null;
    setVideoFile(null);
    setStage('camera');
    setNotice('Видео длиннее 5 минут. Выберите ролик покороче.');
  }

  function openSoundSheet() {
    const video = previewVideoRef.current;
    video?.pause();
    // A track is first cut to the length of what it will sound under.
    setWantedSeconds(video && Number.isFinite(video.duration) ? Math.max(5, Math.round(video.duration)) : stage === 'camera' && mode === 'video' ? activeLimit : 30);
    setNotice(null);
    setSoundOpen(true);
  }

  function closeSoundSheet() {
    music.pause();
    setSoundOpen(false);
    void previewVideoRef.current?.play().catch(() => undefined);
  }

  function pickSound(next: Sound | null) {
    setSound(next);
    closeSoundSheet();
    // Started inside the tap, otherwise an iPhone keeps the preview silent; the preview then keeps it in step.
    if (next && stage === 'preview') {
      loadTrack(next);
      void music.play().catch(() => undefined);
    }
  }

  function retake() {
    if (saving) return;
    pickedVideoRef.current = null;
    setVideoFile(null);
    setPhotoFiles([]);
    setError(null);
    setNotice(null);
    setStage('camera');
  }

  async function publish() {
    if (saving || (!videoFile && photoFiles.length === 0)) return;
    setSaving(true);
    setError(null);
    try {
      setProgress(0);
      music.pause();
      let mediaUrl: string;
      let photoLinks: string[] | null = null;
      if (photoFiles.length > 0) {
        const links: string[] = [];
        for (const [index, file] of photoFiles.entries()) {
          links.push(await uploadImageToCloudinary(file, (percent) => setProgress(Math.round((index * 100 + percent) / photoFiles.length))));
        }
        photoLinks = links;
        mediaUrl = links[0] ?? '';
      } else if (videoFile) {
        previewVideoRef.current?.pause();
        // Send the chosen file immediately; playback URLs request the lightweight cloud version.
        mediaUrl = await uploadVideoToCloudinary(videoFile, setProgress);
      } else {
        return;
      }
      // Built-in and phone tracks are uploaded next to the post.
      const trackUrl = sound ? (sound.file ? await uploadVideoToCloudinary(sound.file) : sound.url) : null;
      const { error: insertError } = await supabase.from('videos').insert({
        user_id: profileId,
        video_url: withFilter(mediaUrl, filter),
        thumb_url: photoLinks ? mediaUrl : null,
        photo_urls: photoLinks,
        auto_edit: photoLinks ? autoEdit : false,
        description: description.trim(),
        music_name: sound?.name ?? 'Оригинальный звук',
        audio_url: trackUrl ? soundLink(trackUrl, volume, sound?.segment) : null,
      });
      if (insertError) throw insertError;
      onUploaded();
    } catch (cause) {
      console.error('post upload failed', cause);
      setError('Не удалось опубликовать. Проверьте соединение и попробуйте ещё раз.');
    } finally {
      setSaving(false);
      setProgress(0);
    }
  }

  const soundSheet = soundOpen && (
    <SoundSheet
      sound={sound}
      audio={music}
      wantedSeconds={wantedSeconds}
      onLoad={loadTrack}
      onOwnFile={(file) => {
        const existing = ownSoundFileUrlsRef.current.get(file);
        if (existing) return existing;
        const url = URL.createObjectURL(file);
        ownSoundFileUrlsRef.current.set(file, url);
        ownSoundUrlsRef.current.push(url);
        return url;
      }}
      onPick={pickSound}
      onClose={closeSoundSheet}
    />
  );

  const isPhotoPost = photoFiles.length > 0;

  if (stage === 'preview') {
    return (
      <div className="absolute inset-0 z-[60] flex flex-col bg-[#0b0b12]" data-testid="upload-preview">
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 pb-1 pt-[max(12px,env(safe-area-inset-top))]">
          <button onClick={retake} aria-label="Назад к камере" className={ROUND}>
            <ArrowLeft className="h-5 w-5" />
          </button>
          <p className="truncate text-center text-base font-bold text-white">Новая публикация</p>
          <button onClick={onClose} aria-label="Закрыть" className={ROUND}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <div className="relative mx-auto aspect-[9/14] max-h-[42vh] overflow-hidden rounded-3xl bg-black ring-1 ring-white/15" style={isPhotoPost ? { filter: filterStyle } : undefined}>
            {isPhotoPost ? (
              <PhotoMontage photos={photoUrls} playing={!soundOpen} animated={autoEdit} />
            ) : (
              previewUrl && (
                <video
                  ref={previewVideoRef}
                  // "#t" makes iPhones draw the first frame even before playback starts.
                  src={`${previewUrl}#t=0.001`}
                  controls
                  loop
                  playsInline
                  autoPlay
                  preload="auto"
                  muted={Boolean(sound)}
                  onLoadedMetadata={(event) => {
                    const element = event.currentTarget;
                    rejectIfTooLong(element.duration);
                    // Phones refuse to start a video with sound by themselves: start it silent instead.
                    void element.play().catch(() => {
                      element.muted = true;
                      void element.play().catch(() => undefined);
                    });
                  }}
                  data-testid="preview-video"
                  className="h-full w-full object-contain"
                  style={{ filter: filterStyle }}
                />
              )
            )}
          </div>

          <button
            onClick={() => !saving && openSoundSheet()}
            data-testid="preview-sound"
            className="mt-4 grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-white/[0.07] p-3 text-left active:bg-white/10"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-linear-to-br from-cyan-400 via-violet-500 to-fuchsia-500 text-white"><Music className="h-5 w-5" /></span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-white">{sound ? sound.name : 'Добавить музыку'}</span>
              <span className="block truncate text-xs text-white/60">
                {!sound ? 'Трек Flash или свой с телефона' : sound.segment ? `Отрывок ${formatTrackTime(sound.segment.start)} – ${formatTrackTime(sound.segment.end)}` : 'Весь трек'}
              </span>
            </span>
            <span className="flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-xs font-bold text-white">
              {sound && <Scissors className="h-3.5 w-3.5" />}{sound ? 'Изменить' : 'Выбрать'}
            </span>
          </button>

          {isPhotoPost && (
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-white/[0.07] px-3 py-2.5">
              <p className="min-w-0 text-xs leading-snug text-neutral-400">
                {autoEdit ? 'Фото оживёт: приближение, неон, вспышки и частицы.' : 'Фото будет показано без анимации.'}
                {photoFiles.length > 1 ? ` Кадры меняются каждые ${String(SLIDE_SECONDS).replace('.', ',')} с.` : ''}
              </p>
              <button
                onClick={() => setAutoEdit((value) => !value)}
                aria-pressed={autoEdit}
                className={`shrink-0 rounded-full px-3 py-2 text-xs font-bold text-white ${autoEdit ? 'bg-linear-to-r from-cyan-500 to-fuchsia-500 shadow-[0_0_12px_rgba(168,85,247,0.7)]' : 'bg-neutral-700'}`}
              >
                ✨ Автомонтаж
              </button>
            </div>
          )}

          {sound && (
            <label className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-white/[0.07] px-4 py-3 text-sm text-white">
              <Volume2 className="h-4 w-4 text-cyan-300" />
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(event) => setVolume(Number(event.target.value))}
                aria-label="Громкость музыки"
                className="w-full accent-fuchsia-500"
              />
              <span className="w-9 text-right text-xs tabular-nums text-neutral-300">{volume}%</span>
            </label>
          )}
          {sound && !isPhotoPost && <p className="mt-1.5 text-xs text-neutral-500">Музыка заменяет звук самого видео.</p>}
          {notice && <p className="mt-3 text-sm text-rose-400" role="alert">{notice}</p>}

          <label className="mb-1.5 mt-4 block text-sm font-medium text-neutral-300" htmlFor="upload-description">Описание</label>
          <textarea
            id="upload-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            placeholder={isPhotoPost ? 'Расскажите о фото, добавьте #хештеги' : 'Расскажите о видео, добавьте #хештеги'}
            className="w-full resize-none rounded-2xl bg-white/[0.07] px-4 py-3 text-base text-white placeholder-white/40 outline-hidden focus:ring-2 focus:ring-cyan-400/60"
          />

          {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}
        </div>

        <div className="px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
          {videoFile && (
            <p className="mb-3 text-center text-xs text-neutral-300" role="status" data-testid="video-size">
              {(videoFile.size / (1024 * 1024)).toFixed(1)} МБ · Без ожидания сжатия
            </p>
          )}
          <button
            onClick={publish}
            disabled={saving || (!videoFile && !isPhotoPost)}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-cyan-500 via-violet-500 to-fuchsia-500 py-3.5 text-sm font-bold text-white transition-opacity active:opacity-90 disabled:opacity-40"
          >
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {saving ? (progress < 100 ? `Загрузка… ${progress}%` : 'Публикуем…') : isPhotoPost ? 'Опубликовать фото' : 'Опубликовать видео'}
          </button>
        </div>
        {soundSheet}
      </div>
    );
  }

  const remaining = activeLimit - elapsed;
  const busy = recording || countdown !== null;
  const photoMode = mode === 'photo';
  const liveMode = mode === 'live';

  const shutter = (
    <button
      onClick={pressRecord}
      disabled={!cameraReady}
      aria-label={recording ? 'Остановить запись' : photoMode ? 'Сделать фото' : 'Начать запись'}
      className="relative flex h-20 w-20 shrink-0 items-center justify-center"
    >
      {/* Double neon ring: a bright outer ring and a thinner inner one, both glowing. */}
      <svg viewBox="0 0 80 80" className="absolute inset-0 h-full w-full -rotate-90 overflow-visible drop-shadow-[0_0_7px_rgba(232,121,249,0.95)]">
        <defs>
          <linearGradient id="shutter-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f472b6" />
            <stop offset="50%" stopColor="#e879f9" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <circle cx="40" cy="40" r="37" fill="none" stroke={recording ? 'rgba(255,255,255,0.3)' : 'url(#shutter-ring)'} strokeWidth="3.5" />
        <circle cx="40" cy="40" r="31.5" fill="none" stroke="url(#shutter-ring)" strokeWidth="1.5" opacity={recording ? 0 : 0.75} />
        <circle
          cx="40"
          cy="40"
          r="37"
          fill="none"
          stroke="#fff"
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity={recording ? 1 : 0}
          strokeDasharray={RING}
          strokeDashoffset={recording ? RING * (1 - Math.min(elapsed / activeLimit, 1)) : 0}
        />
      </svg>
      <span className={`transition-all duration-200 ${photoMode ? 'h-[54px] w-[54px] rounded-full bg-white shadow-[0_0_16px_rgba(232,121,249,0.8)]' : recording ? 'h-7 w-7 rounded-md bg-rose-600' : 'h-[54px] w-[54px] rounded-full bg-linear-to-br from-pink-400 via-fuchsia-500 to-violet-600 shadow-[0_0_18px_rgba(217,70,239,0.9)]'}`} data-testid="shutter-core" />
    </button>
  );

  const activeEffect = CAMERA_EFFECTS.find((item) => item.id === effect);

  return (
    <div className="absolute inset-0 z-[60] overflow-hidden bg-black" data-testid="camera-screen">
      {!cameraReady && (
        <div className="camera-wait pointer-events-none absolute inset-0" data-testid="camera-wait">
          {/* Only the text, centred in the space left by the top bar, the tools on the right and the bottom controls. */}
          <div className={`absolute left-[76px] right-[76px] top-[68px] flex flex-col items-center justify-center gap-4 text-center ${liveMode ? 'bottom-[230px]' : 'bottom-[300px]'}`}>
            <p className="text-sm leading-snug text-white/80" data-testid="camera-wait-text">{cameraError ?? (cameraRequested ? 'Подключаем камеру…' : 'Выберите режим съёмки')}</p>
            {!liveMode && !cameraRequested && (
              <button onClick={() => void requestCamera()} className="pointer-events-auto rounded-full border border-white/20 bg-black/55 px-5 py-2.5 text-sm font-bold text-white backdrop-blur-md">
                {cameraError ? 'Попробовать снова' : 'Включить камеру'}
              </button>
            )}
          </div>
        </div>
      )}
      <video
        ref={liveRef}
        autoPlay
        muted
        playsInline
        data-testid="camera-live"
        className="absolute inset-0 h-full w-full object-cover"
        style={{ filter: filterStyle, transform: facing === 'user' ? 'scaleX(-1)' : 'none' }}
      />
      {/* Effects are drawn here over the camera; this canvas is what gets recorded. */}
      <canvas
        ref={fxCanvasRef}
        data-testid="camera-effects-canvas"
        data-effect={effect}
        className={`absolute inset-0 h-full w-full ${fxOn ? '' : 'hidden'}`}
        style={{ filter: filterStyle }}
      />

      {grid && (
        <div className="pointer-events-none absolute inset-0" data-testid="camera-grid">
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/50" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/50" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/50" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/50" />
        </div>
      )}

      {screenLight && (
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_90px_50px_rgba(255,255,255,0.92)]" data-testid="screen-light" />
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-black/50 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-linear-to-t from-black/80 to-transparent" />

      {countdown !== null && countdown > 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="text-[140px] font-black leading-none text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.6)]" data-testid="start-countdown">{countdown}</span>
        </div>
      )}

      {/* Top: close, add sound */}
      <button onClick={onClose} aria-label="Закрыть" className={`absolute left-4 top-4 ${ROUND}`}>
        <X className="h-5 w-5" />
      </button>
      <button
        onClick={() => !busy && openSoundSheet()}
        className={`absolute left-1/2 top-4 flex h-10 max-w-[56%] -translate-x-1/2 items-center gap-2 rounded-full border px-4 text-sm font-semibold text-white backdrop-blur-md ${sound ? 'border-cyan-300/70 bg-violet-600/45' : 'border-white/20 bg-black/40'}`}
      >
        <Music className="h-4 w-4 shrink-0" />
        <span className="truncate">{sound ? sound.name : 'Добавить музыку'}</span>
      </button>

      {notice && (
        <p className="absolute left-4 right-16 top-16 rounded-xl bg-black/70 px-3 py-2 text-center text-sm text-white" role="alert">{notice}</p>
      )}

      {/* Right: tools */}
      <div className="absolute right-3 top-[68px] flex flex-col items-center gap-2 rounded-full border border-white/15 bg-white/10 px-1.5 py-3.5 backdrop-blur-md" data-testid="camera-tools">
        <ToolButton label="Свет" active={light} onClick={toggleLight}>
          <Zap className="h-[22px] w-[22px]" />
        </ToolButton>
        <ToolButton label="Поворот" active={false} onClick={flipCamera}>
          <SwitchCamera className="h-[22px] w-[22px]" />
        </ToolButton>
        <ToolButton label={timerDelay > 0 ? `${timerDelay} с` : 'Таймер'} active={timerDelay > 0} onClick={() => !busy && cycleTimer()}>
          <Timer className="h-[22px] w-[22px]" />
        </ToolButton>
        <ToolButton label="Сетка" active={grid} onClick={() => setGrid((value) => !value)}>
          <Grid3x3 className="h-[22px] w-[22px]" />
        </ToolButton>
      </div>

      {/* Bottom: mode, gallery, effects, record, filters */}
      {!effectsOpen && (
        <div className="absolute inset-x-0 bottom-0 pb-[calc(env(safe-area-inset-bottom)+20px)]" data-testid="camera-bottom">
          {!recording && !liveMode && (
            <div className={`scrollbar-hide mb-3 flex gap-3 overflow-x-auto px-4 pt-1.5 ${busy ? 'pointer-events-none opacity-50' : ''}`} role="group" aria-label="Фильтры">
              {VIDEO_FILTERS.map((item) => {
                const chosen = filter === item.id;
                return (
                  <button key={item.id} onClick={() => setFilter(item.id)} aria-pressed={chosen} className="flex w-[60px] shrink-0 flex-col items-center gap-1.5">
                    <span className={`block h-[56px] w-[56px] rounded-full p-[3px] ${chosen ? 'bg-linear-to-br from-pink-400 via-fuchsia-500 to-violet-500 shadow-[0_0_14px_rgba(217,70,239,0.9)]' : 'bg-white/20'}`}>
                      <span className="block h-full w-full overflow-hidden rounded-full border-2 border-black/70 bg-neutral-900">
                        <span
                          className={`block h-full w-full bg-cover bg-center ${filterThumb ? '' : 'bg-linear-to-br from-sky-400 via-rose-400 to-amber-300'}`}
                          style={{ filter: item.css, ...(filterThumb ? { backgroundImage: `url(${filterThumb})` } : {}) }}
                        />
                      </span>
                    </span>
                    <span className={`w-full truncate text-center text-[11px] font-semibold ${chosen ? 'text-white' : 'text-white/70'}`}>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="mb-3 flex h-10 items-center justify-center px-4">
            {recording ? (
              <span className="flex items-center gap-2 rounded-full bg-black/50 px-3 py-1 text-sm font-bold tabular-nums text-white" data-testid="record-remaining">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                {formatClock(remaining)}
              </span>
            ) : (
              <div className={`flex w-full max-w-sm items-center justify-between rounded-full border border-white/15 bg-white/10 p-1 backdrop-blur-md ${busy ? 'pointer-events-none opacity-60' : ''}`} role="group" aria-label="Режим съёмки">
                {DURATION_OPTIONS.map((option) => {
                  const chosen = mode === 'video' && limit === option.seconds;
                  return (
                    <button
                      key={option.seconds}
                      onClick={() => {
                        setMode('video');
                        setLimit(option.seconds);
                      }}
                      aria-pressed={chosen}
                      className={`rounded-full px-3 py-1.5 text-[13px] font-bold ${chosen ? MODE_ON : MODE_OFF}`}
                    >
                      {option.label}
                    </button>
                  );
                })}
                <button onClick={() => setMode('photo')} aria-pressed={photoMode} className={`rounded-full px-3 py-1.5 text-[13px] font-bold ${photoMode ? MODE_ON : MODE_OFF}`}>
                  Фото
                </button>
                <button onClick={() => { releaseCamera(); setMode('live'); }} aria-pressed={liveMode} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold ${liveMode ? MODE_ON : MODE_OFF}`}>
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#ff2d55] shadow-[0_0_6px_rgba(255,45,85,0.95)]" />
                  Эфир
                </button>
              </div>
            )}
          </div>

          {liveMode && (
            <div className="mb-3 px-4" data-testid="live-setup">
              <input
                value={liveTitle}
                onChange={(event) => setLiveTitle(event.target.value)}
                maxLength={120}
                placeholder="Название эфира (необязательно)"
                aria-label="Название эфира"
                className="h-11 w-full rounded-full border border-white/15 bg-black/45 px-4 text-sm text-white outline-hidden backdrop-blur-md placeholder:text-white/55"
              />
              <button onClick={() => void startLive()} disabled={!liveAuthor || liveStarting} className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-[#ff2d6f] to-[#ff00e5] text-base font-black text-white shadow-[0_0_18px_rgba(255,45,111,0.7)] active:scale-[0.98] disabled:opacity-60">
                {liveStarting ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-white" />}
                Начать эфир
              </button>
              {liveError && <p role="alert" className="mt-2 text-center text-xs font-semibold text-rose-300">{liveError}</p>}
            </div>
          )}
          <div className={`grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 ${liveMode ? 'hidden' : ''}`}>
            <div className={`flex justify-center ${busy ? 'pointer-events-none opacity-40' : ''}`}>
              <label className="flex cursor-pointer flex-col items-center gap-1">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/30 bg-white/15 text-white backdrop-blur-md">
                  <Images className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-semibold text-white">Галерея</span>
                <input
                  type="file"
                  accept="video/*,image/*"
                  multiple
                  className="hidden"
                  data-testid="gallery-input"
                  onChange={(event) => {
                    void chooseFromGallery(Array.from(event.target.files ?? []));
                    event.target.value = '';
                  }}
                />
              </label>
            </div>

            {shutter}

            <div className={`flex justify-center ${busy ? 'pointer-events-none opacity-40' : ''}`}>
              <button onClick={() => setEffectsOpen(true)} className="flex flex-col items-center gap-1" aria-label="Эффекты">
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border text-lg backdrop-blur-md ${fxOn ? 'border-white' : 'border-white/30 bg-white/15'}`}
                  style={activeEffect ? { backgroundImage: activeEffect.swatch } : undefined}
                >
                  {activeEffect ? <span aria-hidden="true">{activeEffect.icon}</span> : <Sparkles className="h-5 w-5 text-white" />}
                </span>
                <span className="text-[11px] font-semibold text-white">Эффекты</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Effects sheet: tabs, a grid of four in a row, and the shutter floating above it. */}
      {effectsOpen && (
        <div className="absolute inset-0 z-[5] flex flex-col" data-testid="effects-sheet">
          <button className="min-h-0 flex-1" aria-label="Закрыть эффекты" onClick={() => setEffectsOpen(false)} />
          <div className="flex justify-center pb-3">{shutter}</div>
          <div className="flex h-[42%] min-h-[290px] flex-col rounded-t-2xl bg-neutral-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md animate-[slideUp_0.25s_ease-out]">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-white/10 px-3">
              <div className="scrollbar-hide flex gap-1 overflow-x-auto" role="tablist" aria-label="Категории эффектов">
                {EFFECT_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={effectTab === tab.id}
                    onClick={() => setEffectTab(tab.id)}
                    className={`shrink-0 border-b-2 px-3 py-3 text-sm font-bold ${effectTab === tab.id ? 'border-white text-white' : 'border-transparent text-white/55'}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button onClick={() => setEffectsOpen(false)} aria-label="Свернуть эффекты" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
                <X className="h-5 w-5 text-white" />
              </button>
            </div>
            <div className="grid flex-1 grid-cols-4 content-start gap-x-2 gap-y-3 overflow-y-auto px-3 py-3" role="group" aria-label="Эффекты">
              <button onClick={() => chooseEffect('none')} aria-pressed={effect === 'none'} className="flex min-w-0 flex-col items-center gap-1">
                <span className={`flex aspect-square w-full items-center justify-center rounded-xl border-2 bg-white/10 ${effect === 'none' ? 'border-white' : 'border-transparent'}`}>
                  <Ban className="h-6 w-6 text-white/80" />
                </span>
                <span className={`w-full truncate text-center text-[11px] font-semibold ${effect === 'none' ? 'text-white' : 'text-white/70'}`}>{effectTab === 'face' ? 'Без маски' : 'Без эффекта'}</span>
              </button>
              {effectsForTab(effectTab).map((item) => (
                <button key={item.id} onClick={() => chooseEffect(item.id)} aria-pressed={effect === item.id} className="flex min-w-0 flex-col items-center gap-1">
                  <span
                    className={`flex aspect-square w-full items-center justify-center rounded-xl border-2 text-2xl ${effect === item.id ? 'border-white shadow-[0_0_12px_rgba(255,255,255,0.45)]' : 'border-transparent'}`}
                    style={{ backgroundImage: item.swatch }}
                  >
                    <span aria-hidden="true">{item.icon}</span>
                  </span>
                  <span className={`w-full truncate text-center text-[11px] font-semibold ${effect === item.id ? 'text-white' : 'text-white/70'}`}>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {soundSheet}
    </div>
  );
}

function ToolButton({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active} className="flex w-12 flex-col items-center">
      <span className={`flex h-9 w-9 items-center justify-center rounded-full ${active ? 'bg-linear-to-br from-cyan-400 to-fuchsia-500 text-white' : 'text-white'}`}>{children}</span>
      <span className="text-[10px] font-semibold text-white/85">{label}</span>
    </button>
  );
}
