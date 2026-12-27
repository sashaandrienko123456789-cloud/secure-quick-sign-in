/** The only site address linked to the Telegram bot: Telegram refuses sign-in from any other one. */
export const TELEGRAM_LOGIN_HOST = 'secure-quick-sign-in.lovable.app';

export const TELEGRAM_WRONG_HOST_MESSAGE = `Откройте опубликованный сайт ${TELEGRAM_LOGIN_HOST}, чтобы войти через Telegram`;

export function isTelegramLoginHost(hostname: string): boolean {
  return hostname.toLowerCase() === TELEGRAM_LOGIN_HOST;
}
