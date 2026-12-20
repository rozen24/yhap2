'use client';
import { useEffect, useState } from 'react';
import { DOC_LABEL, ReviewModal, type QueueItem } from '@/components/admin/IdentityReview';
import { Alert, Badge, Button, Card, Empty, Field, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

type Status = 'PENDING' | 'APPROVED' | 'REJECTED';
interface Queue { total: number; counts: Record<Status, number>; items: QueueItem[] }
interface Settings { requiredForFinal: boolean; retentionDays: number }

function Rules({ settings, reload }: { settings: Settings; reload: () => void }) {
  const { t } = useLang();
  const { can } = useAuth();
  const act = useAction();
  const [s, setS] = useState(settings);
  const [saved, setSaved] = useState(false);
  useEffect(() => setS(settings), [settings]);
  const editable = can('site.manage');
  const dirty = JSON.stringify(s) !== JSON.stringify(settings);
  const save = async () => { if (await act.run(() => api('/admin/identity/settings', { method: 'PUT', body: s }))) { setSaved(true); setTimeout(() => setSaved(false), 2000); reload(); } };
  return (
    <Card title={t('নিয়ম', 'Rules')} actions={editable ? <div className="y-row">{saved ? <Badge tone="green">✓</Badge> : null}<Button busy={act.busy} disabled={!dirty} onClick={() => void save()}>{t('সংরক্ষণ', 'Save')}</Button></div> : null}>
      <Alert>{act.error}</Alert>
      <div className="y-stack">
        <label className="y-check"><input type="checkbox" disabled={!editable} checked={s.requiredForFinal} onChange={(e) => setS({ ...s, requiredForFinal: e.target.checked })} /><span>{t('চূড়ান্ত মূল্যায়নের আগে যাচাই করা পরিচয় বাধ্যতামূলক', 'Require an approved identity before the final assessment')}</span></label>
        <Field label={t('অনুমোদনের পর ছবি রাখার দিন', 'Days to keep a picture after approval')} hint={t('০ = অনুমোদনের সঙ্গে সঙ্গে মুছে ফেলুন। বাতিল হওয়া ছবি সবসময় সঙ্গে সঙ্গে মুছে যায়।', '0 = delete as soon as it is approved. Pictures that are not accepted are always deleted at once.')}>
          <input className="y-input" style={{ width: 120 }} type="number" min={0} max={365} disabled={!editable} value={s.retentionDays} onChange={(e) => setS({ ...s, retentionDays: Number(e.target.value) })} />
        </Field>
        {!editable ? <p className="y-muted">{t('শুধু অ্যাডমিন এই নিয়ম বদলাতে পারেন।', 'Only admins can change these rules.')}</p> : null}
      </div>
    </Card>
  );
}

export default function IdentityQueue() {
  const { t, lang } = useLang();
  const [status, setStatus] = useState<Status>('PENDING');
  const [shown, setShown] = useState(25);
  const [open, setOpen] = useState<QueueItem | null>(null);
  const queue = useApi<Queue>('/admin/identity', { query: { status, take: shown } }, [status, shown]);
  const rules = useApi<Settings>('/admin/identity/settings');
  const q = queue.data;
  const name = (p: { nameBn: string; nameEn: string } | null) => (p ? (lang === 'bn' ? p.nameBn : p.nameEn) : '–');
  const ago = (iso: string) => {
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    return mins < 60 ? t(`${mins} মিনিট আগে`, `${mins} min ago`) : mins < 1440 ? t(`${Math.round(mins / 60)} ঘণ্টা আগে`, `${Math.round(mins / 60)} h ago`) : t(`${Math.round(mins / 1440)} দিন আগে`, `${Math.round(mins / 1440)} days ago`);
  };
  const next = (current: QueueItem) => { const i = q?.items.findIndex((x) => x.id === current.id) ?? -1; return q && i >= 0 ? q.items[i + 1] ?? null : null; };
  const done = () => { const n = open && status === 'PENDING' ? next(open) : null; queue.reload(); setOpen(n); };

  return (
    <>
      <h1>{t('পরিচয় যাচাই', 'Identity review')}</h1>
      <p className="sub">{t('শিক্ষার্থীদের পাঠানো পরিচয়পত্রের ছবি মিলিয়ে দেখুন। আপনি শুধু আপনার অঞ্চলের শিক্ষার্থীদের দেখতে পান; প্রতিবার ছবি খোলা রেকর্ড হয়।', 'Check the identity pictures learners have sent. You see only learners in your region, and every time you open a picture it is recorded.')}</p>
      <Alert>{queue.error}</Alert>
      <div className="hm-tabs" role="tablist">
        {(['PENDING', 'APPROVED', 'REJECTED'] as Status[]).map((s) => (
          <button key={s} type="button" role="tab" aria-selected={status === s} className={status === s ? 'is-on' : ''} onClick={() => { setStatus(s); setShown(25); }}>
            {s === 'PENDING' ? t('অপেক্ষায়', 'Waiting') : s === 'APPROVED' ? t('অনুমোদিত', 'Approved') : t('বাতিল', 'Rejected')}<span>{q?.counts[s] ?? '–'}</span>
          </button>
        ))}
      </div>
      {!q ? <Spinner /> : !q.items.length ? <Empty>{status === 'PENDING' ? t('কোনো ছবি অপেক্ষায় নেই। 🎉', 'Nothing is waiting for review. 🎉') : t('এখানে কিছু নেই।', 'Nothing here.')}</Empty> : (
        <div className="y-table-wrap">
          <table className="y-table">
            <thead><tr><th>{t('শিক্ষার্থী', 'Learner')}</th><th>{t('এলাকা', 'Area')}</th><th>{t('ডকুমেন্ট', 'Document')}</th><th>{status === 'PENDING' ? t('পাঠানো', 'Sent') : t('সিদ্ধান্ত', 'Decision')}</th><th /></tr></thead>
            <tbody>
              {q.items.map((i) => (
                <tr key={i.id}>
                  <td><b>{i.learner.fullName}</b><div className="y-muted">{i.learner.ageWhenSubmitted !== null ? `${i.learner.ageWhenSubmitted} ${t('বছর', 'yrs')}` : ''}{i.learner.institution ? ` · ${i.learner.institution}` : ''}</div></td>
                  <td>{name(i.learner.district)}<div className="y-muted">{name(i.learner.division)}</div></td>
                  <td>{(DOC_LABEL[i.docType] ?? [i.docType, i.docType])[lang === 'bn' ? 0 : 1]}{i.docLast4 ? <div className="y-muted">…{i.docLast4}</div> : null}</td>
                  <td>{status === 'PENDING' ? ago(i.submittedAt) : <>{i.reviewedAt ? new Date(i.reviewedAt).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB') : ''}<div className="y-muted">{i.reviewedBy ?? ''}{i.rejectReason ? ` · ${i.rejectReason}` : ''}</div></>}</td>
                  <td style={{ textAlign: 'right' }}><Button variant={status === 'PENDING' ? 'primary' : 'soft'} className="y-btn--sm" onClick={() => setOpen(i)}>{status === 'PENDING' ? t('যাচাই', 'Review') : t('দেখুন', 'View')}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {q && q.total > q.items.length ? <div style={{ marginTop: 12 }}><Button variant="soft" onClick={() => setShown((n) => n + 25)}>{t('আরও দেখান', 'Show more')} ({q.total - q.items.length})</Button></div> : null}
      <div style={{ marginTop: 18 }}>{rules.data ? <Rules settings={rules.data} reload={rules.reload} /> : null}</div>
      <ReviewModal item={open} onClose={() => setOpen(null)} onDone={done} />
    </>
  );
}
