'use client';
import { useEffect, useState } from 'react';
import { Alert, Button, Card, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { useFmt, useLang } from '@/lib/i18n';

interface Block { key: string; value: unknown; updatedAt: string | null }

const HELP: Record<string, [string, string, string]> = {
  helplines: ['হেল্পলাইন', 'Helplines', 'Shown on the home page. Each item: nameBn, nameEn, descriptionBn, descriptionEn, phone.'],
  oath: ['শপথ', 'Oath', 'Wording learners accept before the final certificate: titleBn, titleEn, textBn, textEn.'],
  certificate: ['সনদের তথ্য', 'Certificate details', 'Issuer and signatories printed on certificates: issuerBn, issuerEn, programmeBn, programmeEn, signatories[{nameBn,nameEn,titleBn,titleEn}].'],
  hero: ['হিরো', 'Hero', 'Free-form content for the home page hero.'],
  programme: ['কর্মসূচি', 'Programme', 'Free-form content for the about section.'],
  steps: ['ধাপ', 'Steps', 'Free-form list of journey steps.'],
  partners: ['অংশীদার', 'Partners', 'Free-form list of partner logos and links.'],
  footer: ['ফুটার', 'Footer', 'Free-form footer content.'],
};

export default function SiteAdmin() {
  const { t, lang } = useLang();
  const f = useFmt();
  const blocks = useApi<Block[]>('/admin/site');
  const [key, setKey] = useState('oath');
  const [text, setText] = useState('');
  const act = useAction();
  const [saved, setSaved] = useState(false);
  const current = blocks.data?.find((b) => b.key === key);
  useEffect(() => { setText(JSON.stringify(current?.value ?? {}, null, 2)); setSaved(false); }, [current, key]);

  let parseError: string | null = null;
  try { JSON.parse(text); } catch (e) { parseError = (e as Error).message; }

  const save = async () => {
    if ((await act.run(async () => { await api(`/admin/site/${key}`, { method: 'PUT', body: { value: JSON.parse(text) } }); return true; })) !== undefined) { setSaved(true); blocks.reload(); }
  };

  return (
    <>
      <h1>{t('শপথ ও সনদের লেখা', 'Oath and certificate wording')}</h1>
      <p className="sub">{t('শপথের বাক্য ও সনদে ছাপা তথ্য এখান থেকে বদলান। হোম পেজের কনটেন্ট এখন "হোম পেজ" মেনুতে।', 'Change the oath wording and what is printed on certificates here. Home page content now lives under Website → Home page.')}</p>
      {!blocks.data ? <Spinner /> : (
        <div className="y-grid" style={{ gridTemplateColumns: 'minmax(180px, 240px) 1fr' }}>
          <Card>
            <div className="y-stack" style={{ gap: 6 }}>
              {blocks.data.filter((b) => b.key === 'oath' || b.key === 'certificate').map((b) => (
                <Button key={b.key} variant={b.key === key ? 'primary' : 'ghost'} style={{ justifyContent: 'flex-start' }} onClick={() => setKey(b.key)}>{(HELP[b.key] ?? [b.key, b.key])[lang === 'bn' ? 0 : 1]}{b.value ? '' : ' ○'}</Button>
              ))}
            </div>
          </Card>
          <Card title={(HELP[key] ?? [key, key])[lang === 'bn' ? 0 : 1]} actions={<span className="y-muted">{current?.updatedAt ? `${t('শেষ বদল', 'Last changed')}: ${f.dateTime(current.updatedAt)}` : t('এখনও সেট করা হয়নি', 'Not set yet')}</span>}>
            <p className="y-muted" style={{ marginTop: 0 }}>{(HELP[key] ?? ['', '', ''])[2]}</p>
            <textarea className="y-input" style={{ minHeight: 360 }} spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); setSaved(false); }} />
            <Alert>{parseError ? `JSON: ${parseError}` : act.error}</Alert>
            {saved ? <Alert kind="success">{t('সংরক্ষিত হয়েছে।', 'Saved.')}</Alert> : null}
            <Button busy={act.busy} disabled={!!parseError} onClick={() => void save()}>{t('সংরক্ষণ', 'Save')}</Button>
          </Card>
        </div>
      )}
    </>
  );
}
