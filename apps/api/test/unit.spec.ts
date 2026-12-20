import { ageGroupOf, ageInYears } from '../src/common/age';
import { sanitizeLessonHtml } from '../src/common/html';
import { maskEmail, maskPhone, normalizeBdPhone } from '../src/common/phone';
import { seededShuffle } from '../src/common/util';
import { renderCertificateHtml, DEFAULT_ISSUER } from '../src/certificates/certificate.template';

describe('phone numbers', () => {
  it.each([
    ['01712345678', '+8801712345678'], ['+8801712345678', '+8801712345678'], ['8801712345678', '+8801712345678'],
    ['০১৭১২-৩৪৫ ৬৭৮', '+8801712345678'], [' 01912345678 ', '+8801912345678'], ['1712345678', '+8801712345678'],
  ])('normalises %s', (input, expected) => expect(normalizeBdPhone(input)).toBe(expected));
  it.each(['0121234567', '+8801212345678', '017123', 'abc', ''])('rejects %s', (v) => expect(normalizeBdPhone(v)).toBeNull());
  it('masks personal details', () => {
    expect(maskPhone('+8801712345678')).toBe('+88017*****678');
    expect(maskEmail('rozen@example.com')).toBe('r***@example.com');
  });
});

describe('age groups', () => {
  const now = new Date('2026-10-06T00:00:00Z');
  it.each([['2016-10-07', '<10'], ['2016-10-06', '10-14'], ['2011-10-07', '10-14'], ['2011-10-06', '15-19'], ['2006-10-06', '20-24'], ['2001-10-06', '25+']])(
    'born %s is %s', (dob, group) => expect(ageGroupOf(new Date(dob + 'T00:00:00Z'), now)).toBe(group));
  it('handles missing dates and birthdays', () => {
    expect(ageGroupOf(null)).toBe('unknown');
    expect(ageInYears(new Date('2000-10-07T00:00:00Z'), now)).toBe(25);
    expect(ageInYears(new Date('2000-10-06T00:00:00Z'), now)).toBe(26);
  });
});

describe('lesson HTML sanitiser', () => {
  it('removes scripts, handlers, iframes and style blocks but keeps lesson markup', () => {
    const out = sanitizeLessonHtml(
      '<div class="card" style="color:red;position:fixed"><h2 class="bn">শিরোনাম</h2><script>alert(1)</script><img src="/images/a.png" onerror="x()" alt="a">' +
      '<a href="javascript:alert(1)">x</a><iframe src="https://evil"></iframe><style>body{display:none}</style><table><tr><td colspan="2">1</td></tr></table>' +
      '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg></div>');
    expect(out).toContain('class="card"');
    expect(out).toContain('শিরোনাম');
    expect(out).toContain('<img src="/images/a.png" alt="a" />');
    expect(out).toContain('colspan="2"');
    expect(out).toContain('<circle');
    expect(out).not.toMatch(/script|onerror|iframe|<style|javascript:|position/i);
  });
});

describe('quiz shuffling', () => {
  it('is stable for the same seed and differs between seeds', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(seededShuffle(items, 'a')).toEqual(seededShuffle(items, 'a'));
    expect(seededShuffle(items, 'a')).not.toEqual(seededShuffle(items, 'b'));
    expect([...seededShuffle(items, 'a')].sort()).toEqual(items);
  });
});

describe('certificate template', () => {
  it('escapes names and shows serial, QR and both languages', () => {
    const html = renderCertificateHtml({
      serial: 'YHAP-2026-000001', type: 'FINAL', holderName: '<b>Rima</b> & "Co"', courseTitleBn: 'কোর্স', courseTitleEn: 'Course',
      issuedAt: new Date('2026-10-06T00:00:00Z'), expiresAt: new Date('2028-10-06T00:00:00Z'), verifyUrl: 'https://x.org/verify/ABC', qrSvg: '<svg></svg>', issuer: DEFAULT_ISSUER,
    }, '/*fonts*/');
    expect(html).toContain('YHAP-2026-000001');
    expect(html).toContain('&lt;b&gt;Rima&lt;/b&gt; &amp; &quot;Co&quot;');
    expect(html).not.toContain('<b>Rima</b>');
    expect(html).toContain('যুব স্বাস্থ্য দূত সনদ');
    expect(html).toContain('Young Health Ambassador Certificate');
    expect(html).toContain('x.org/verify/ABC');
  });
});
