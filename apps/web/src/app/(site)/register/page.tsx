'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { GeoSelect } from '@/components/GeoSelect';
import { OtpStep } from '@/components/OtpStep';
import { SiteHeader } from '@/components/SiteHeader';
import { Alert, Button, Field } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

type Sex = 'FEMALE' | 'MALE' | 'OTHER';

export default function RegisterPage() {
  const { t, lang } = useLang();
  const { reload } = useAuth();
  const [f, setF] = useState({ fullName: '', phone: '', email: '', password: '', confirm: '', sex: '' as Sex | '', dateOfBirth: '', institution: '', guardianPhone: '', accept: false });
  const [geo, setGeo] = useState<{ divisionId: number | null; districtId: number | null }>({ divisionId: null, districtId: null });
  const [otp, setOtp] = useState<{ phone: string; masked: string; devOtp?: string } | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const act = useAction();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const ageNow = f.dateOfBirth ? Math.floor((Date.now() - new Date(f.dateOfBirth).getTime()) / (365.25 * 86_400_000)) : null;
  const today = new Date().toISOString().slice(0, 10);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.password !== f.confirm) { setMismatch(true); return; }
    setMismatch(false);
    const r = await act.run(() =>
      api<{ phone: string; devOtp?: string }>('/auth/register', {
        body: {
          fullName: f.fullName, phone: f.phone, email: f.email || undefined, password: f.password, sex: f.sex, dateOfBirth: f.dateOfBirth,
          divisionId: geo.divisionId, districtId: geo.districtId, institution: f.institution || undefined, guardianPhone: f.guardianPhone || undefined,
          language: lang, acceptTerms: f.accept,
        },
      }),
    );
    if (r) setOtp({ phone: f.phone, masked: r.phone, devOtp: r.devOtp });
  };

  const sexOptions: [Sex, string][] = [['FEMALE', t('নারী', 'Female')], ['MALE', t('পুরুষ', 'Male')], ['OTHER', t('অন্যান্য', 'Other')]];

  return (
    <>
      <SiteHeader />
      <div className="auth-wrap">
        <div className="auth-card auth-card--wide">
          <h1>{t('যুব স্বাস্থ্য দূত হয়ে উঠুন', 'Become a Young Health Ambassador')}</h1>
          <p>{t('আজই আপনার শেখার যাত্রা শুরু করুন। লগইন ও অ্যাকাউন্ট পুনরুদ্ধারে আপনার ফোন নম্বর ব্যবহৃত হবে।', 'Start your learning journey today. Your phone number is used to sign in and to recover your account.')}</p>
          {otp ? (
            <OtpStep phone={otp.phone} masked={otp.masked} devOtp={otp.devOtp} onVerified={async () => { await reload(); window.location.assign('/learn'); }} />
          ) : (
            <form onSubmit={submit}>
              <div className="y-grid y-grid--2">
                <Field label={t('পুরো নাম', 'Full name')}><input className="y-input" value={f.fullName} onChange={(e) => set('fullName', e.target.value)} autoComplete="name" required minLength={2} /></Field>
                <Field label={t('মোবাইল নম্বর', 'Mobile number')}><input className="y-input" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={f.phone} onChange={(e) => set('phone', e.target.value)} required /></Field>
                <Field label={t('ইমেইল (ঐচ্ছিক)', 'Email (optional)')}><input className="y-input" type="email" autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
                <Field label={t('জন্ম তারিখ', 'Date of birth')}><input className="y-input" type="date" max={today} value={f.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} required /></Field>
              </div>
              <Field label={t('লিঙ্গ', 'Sex')}>
                <div className="y-radios">
                  {sexOptions.map(([v, label]) => (
                    <label key={v}><input type="radio" name="sex" value={v} checked={f.sex === v} onChange={() => set('sex', v)} required /> {label}</label>
                  ))}
                </div>
              </Field>
              <div className="y-grid y-grid--2"><GeoSelect required divisionId={geo.divisionId} districtId={geo.districtId} onChange={setGeo} /></div>
              <div className="y-grid y-grid--2">
                <Field label={t('শিক্ষাপ্রতিষ্ঠান / কর্মস্থল (ঐচ্ছিক)', 'School / workplace (optional)')}><input className="y-input" value={f.institution} onChange={(e) => set('institution', e.target.value)} /></Field>
                {ageNow !== null && ageNow < 18 ? (
                  <Field label={t('অভিভাবকের মোবাইল (ঐচ্ছিক)', 'Guardian mobile (optional)')} hint={t('১৮ বছরের কম বয়সীদের জন্য', 'For learners under 18')}><input className="y-input" inputMode="tel" value={f.guardianPhone} onChange={(e) => set('guardianPhone', e.target.value)} /></Field>
                ) : null}
              </div>
              <div className="y-grid y-grid--2">
                <Field label={t('পাসওয়ার্ড', 'Password')} hint={t('কমপক্ষে ৮ অক্ষর, একটি অক্ষর ও একটি সংখ্যা সহ', 'At least 8 characters with a letter and a number')}><input className="y-input" type="password" autoComplete="new-password" value={f.password} onChange={(e) => set('password', e.target.value)} required minLength={8} /></Field>
                <Field label={t('পাসওয়ার্ড নিশ্চিত করুন', 'Confirm password')} error={mismatch ? t('পাসওয়ার্ড মিলছে না', 'Passwords do not match') : null}><input className="y-input" type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => set('confirm', e.target.value)} required /></Field>
              </div>
              <label className="y-check">
                <input type="checkbox" checked={f.accept} onChange={(e) => set('accept', e.target.checked)} required />
                <span>{t('আমি সম্মত যে আমার তথ্য কর্মসূচির পরিসংখ্যান ও সনদ প্রদানের জন্য ব্যবহৃত হবে। ১৮ বছরের কম হলে অভিভাবকের অনুমতি নিয়েছি।', 'I agree that my details are used for programme statistics and to issue my certificate. If I am under 18, my guardian knows I am joining.')}</span>
              </label>
              <Alert>{act.error}</Alert>
              <Button type="submit" busy={act.busy}>{t('নিবন্ধন করুন', 'Create my account')}</Button>
              <div className="auth-foot"><span>{t('আগেই অ্যাকাউন্ট আছে?', 'Already registered?')} <Link href="/login">{t('লগইন', 'Sign in')}</Link></span></div>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
