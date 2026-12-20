/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { renderToStaticMarkup } from 'react-dom/server';
import { IdentityPrivacy, IdentityStatus, MAX_ID_BYTES, validateIdPicture, type IdentityMe } from '../src/components/learn/IdentityCard';

const html = (el: React.ReactElement) => new JSDOM(`<body>${renderToStaticMarkup(el)}</body>`).window.document;
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const me = (over: Partial<IdentityMe> = {}): IdentityMe => ({ status: 'NONE', docType: null, submittedAt: null, reviewedAt: null, rejectReason: null, canSubmit: true, requiredForFinal: false, retentionDays: 30, ...over });
const noop = () => {};

test('a picture is checked before it is sent: kind and size', () => {
  assert.match(validateIdPicture(null, 'en')!, /Choose a picture/);
  assert.match(validateIdPicture({ type: 'application/pdf', size: 1000 }, 'en')!, /JPG, PNG or WebP/);
  assert.match(validateIdPicture({ type: 'image/png', size: MAX_ID_BYTES + 1 }, 'en')!, /larger than 5 MB/);
  assert.equal(validateIdPicture({ type: 'image/jpeg', size: MAX_ID_BYTES }, 'en'), null);
  assert.equal(validateIdPicture({ type: 'image/webp', size: 10 }, 'bn'), null);
  assert.match(validateIdPicture({ type: 'image/gif', size: 10 }, 'bn')!, /JPG, PNG বা WebP/);
});

test('status card: each stage tells the learner where they stand and what to do', () => {
  const none = html(<IdentityStatus me={me({ requiredForFinal: true })} lang="en" onSendNew={noop} onWithdraw={noop} />);
  assert.ok(none.querySelector('.idv-card.is-none'));
  assert.match(text(none.querySelector('h2')), /Verify your identity/);
  assert.match(text(none.querySelector('.idv-card__required')), /before the final assessment/);
  assert.equal(none.querySelectorAll('button').length, 0, 'the form is shown on the page itself');

  const pending = html(<IdentityStatus me={me({ status: 'PENDING', docType: 'NATIONAL_ID', submittedAt: '2026-11-20T10:00:00Z' })} lang="en" onSendNew={noop} onWithdraw={noop} />);
  assert.ok(pending.querySelector('.idv-card.is-pending'));
  assert.match(text(pending.querySelector('p')), /national id card was sent/i);
  assert.deepEqual([...pending.querySelectorAll('button')].map(text), ['Send a different picture', 'Withdraw it']);

  const approved = html(<IdentityStatus me={me({ status: 'APPROVED', canSubmit: false, reviewedAt: '2026-11-21T10:00:00Z', requiredForFinal: true })} lang="en" onSendNew={noop} onWithdraw={noop} />);
  assert.ok(approved.querySelector('.idv-card.is-approved'));
  assert.match(text(approved.querySelector('h2')), /identity is verified/);
  assert.equal(approved.querySelector('.idv-card__required'), null, 'nothing is required once approved');
  assert.equal(approved.querySelectorAll('button').length, 0);

  const rejected = html(<IdentityStatus me={me({ status: 'REJECTED', rejectReason: 'The picture is blurred' })} lang="en" onSendNew={noop} onWithdraw={noop} />);
  assert.ok(rejected.querySelector('.idv-card.is-rejected'));
  assert.match(text(rejected.querySelector('p')), /The picture is blurred/);
  assert.deepEqual([...rejected.querySelectorAll('button')].map((b) => b.className), ['lx-btn lx-btn--primary']);
  assert.match(text(html(<IdentityStatus me={me({ status: 'PENDING', docType: 'PASSPORT' })} lang="bn" onSendNew={noop} onWithdraw={noop} />).querySelector('h2')), /অপেক্ষায়/);
});

test('privacy promises state the real retention period', () => {
  assert.match(text(html(<IdentityPrivacy days={30} lang="en" />).body), /deleted 30 days after approval/);
  assert.match(text(html(<IdentityPrivacy days={0} lang="en" />).body), /deleted as soon as it is approved/);
  assert.match(text(html(<IdentityPrivacy days={7} lang="bn" />).body), /৭ দিন|7 দিন/);
  assert.match(text(html(<IdentityPrivacy days={30} lang="en" />).body), /last four characters/);
});

test('review window: compare, approve, or reject with a reason the learner can act on', async () => {
  const dom = new JSDOM('<body><div id="root"></div></body>', { pretendToBeVisual: true, url: 'http://localhost/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement });
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const calls: Array<{ url: string; body: any }> = [];
  (globalThis as any).fetch = async (url: string, init?: { body?: string }) => { calls.push({ url: url.replace(/^.*\/api\/v1/, ''), body: init?.body ? JSON.parse(init.body) : null }); return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } }); };
  Object.defineProperty(globalThis, 'localStorage', { value: dom.window.localStorage, configurable: true });
  dom.window.localStorage.setItem('yhap_lang', 'en'); // the reviewer reads English
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { LangProvider } = await import('../src/lib/i18n');
  const { ReviewModal, REJECT_REASONS } = await import('../src/components/admin/IdentityReview');

  const item: any = {
    id: 'idv-1', status: 'PENDING', docType: 'NATIONAL_ID', docLast4: '4821', submittedAt: '2026-11-20T10:00:00Z', reviewedAt: null, rejectReason: null, reviewedBy: null, hasFile: true,
    learner: { id: 'u1', fullName: 'Nusrat Jahan', dateOfBirth: '2008-03-01T00:00:00.000Z', ageWhenSubmitted: 18, sex: 'FEMALE', institution: 'Sylhet Govt. College', division: { nameBn: 'সিলেট', nameEn: 'Sylhet' }, district: { nameBn: 'সিলেট', nameEn: 'Sylhet' } },
  };
  const done: boolean[] = [];
  const root = createRoot(document.getElementById('root')!);
  const q = (s: string) => document.querySelector(s) as HTMLElement | null;
  const click = (el: Element | null) => act(async () => { el!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true })); });
  const btn = (label: RegExp) => [...document.querySelectorAll('button')].find((b) => label.test(text(b))) ?? null;
  await act(async () => root.render(<LangProvider><ReviewModal item={item} onClose={() => {}} onDone={(a) => done.push(a)} /></LangProvider>));

  assert.equal(q('.idr__stage img')!.getAttribute('src'), '/api/v1/admin/identity/idv-1/file');
  assert.equal(text(q('.idr__side h3')), 'Nusrat Jahan');
  assert.match(text(q('.idr__facts')), /1 March 2008.*18/);
  assert.match(text(q('.idr__facts')), /Sylhet Govt\. College/);
  assert.match(text(q('.idr__facts')), /National ID · …4821/);
  await click(btn(/Rotate right|⟳/));
  assert.match(q('.idr__stage img')!.style.transform, /rotate\(90deg\) scale\(1\)/);
  await click(btn(/Zoom in|＋/));
  assert.match(q('.idr__stage img')!.style.transform, /scale\(1\.5\)/);
  await click(btn(/Reset|রিসেট/));
  assert.match(q('.idr__stage img')!.style.transform, /rotate\(0deg\) scale\(1\)/);

  // rejecting needs a reason
  await click(btn(/Reject…|বাতিল…/));
  const reject = btn(/^Reject$|^বাতিল করুন$/) as HTMLButtonElement;
  assert.ok(reject.disabled, 'no reason yet');
  assert.equal(document.querySelectorAll('input[name="reason"]').length, REJECT_REASONS.length);
  await click(document.querySelectorAll('input[name="reason"]')[1]);
  assert.ok(!(btn(/^Reject$|^বাতিল করুন$/) as HTMLButtonElement).disabled);
  await click(btn(/^Reject$|^বাতিল করুন$/));
  assert.deepEqual(calls[0], { url: '/admin/identity/idv-1/reject', body: { reason: REJECT_REASONS[1] } });
  assert.deepEqual(done, [false]);

  // approving sends nothing but the decision
  await act(async () => root.render(<LangProvider><ReviewModal item={{ ...item, id: 'idv-2' }} onClose={() => {}} onDone={(a) => done.push(a)} /></LangProvider>));
  await click(btn(/Approve|অনুমোদন/));
  assert.deepEqual(calls[1], { url: '/admin/identity/idv-2/approve', body: {} });
  assert.deepEqual(done, [false, true]);

  // a decided submission only shows the outcome, and a deleted picture says so
  await act(async () => root.render(<LangProvider><ReviewModal item={{ ...item, id: 'idv-3', status: 'APPROVED', hasFile: false, reviewedBy: 'Coordinator person' }} onClose={() => {}} onDone={() => {}} /></LangProvider>));
  assert.match(text(q('.idr__gone')), /deleted|মুছে/);
  assert.equal(btn(/Approve|অনুমোদন/), null);
  assert.match(text(q('.idr__side p:last-of-type')), /Approved|অনুমোদিত/);
  assert.equal(calls.length, 2, 'viewing sends no decision');
  await act(async () => root.unmount());
});
