'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { DOC_TYPES, IdentityPrivacy, IdentityStatus, validateIdPicture, type IdentityMe } from '@/components/learn/IdentityCard';
import { api, errorText } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

export default function IdentityPage() {
  const { t, lang } = useLang();
  const me = useApi<IdentityMe>('/identity/me');
  const act = useAction();
  const [formOpen, setFormOpen] = useState(false);
  const [docType, setDocType] = useState('NATIONAL_ID');
  const [last4, setLast4] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const d = me.data;
  if (!d) return <div className="lx-page"><p>{me.error ?? '…'}</p></div>;
  const showForm = d.canSubmit && (d.status === 'NONE' || formOpen);

  const pick = (f: File | null) => { setFile(f); setProblem(f ? validateIdPicture(f, lang) : null); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const bad = validateIdPicture(file, lang);
    if (bad) { setProblem(bad); return; }
    const fd = new FormData();
    fd.append('docType', docType);
    if (last4.trim()) fd.append('docLast4', last4.trim());
    fd.append('file', file!);
    const ok = await act.run(async () => { await api('/identity', { form: fd }); return true; });
    if (ok) { setFile(null); setLast4(''); setFormOpen(false); me.reload(); }
  };
  const withdraw = async () => {
    if (!window.confirm(t('ছবিটি ফিরিয়ে নেবেন? এটি মুছে ফেলা হবে।', 'Withdraw the picture? It will be deleted.'))) return;
    if ((await act.run(async () => { await api('/identity/pending', { method: 'DELETE' }); return true; })) !== undefined) me.reload();
  };

  return (
    <div className="lx-page">
      <h1>{t('পরিচয় যাচাই', 'Identity verification')}</h1>
      <p className="lx-sub">{t('এটি আপনার অ্যাকাউন্টের ধাপ ২: পরিচয় যাচাইকরণ।', 'Step 2 of your journey: verify your identity.')}</p>
      <IdentityStatus me={d} lang={lang} busy={act.busy} onSendNew={() => setFormOpen(true)} onWithdraw={() => void withdraw()} />

      {showForm ? (
        <form className="lx-card lx-form" onSubmit={submit}>
          <h2>{t('ডকুমেন্টের ছবি পাঠান', 'Send a picture of your document')}</h2>
          <div className="lx-two">
            <label>{t('ডকুমেন্টের ধরন', 'Kind of document')}
              <select className="lx-input" value={docType} onChange={(e) => setDocType(e.target.value)}>
                {DOC_TYPES.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}
              </select>
            </label>
            <label>{t('নম্বরের শেষ ৪টি অক্ষর (ঐচ্ছিক)', 'Last 4 characters of the number (optional)')}
              <input className="lx-input" value={last4} maxLength={4} inputMode="text" autoComplete="off" onChange={(e) => setLast4(e.target.value.replace(/[^A-Za-z0-9]/g, ''))} />
            </label>
          </div>
          <label>{t('ডকুমেন্টের ছবি', 'Picture of the document')}
            <span className="lx-hint">{t('পুরো ডকুমেন্ট স্পষ্ট দেখা যায় এমন JPG, PNG বা WebP, সর্বোচ্চ ৫ এমবি।', 'The whole document, sharp and well lit. JPG, PNG or WebP, up to 5 MB.')}</span>
            <input className="lx-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
          </label>
          {preview ? <img className="idv-preview" src={preview} alt={t('নির্বাচিত ছবির প্রিভিউ', 'Preview of the chosen picture')} /> : null}
          {problem || act.error ? <p className="lx-error" role="alert">{problem ?? act.error}</p> : null}
          <IdentityPrivacy days={d.retentionDays} lang={lang} />
          <div className="lx-row">
            <button className="lx-btn lx-btn--primary" type="submit" disabled={act.busy || !file}>{act.busy ? '…' : t('জমা দিন', 'Send for review')}</button>
            {d.status !== 'NONE' ? <button className="lx-btn" type="button" onClick={() => { setFormOpen(false); pick(null); }}>{t('বাতিল', 'Cancel')}</button> : null}
          </div>
        </form>
      ) : d.status !== 'APPROVED' ? <div className="lx-card"><IdentityPrivacy days={d.retentionDays} lang={lang} /></div> : null}
      {!showForm && act.error ? <p className="lx-error">{act.error ?? errorText(null)}</p> : null}
    </div>
  );
}
