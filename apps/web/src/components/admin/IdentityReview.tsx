'use client';
import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Modal } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

export interface QueueItem {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  docType: string;
  docLast4: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  rejectReason: string | null;
  reviewedBy: string | null;
  hasFile: boolean;
  learner: {
    id: string; fullName: string; dateOfBirth: string | null; ageWhenSubmitted: number | null; sex: string | null; institution: string | null;
    division: { nameBn: string; nameEn: string } | null; district: { nameBn: string; nameEn: string } | null;
  };
}

/** Both languages in one line, because the learner may read either. */
export const REJECT_REASONS = [
  'ছবিটি ঝাপসা বা অন্ধকার / The picture is blurred or too dark',
  'পুরো ডকুমেন্ট দেখা যাচ্ছে না / The whole document is not visible',
  'নাম অ্যাকাউন্টের সাথে মেলেনি / The name does not match your account',
  'জন্ম তারিখ মেলেনি / The date of birth does not match your account',
  'ডকুমেন্টের মেয়াদ শেষ / This document has expired',
  'অন্য ধরনের ডকুমেন্ট পাঠান / Please send a different kind of document',
];
export const DOC_LABEL: Record<string, [string, string]> = {
  NATIONAL_ID: ['জাতীয় পরিচয়পত্র', 'National ID'], BIRTH_REGISTRATION: ['জন্মনিবন্ধন', 'Birth registration'], STUDENT_ID: ['শিক্ষার্থী পরিচয়পত্র', 'Student ID'], PASSPORT: ['পাসপোর্ট', 'Passport'], OTHER: ['অন্যান্য', 'Other'],
};

/** The picture next to the learner's details, so the reviewer can compare them, then approve or say what to fix. */
export function ReviewModal({ item, onClose, onDone }: { item: QueueItem | null; onClose: () => void; onDone: (approved: boolean) => void }) {
  const { t, lang } = useLang();
  const act = useAction();
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [custom, setCustom] = useState('');
  const [broken, setBroken] = useState(false);
  useEffect(() => { setRotation(0); setZoom(1); setRejecting(false); setReason(''); setCustom(''); setBroken(false); }, [item?.id]);
  if (!item) return null;
  const L = item.learner;
  const place = [L.district, L.division].map((p) => (p ? (lang === 'bn' ? p.nameBn : p.nameEn) : '')).filter(Boolean).join(', ');
  const pending = item.status === 'PENDING';
  const finalReason = custom.trim() || reason;
  const doc = DOC_LABEL[item.docType] ?? [item.docType, item.docType];
  const decide = async (approve: boolean) => {
    const ok = await act.run(async () => { await api(`/admin/identity/${item.id}/${approve ? 'approve' : 'reject'}`, { body: approve ? {} : { reason: finalReason } }); return true; });
    if (ok) onDone(approve);
  };

  return (
    <Modal open wide title={t('পরিচয় যাচাই', 'Identity review')} onClose={onClose}>
      <div className="idr">
        <div className="idr__viewer">
          {item.hasFile && !broken ? (
            <>
              <div className="idr__tools">
                <button type="button" onClick={() => setRotation((r) => (r + 270) % 360)} aria-label={t('বাঁয়ে ঘোরান', 'Rotate left')}>⟲</button>
                <button type="button" onClick={() => setRotation((r) => (r + 90) % 360)} aria-label={t('ডানে ঘোরান', 'Rotate right')}>⟳</button>
                <button type="button" onClick={() => setZoom((z) => Math.min(3, +(z + 0.5).toFixed(1)))} aria-label={t('বড় করুন', 'Zoom in')}>＋</button>
                <button type="button" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.5).toFixed(1)))} aria-label={t('ছোট করুন', 'Zoom out')}>－</button>
                <button type="button" onClick={() => { setRotation(0); setZoom(1); }}>{t('রিসেট', 'Reset')}</button>
              </div>
              <div className="idr__stage">
                {/* the picture is served only to signed-in reviewers of this region, and each opening is logged */}
                <img src={`/api/v1/admin/identity/${item.id}/file`} alt={t('ডকুমেন্টের ছবি', 'Picture of the document')} style={{ transform: `rotate(${rotation}deg) scale(${zoom})` }} onError={() => setBroken(true)} />
              </div>
            </>
          ) : (
            <div className="idr__gone">{t('ছবিটি মুছে ফেলা হয়েছে (পর্যালোচনার সময় শেষ)।', 'The picture has been deleted (the review period is over).')}</div>
          )}
        </div>
        <div className="idr__side">
          <h3>{L.fullName}</h3>
          <dl className="idr__facts">
            <div><dt>{t('জন্ম তারিখ', 'Date of birth')}</dt><dd>{L.dateOfBirth ? new Date(L.dateOfBirth).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }) : '–'}{L.ageWhenSubmitted !== null ? ` · ${L.ageWhenSubmitted} ${t('বছর', 'years')}` : ''}</dd></div>
            <div><dt>{t('লিঙ্গ', 'Sex')}</dt><dd>{L.sex ?? '–'}</dd></div>
            <div><dt>{t('এলাকা', 'Area')}</dt><dd>{place || '–'}</dd></div>
            <div><dt>{t('প্রতিষ্ঠান', 'Institution')}</dt><dd>{L.institution ?? '–'}</dd></div>
            <div><dt>{t('ডকুমেন্ট', 'Document')}</dt><dd>{lang === 'bn' ? doc[0] : doc[1]}{item.docLast4 ? ` · …${item.docLast4}` : ''}</dd></div>
          </dl>
          <p className="y-muted">{t('ছবির নাম ও জন্ম তারিখ অ্যাকাউন্টের সঙ্গে মেলে কিনা দেখুন।', 'Check that the name and date of birth on the document match the account.')}</p>
          <Alert>{act.error}</Alert>
          {pending && !rejecting ? (
            <div className="y-row">
              <Button busy={act.busy} onClick={() => void decide(true)}>✓ {t('অনুমোদন', 'Approve')}</Button>
              <Button variant="danger" disabled={act.busy} onClick={() => setRejecting(true)}>{t('বাতিল…', 'Reject…')}</Button>
            </div>
          ) : null}
          {pending && rejecting ? (
            <div className="y-stack">
              <b>{t('শিক্ষার্থীকে কী ঠিক করতে হবে?', 'What does the learner need to fix?')}</b>
              {REJECT_REASONS.map((r) => <label className="y-check" key={r}><input type="radio" name="reason" checked={reason === r && !custom} onChange={() => { setReason(r); setCustom(''); }} /><span>{r}</span></label>)}
              <input className="y-input" placeholder={t('অথবা নিজে লিখুন', 'Or write your own')} value={custom} maxLength={200} onChange={(e) => setCustom(e.target.value)} />
              <div className="y-row">
                <Button variant="danger" busy={act.busy} disabled={finalReason.trim().length < 3} onClick={() => void decide(false)}>{t('বাতিল করুন', 'Reject')}</Button>
                <Button variant="ghost" onClick={() => setRejecting(false)}>{t('ফিরুন', 'Back')}</Button>
              </div>
            </div>
          ) : null}
          {!pending ? (
            <p>
              <Badge tone={item.status === 'APPROVED' ? 'green' : 'red'}>{item.status === 'APPROVED' ? t('অনুমোদিত', 'Approved') : t('বাতিল', 'Rejected')}</Badge>{' '}
              {item.reviewedBy ? `${t('যাচাইকারী', 'by')} ${item.reviewedBy}` : ''}{item.rejectReason ? ` · ${item.rejectReason}` : ''}
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
