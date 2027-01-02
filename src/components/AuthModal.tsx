import { FormEvent, ReactNode, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AtSign, Check, ChevronDown, Eye, EyeOff, Globe, LoaderCircle, Lock, Mail, User, X } from 'lucide-react';
import { AUTH_TEXTS, LANGS, setLang, useLang, type Lang } from '@/lib/i18n';
import { LEGAL_DOCS, type LegalKind } from '@/lib/legal';
import { supabase } from '@/lib/supabase';
import { lovable } from '@/integrations/lovable';
import { loginWithUsername } from '@/lib/auth.functions';
import { setRememberMe } from '@/lib/remember';
import { isValidUsername, normalizeUsername, parseLoginIdentifier } from '@/lib/username';

type Props = {
  onClose: () => void;
};

type Mode = 'login' | 'signup' | 'reset';

// 16px text: a smaller size makes the iPhone zoom into the field and the screen slides sideways.
export const AUTH_FIELD =
  'block w-full min-w-0 rounded-xl border border-[#2b2f3e] bg-[#1c1f2a] py-3 pl-[42px] text-base text-white placeholder:text-[#5b6275] outline-hidden transition-[border-color,box-shadow] focus:border-sky-400 focus:shadow-[0_0_0_3px_rgba(56,189,248,0.12)]';
const FIELD = AUTH_FIELD;

export const AUTH_SUBMIT =
  'flex w-full items-center justify-center gap-2 rounded-[14px] bg-linear-to-r from-[#22d3ee] to-[#8b5cf6] py-3.5 text-[15px] font-semibold text-white shadow-[0_6px_20px_rgba(56,189,248,0.22)] transition-opacity active:opacity-90 disabled:cursor-not-allowed disabled:opacity-60';

export function Field({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-[7px] block text-[13px] font-medium text-[#e5e7eb]">{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex w-[46px] items-center justify-center text-[#8b92a5]">
          {icon}
        </span>
        {children}
      </span>
    </label>
  );
}

export function FlashLogo({ subtitle = 'короткие видео' }: { subtitle?: string | undefined }) {
  return (
    <div className="flex items-center justify-center gap-2.5">
      <svg viewBox="0 0 48 48" fill="none" className="h-[42px] w-[42px] shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id="auth-bolt" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <path d="M27 4L10 27H24L21 44L38 21H24L27 4Z" stroke="url(#auth-bolt)" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <div>
        <p className="bg-linear-to-r from-[#22d3ee] to-[#a855f7] bg-clip-text text-[28px] font-extrabold leading-[1.05] tracking-[0.5px] text-transparent">FLASH</p>
        <p className="mt-0.5 text-[13px] text-[#8b92a5]">{subtitle}</p>
      </div>
    </div>
  );
}

/**
 * The still frame of every sign-in screen: it fills the screen, scrolls only up and down,
 * never sideways, and keeps the logo at the same height whatever form is shown below it.
 */
export function AuthScreen({ children, fixed = false }: { children: ReactNode; fixed?: boolean | undefined }) {
  return (
    <div
      data-testid="auth-screen"
      className={`${fixed ? 'fixed' : 'absolute'} inset-0 z-50 touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain bg-[#0e1015]`}
    >
      <div className="mx-auto box-border w-full max-w-[440px] px-5 pb-10 pt-[max(12px,env(safe-area-inset-top))]">{children}</div>
    </div>
  );
}

export function AuthCard({ children }: { children: ReactNode }) {
  return <div className="w-full min-w-0">{children}</div>;
}

export default function AuthModal({ onClose }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const usernameLogin = useServerFn(loginWithUsername);
  const lang = useLang();
  const t = AUTH_TEXTS[lang];
  const [langOpen, setLangOpen] = useState(false);
  const [pendingLang, setPendingLang] = useState<Lang>(lang);
  const [legal, setLegal] = useState<LegalKind | null>(null);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
  }

  async function login() {
    const who = parseLoginIdentifier(identifier);
    if (who.kind === 'email') {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: who.email, password });
      if (signInError) throw signInError;
    } else {
      if (!who.username) throw new Error(t.needIdentifier);
      const result = await usernameLogin({ data: { username: who.username, password } });
      if (!result.ok) throw new Error(result.error);
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
      });
      if (sessionError) throw sessionError;
    }
    setRememberMe(remember);
  }

  async function signup() {
    const handle = normalizeUsername(username);
    if (!isValidUsername(handle)) {
      throw new Error(t.usernameRules);
    }
    const { data: taken, error: lookupError } = await supabase
      .from('profiles')
      .select('id')
      .ilike('username', handle.replace(/[\\_%]/g, '\\$&'))
      .limit(1);
    if (lookupError) throw lookupError;
    if (taken && taken.length > 0) throw new Error(t.usernameTaken(handle));

    const result = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        // The form asks only for the @username; the shown name starts as the same and is edited in the profile.
        data: { display_name: handle, username: handle },
        emailRedirectTo: window.location.origin,
      },
    });
    if (result.error) throw result.error;
    if (result.data.session) {
      setRememberMe(true);
    } else {
      setNotice(t.signupDone);
    }
  }

  async function sendReset() {
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (resetError) throw resetError;
    setNotice(t.resetSent);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'login') await login();
      else if (mode === 'signup') await signup();
      else await sendReset();
    } catch (cause) {
      console.error('authentication failed', cause);
      // Show the exact reason the sign-in service returned, so the cause is visible.
      const reason = cause instanceof Error ? cause.message : String(cause);
      const prefix =
        mode === 'login' ? t.loginFailed : mode === 'signup' ? t.signupFailed : t.resetFailed;
      setError(`${prefix}: ${reason}`);
    } finally {
      setBusy(false);
    }
  }

  async function social(provider: 'google') {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) throw result.error;
      if (!result.redirected) setRememberMe(true);
    } catch (cause) {
      console.error('social sign-in failed', cause);
      const reason = cause instanceof Error ? cause.message : String(cause);
      setError(`${t.googleFailed}: ${reason}`);
    } finally {
      setBusy(false);
    }
  }

  const agreement = mode === 'signup' ? t.agreeRegister : t.agreeLogin;

  const passwordField = (
    <Field label={t.passwordLabel} icon={<Lock className="h-[18px] w-[18px]" strokeWidth={1.8} />}>
      <input
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        type={showPassword ? 'text' : 'password'}
        placeholder={mode === 'login' ? '••••••••••••' : t.createPassPlaceholder}
        required
        minLength={6}
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        className={`${FIELD} pr-12`}
      />
      <button
        type="button"
        onClick={() => setShowPassword((shown) => !shown)}
        aria-label={showPassword ? t.hidePassword : t.showPassword}
        aria-pressed={showPassword}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-[#8b92a5]"
      >
        {showPassword ? <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.8} /> : <Eye className="h-[18px] w-[18px]" strokeWidth={1.8} />}
      </button>
    </Field>
  );

  const emailField = (
    <Field label="Email" icon={<Mail className="h-[18px] w-[18px]" strokeWidth={1.8} />}>
      <input
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        type="email"
        placeholder="your@email.com"
        required
        autoComplete="email"
        className={`${FIELD} pr-4`}
      />
    </Field>
  );

  return (
    <>
    <AuthScreen>
      <AuthCard>
        <div className="mb-4 flex h-9 items-center justify-between">
          <button
            type="button"
            onClick={() => { setPendingLang(lang); setLangOpen(true); }}
            aria-label={t.language}
            className="flex h-8 items-center gap-1.5 rounded-full border border-[#2b2f3e] bg-white/5 px-3 text-xs font-medium text-[#d1d5db]"
          >
            <Globe className="h-3.5 w-3.5" />
            <span data-testid="lang-code">{LANGS.find((item) => item.id === lang)?.code}</span>
            <ChevronDown className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2b2f3e] bg-white/5 text-[#d1d5db]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <FlashLogo subtitle={t.subtitle} />

        {/* The same height for the tabs and the reset heading, so the form never jumps. */}
        <div className="mt-7 flex h-[46px] items-stretch">
          {mode !== 'reset' ? (
            <div role="tablist" className="grid w-full grid-cols-2 gap-2.5">
              {(['login', 'signup'] as const).map((item) => (
                <button
                  key={item}
                  role="tab"
                  aria-selected={mode === item}
                  onClick={() => switchMode(item)}
                  className={`rounded-xl p-[1.5px] text-sm font-semibold ${
                    mode === item ? 'bg-linear-to-r from-[#22d3ee] to-[#8b5cf6] text-white' : 'bg-[#1c1f2a] text-[#8b92a5]'
                  }`}
                >
                  <span className={`flex h-full items-center justify-center rounded-[10.5px] ${mode === item ? 'bg-[#0e1015]' : ''}`}>
                    {item === 'login' ? t.tabLogin : t.tabRegister}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="flex w-full items-center justify-center text-center text-lg font-bold leading-tight text-white">{t.resetTitle}</p>
          )}
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === 'reset' && <p className="text-center text-[13px] leading-snug text-[#8b92a5]">{t.resetHint}</p>}
          {mode === 'login' && (
            <Field label={t.loginIdLabel} icon={<User className="h-[18px] w-[18px]" strokeWidth={1.8} />}>
              <input
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder={t.loginIdPlaceholder}
                required
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                className={`${FIELD} pr-4`}
              />
            </Field>
          )}
          {mode === 'signup' && (
            <Field label={t.usernameLabel} icon={<AtSign className="h-[18px] w-[18px]" strokeWidth={1.8} />}>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="@username"
                required
                maxLength={25}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                className={`${FIELD} pr-4`}
              />
            </Field>
          )}
          {mode !== 'login' && emailField}
          {mode !== 'reset' && passwordField}

          {mode === 'login' && (
            <div className="flex items-center justify-between gap-3 text-[13px]">
              <label className="flex min-w-0 items-center gap-2 text-[#d1d5db]">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  className="h-4 w-4 shrink-0 rounded-sm accent-[#22d3ee]"
                />
                <span className="truncate">{t.rememberMe}</span>
              </label>
              <button type="button" onClick={() => switchMode('reset')} className="shrink-0 font-medium text-[#60a5fa]">
                {t.forgotPass}
              </button>
            </div>
          )}

          {error && <p role="alert" className="break-words text-[13px] text-rose-400">{error}</p>}
          {notice && <p role="status" className="break-words text-[13px] text-emerald-400">{notice}</p>}

          <button disabled={busy} className={AUTH_SUBMIT}>
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {mode === 'login' ? t.submitLogin : mode === 'signup' ? t.submitRegister : t.resetSubmit}
          </button>

          {mode === 'reset' && (
            <button type="button" onClick={() => switchMode('login')} className="block w-full text-center text-[13px] font-medium text-[#60a5fa]">
              {t.backToLogin}
            </button>
          )}
        </form>

        {mode !== 'reset' && (
          <>
            <div className="mb-[18px] mt-[22px] flex items-center gap-3 text-xs text-[#8b92a5]">
              <span className="h-px flex-1 bg-[#2b2f3e]" />
              <span>{mode === 'login' ? t.orLoginWith : t.orRegWith}</span>
              <span className="h-px flex-1 bg-[#2b2f3e]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void social('google')}
                aria-label={t.continueWith('Google')}
                className="flex h-11 min-w-0 items-center justify-center gap-2.5 rounded-full border border-[#8E918F] bg-[#131314] px-3 text-sm font-medium text-[#E3E3E3] disabled:opacity-60"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
                  <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
                <span>Google</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => { setError(null); setNotice(t.telegramSoon); }}
                aria-label={t.continueWith('Telegram')}
                className="flex h-11 min-w-0 items-center justify-center gap-2.5 rounded-full border border-[#8E918F] bg-[#131314] px-3 text-sm font-medium text-[#E3E3E3] disabled:opacity-60"
              >
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
                  <circle cx="12" cy="12" r="11" fill="#26A5E4" />
                  <path fill="#fff" d="M17.4 7.6 6.3 11.9c-.8.3-.8.8-.1 1l2.8.9 6.6-4.1c.3-.2.6-.1.4.1l-5.3 4.8-.2 2.9c.3 0 .4-.1.6-.3l1.4-1.3 2.9 2.1c.5.3.9.1 1-.5l1.9-8.8c.2-.8-.3-1.1-.9-.9z" />
                </svg>
                <span>Telegram</span>
              </button>
            </div>
            <p className="mx-auto mt-6 max-w-[310px] text-center text-[11.5px] leading-normal text-[#8b92a5]" data-testid="auth-agreement">
              {agreement.lead}
              <button type="button" onClick={() => setLegal('terms')} className="text-[#60a5fa]">{agreement.terms}</button>
              {agreement.middle}
              <button type="button" onClick={() => setLegal('privacy')} className="text-[#60a5fa]">{agreement.privacy}</button>
              {agreement.tail}
            </p>
          </>
        )}
      </AuthCard>
    </AuthScreen>

    {langOpen && (
      <Sheet title={t.language} closeLabel={t.close} onClose={() => setLangOpen(false)} testId="lang-sheet">
        <div className="mb-[18px] space-y-2">
          {LANGS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={pendingLang === item.id}
              onClick={() => setPendingLang(item.id)}
              className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-sm text-white ${
                pendingLang === item.id ? 'border-[#60a5fa] bg-sky-400/10' : 'border-[#2b2f3e] bg-[#1c1f2a]'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className="w-7 rounded-sm bg-white/10 py-0.5 text-center text-[10px] font-bold text-[#d1d5db]">{item.code}</span>
                {item.name}
              </span>
              {pendingLang === item.id && <Check className="h-[18px] w-[18px] text-[#60a5fa]" strokeWidth={2.5} />}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => { setLang(pendingLang); setLangOpen(false); }} className={AUTH_SUBMIT}>
          {AUTH_TEXTS[pendingLang].apply}
        </button>
      </Sheet>
    )}

    {legal && (
      <Sheet title={LEGAL_DOCS[lang][legal].title} closeLabel={t.close} onClose={() => setLegal(null)} testId="legal-sheet">
        <div className="mb-4 min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain pr-1.5 text-[13px] leading-relaxed text-[#d1d5db]">
          {LEGAL_DOCS[lang][legal].blocks.map((block, index) =>
            block.kind === 'list' ? (
              <ul key={index} className="mb-2 list-disc space-y-1 pl-[18px]">
                {block.items.map((line, lineIndex) => <li key={lineIndex}>{line}</li>)}
              </ul>
            ) : block.kind === 'heading' ? (
              <h4 key={index} className="mb-1.5 mt-3.5 text-sm font-semibold text-white">{block.text}</h4>
            ) : block.kind === 'meta' ? (
              <p key={index} className="mb-3 text-[11.5px] text-[#8b92a5]">{block.text}</p>
            ) : (
              <p key={index} className="mb-2">{block.text}</p>
            )
          )}
        </div>
        <button type="button" onClick={() => setLegal(null)} className={AUTH_SUBMIT}>{t.legalOk}</button>
      </Sheet>
    )}
    </>
  );
}

/** Bottom sheet over the sign-in screen: it slides no further than the screen and scrolls only inside. */
function Sheet({ title, closeLabel, onClose, testId, children }: { title: string; closeLabel: string; onClose: () => void; testId: string; children: ReactNode }) {
  return (
    <div
      className="absolute inset-0 z-[60] flex items-end justify-center overflow-hidden bg-black/65 backdrop-blur-xs sm:items-center"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
        className="flex max-h-[82%] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-[#2b2f3e] bg-[#171a23] px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3 sm:rounded-3xl sm:border"
      >
        <div className="mx-auto mb-3.5 h-1 w-9 shrink-0 rounded-full bg-[#374151]" />
        <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
          <p className="min-w-0 text-base font-semibold text-white">{title}</p>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#9ca3af]">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
