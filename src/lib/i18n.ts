import { useSyncExternalStore } from 'react';

export const LANGS = [
  { id: 'uk', code: 'UA', name: 'Українська' },
  { id: 'ru', code: 'RU', name: 'Русский' },
  { id: 'en', code: 'EN', name: 'English' },
  { id: 'pl', code: 'PL', name: 'Polski' },
  { id: 'kk', code: 'KZ', name: 'Қазақ тілі' },
] as const;

export type Lang = (typeof LANGS)[number]['id'];

const STORAGE_KEY = 'flash_lang';
const DEFAULT_LANG: Lang = 'ru';

export function isLang(value: unknown): value is Lang {
  return LANGS.some((lang) => lang.id === value);
}

/** The language to start with: the saved choice, else the device language when Flash has it, else Russian. */
export function pickLang(saved: string | null, deviceLangs: readonly string[]): Lang {
  if (isLang(saved)) return saved;
  for (const tag of deviceLangs) {
    const short = tag.toLowerCase().split('-')[0];
    if (isLang(short)) return short;
  }
  return DEFAULT_LANG;
}

let current: Lang | null = null;
const listeners = new Set<() => void>();

export function getLang(): Lang {
  if (current) return current;
  if (typeof window === 'undefined') return DEFAULT_LANG;
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // storage is unavailable: the device language decides
  }
  current = pickLang(saved, navigator.languages ?? [navigator.language]);
  return current;
}

export function setLang(next: Lang) {
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // the choice still holds until the page is closed
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, () => DEFAULT_LANG);
}

/** "By logging in, you agree to the [Terms] and [Privacy Policy]" split around its two links. */
type Agreement = { lead: string; terms: string; middle: string; privacy: string; tail: string };

export type AuthTexts = {
  subtitle: string;
  tabLogin: string;
  tabRegister: string;
  loginIdLabel: string;
  loginIdPlaceholder: string;
  usernameLabel: string;
  passwordLabel: string;
  createPassPlaceholder: string;
  rememberMe: string;
  forgotPass: string;
  submitLogin: string;
  submitRegister: string;
  orLoginWith: string;
  orRegWith: string;
  agreeLogin: Agreement;
  agreeRegister: Agreement;
  legalOk: string;
  close: string;
  language: string;
  apply: string;
  showPassword: string;
  hidePassword: string;
  resetTitle: string;
  resetHint: string;
  resetSubmit: string;
  backToLogin: string;
  resetSent: string;
  signupDone: string;
  telegramSoon: string;
  loginFailed: string;
  signupFailed: string;
  resetFailed: string;
  googleFailed: string;
  needIdentifier: string;
  usernameRules: string;
  usernameTaken: (handle: string) => string;
  continueWith: (provider: string) => string;
};

export const AUTH_TEXTS: Record<Lang, AuthTexts> = {
  uk: {
    subtitle: 'короткі відео',
    tabLogin: 'Вхід',
    tabRegister: 'Реєстрація',
    loginIdLabel: "Email або ім'я користувача",
    loginIdPlaceholder: 'you@example.com або @username',
    usernameLabel: "Ім'я користувача",
    passwordLabel: 'Пароль',
    createPassPlaceholder: 'Створіть пароль',
    rememberMe: "Запам'ятати мене",
    forgotPass: 'Забули пароль?',
    submitLogin: 'Увійти',
    submitRegister: 'Зареєструватися',
    orLoginWith: 'або увійти через',
    orRegWith: 'або зареєструватися через',
    agreeLogin: { lead: 'Під час входу ви погоджуєтеся з ', terms: 'умовами', middle: ' та ', privacy: 'політикою конфіденційності', tail: '' },
    agreeRegister: { lead: 'Під час реєстрації ви погоджуєтеся з ', terms: 'умовами', middle: ' та ', privacy: 'політикою конфіденційності', tail: '' },
    legalOk: 'Зрозуміло',
    close: 'Закрити',
    language: 'Вибір мови',
    apply: 'Застосувати',
    showPassword: 'Показати пароль',
    hidePassword: 'Сховати пароль',
    resetTitle: 'Скидання пароля',
    resetHint: 'Вкажіть email акаунта — надішлемо посилання для нового пароля.',
    resetSubmit: 'Надіслати посилання',
    backToLogin: 'Повернутися до входу',
    resetSent: 'Якщо такий email зареєстровано, ми надіслали на нього посилання для скидання пароля.',
    signupDone: 'Акаунт створено. Ми надіслали лист — підтвердьте email за посиланням із нього, потім увійдіть.',
    telegramSoon: 'Вхід через Telegram поки недоступний — увійдіть за email, @username або через Google.',
    loginFailed: 'Не вдалося увійти',
    signupFailed: 'Не вдалося створити акаунт',
    resetFailed: 'Не вдалося надіслати лист',
    googleFailed: 'Не вдалося увійти через Google',
    needIdentifier: 'Введіть email або @username',
    usernameRules: '@username: від 3 до 24 символів — латинські літери, цифри, «_» і «.»',
    usernameTaken: (handle) => `Ім'я @${handle} вже зайняте`,
    continueWith: (provider) => `Увійти через ${provider}`,
  },
  ru: {
    subtitle: 'короткие видео',
    tabLogin: 'Вход',
    tabRegister: 'Регистрация',
    loginIdLabel: 'Email или имя пользователя',
    loginIdPlaceholder: 'you@example.com или @username',
    usernameLabel: 'Имя пользователя',
    passwordLabel: 'Пароль',
    createPassPlaceholder: 'Создайте пароль',
    rememberMe: 'Запомнить меня',
    forgotPass: 'Забыли пароль?',
    submitLogin: 'Войти',
    submitRegister: 'Зарегистрироваться',
    orLoginWith: 'или войти через',
    orRegWith: 'или зарегистрироваться через',
    agreeLogin: { lead: 'При входе вы соглашаетесь с ', terms: 'условиями', middle: ' и ', privacy: 'политикой конфиденциальности', tail: '' },
    agreeRegister: { lead: 'При регистрации вы соглашаетесь с ', terms: 'условиями', middle: ' и ', privacy: 'политикой конфиденциальности', tail: '' },
    legalOk: 'Понятно',
    close: 'Закрыть',
    language: 'Выбор языка',
    apply: 'Применить',
    showPassword: 'Показать пароль',
    hidePassword: 'Скрыть пароль',
    resetTitle: 'Сброс пароля',
    resetHint: 'Укажите email аккаунта — пришлём ссылку для нового пароля.',
    resetSubmit: 'Отправить ссылку',
    backToLogin: 'Вернуться ко входу',
    resetSent: 'Если такой email зарегистрирован, мы отправили на него ссылку для сброса пароля.',
    signupDone: 'Аккаунт создан. Мы отправили письмо — подтвердите email по ссылке из него, затем войдите.',
    telegramSoon: 'Вход через Telegram пока недоступен — войдите по email, @username или через Google.',
    loginFailed: 'Не удалось войти',
    signupFailed: 'Не удалось создать аккаунт',
    resetFailed: 'Не удалось отправить письмо',
    googleFailed: 'Не удалось войти через Google',
    needIdentifier: 'Введите email или @username',
    usernameRules: '@username: от 3 до 24 символов — латинские буквы, цифры, «_» и «.»',
    usernameTaken: (handle) => `Имя @${handle} уже занято`,
    continueWith: (provider) => `Войти через ${provider}`,
  },
  en: {
    subtitle: 'short videos',
    tabLogin: 'Log In',
    tabRegister: 'Sign Up',
    loginIdLabel: 'Email or username',
    loginIdPlaceholder: 'you@example.com or @username',
    usernameLabel: 'Username',
    passwordLabel: 'Password',
    createPassPlaceholder: 'Create a password',
    rememberMe: 'Remember me',
    forgotPass: 'Forgot password?',
    submitLogin: 'Log In',
    submitRegister: 'Sign Up',
    orLoginWith: 'or continue with',
    orRegWith: 'or sign up with',
    agreeLogin: { lead: 'By logging in, you agree to the ', terms: 'Terms', middle: ' and ', privacy: 'Privacy Policy', tail: '' },
    agreeRegister: { lead: 'By signing up, you agree to the ', terms: 'Terms', middle: ' and ', privacy: 'Privacy Policy', tail: '' },
    legalOk: 'Got it',
    close: 'Close',
    language: 'Select language',
    apply: 'Apply',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    resetTitle: 'Reset password',
    resetHint: 'Enter your account email and we will send a link to set a new password.',
    resetSubmit: 'Send link',
    backToLogin: 'Back to log in',
    resetSent: 'If this email is registered, we have sent a password reset link to it.',
    signupDone: 'Account created. We sent you an email — confirm your address with the link in it, then log in.',
    telegramSoon: 'Telegram sign-in is not available yet — use your email, @username or Google.',
    loginFailed: 'Could not log in',
    signupFailed: 'Could not create the account',
    resetFailed: 'Could not send the email',
    googleFailed: 'Could not sign in with Google',
    needIdentifier: 'Enter your email or @username',
    usernameRules: '@username: 3 to 24 characters — Latin letters, digits, “_” and “.”',
    usernameTaken: (handle) => `The name @${handle} is already taken`,
    continueWith: (provider) => `Continue with ${provider}`,
  },
  pl: {
    subtitle: 'krótkie wideo',
    tabLogin: 'Logowanie',
    tabRegister: 'Rejestracja',
    loginIdLabel: 'Email lub nazwa użytkownika',
    loginIdPlaceholder: 'you@example.com lub @username',
    usernameLabel: 'Nazwa użytkownika',
    passwordLabel: 'Hasło',
    createPassPlaceholder: 'Utwórz hasło',
    rememberMe: 'Zapamiętaj mnie',
    forgotPass: 'Nie pamiętasz hasła?',
    submitLogin: 'Zaloguj się',
    submitRegister: 'Zarejestruj się',
    orLoginWith: 'lub zaloguj się przez',
    orRegWith: 'lub zarejestruj się przez',
    agreeLogin: { lead: 'Logując się, akceptujesz ', terms: 'regulamin', middle: ' oraz ', privacy: 'politykę prywatności', tail: '' },
    agreeRegister: { lead: 'Rejestrując się, akceptujesz ', terms: 'regulamin', middle: ' oraz ', privacy: 'politykę prywatności', tail: '' },
    legalOk: 'Rozumiem',
    close: 'Zamknij',
    language: 'Wybór języka',
    apply: 'Zastosuj',
    showPassword: 'Pokaż hasło',
    hidePassword: 'Ukryj hasło',
    resetTitle: 'Reset hasła',
    resetHint: 'Podaj email konta — wyślemy link do ustawienia nowego hasła.',
    resetSubmit: 'Wyślij link',
    backToLogin: 'Wróć do logowania',
    resetSent: 'Jeśli ten email jest zarejestrowany, wysłaliśmy na niego link do resetu hasła.',
    signupDone: 'Konto utworzone. Wysłaliśmy wiadomość — potwierdź email linkiem z niej, a potem się zaloguj.',
    telegramSoon: 'Logowanie przez Telegram nie jest jeszcze dostępne — użyj emaila, @username lub Google.',
    loginFailed: 'Nie udało się zalogować',
    signupFailed: 'Nie udało się utworzyć konta',
    resetFailed: 'Nie udało się wysłać wiadomości',
    googleFailed: 'Nie udało się zalogować przez Google',
    needIdentifier: 'Podaj email lub @username',
    usernameRules: '@username: od 3 do 24 znaków — litery łacińskie, cyfry, „_” i „.”',
    usernameTaken: (handle) => `Nazwa @${handle} jest już zajęta`,
    continueWith: (provider) => `Zaloguj się przez ${provider}`,
  },
  kk: {
    subtitle: 'қысқа видеолар',
    tabLogin: 'Кіру',
    tabRegister: 'Тіркелу',
    loginIdLabel: 'Email немесе пайдаланушы аты',
    loginIdPlaceholder: 'you@example.com немесе @username',
    usernameLabel: 'Пайдаланушы аты',
    passwordLabel: 'Құпия сөз',
    createPassPlaceholder: 'Құпия сөз жасаңыз',
    rememberMe: 'Мені есте сақтау',
    forgotPass: 'Құпия сөзді ұмыттыңыз ба?',
    submitLogin: 'Кіру',
    submitRegister: 'Тіркелу',
    orLoginWith: 'немесе арқылы кіру',
    orRegWith: 'немесе арқылы тіркелу',
    agreeLogin: { lead: 'Кіру арқылы сіз ', terms: 'шарттармен', middle: ' және ', privacy: 'құпиялылық саясатымен', tail: ' келісесіз' },
    agreeRegister: { lead: 'Тіркелу арқылы сіз ', terms: 'шарттармен', middle: ' және ', privacy: 'құпиялылық саясатымен', tail: ' келісесіз' },
    legalOk: 'Түсінікті',
    close: 'Жабу',
    language: 'Тілді таңдау',
    apply: 'Қолдану',
    showPassword: 'Құпия сөзді көрсету',
    hidePassword: 'Құпия сөзді жасыру',
    resetTitle: 'Құпия сөзді қалпына келтіру',
    resetHint: 'Аккаунттың email мекенжайын көрсетіңіз — жаңа құпия сөзге сілтеме жібереміз.',
    resetSubmit: 'Сілтеме жіберу',
    backToLogin: 'Кіруге оралу',
    resetSent: 'Егер бұл email тіркелген болса, оған құпия сөзді қалпына келтіру сілтемесін жібердік.',
    signupDone: 'Аккаунт жасалды. Хат жібердік — ондағы сілтеме арқылы email-ды растаңыз, содан кейін кіріңіз.',
    telegramSoon: 'Telegram арқылы кіру әзірге қолжетімсіз — email, @username немесе Google арқылы кіріңіз.',
    loginFailed: 'Кіру мүмкін болмады',
    signupFailed: 'Аккаунт жасау мүмкін болмады',
    resetFailed: 'Хат жіберу мүмкін болмады',
    googleFailed: 'Google арқылы кіру мүмкін болмады',
    needIdentifier: 'Email немесе @username енгізіңіз',
    usernameRules: '@username: 3–24 таңба — латын әріптері, сандар, «_» және «.»',
    usernameTaken: (handle) => `@${handle} аты бос емес`,
    continueWith: (provider) => `${provider} арқылы кіру`,
  },
};
