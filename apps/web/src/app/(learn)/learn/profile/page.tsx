'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { GeoUnit } from '@/lib/types';

export default function ProfilePage() {
  const { t, lang } = useLang();
  const { user, reload, logout } = useAuth();
  const [f, setF] = useState({ fullName: '', email: '', sex: '', dateOfBirth: '', divisionId: '' as number | '', districtId: '' as number | '', institution: '', guardianPhone: '', language: 'bn' });
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const divisions = useApi<GeoUnit[]>('/geo/divisions');
  const districts = useApi<GeoUnit[]>(f.divisionId ? `/geo/${f.divisionId}/children` : null, {}, [f.divisionId]);
  const nm = (g: GeoUnit) => (lang === 'bn' ? g.nameBn : g.nameEn);

  useEffect(() => {
    if (user) setF({ fullName: user.fullName, email: user.email ?? '', sex: user.sex ?? '', dateOfBirth: user.dateOfBirth ?? '', divisionId: user.division?.id ?? '', districtId: user.district?.id ?? '', institution: user.institution ?? '', guardianPhone: '', language: user.language });
  }, [user]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api('/auth/me', {
        method: 'PATCH',
        body: {
          fullName: f.fullName, email: f.email || undefined, sex: f.sex || undefined, dateOfBirth: f.dateOfBirth || undefined,
          ...(f.divisionId && f.districtId ? { divisionId: f.divisionId, districtId: f.districtId } : {}),
          institution: f.institution || undefined, guardianPhone: f.guardianPhone || undefined, language: f.language,
        },
      });
      await reload();
      setMsg({ kind: 'ok', text: t('সংরক্ষিত হয়েছে।', 'Saved.') });
    } catch (err) { setMsg({ kind: 'err', text: errorText(err) }); } finally { setBusy(false); }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) { setPwMsg({ kind: 'err', text: t('নতুন পাসওয়ার্ড মিলছে না', 'The new passwords do not match') }); return; }
    setBusy(true); setPwMsg(null);
    try {
      await api('/auth/change-password', { body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      setPwMsg({ kind: 'ok', text: t('পাসওয়ার্ড বদলানো হয়েছে। অন্য ডিভাইসে আপনাকে আবার লগইন করতে হবে।', 'Password changed. Other devices were signed out.') });
    } catch (err) { setPwMsg({ kind: 'err', text: errorText(err) }); } finally { setBusy(false); }
  };

  if (!user) return null;
  return (
    <div className="lx-page">
      <h1>{t('আমার অ্যাকাউন্ট', 'My account')}</h1>
      <p className="lx-sub">{user.phone}</p>
      <form className="lx-card lx-form" onSubmit={save}>
        <h2>{t('ব্যক্তিগত তথ্য', 'Your details')}</h2>
        <div className="lx-two">
          <label>{t('পুরো নাম', 'Full name')}<input className="lx-input" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} required minLength={2} /></label>
          <label>{t('ইমেইল', 'Email')}<input className="lx-input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label>{t('লিঙ্গ', 'Sex')}<select className="lx-input" value={f.sex} onChange={(e) => setF({ ...f, sex: e.target.value })}><option value="FEMALE">{t('নারী', 'Female')}</option><option value="MALE">{t('পুরুষ', 'Male')}</option><option value="OTHER">{t('অন্যান্য', 'Other')}</option></select></label>
          <label>{t('জন্ম তারিখ', 'Date of birth')}<input className="lx-input" type="date" value={f.dateOfBirth} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setF({ ...f, dateOfBirth: e.target.value })} /></label>
          <label>{t('বিভাগ', 'Division')}<select className="lx-input" value={f.divisionId} onChange={(e) => setF({ ...f, divisionId: e.target.value ? Number(e.target.value) : '', districtId: '' })}><option value="">–</option>{divisions.data?.map((d) => <option key={d.id} value={d.id}>{nm(d)}</option>)}</select></label>
          <label>{t('জেলা', 'District')}<select className="lx-input" value={f.districtId} disabled={!f.divisionId} onChange={(e) => setF({ ...f, districtId: e.target.value ? Number(e.target.value) : '' })}><option value="">–</option>{districts.data?.map((d) => <option key={d.id} value={d.id}>{nm(d)}</option>)}</select></label>
          <label>{t('প্রতিষ্ঠান', 'School / workplace')}<input className="lx-input" value={f.institution} onChange={(e) => setF({ ...f, institution: e.target.value })} /></label>
          <label>{t('অভিভাবকের মোবাইল', 'Guardian mobile')}<span className="lx-hint">{t('বদলাতে চাইলে নতুন নম্বর দিন', 'Enter a number only to change it')}</span><input className="lx-input" inputMode="tel" value={f.guardianPhone} onChange={(e) => setF({ ...f, guardianPhone: e.target.value })} /></label>
        </div>
        {msg ? <p className={msg.kind === 'ok' ? 'lx-ok' : 'lx-error'}>{msg.text}</p> : null}
        <div className="lx-row"><button className="lx-btn lx-btn--primary" disabled={busy} type="submit">{t('সংরক্ষণ', 'Save')}</button></div>
      </form>
      <form className="lx-card lx-form" onSubmit={changePassword}>
        <h2>{t('পাসওয়ার্ড বদল', 'Change password')}</h2>
        <label>{t('বর্তমান পাসওয়ার্ড', 'Current password')}<input className="lx-input" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></label>
        <div className="lx-two">
          <label>{t('নতুন পাসওয়ার্ড', 'New password')}<span className="lx-hint">{t('কমপক্ষে ৮ অক্ষর, একটি অক্ষর ও একটি সংখ্যা', 'At least 8 characters with a letter and a number')}</span><input className="lx-input" type="password" autoComplete="new-password" minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></label>
          <label>{t('নিশ্চিত করুন', 'Confirm')}<input className="lx-input" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required /></label>
        </div>
        {pwMsg ? <p className={pwMsg.kind === 'ok' ? 'lx-ok' : 'lx-error'}>{pwMsg.text}</p> : null}
        <div className="lx-row"><button className="lx-btn lx-btn--primary" disabled={busy} type="submit">{t('পাসওয়ার্ড বদলান', 'Change password')}</button></div>
      </form>
      <div className="lx-row"><button className="lx-btn" onClick={async () => { await logout(); window.location.assign('/'); }}>{t('লগআউট', 'Sign out')}</button></div>
    </div>
  );
}
