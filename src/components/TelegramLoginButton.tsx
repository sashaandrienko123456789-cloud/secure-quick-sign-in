import { useEffect, useRef } from 'react';
import type { TelegramAuthPayload } from '@/lib/telegram-verify';

export const TELEGRAM_LOGIN_BOT = 'flash_social_auth_bot';

type Props = {
  onAuth: (user: TelegramAuthPayload) => void;
};

/** Telegram's official login widget: it draws its own button and calls onAuth with the signed user data. */
export default function TelegramLoginButton({ onAuth }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const handler = useRef(onAuth);
  handler.current = onAuth;

  useEffect(() => {
    const node = holder.current;
    if (!node) return;
    const scope = window as unknown as Record<string, unknown>;
    scope['onTelegramAuth'] = (user: TelegramAuthPayload) => handler.current(user);

    const script = document.createElement('script');
    script.src = 'https://telegram.org/js/telegram-widget.js?22';
    script.async = true;
    script.setAttribute('data-telegram-login', TELEGRAM_LOGIN_BOT);
    script.setAttribute('data-size', 'large');
    script.setAttribute('data-radius', '12');
    script.setAttribute('data-userpic', 'false');
    script.setAttribute('data-lang', 'ru');
    script.setAttribute('data-request-access', 'write');
    script.setAttribute('data-onauth', 'onTelegramAuth(user)');
    node.appendChild(script);

    return () => {
      node.replaceChildren();
      delete scope['onTelegramAuth'];
    };
  }, []);

  return <div ref={holder} data-testid="telegram-login" className="flex min-h-10 justify-center overflow-hidden" />;
}
