import { supabase } from '@/integrations/supabase/client';
import { resolveMediaUrl } from '@/lib/storage';

/** The broadcaster signals every 10 seconds; the server expires streams silent for 30 seconds. */
export const LIVE_PING_MS = 10_000;
/** How often the list of running streams is read again. */
export const LIVE_REFRESH_MS = 10_000;
/** Taps are collected for this long and sent to the like counter as one batch. */
export const LIKE_BATCH_MS = 1_500;
/** Two taps closer than this are a like; every further quick tap is one more. */
export const RAPID_TAP_MS = 400;

export type LiveStream = {
  id: string;
  user_id: string;
  title: string;
  stream_id: string;
  password: string;
  likes_count: number;
  author: { id: string; username: string; display_name: string; avatar_url: string | null };
};

/** New viewer identities; exclude the broadcaster and deduplicate reconnecting presence entries. */
export function joiningLiveViewers(
  presences: ReadonlyArray<{ role?: string; user_id?: string | null; presence_ref?: string }>,
  hostId: string,
): Array<{ userId: string | null; presenceRef: string }> {
  const seen = new Set<string>();
  const viewers: Array<{ userId: string | null; presenceRef: string }> = [];
  for (const presence of presences) {
    if (presence.role !== 'viewer' || presence.user_id === hostId || !presence.presence_ref) continue;
    const userId = presence.user_id ?? null;
    const identity = userId ? `user:${userId}` : `presence:${presence.presence_ref}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    viewers.push({ userId, presenceRef: presence.presence_ref });
  }
  return viewers;
}

/** A running stream as a card of the main feed. */
export type LiveFeedItem = { id: string; stream: LiveStream };

export function isLiveItem(item: { id: string }): item is LiveFeedItem {
  return 'stream' in item;
}

/** Random key made of letters and digits, for the stream name and its password. */
export function randomStreamKey(length = 16): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

export type CameraFacing = 'user' | 'environment';

/** Address VDO.Ninja pages are served from; messages to and from its iframe are checked against it. */
export const VDO_ORIGIN = 'https://vdo.ninja';
export const VDO_IFRAME_ALLOW = 'camera *; microphone *; autoplay *; fullscreen *; display-capture *';

type LivePresence = { role?: string; user_id?: string | null; presence_ref?: string };

/** Counts unique viewers, not duplicate tabs from the same signed-in account. */
export function countLiveViewers(presences: ReadonlyArray<LivePresence>, hostId: string): number {
  const viewers = new Set<string>();
  presences.forEach((presence, index) => {
    if (presence.role !== 'viewer' || presence.user_id === hostId) return;
    viewers.add(presence.user_id ? `user:${presence.user_id}` : `presence:${presence.presence_ref ?? index}`);
  });
  return viewers.size;
}

/** Keeps publisher and viewer links on the same plain alphanumeric stream identifier. */
export function sanitizeStreamId(streamId: string): string {
  const sanitized = streamId.replace(/[^A-Za-z0-9]/g, '');
  if (!sanitized) throw new Error('Invalid live stream ID');
  return sanitized;
}

/**
 * Broadcaster page of VDO.Ninja: the default camera and microphone start at once, with no VDO.Ninja
 * header or controls, filling the screen. The link never changes during a stream: the camera and
 * microphone are switched by messages to the loaded page.
 */
export function pushUrl(stream: { stream_id: string }): string {
  return `${VDO_ORIGIN}/?push=${sanitizeStreamId(stream.stream_id)}&webcam&autostart&cleanoutput&noheader&transparent`;
}

const REAR_CAMERA = /back|rear|environment|задн|тылов/i;
const FRONT_CAMERA = /front|user|selfie|фронт|передн/i;

/**
 * Position of the front or rear camera among the device's cameras (the number VDO.Ninja switches by).
 * Cameras are told apart by their names; without names the first is taken as front, the second as rear.
 * `null` when there is no second camera to switch to.
 */
export function pickCameraIndex(devices: ReadonlyArray<{ kind?: string; label?: string }>, facing: CameraFacing): number | null {
  const cameras = devices.filter((device) => device.kind === 'videoinput');
  if (cameras.length < 2) return null;
  const named = cameras.findIndex((camera) => (facing === 'environment' ? REAR_CAMERA : FRONT_CAMERA).test(camera.label ?? ''));
  if (named >= 0) return named;
  return facing === 'environment' ? 1 : 0;
}

/** Viewer page of VDO.Ninja: starts muted for reliable autoplay, including on iPhone Safari. */
export function viewUrl(stream: { stream_id: string }, muted = true): string {
  return `${VDO_ORIGIN}/?view=${sanitizeStreamId(stream.stream_id)}&autoplay${muted ? '&muted' : ''}&cleanoutput&noheader&transparent&cover`;
}

/** Streams ordered for recommendations: the more likes, the earlier. */
export function rankLiveStreams<T extends { id: string; likes_count: number }>(streams: T[]): T[] {
  return [...streams].sort((a, b) => b.likes_count - a.likes_count || a.id.localeCompare(b.id));
}

/**
 * Mixes running streams into the feed: the most liked one is the second card,
 * each next one comes three videos later; streams left over go to the end.
 */
export function mixLiveIntoFeed<V extends { id: string }>(videos: V[], streams: LiveStream[]): Array<V | LiveFeedItem> {
  const queue = rankLiveStreams(streams).map((stream): LiveFeedItem => ({ id: `live:${stream.id}`, stream }));
  if (queue.length === 0) return videos;
  const mixed: Array<V | LiveFeedItem> = [];
  videos.forEach((video, index) => {
    mixed.push(video);
    if (index % 3 === 0) {
      const next = queue.shift();
      if (next) mixed.push(next);
    }
  });
  return [...mixed, ...queue];
}

/** Running streams of the people the user follows, the most liked first; never the user's own. */
export function followedLiveStreams(streams: LiveStream[], me: string | null, followingIds: Set<string>): LiveStream[] {
  return rankLiveStreams(streams.filter((stream) => stream.user_id !== me && followingIds.has(stream.user_id)));
}

/** Tells a like tap from a lone tap: the second and every further quick tap count. */
export function createRapidTap(windowMs: number = RAPID_TAP_MS) {
  let last = Number.NEGATIVE_INFINITY;
  return (now: number): boolean => {
    const rapid = now - last < windowMs;
    last = now;
    return rapid;
  };
}

/** Collects likes and sends them as one batch after a quiet pause (or at once with `flush`). */
export function createLikeBatcher(send: (amount: number) => void, delayMs: number = LIKE_BATCH_MS) {
  let pending = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (pending === 0) return;
    const amount = pending;
    pending = 0;
    send(amount);
  };
  return {
    add(count = 1) {
      pending += count;
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    pending: () => pending,
    flush,
  };
}

/** Streams that are on right now (signal not older than 30 seconds, by the server clock). */
export async function loadActiveLiveStreams(): Promise<LiveStream[]> {
  const { data, error } = await supabase.rpc('active_live_streams');
  if (error) {
    console.error('live streams load failed', error);
    return [];
  }
  return Promise.all(
    (data ?? []).map(async (row): Promise<LiveStream> => ({
      id: row.id,
      user_id: row.user_id,
      title: row.title,
      stream_id: row.stream_id,
      password: row.password,
      likes_count: row.likes_count,
      author: { id: row.user_id, username: row.username, display_name: row.display_name, avatar_url: await resolveMediaUrl(row.avatar_url) },
    }))
  );
}

/** Starts a stream for the signed-in user; their earlier unfinished streams are closed first. */
export async function startLiveStream(author: LiveStream['author'], title: string): Promise<LiveStream> {
  const { error: closeError } = await supabase.from('live_streams').update({ is_live: false }).eq('user_id', author.id).eq('is_live', true);
  if (closeError) console.error('closing earlier streams failed', closeError);
  const { data, error } = await supabase
    .from('live_streams')
    .insert({ user_id: author.id, title: title.trim().slice(0, 120), stream_id: randomStreamKey(16), password: randomStreamKey(12) })
    .select('id, user_id, title, stream_id, password, likes_count')
    .single();
  if (error) throw error;
  return { ...data, author };
}

/** The site is shown inside another page (such as the editor preview), where the camera is usually not allowed. */
export function isEmbeddedPage(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

const IN_APP_BROWSER = /Instagram|FBAN|FBAV|FB_IAB|Telegram|MicroMessenger|Line\/|TikTok|musical_ly|Snapchat|VKAndroidApp|vkclient/i;

/** The site is opened inside a messenger's or social app's built-in browser, which does not remember camera access. */
export function isInAppBrowser(userAgent: string, telegramBridge = false): boolean {
  return telegramBridge || IN_APP_BROWSER.test(userAgent);
}

/** iPhone keeps the stream inside the page only with this attribute, which the iframe typings do not list. */
export const IFRAME_INLINE: object = { playsInline: true };
