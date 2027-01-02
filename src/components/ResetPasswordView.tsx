import { FormEvent, useEffect, useState } from 'react';
import { Eye, EyeOff, LoaderCircle, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AUTH_FIELD, AUTH_SUBMIT, AuthCard, AuthScreen, Field, FlashLogo } from '@/components/AuthModal';

/** Opened from the link in the reset email: lets the person set a new password. */
export default function ResetPasswordView() {
  const [ready, setReady] = useState<'checking' | 'ok' | 'invalid'>('checking');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let mounted = true;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (mounted && session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN')) setReady('ok');
    });
    supabase.auth.getSession().then(({ data: current }) => {
      if (mounted) setReady((state) => (state === 'ok' || current.session ? 'ok' : 'invalid'));
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) setError(`Не удалось сохранить пароль: ${updateError.message}`);
    else setDone(true);
  }

  return (
    <AuthScreen fixed>
        <AuthCard>
          <FlashLogo />
          <p className="mt-6 text-center text-lg font-bold text-white">Новый пароль</p>

          {ready === 'checking' && (
            <p className="mt-4 flex items-center justify-center gap-2 text-sm text-neutral-400">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Проверяем ссылку…
            </p>
          )}
          {ready === 'invalid' && (
            <p role="alert" className="mt-4 text-center text-sm text-rose-400">
              Ссылка недействительна или устарела. Запросите сброс пароля ещё раз на экране входа.
            </p>
          )}
          {ready === 'ok' && !done && (
            <form onSubmit={submit} className="mt-5 space-y-4">
              <Field label="Пароль" icon={<Lock className="h-[18px] w-[18px]" strokeWidth={1.8} />}>
                <input
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Создайте пароль"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  className={`${AUTH_FIELD} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-[#8b92a5]"
                >
                  {showPassword ? <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.8} /> : <Eye className="h-[18px] w-[18px]" strokeWidth={1.8} />}
                </button>
              </Field>
              {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
              <button disabled={busy} className={AUTH_SUBMIT}>
                {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
                Сохранить пароль
              </button>
            </form>
          )}
          {done && <p role="status" className="mt-4 text-center text-sm text-emerald-400">Пароль изменён, вы вошли в аккаунт.</p>}

          <a href="/" className="mt-5 block text-center text-[13px] font-medium text-[#60a5fa]">
            {done ? 'Открыть Flash' : 'На главную'}
          </a>
        </AuthCard>
    </AuthScreen>
  );
}
