# Secure Quick Sign-In

Сделай 2 улучшения в приложении:
1. Жёсткая фиксация экрана на iPhone (чтобы ничего не съезжало в стороны):
• В src/index.css для html, body, #root пропиши overflow-x: hidden; overscroll-behavior: none; width: 100%; max-width: 100vw; touch-action: pan-y;.
• На главном контейнере приложения (src/App.tsx) и экране входа (AuthView.tsx) установи fixed inset-0 w-full h-[100dvh] overflow-hidden, чтобы экран не «ездил» пальцем вправо-влево.
2. Подключи кнопки быстрого входа на экране авторизации (AuthView.tsx):
• Кнопка Telegram: подключи официальный виджет https://telegram.org/js/telegram-widget.js?22 для бота flash_social_auth_bot (data-telegram-login="flash_social_auth_bot", data-request-access="write"), который отправляет данные пользователя в Edge Function telegram-auth (с проверкой подписи через подключённый секрет TELEGRAM_BOT_TOKEN), создаёт или находит профиль в базе по telegram_id и сразу выполняет вход в аккаунт.
• Кнопка Google: подключи стандартный вход через OAuth (supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })).
• Кнопка Apple: при нажатии показывай аккуратное уведомление «Вход через Apple скоро станет доступен — воспользуйтесь Telegram или Google», чтобы кнопка не выдавала системную ошибку.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/c0cf1820-8dcb-4e97-8f67-77559f00ea79).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
