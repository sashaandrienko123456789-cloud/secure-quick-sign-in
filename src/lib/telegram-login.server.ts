import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { DEFAULT_AVATAR_URL, DEFAULT_BANNER_URL } from './identity';
import { verifyTelegramAuth, type TelegramAuthPayload } from './telegram-verify';
import { isValidUsername } from './username';

export type TelegramLoginResult =
  | { ok: true; access_token: string; refresh_token: string }
  | { ok: false; error: string };

const UNAVAILABLE = 'Вход через Telegram временно недоступен. Попробуйте позже.';

function text(value: string | number | undefined, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Telegram accounts have no email, so each one gets a fixed internal address that never receives mail. */
function internalEmail(telegramId: number): string {
  return `tg-${telegramId}@telegram.local`;
}

/**
 * Sign-in with the Telegram widget: checks Telegram's signature with the bot token, finds the
 * profile linked to this Telegram account or creates one, and returns a session for it.
 */
export async function signInWithTelegram(payload: TelegramAuthPayload): Promise<TelegramLoginResult> {
  const botToken = process.env['TELEGRAM_BOT_TOKEN'];
  if (!botToken) {
    console.error('TELEGRAM_BOT_TOKEN is not set');
    return { ok: false, error: 'Вход через Telegram ещё не настроен.' };
  }
  if (!(await verifyTelegramAuth(payload, botToken))) {
    return { ok: false, error: 'Telegram не подтвердил вход. Попробуйте ещё раз.' };
  }
  const telegramId = Number(payload['id']);
  if (!Number.isSafeInteger(telegramId) || telegramId <= 0) {
    return { ok: false, error: 'Telegram не подтвердил вход. Попробуйте ещё раз.' };
  }

  const { data: linked, error: linkError } = await supabaseAdmin
    .from('telegram_accounts')
    .select('user_id')
    .eq('telegram_id', telegramId)
    .maybeSingle();
  if (linkError) {
    console.error('telegram account lookup failed', linkError);
    return { ok: false, error: UNAVAILABLE };
  }

  let email: string;
  if (linked) {
    const { data: account, error: accountError } = await supabaseAdmin.auth.admin.getUserById(linked.user_id);
    if (accountError || !account.user?.email) {
      console.error('telegram linked account not found', accountError);
      return { ok: false, error: UNAVAILABLE };
    }
    email = account.user.email;
  } else {
    email = internalEmail(telegramId);
    const telegramUsername = text(payload['username'], 64).toLowerCase();
    const displayName =
      [text(payload['first_name'], 60), text(payload['last_name'], 60)].filter(Boolean).join(' ').slice(0, 60) ||
      telegramUsername ||
      'Мой профиль';
    const { error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { display_name: displayName },
      app_metadata: { telegram_id: telegramId },
    });
    // "Already registered" is fine when an earlier attempt stopped half-way; ownership is checked below.
    if (createError && createError.code !== 'email_exists') {
      console.error('telegram account creation failed', createError);
      return { ok: false, error: UNAVAILABLE };
    }

    const { data: link, error: findError } = await supabaseAdmin.auth.admin.generateLink({ type: 'magiclink', email });
    const user = link?.user;
    // Only an account this server made for the same Telegram id may be linked (app_metadata is server-only).
    if (findError || !user || user.app_metadata?.['telegram_id'] !== telegramId) {
      console.error('telegram account could not be linked', findError);
      return { ok: false, error: UNAVAILABLE };
    }

    const { data: existing } = await supabaseAdmin.from('profiles').select('id').eq('id', user.id).maybeSingle();
    if (!existing) {
      const photo = text(payload['photo_url'], 500);
      const fallbackUsername = `tg_${telegramId}`;
      const profile = {
        id: user.id,
        username: isValidUsername(telegramUsername) ? telegramUsername : fallbackUsername,
        display_name: displayName,
        avatar_url: photo.startsWith('https://') ? photo : DEFAULT_AVATAR_URL,
        banner_url: DEFAULT_BANNER_URL,
        bio: 'Снимаю моменты, которые хочется пересматривать.',
      };
      let { error: profileError } = await supabaseAdmin.from('profiles').insert(profile);
      // The Telegram username is already taken in Flash: use a generated one.
      if (profileError?.code === '23505' && profile.username !== fallbackUsername) {
        ({ error: profileError } = await supabaseAdmin.from('profiles').insert({ ...profile, username: fallbackUsername }));
      }
      if (profileError) {
        console.error('telegram profile creation failed', profileError);
        return { ok: false, error: UNAVAILABLE };
      }
    }
    const { error: mapError } = await supabaseAdmin
      .from('telegram_accounts')
      .upsert(
        { telegram_id: telegramId, user_id: user.id, telegram_username: telegramUsername || null },
        { onConflict: 'telegram_id' },
      );
    if (mapError) {
      console.error('telegram account link failed', mapError);
      return { ok: false, error: UNAVAILABLE };
    }
  }

  // One-time sign-in token made and used on the server: nothing is emailed.
  const { data: link, error: tokenError } = await supabaseAdmin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link?.properties?.hashed_token;
  if (tokenError || !tokenHash) {
    console.error('telegram sign-in token failed', tokenError);
    return { ok: false, error: UNAVAILABLE };
  }

  const url = process.env['SUPABASE_URL']!;
  const key = process.env['SUPABASE_PUBLISHABLE_KEY']!;
  const supabasePublic = createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    // Opaque sb_ keys aren't JWTs; send only apikey, not the default Authorization bearer.
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
        headers.set('apikey', key);
        return fetch(input, { ...init, headers });
      },
    },
  });
  const { data, error } = await supabasePublic.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
  if (error || !data.session) {
    console.error('telegram session failed', error);
    return { ok: false, error: UNAVAILABLE };
  }
  return { ok: true, access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}
