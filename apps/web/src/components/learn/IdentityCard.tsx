import type { Lang } from './format';

export interface IdentityMe {
  status: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  docType: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  rejectReason: string | null;
  canSubmit: boolean;
  requiredForFinal: boolean;
  retentionDays: number;
}

/** [value, Bengali, English] */
export const DOC_TYPES: Array<[string, string, string]> = [
  ['NATIONAL_ID', 'জাতীয় পরিচয়পত্র', 'National ID card'],
  ['BIRTH_REGISTRATION', 'জন্মনিবন্ধন সনদ', 'Birth registration certificate'],
  ['STUDENT_ID', 'শিক্ষার্থী পরিচয়পত্র', 'Student ID card'],
  ['PASSPORT', 'পাসপোর্ট', 'Passport'],
  ['OTHER', 'অন্য সরকারি পরিচয়পত্র', 'Other official ID'],
];
export const MAX_ID_BYTES = 5 * 1024 * 1024;

/** Catches the usual mistakes before the picture is sent. The server checks again. */
export function validateIdPicture(file: { type: string; size: number } | null | undefined, lang: Lang): string | null {
  const T = (bn: string, en: string) => (lang === 'bn' ? bn : en);
  if (!file) return T('একটি ছবি বাছাই করুন।', 'Choose a picture of your document.');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return T('JPG, PNG বা WebP ছবি দিন।', 'Send a JPG, PNG or WebP picture.');
  if (file.size > MAX_ID_BYTES) return T('ছবিটি ৫ এমবির বেশি। ছোট ছবি দিন।', 'The picture is larger than 5 MB. Send a smaller one.');
  return null;
}

interface Props {
  me: IdentityMe;
  lang: Lang;
  busy?: boolean;
  /** Show the form to send a new picture. */
  onSendNew: () => void;
  onWithdraw: () => void;
}

/** Where the learner's identity check stands, and what to do next. */
export function IdentityStatus({ me, lang, busy, onSendNew, onWithdraw }: Props) {
  const T = (bn: string, en: string) => (lang === 'bn' ? bn : en);
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', { dateStyle: 'medium' }) : '');
  const doc = DOC_TYPES.find((d) => d[0] === me.docType);
  const docName = doc ? (lang === 'bn' ? doc[1] : doc[2]) : '';
  const required = me.requiredForFinal && me.status !== 'APPROVED';

  const body = {
    NONE: { icon: '🪪', title: T('আপনার পরিচয় যাচাই করুন', 'Verify your identity'), text: T('আপনার পরিচয়পত্রের একটি স্পষ্ট ছবি দিন। আমাদের একজন সদস্য নাম ও জন্ম তারিখ মিলিয়ে দেখবেন।', 'Send a clear picture of an identity document. A member of the team will check that the name and date of birth match your account.') },
    PENDING: { icon: '⏳', title: T('যাচাইয়ের অপেক্ষায়', 'Waiting for review'), text: T(`${docName} পাঠানো হয়েছে (${when(me.submittedAt)})। যাচাই হলে এখানেই জানা যাবে।`, `Your ${docName.toLowerCase()} was sent on ${when(me.submittedAt)}. The result will show here.`) },
    APPROVED: { icon: '✅', title: T('আপনার পরিচয় যাচাই হয়েছে', 'Your identity is verified'), text: T(`${when(me.reviewedAt)} তারিখে যাচাই সম্পন্ন। ডকুমেন্টের ছবি আর রাখা হবে না।`, `Verified on ${when(me.reviewedAt)}. The picture of your document is not kept.`) },
    REJECTED: { icon: '⚠️', title: T('আবার ছবি পাঠাতে হবে', 'Please send another picture'), text: me.rejectReason ?? '' },
  }[me.status];

  return (
    <section className={`idv-card is-${me.status.toLowerCase()}`} aria-live="polite">
      <div className="idv-card__icon" aria-hidden="true">{body.icon}</div>
      <div className="idv-card__body">
        <h2>{body.title}</h2>
        <p>{body.text}</p>
        {required ? <p className="idv-card__required">{T('চূড়ান্ত মূল্যায়নের আগে এটি লাগবে।', 'You need this before the final assessment.')}</p> : null}
        <div className="lx-row">
          {me.status === 'PENDING' ? (
            <>
              <button type="button" className="lx-btn" onClick={onSendNew} disabled={busy}>{T('অন্য ছবি পাঠান', 'Send a different picture')}</button>
              <button type="button" className="lx-btn" onClick={onWithdraw} disabled={busy}>{T('ছবিটি ফিরিয়ে নিন', 'Withdraw it')}</button>
            </>
          ) : null}
          {me.status === 'REJECTED' ? <button type="button" className="lx-btn lx-btn--primary" onClick={onSendNew} disabled={busy}>{T('নতুন ছবি পাঠান', 'Send a new picture')}</button> : null}
        </div>
      </div>
    </section>
  );
}

/** Plain-language promises about the picture. */
export function IdentityPrivacy({ days, lang }: { days: number; lang: Lang }) {
  const T = (bn: string, en: string) => (lang === 'bn' ? bn : en);
  return (
    <ul className="idv-privacy">
      <li>🔒 {T('শুধু আপনার অঞ্চলের যাচাইকারীরা ছবিটি দেখতে পারেন, এবং প্রতিবার দেখা রেকর্ড হয়।', 'Only identity reviewers for your region can open the picture, and every time it is opened is recorded.')}</li>
      <li>🗑 {days === 0 ? T('অনুমোদনের সঙ্গে সঙ্গে ছবি মুছে ফেলা হয়।', 'The picture is deleted as soon as it is approved.') : T(`অনুমোদনের ${days} দিন পরে ছবি মুছে ফেলা হয়। বাতিল হলে সঙ্গে সঙ্গে মুছে যায়।`, `The picture is deleted ${days} days after approval, or at once if it is not accepted.`)}</li>
      <li>🔢 {T('শুধু নম্বরের শেষ ৪টি অক্ষর রাখা হয়, পুরো নম্বর নয়।', 'Only the last four characters of the document number are kept, never the whole number.')}</li>
    </ul>
  );
}
