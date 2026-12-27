import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { signInByUsername } from './username-login.server';

const input = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(200),
});

/** Sign-in by @username: returns session tokens only when the password is right. */
export const loginWithUsername = createServerFn({ method: 'POST' })
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }) => signInByUsername(data.username, data.password));

const telegramInput = z
  .record(z.string().max(32), z.union([z.string().max(600), z.number()]))
  .refine((fields) => Object.keys(fields).length <= 12, 'Too many fields');

/** Sign-in with the Telegram widget: returns session tokens only when Telegram's signature is valid. */
export const loginWithTelegram = createServerFn({ method: 'POST' })
  .inputValidator((data) => telegramInput.parse(data))
  .handler(async ({ data }) => {
    const { signInWithTelegram } = await import('./telegram-login.server');
    return signInWithTelegram(data);
  });
