export interface Signatory {
  nameBn?: string; nameEn?: string; titleBn: string; titleEn: string;
}
export interface IssuerSettings {
  issuerBn: string; issuerEn: string; programmeBn: string; programmeEn: string; signatories: Signatory[];
}

export const DEFAULT_ISSUER: IssuerSettings = {
  issuerBn: 'স্বাস্থ্য ও পরিবার কল্যাণ মন্ত্রণালয় ও ইউনিসেফ বাংলাদেশ',
  issuerEn: 'Ministry of Health and Family Welfare and UNICEF Bangladesh',
  programmeBn: 'যুব স্বাস্থ্য দূত কর্মসূচি',
  programmeEn: 'Young Health Ambassador Programme',
  signatories: [
    { titleBn: 'কর্মসূচি পরিচালক', titleEn: 'Programme Director' },
    { titleBn: 'অনুমোদিত স্বাক্ষরকারী', titleEn: 'Authorised Signatory' },
  ],
};

export interface CertificateView {
  serial: string;
  type: 'COMPLETION' | 'FINAL';
  holderName: string;
  courseTitleBn: string;
  courseTitleEn: string;
  issuedAt: Date;
  expiresAt: Date | null;
  verifyUrl: string;
  qrSvg: string;
  scorePercent?: number | null;
  issuer: IssuerSettings;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const bnDate = (d: Date) => new Intl.DateTimeFormat('bn-BD-u-nu-beng', { dateStyle: 'long', timeZone: 'Asia/Dhaka' }).format(d);
const enDate = (d: Date) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Dhaka' }).format(d);

export function renderCertificateHtml(v: CertificateView, fontCss: string): string {
  const final = v.type === 'FINAL';
  const titleBn = final ? 'যুব স্বাস্থ্য দূত সনদ' : 'সমাপ্তি সনদ';
  const titleEn = final ? 'Young Health Ambassador Certificate' : 'Certificate of Completion';
  const sigs = v.issuer.signatories
    .slice(0, 2)
    .map(
      (s) => `<div class="sig"><div class="line"></div><div class="sig-name">${esc(s.nameBn ?? s.nameEn ?? '')}</div>
      <div class="sig-title">${esc(s.titleBn)} · ${esc(s.titleEn)}</div></div>`,
    )
    .join('');
  return `<!doctype html>
<html lang="bn"><head><meta charset="utf-8">
<title>${esc(v.serial)} · ${esc(titleEn)}</title>
<style>
${fontCss}
@page { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
:root { --blue: #00689d; --cyan: #1cabe2; --ink: #0d1b2a; --muted: #4a6072; --paper: #fbfdff; }
html, body { width: 297mm; height: 210mm; background: #fff; }
body { font-family: 'YHAP Sans Latin', 'YHAP Sans Bengali', sans-serif; color: var(--ink); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { position: relative; width: 297mm; height: 210mm; padding: 11mm; background: var(--paper); }
.frame { position: relative; height: 100%; border: 1.6mm solid var(--blue); padding: 2mm; }
.frame-inner { height: 100%; border: 0.4mm solid var(--cyan); padding: 9mm 16mm 8mm; display: flex; flex-direction: column; align-items: center; text-align: center; }
.band { position: absolute; left: 0; right: 0; top: 0; height: 3mm; background: linear-gradient(90deg, var(--blue), var(--cyan)); }
.issuer { font-size: 10pt; color: var(--muted); letter-spacing: .02em; line-height: 1.5; }
.programme { margin-top: 1.5mm; font-size: 13pt; font-weight: 600; color: var(--blue); }
.title-bn { margin-top: 5mm; font-family: 'YHAP Serif Latin', 'YHAP Serif Bengali', serif; font-weight: 700; font-size: 31pt; color: var(--blue); line-height: 1.25; }
.title-en { font-family: 'YHAP Serif Latin', 'YHAP Serif Bengali', serif; font-weight: 700; font-size: 15pt; color: var(--muted); letter-spacing: .06em; text-transform: uppercase; margin-top: 1mm; }
.certify { margin-top: 6mm; font-size: 11.5pt; color: var(--muted); }
.name { margin-top: 3mm; font-family: 'YHAP Serif Latin', 'YHAP Serif Bengali', serif; font-weight: 700; font-size: 30pt; line-height: 1.3; padding: 0 12mm 1mm; border-bottom: 0.5mm solid var(--cyan); max-width: 230mm; overflow-wrap: anywhere; }
.body { margin-top: 5mm; font-size: 12pt; line-height: 1.6; max-width: 215mm; }
.body .en { color: var(--muted); font-size: 10.5pt; margin-top: 1.5mm; }
.course { font-weight: 600; color: var(--ink); }
.foot { margin-top: auto; width: 100%; display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; gap: 8mm; }
.meta { text-align: left; font-size: 9.5pt; line-height: 1.7; color: var(--muted); }
.meta b { color: var(--ink); font-weight: 600; }
.qr { text-align: center; font-size: 7.5pt; color: var(--muted); }
.qr svg { width: 24mm; height: 24mm; display: block; margin: 0 auto 1mm; }
.sigs { display: flex; gap: 8mm; justify-content: flex-end; }
.sig { width: 44mm; text-align: center; }
.sig .line { border-top: 0.3mm solid var(--ink); margin-bottom: 1mm; }
.sig-name { font-size: 9pt; font-weight: 600; min-height: 4mm; }
.sig-title { font-size: 7.5pt; color: var(--muted); line-height: 1.35; }
</style></head>
<body><div class="sheet"><div class="frame"><div class="band"></div><div class="frame-inner">
  <div class="issuer">${esc(v.issuer.issuerBn)}<br>${esc(v.issuer.issuerEn)}</div>
  <div class="programme">${esc(v.issuer.programmeBn)} · ${esc(v.issuer.programmeEn)}</div>
  <div class="title-bn">${titleBn}</div>
  <div class="title-en">${titleEn}</div>
  <div class="certify">এই মর্মে প্রত্যয়ন করা যাচ্ছে যে · This is to certify that</div>
  <div class="name">${esc(v.holderName)}</div>
  <div class="body">
    <div>${final ? 'শপথ গ্রহণ ও মূল্যায়ন সফলভাবে সম্পন্ন করে' : 'চূড়ান্ত মূল্যায়নে উত্তীর্ণ হয়ে'} <span class="course">${esc(v.courseTitleBn)}</span> প্রশিক্ষণ সম্পন্ন করেছেন${final ? ' এবং যুব স্বাস্থ্য দূত হিসেবে স্বীকৃতি পেয়েছেন' : ''}।</div>
    <div class="en">${final ? 'has taken the oath and successfully completed the assessment for' : 'has passed the final assessment and completed'} <span class="course">${esc(v.courseTitleEn)}</span>${final ? ' and is recognised as a Young Health Ambassador' : ''}.</div>
  </div>
  <div class="foot">
    <div class="meta">
      <div>ক্রমিক নং · Serial: <b>${esc(v.serial)}</b></div>
      <div>প্রদানের তারিখ · Issued: <b>${esc(bnDate(v.issuedAt))}</b> / ${esc(enDate(v.issuedAt))}</div>
      ${v.expiresAt ? `<div>মেয়াদ · Valid until: <b>${esc(bnDate(v.expiresAt))}</b> / ${esc(enDate(v.expiresAt))}</div>` : ''}
      ${v.scorePercent != null ? `<div>প্রাপ্ত নম্বর · Score: <b>${Math.round(v.scorePercent)}%</b></div>` : ''}
    </div>
    <div class="qr">${v.qrSvg}যাচাই করুন · Verify<br>${esc(v.verifyUrl.replace(/^https?:\/\//, ''))}</div>
    <div class="sigs">${sigs}</div>
  </div>
</div></div></div></body></html>`;
}
