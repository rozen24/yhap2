'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Alert, Badge, Spinner } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

type Tone = 'blue' | 'green' | 'pink' | 'purple' | 'amber';

function useFormat() {
  const { lang } = useLang();
  const nf = new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US');
  const rtf = new Intl.RelativeTimeFormat(lang === 'bn' ? 'bn' : 'en', { numeric: 'auto' });
  return {
    n: (v: number | null | undefined) => (v === null || v === undefined ? '–' : nf.format(v)),
    ago: (iso?: string | null) => {
      if (!iso) return '–';
      const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
      const abs = Math.abs(s);
      if (abs < 60) return rtf.format(Math.round(s), 'second');
      if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
      if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
      return rtf.format(Math.round(s / 86400), 'day');
    },
  };
}

function Tile({ icon, value, label, href, tone }: { icon: string; value: string; label: string; href?: string; tone: Tone }) {
  const inner = (<><span className={`ov-tile__icon ov-${tone}`} aria-hidden>{icon}</span><span><b>{value}</b><small>{label}</small></span></>);
  return href ? <Link href={href} className="ov-tile">{inner}</Link> : <div className="ov-tile">{inner}</div>;
}

function Panel({ id, title, href, linkText, children }: { id?: string; title: string; href?: string; linkText?: string; children: ReactNode }) {
  return (
    <section className="ov-panel" aria-labelledby={id ? `ovw-${id}` : undefined}>
      <header><h2 id={id ? `ovw-${id}` : undefined}>{title}</h2>{href ? <Link href={href}>{linkText ?? 'Open'} →</Link> : null}</header>
      {children}
    </section>
  );
}

function Bars({ rows, tone = 'blue' }: { rows: Array<{ label: string; value: number | null | undefined }>; tone?: Tone }) {
  const f = useFormat();
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
  return (
    <div className="ov-bars">
      {rows.map((r) => (
        <div className="ov-bar" key={r.label}>
          <span className="ov-bar__label">{r.label}</span>
          <span className="ov-bar__track"><i className={`ov-${tone}`} style={{ width: `${((r.value ?? 0) / max) * 100}%` }} /></span>
          <b>{f.n(r.value)}</b>
        </div>
      ))}
    </div>
  );
}

function Meter({ value, max, label, format }: { value: number; max: number; label: string; format: (value: number) => string }) {
  const current = Math.max(0, Math.min(value, max));
  const percent = max > 0 ? (current / max) * 100 : 0;
  return (
    <div className="ov-meter">
      <div className="ov-meter__label"><span>{label}</span><b>{format(value)} / {format(max)}</b></div>
      <div className="ov-meter__track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={current}>
        <i style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <p className="y-muted">–</p>;
  const w = 320; const h = 90; const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 8 - (v / max) * (h - 20)}`);
  return (
    <svg className="ov-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="trend">
      <polygon points={`0,${h} ${pts.join(' ')} ${w},${h}`} />
      <polyline points={pts.join(' ')} />
    </svg>
  );
}

const Lines = ({ rows }: { rows: Array<[string, ReactNode]> }) => <dl className="ov-lines">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;

export default function Overview() {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const f = useFormat();
  const ov = useApi<any>('/admin/overview');
  const o = ov.data;
  const name = (x: { nameBn?: string; nameEn?: string } | null | undefined) => (x ? (lang === 'bn' ? x.nameBn : x.nameEn) ?? x.nameEn ?? '' : '');
  const L = o?.learners;
  const C = o?.content;
  const funnelLabels: Record<string, [string, string]> = { registered: ['নিবন্ধিত', 'Registered'], verified: ['যাচাইকৃত', 'Verified'], started: ['শুরু করেছে', 'Started learning'], completed: ['কোর্স শেষ', 'Completed'], passed: ['উত্তীর্ণ', 'Passed'], certified: ['সনদপ্রাপ্ত', 'Certified'] };
  const sexLabel: Record<string, [string, string]> = { MALE: ['পুরুষ', 'Male'], FEMALE: ['নারী', 'Female'], OTHER: ['অন্যান্য', 'Other'], UNKNOWN: ['অজানা', 'Unknown'] };
  const statusLabel = (s: string) => ({ PUBLISHED: t('প্রকাশিত', 'Published'), DRAFT: t('খসড়া', 'Draft'), IN_REVIEW: t('পর্যালোচনায়', 'In review'), ARCHIVED: t('আর্কাইভ', 'Archived') } as Record<string, string>)[s] ?? s;

  return (
    <>
      <h1>{t('ওভারভিউ', 'Overview')}</h1>
      <p className="sub">{t(`স্বাগতম, ${user?.fullName ?? ''}। LMS-এর সব তথ্য এক নজরে।`, `Welcome back, ${user?.fullName ?? ''}. Everything the LMS holds, in one place.`)}</p>
      <Alert>{ov.error}</Alert>
      {!o ? <Spinner /> : (
        <>
          <div className="ov-tiles">
            {L ? <Tile icon="👥" tone="blue" value={f.n(L.funnel.registered)} label={t('নিবন্ধিত তরুণ', 'Registered learners')} href="/admin/analytics" /> : null}
            {L ? <Tile icon="🎓" tone="purple" value={f.n(L.funnel.certified)} label={t('সনদপ্রাপ্ত', 'Certified ambassadors')} href="/admin/analytics" /> : null}
            {C ? <Tile icon="📚" tone="green" value={`${f.n(C.lessons.PUBLISHED ?? 0)}`} label={t('প্রকাশিত পাঠ', 'Published lessons')} href="/admin/content" /> : null}
            {C ? <Tile icon="📘" tone="blue" value={f.n(C.modules.PUBLISHED ?? 0)} label={t('প্রকাশিত মডিউল', 'Published modules')} href="/admin/content" /> : null}
            {o.identity ? <Tile icon="🪪" tone="amber" value={f.n(o.identity.pending)} label={t('পরিচয় যাচাইয়ের অপেক্ষায়', 'IDs waiting for review')} href="/admin/identity" /> : null}
            {o.certificates ? <Tile icon="🏅" tone="pink" value={f.n(o.certificates.valid)} label={t('বৈধ সনদ', 'Valid certificates')} href="/admin/certificates" /> : null}
            {o.home ? <Tile icon="🏠" tone="blue" value={`${f.n(o.home.sections.visible)} / ${f.n(o.home.sections.total)}`} label={t('হোম পেজের সেকশন (দৃশ্যমান)', 'Home page sections (visible)')} href="/admin/home" /> : null}
            {C ? <Tile icon="📝" tone="amber" value={`${f.n(C.quizzes.PUBLISHED ?? 0)} / ${f.n(C.quizzes.modulesPublished)}`} label={t('প্রকাশিত মডিউল কুইজ', 'Published module quizzes')} href="/admin/assessments" /> : null}
          </div>

          <div className="ov-grid">
            {L ? (
              <Panel title={t('শিক্ষার্থীর যাত্রা', 'Learner journey')} href="/admin/analytics" linkText={t('বিশ্লেষণ', 'Analytics')}>
                {L.scopedToRegion ? <p className="y-muted">{t('আপনার অঞ্চলের সংখ্যা দেখানো হচ্ছে।', 'Showing numbers for your region.')}</p> : null}
                <Bars rows={Object.keys(funnelLabels).map((k) => ({ label: funnelLabels[k][lang === 'bn' ? 0 : 1], value: L.funnel[k] }))} />
              </Panel>
            ) : null}
            {L ? (
              <Panel title={t('মাসভিত্তিক নিবন্ধন', 'Registrations by month')} href="/admin/analytics" linkText={t('বিশ্লেষণ', 'Analytics')}>
                <Spark values={L.trend.map((x: any) => x.registered ?? 0)} />
                <Lines rows={[[t('গত ১২ মাসে', 'Last 12 months'), f.n(L.trend.reduce((a: number, x: any) => a + (x.registered ?? 0), 0))], [t('সনদ (১২ মাসে)', 'Certified (12 months)'), f.n(L.trend.reduce((a: number, x: any) => a + (x.certified ?? 0), 0))]]} />
              </Panel>
            ) : null}
            {L ? (
              <Panel title={t('কারা শিখছে', 'Who is learning')} href="/admin/analytics" linkText={t('বিশ্লেষণ', 'Analytics')}>
                <h3>{t('লিঙ্গ', 'By sex')}</h3>
                <Bars tone="pink" rows={L.bySex.map((r: any) => ({ label: sexLabel[r.key]?.[lang === 'bn' ? 0 : 1] ?? r.key, value: r.registered }))} />
                <h3>{t('বয়স', 'By age group')}</h3>
                <Bars tone="green" rows={L.byAgeGroup.map((r: any) => ({ label: r.key, value: r.registered }))} />
                <h3>{t('শীর্ষ বিভাগ', 'Top divisions')}</h3>
                <Bars tone="amber" rows={L.topDivisions.map((r: any) => ({ label: name(r), value: r.registered }))} />
              </Panel>
            ) : null}
            {o.learning ? (
              <Panel title={t('শেখার কার্যক্রম', 'Learning activity')}>
                <Lines rows={[
                  [t('সম্পন্ন পাঠ (মোট)', 'Lessons completed (all time)'), f.n(o.learning.lessonCompletions)],
                  [t('সম্পন্ন পাঠ (৭ দিনে)', 'Lessons completed (7 days)'), f.n(o.learning.lessonCompletionsLast7Days)],
                  [t('মডিউল কুইজ চেষ্টা', 'Module quiz attempts'), f.n(o.learning.moduleQuiz.attempts)],
                  [t('মডিউল কুইজে পাসের হার', 'Module quiz pass rate'), o.learning.moduleQuiz.passRate === null ? '–' : `${f.n(o.learning.moduleQuiz.passRate)}%`],
                  [t('চূড়ান্ত মূল্যায়ন চেষ্টা', 'Final assessment attempts'), f.n(o.learning.finalAssessment.attempts)],
                  [t('চূড়ান্ত মূল্যায়নে পাসের হার', 'Final assessment pass rate'), o.learning.finalAssessment.passRate === null ? '–' : `${f.n(o.learning.finalAssessment.passRate)}%`],
                ]} />
              </Panel>
            ) : null}
            {C ? (
              <Panel id="content" title={t('কোর্স কনটেন্ট', 'Course content')} href="/admin/content" linkText={t('কনটেন্ট', 'Content')}>
                <h3>{t('পাঠ', 'Lessons')}</h3>
                <p className="ov-chips">{Object.entries(C.lessons).map(([k, v]) => <Badge key={k} tone={k === 'PUBLISHED' ? 'green' : k === 'DRAFT' ? 'yellow' : 'blue'}>{statusLabel(k)}: {f.n(v as number)}</Badge>)}</p>
                <h3>{t('মডিউল', 'Modules')}</h3>
                <p className="ov-chips">{Object.entries(C.modules).map(([k, v]) => <Badge key={k} tone={k === 'PUBLISHED' ? 'green' : 'yellow'}>{statusLabel(k)}: {f.n(v as number)}</Badge>)}</p>
                <Lines rows={[
                  [t('মোট পাঠ', 'Lessons in total'), f.n(Object.values(C.lessons).reduce((a: number, v: unknown) => a + Number(v), 0))],
                  [t('ছবি', 'Images'), f.n(C.images)],
                ]} />
              </Panel>
            ) : null}
            {C ? (
              <Panel id="quizzes" title={t('কুইজ ও মূল্যায়ন', 'Quizzes & assessments')} href="/admin/assessments" linkText={t('কুইজ', 'Quizzes')}>
                <Meter value={C.quizzes.modulesWithPublishedQuiz} max={C.quizzes.modulesPublished} label={t('প্রকাশিত কুইজসহ মডিউল', 'Modules with a published quiz')} format={f.n} />
                <h3>{t('মডিউল কুইজ', 'Module quizzes')}</h3>
                <p className="ov-chips">
                  <Badge tone="green">{statusLabel('PUBLISHED')}: {f.n(C.quizzes.PUBLISHED ?? 0)}</Badge>
                  <Badge tone="yellow">{statusLabel('DRAFT')}: {f.n(C.quizzes.DRAFT ?? 0)}</Badge>
                </p>
                <h3>{t('চূড়ান্ত মূল্যায়ন', 'Final assessment')}</h3>
                <p className="ov-chips">
                  {Object.keys(C.finalAssessment).length
                    ? Object.entries(C.finalAssessment).map(([k, v]) => <Badge key={k} tone={k === 'PUBLISHED' ? 'green' : 'yellow'}>{statusLabel(k)}: {f.n(v as number)}</Badge>)
                    : <Badge tone="red">{t('তৈরি হয়নি', 'Not created')}</Badge>}
                </p>
                <Lines rows={[
                  [t('মোট প্রশ্ন', 'Questions written'), f.n(C.quizzes.questions)],
                  [t('কুইজ ছাড়া মডিউল', 'Modules without a quiz'), <Badge key="m" tone={C.quizzes.modulesPublished > C.quizzes.modulesWithPublishedQuiz ? 'yellow' : 'green'}>{f.n(Math.max(0, C.quizzes.modulesPublished - C.quizzes.modulesWithPublishedQuiz))}</Badge>],
                ]} />
              </Panel>
            ) : null}
            {o.certificates ? (
              <Panel title={t('সনদ', 'Certificates')} href="/admin/certificates" linkText={t('সনদসমূহ', 'Certificates')}>
                <Lines rows={[[t('মোট ইস্যু', 'Issued in total'), f.n(o.certificates.total)], [t('বৈধ', 'Valid'), f.n(o.certificates.valid)], [t('মেয়াদোত্তীর্ণ', 'Expired'), f.n(o.certificates.expired)], [t('বাতিল', 'Revoked'), f.n(o.certificates.revoked)], [t('সমাপ্তি সনদ', 'Completion certificates'), f.n(o.certificates.completion)], [t('চূড়ান্ত সনদ', 'Final certificates'), f.n(o.certificates.final)], [t('গত ৩০ দিনে', 'Last 30 days'), f.n(o.certificates.last30Days)]]} />
              </Panel>
            ) : null}
            {o.users ? (
              <Panel title={t('ব্যবহারকারী ও কর্মী', 'People')} href="/admin/users" linkText={t('ব্যবহারকারী', 'Users')}>
                <Lines rows={[[t('শিক্ষার্থী', 'Learners'), f.n(o.users.learners)], [t('যাচাই বাকি', 'Waiting for verification'), f.n(o.users.pending)], [t('স্থগিত', 'Suspended'), f.n(o.users.suspended)], [t('নতুন (৭ দিনে)', 'New in 7 days'), f.n(o.users.newLast7Days)], [t('নতুন (৩০ দিনে)', 'New in 30 days'), f.n(o.users.newLast30Days)]]} />
                <h3>{t('কর্মী (ভূমিকা অনুযায়ী)', 'Staff by role')}</h3>
                <Bars tone="purple" rows={o.users.staff.map((s: any) => ({ label: s.name, value: s.people }))} />
              </Panel>
            ) : null}
            {o.home ? (
              <Panel title={t('হোম পেজ', 'Home page')} href="/admin/home" linkText={t('সম্পাদনা', 'Edit')}>
                <Lines rows={[[t('সেকশন (দৃশ্যমান / লুকানো)', 'Sections (visible / hidden)'), `${f.n(o.home.sections.visible)} / ${f.n(o.home.sections.hidden)}`], [t('ফুটার ব্লক', 'Footer blocks'), f.n(o.home.footerBlocks)], [t('আইটেম (কার্ড, ধাপ, লোগো…)', 'Items (cards, steps, logos…)'), f.n(o.home.items)], [t('লোগো', 'Logos'), f.n(o.home.logos)], [t('হেডার / ফুটার লিংক', 'Header / footer links'), `${f.n(o.home.menu.header)} / ${f.n(o.home.menu.footer)}`], [t('সর্বশেষ সম্পাদনা', 'Last edited'), f.ago(o.home.lastEditedAt)], [t('অপ্রকাশিত পরিবর্তন', 'Unpublished changes'), <Badge key="u" tone={o.home.unpublished ? 'yellow' : 'green'}>{o.home.unpublished ? t('আছে', 'Yes: publish them') : t('নেই', 'None')}</Badge>], [t('সর্বশেষ প্রকাশ', 'Last published'), `${f.ago(o.home.publishedAt)}${o.home.publishedBy ? ` · ${o.home.publishedBy}` : ''}`]]} />
                <p className="ov-chips">{Object.entries(o.home.sections.byType).map(([k, v]) => <Badge key={k} tone="blue">{k.replace('_', ' ').toLowerCase()}: {v as number}</Badge>)}</p>
                <a className="y-btn y-btn--soft y-btn--sm" href="/" target="_blank" rel="noreferrer">{t('সাইট দেখুন', 'View the site')} ↗</a>
              </Panel>
            ) : null}
            {o.recent?.registrations ? (
              <Panel title={t('সাম্প্রতিক নিবন্ধন', 'Latest registrations')} href="/admin/users" linkText={t('সব', 'All')}>
                <ul className="ov-feed">{o.recent.registrations.map((r: any) => <li key={r.id}><b>{r.name}</b><span>{name(r.division) || '–'} · {f.ago(r.at)}</span></li>)}</ul>
                {!o.recent.registrations.length ? <p className="y-muted">{t('এখনও কেউ নিবন্ধন করেনি।', 'No registrations yet.')}</p> : null}
              </Panel>
            ) : null}
            {o.recent?.certificates ? (
              <Panel title={t('সাম্প্রতিক সনদ', 'Latest certificates')} href="/admin/certificates" linkText={t('সব', 'All')}>
                <ul className="ov-feed">{o.recent.certificates.map((r: any) => <li key={r.id}><b>{r.holder || r.serial}</b><span>{r.serial} · {f.ago(r.at)}</span></li>)}</ul>
                {!o.recent.certificates.length ? <p className="y-muted">{t('এখনও কোনো সনদ ইস্যু হয়নি।', 'No certificates yet.')}</p> : null}
              </Panel>
            ) : null}
            {o.recent?.audit ? (
              <Panel title={t('সাম্প্রতিক কার্যক্রম', 'Latest activity')} href="/admin/audit" linkText={t('অডিট লগ', 'Audit log')}>
                <ul className="ov-feed">{o.recent.audit.map((r: any) => <li key={r.id}><b>{r.action}</b><span>{r.actor ?? t('সিস্টেম', 'system')} · {f.ago(r.at)}</span></li>)}</ul>
              </Panel>
            ) : null}
            <Panel title={t('সিস্টেম', 'System')}>
              <Lines rows={[[t('ডাটাবেস', 'Database'), <Badge key="db" tone={o.system.database === 'ok' ? 'green' : 'red'}>{o.system.database === 'ok' ? t('চালু', 'Working') : t('সমস্যা', 'Problem')}</Badge>], [t('পরিবেশ', 'Environment'), o.system.environment], [t('চলছে', 'Running for'), `${Math.floor(o.system.uptimeSeconds / 3600)}h ${Math.floor((o.system.uptimeSeconds % 3600) / 60)}m`], [t('আপনার ভূমিকা', 'Your role'), o.me.roles.join(', ')]]} />
              <p className="y-muted">{t('এই পাতার প্রতিটি ব্লক আপনার ভূমিকার অনুমতি অনুযায়ী দেখানো হয়।', 'Each block on this page appears only if your role allows it.')}</p>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
