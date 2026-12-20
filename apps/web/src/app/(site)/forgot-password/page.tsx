'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { SiteHeader } from '@/components/SiteHeader';
import { Alert, Button, Field } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

export default function ForgotPasswordPage() {
  const { t } = useLang();
  const [step, setStep] = useState<'ask' | 'reset' | 'done'>('ask');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [dev, setDev] = useState<string>();
  const act = useAction();

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const r = await act.run(() => api<{ devOtp?: string }>('/auth/forgot-password', { body: { identifier } }));
    if (r) { setDev(r.devOtp); setStep('reset'); }
  };
  const reset = async (e: FormEvent) => {
    e.preventDefault();
    if (await act.run(() => api('/auth/reset-password', { body: { identifier, code, newPassword: password } }))) setStep('done');
  };

  return (
    <>
      <SiteHeader />
      <div className="auth-wrap">
        <div className="auth-card">
          <h1>{t('পাসওয়ার্ড পুনরায় নির্ধারণ', 'Reset your password')}</h1>
          {step === 'ask' && (
            <form onSubmit={ask}>
              <p>{t('আপনার নিবন্ধিত ফোন বা ইমেইল দিন। কোডটি আপনার মোবাইলে SMS-এ যাবে।', 'Enter your registered phone or email. We will text a code to your mobile.')}</p>
              <Field label={t('ফোন / ইমেইল', 'Phone / Email')}><input className="y-input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required autoFocus /></Field>
              <Alert>{act.error}</Alert>
              <Button type="submit" busy={act.busy}>{t('কোড পাঠান', 'Send code')}</Button>
            </form>
          )}
          {step === 'reset' && (
            <form onSubmit={reset}>
              <Alert kind="info">{t('যদি অ্যাকাউন্টটি থাকে, একটি কোড পাঠানো হয়েছে।', 'If the account exists, a code has been sent.')}</Alert>
              {dev ? <div className="auth-dev">{t('ডেভেলপমেন্ট মোড: কোড', 'Development mode: code')} <b>{dev}</b></div> : null}
              <Field label={t('কোড', 'Code')}><input className="y-input auth-otp" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required /></Field>
              <Field label={t('নতুন পাসওয়ার্ড', 'New password')} hint={t('কমপক্ষে ৮ অক্ষর, একটি অক্ষর ও একটি সংখ্যা সহ', 'At least 8 characters with a letter and a number')}><input className="y-input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} /></Field>
              <Alert>{act.error}</Alert>
              <Button type="submit" busy={act.busy} disabled={code.length !== 6}>{t('পাসওয়ার্ড বদলান', 'Change password')}</Button>
            </form>
          )}
          {step === 'done' && (
            <>
              <Alert kind="success">{t('পাসওয়ার্ড বদলানো হয়েছে। এখন লগইন করুন।', 'Your password was changed. You can sign in now.')}</Alert>
              <Link className="y-btn y-btn--primary" href="/login">{t('লগইন', 'Sign in')}</Link>
            </>
          )}
        </div>
      </div>
    </>
  );
}
