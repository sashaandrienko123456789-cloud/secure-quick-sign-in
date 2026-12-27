import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyTelegramAuth } from '@/lib/telegram-verify';

const TOKEN = '123456:TEST-TOKEN';
const NOW = 1_800_000_000;

function sign(fields: Record<string, string | number>, token = TOKEN): Record<string, string | number> {
  const checkString = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join('\n');
  const secret = createHash('sha256').update(token).digest();
  return { ...fields, hash: createHmac('sha256', secret).update(checkString).digest('hex') };
}

const user = { id: 42, first_name: 'Катя', username: 'kate', auth_date: NOW - 60 };

describe('Telegram sign-in signature', () => {
  it('accepts data signed with the bot token', async () => {
    expect(await verifyTelegramAuth(sign(user), TOKEN, NOW)).toBe(true);
  });

  it('refuses data changed after signing', async () => {
    expect(await verifyTelegramAuth({ ...sign(user), id: 43 }, TOKEN, NOW)).toBe(false);
  });

  it('refuses data signed with another bot token', async () => {
    expect(await verifyTelegramAuth(sign(user, '999:OTHER'), TOKEN, NOW)).toBe(false);
  });

  it('refuses a sign-in older than a day', async () => {
    expect(await verifyTelegramAuth(sign({ ...user, auth_date: NOW - 25 * 60 * 60 }), TOKEN, NOW)).toBe(false);
  });

  it('refuses data without a signature', async () => {
    expect(await verifyTelegramAuth(user, TOKEN, NOW)).toBe(false);
  });
});
