import { describe, expect, it } from 'vitest';
import { isTelegramLoginHost } from '@/lib/telegram-host';

describe('Telegram sign-in site address', () => {
  it('allows only the published site', () => {
    expect(isTelegramLoginHost('secure-quick-sign-in.lovable.app')).toBe(true);
    expect(isTelegramLoginHost('id-preview--c0cf1820.lovable.app')).toBe(false);
    expect(isTelegramLoginHost('localhost')).toBe(false);
  });
});
