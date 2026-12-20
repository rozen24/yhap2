'use client';
import { useState } from 'react';
import { api, COURSE_SLUG, errorText } from '@/lib/api';
import { useCourse } from '@/lib/course';
import { useApi } from '@/lib/hooks';
import { useFmt, useLang } from '@/lib/i18n';
import type { Certificate } from '@/lib/types';

interface Oath { titleBn: string; titleEn: string; textBn: string; textEn: string }
const FALLBACK: Oath = {
  titleBn: 'যুব স্বাস্থ্য দূতের শপথ', titleEn: 'The Young Health Ambassador Oath',
  textBn: 'আমি যুব স্বাস্থ্য দূত হিসেবে সততা ও দায়িত্বের সঙ্গে সঠিক স্বাস্থ্যতথ্য ছড়িয়ে দেব।',
  textEn: 'As a Young Health Ambassador, I promise to share accurate health information with honesty and responsibility.',
};

export default function CertificatesPage() {
  const { t, lang } = useLang();
  const f = useFmt();
  const { overview, refresh } = useCourse();
  const certs = useApi<Certificate[]>('/certificates/me');
  const oathData = useApi<{ value: Oath | null }>('/site/oath');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const status = overview?.enrollment?.status;
  const oath = oathData.data?.value ?? FALLBACK;
  const journey: [string, string, string[]][] = [
    ['lessons', t('পাঠ', 'Lessons'), ['COMPLETED', 'PASSED', 'CERTIFIED', 'EXPIRED']],
    ['assessment', t('মূল্যায়ন', 'Assessment'), ['PASSED', 'CERTIFIED', 'EXPIRED']],
    ['oath', t('শপথ', 'Oath'), ['CERTIFIED', 'EXPIRED']],
  ];

  const take = async () => {
    setBusy(true); setError(null);
    try { await api(`/learning/courses/${COURSE_SLUG}/oath`, { body: { accept: true } }); refresh(); certs.reload(); }
    catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const copy = async (c: Certificate) => {
    await navigator.clipboard?.writeText(`${window.location.origin}/verify/${c.verificationCode}`).catch(() => undefined);
    setCopied(c.id); setTimeout(() => setCopied(null), 2000);
  };
  const statusText = (s: Certificate['status']) => (s === 'VALID' ? t('বৈধ', 'Valid') : s === 'EXPIRED' ? t('মেয়াদ শেষ', 'Expired') : t('বাতিল', 'Revoked'));

  return (
    <div className="lx-page">
      <h1>{t('শপথ ও সনদ', 'Oath & certificates')}</h1>
      <ol className="lx-steps">
        {journey.map(([k, label, done]) => (
          <li key={k} data-state={status && done.includes(status) ? 'done' : 'now'}>{status && done.includes(status) ? '✓ ' : ''}{label}</li>
        ))}
      </ol>

      {overview?.canTakeOath ? (
        <div className="lx-card">
          <h2>{lang === 'bn' ? oath.titleBn : oath.titleEn}</h2>
          <p className="lx-oath">{lang === 'bn' ? oath.textBn : oath.textEn}</p>
          <label className="lx-check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{t('আমি এই শপথ গ্রহণ করছি।', 'I take this oath.')}</span></label>
          {error ? <p className="lx-error">{error}</p> : null}
          <button className="lx-btn lx-btn--primary" disabled={!agree || busy} onClick={() => void take()}>{t('শপথ নিন ও চূড়ান্ত সনদ পান', 'Take the oath & get my final certificate')}</button>
        </div>
      ) : status && !['PASSED', 'CERTIFIED', 'EXPIRED'].includes(status) ? (
        <div className="lx-card"><p>{t('চূড়ান্ত মূল্যায়নে উত্তীর্ণ হলে এখানে শপথ নেওয়ার সুযোগ আসবে।', 'Once you pass the final assessment you can take the oath here.')}</p></div>
      ) : null}

      <div className="lx-card">
        <h2>{t('আপনার সনদ', 'Your certificates')}</h2>
        {certs.loading ? <p>…</p> : null}
        {certs.data && !certs.data.length ? <p>{t('এখনও কোনো সনদ নেই।', 'No certificates yet.')}</p> : null}
        {certs.data?.map((c) => (
          <div key={c.id} style={{ padding: '12px 0', borderTop: '1px solid var(--border)' }}>
            <div className="lx-between">
              <div>
                <b>{c.type === 'FINAL' ? t('যুব স্বাস্থ্য দূত সনদ', 'Young Health Ambassador Certificate') : t('সমাপ্তি সনদ', 'Certificate of Completion')}</b>{' '}
                <span className={`lx-badge ${c.status === 'VALID' ? 'lx-badge--green' : c.status === 'EXPIRED' ? 'lx-badge--yellow' : 'lx-badge--red'}`}>{statusText(c.status)}</span>
                <div className="lx-muted">{c.serial} · {t('প্রদান', 'issued')} {f.date(c.issuedAt)}{c.expiresAt ? ` · ${t('মেয়াদ', 'valid until')} ${f.date(c.expiresAt)}` : ''}</div>
              </div>
              <div className="lx-row">
                <a className="lx-btn lx-btn--sm" href={`/api/v1/certificates/${c.id}/view`} target="_blank" rel="noreferrer">{t('দেখুন / প্রিন্ট', 'View / print')}</a>
                <a className="lx-btn lx-btn--sm" href={`/api/v1/certificates/${c.id}/pdf`}>PDF</a>
                <button className="lx-btn lx-btn--sm" onClick={() => void copy(c)}>{copied === c.id ? t('কপি হয়েছে ✓', 'Copied ✓') : t('যাচাইয়ের লিংক', 'Verify link')}</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
