import { useEffect, useRef } from 'react';
import { isTelegramLoginHost, TELEGRAM_WRONG_HOST_MESSAGE } from '@/lib/telegram-host';
import type { TelegramAuthPayload } from '@/lib/telegram-verify';

export const TELEGRAM_LOGIN_BOT = 'flash_social_auth_bot';
export const TELEGRAM_BOT_ID = '9177093816';

type TelegramLogin = {
  auth: (
    options: { bot_id: string; request_access?: boolean; lang?: string },
    callback: (user: TelegramAuthPayload | false) => void,
  ) => void;
};

type Props = {
  disabled?: boolean;
  onAuth: (user: TelegramAuthPayload) => void;
  /** A message to show instead of signing in (wrong site address, Telegram not loaded, sign-in cancelled). */
  onMessage: (text: string) => void;
};

/** Always-visible Telegram button; Telegram's official script, loaded out of sight, opens the sign-in window. */
export default function TelegramLoginButton({ disabled, onAuth, onMessage }: Props) {
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = holder.current;
    if (!node) return;
    const script = document.createElement('script');
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.async = true;
    script.setAttribute('data-telegram-login', TELEGRAM_LOGIN_BOT);
    script.setAttribute('data-size', 'large');
    script.setAttribute('data-request-access', 'write');
    node.appendChild(script);
    return () => node.replaceChildren();
  }, []);

  function open() {
    if (!isTelegramLoginHost(window.location.hostname)) {
      onMessage(TELEGRAM_WRONG_HOST_MESSAGE);
      return;
    }
    const login = (window as unknown as { Telegram?: { Login?: TelegramLogin } }).Telegram?.Login;
    if (!login) {
      onMessage('Telegram ещё загружается — попробуйте через пару секунд.');
      return;
    }
    // Called straight from the tap, so the browser allows Telegram's sign-in window to open.
    login.auth({ bot_id: TELEGRAM_BOT_ID, request_access: true, lang: 'ru' }, (user) => {
      if (user) onAuth(user);
      else onMessage('Telegram не подтвердил вход. Попробуйте ещё раз.');
    });
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={open}
        aria-label="Войти через Telegram"
        className="flex h-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
          <circle cx="12" cy="12" r="12" fill="#2AABEE" />
          <path fill="#fff" d="m5.4 11.7 11.2-4.3c.5-.2 1 .1.8.9l-1.9 9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-3 5.4-4.9c.2-.2 0-.3-.3-.1l-6.7 4.2-2.9-.9c-.6-.2-.6-.6.1-.9Z" />
        </svg>
      </button>
      <div ref={holder} hidden aria-hidden="true" />
    </>
  );
}
