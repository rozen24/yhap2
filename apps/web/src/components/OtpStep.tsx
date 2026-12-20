'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import { Alert, Button, Field } from './ui';

export function OtpStep({ phone, masked, devOtp, onVerified }: { phone: string; masked?: string | null; devOtp?: string; onVerified: () => void | Promise<void> }) {
  const { t } = useLang();
  const [code, setCode] = useState('');
  const [dev, setDev] = useState(devOtp);
  const [wait, setWait] = useState(60);
  const verify = useAction();
  const resend = useAction();

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await verify.run(async () => { await api('/auth/verify-phone', { body: { phone, code } }); return true; });
    if (ok) await onVerified();
  };
  const again = async () => {
    const r = await resend.run(() => api<{ devOtp?: string }>('/auth/resend-otp', { body: { phone } }));
    if (r) { setDev(r.devOtp); setWait(60); }
  };

  return (
    <form onSubmit={submit}>
      <Alert kind="info">{t(`${masked ?? phone} নম্বরে একটি ৬ সংখ্যার কোড পাঠানো হয়েছে।`, `We sent a 6-digit code to ${masked ?? phone}.`)}</Alert>
      {dev ? <div className="auth-dev">{t('ডেভেলপমেন্ট মোড: আপনার কোড', 'Development mode: your code is')} <b>{dev}</b></div> : null}
      <Field label={t('যাচাইকরণ কোড', 'Verification code')}>
        <input className="y-input auth-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus required />
      </Field>
      <Alert>{verify.error ?? resend.error}</Alert>
      <Button type="submit" busy={verify.busy} disabled={code.length !== 6}>{t('যাচাই করুন', 'Verify')}</Button>
      <Button type="button" variant="ghost" disabled={wait > 0} busy={resend.busy} onClick={again}>
        {wait > 0 ? t(`${wait} সেকেন্ড পর আবার পাঠান`, `Resend code in ${wait}s`) : t('কোড আবার পাঠান', 'Resend code')}
      </Button>
    </form>
  );
}
