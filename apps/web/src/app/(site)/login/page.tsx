'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { OtpStep } from '@/components/OtpStep';
import { SiteHeader } from '@/components/SiteHeader';
import { Alert, Button, Field } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

export function afterLogin(isStaff: boolean) {
  const next = new URLSearchParams(window.location.search).get('next');
  // /learn is its own app shell, so leave with a full page load.
  window.location.assign(next && next.startsWith('/') && !next.startsWith('//') ? next : isStaff ? '/admin' : '/learn');
}

export default function LoginPage() {
  const { t } = useLang();
  const { login, reload } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [unverified, setUnverified] = useState<{ phone: string; masked: string; devOtp?: string } | null>(null);
  const act = useAction();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await act.run(async () => {
      try {
        const me = await login(identifier, password);
        afterLogin(!!me && me.roles.some((r) => r.key !== 'LEARNER'));
      } catch (err) {
        if (err instanceof ApiError && err.code === 'PHONE_NOT_VERIFIED') {
          const phone = err.body?.rawPhone as string;
          const sent = await api<{ devOtp?: string }>('/auth/resend-otp', { body: { phone } }).catch(() => ({ devOtp: undefined }));
          setUnverified({ phone, masked: err.body?.phone as string, devOtp: sent.devOtp });
          return;
        }
        throw err;
      }
    });
  };

  return (
    <>
      <SiteHeader />
      <div className="auth-wrap">
        <div className="auth-card">
          <h1>{t('লগইন', 'Sign in')}</h1>
          <p>{t('শেখা চালিয়ে যেতে আপনার ফোন নম্বর বা ইমেইল দিয়ে প্রবেশ করুন।', 'Use your phone number or email to continue learning.')}</p>
          {unverified ? (
            <OtpStep phone={unverified.phone} masked={unverified.masked} devOtp={unverified.devOtp} onVerified={async () => { const me = await reload(); afterLogin(!!me && me.roles.some((r) => r.key !== 'LEARNER')); }} />
          ) : (
            <form onSubmit={submit}>
              <Field label={t('ফোন / ইমেইল', 'Phone / Email')}>
                <input className="y-input" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="01XXXXXXXXX" required autoFocus />
              </Field>
              <Field label={t('পাসওয়ার্ড', 'Password')}>
                <div className="y-row" style={{ flexWrap: 'nowrap' }}>
                  <input className="y-input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  <Button type="button" variant="ghost" onClick={() => setShow((s) => !s)}>{show ? t('লুকান', 'Hide') : t('দেখুন', 'Show')}</Button>
                </div>
              </Field>
              <Alert>{act.error}</Alert>
              <Button type="submit" busy={act.busy}>{t('লগইন', 'Sign in')}</Button>
              <div className="auth-foot">
                <Link href="/forgot-password">{t('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot password?')}</Link>
                <span>{t('অ্যাকাউন্ট নেই?', 'No account?')} <Link href="/register">{t('নিবন্ধন করুন', 'Register')}</Link></span>
              </div>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
