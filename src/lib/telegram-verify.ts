/** Fields the Telegram login widget sends: every one except `hash` is part of the signature. */
export type TelegramAuthPayload = Record<string, string | number>;

/** A Telegram sign-in older than this is refused, so a captured one cannot be replayed later. */
export const TELEGRAM_AUTH_MAX_AGE_SECONDS = 24 * 60 * 60;

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Telegram's check: HMAC-SHA256 of the sorted "key=value" lines, keyed with SHA256(bot token),
 * must equal `hash`, and `auth_date` must be recent.
 */
export async function verifyTelegramAuth(
  payload: TelegramAuthPayload,
  botToken: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const hash = payload['hash'];
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) return false;

  const authDate = Number(payload['auth_date']);
  if (!Number.isFinite(authDate)) return false;
  if (nowSeconds - authDate > TELEGRAM_AUTH_MAX_AGE_SECONDS || authDate - nowSeconds > 300) return false;

  const checkString = Object.keys(payload)
    .filter((key) => key !== 'hash')
    .sort()
    .map((key) => `${key}=${payload[key]}`)
    .join('\n');

  const encoder = new TextEncoder();
  const secret = await crypto.subtle.digest('SHA-256', encoder.encode(botToken));
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(checkString));
  return sameText(toHex(signature), hash);
}
