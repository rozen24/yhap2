'use client';
import Link from 'next/link';
import { useState } from 'react';
import { BarChart, DoughnutChart, LineChart } from '@/components/charts';
import { GeoSelect } from '@/components/GeoSelect';
import { Alert, Button, Card, Field, Spinner } from '@/components/ui';
import { api, errorText, toQuery } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import { useFmt, useLang } from '@/lib/i18n';
import type { Dashboard, FunnelCounts } from '@/lib/types';

const STAGES: [keyof FunnelCounts, string, string][] = [
  ['registered', 'নিবন্ধিত', 'Registered'], ['verified', 'ফোন যাচাই', 'Phone verified'], ['started', 'শেখা শুরু', 'Started learning'],
  ['completed', 'কোর্স সম্পন্ন', 'Completed course'], ['passed', 'মূল্যায়নে উত্তীর্ণ', 'Passed assessment'], ['certified', 'সনদপ্রাপ্ত', 'Certified'],
];

export default function AdminDashboard() {
  const { t, lang } = useLang();
  const f = useFmt();
  const { can } = useAuth();
  const [flt, setFlt] = useState({ divisionId: null as number | null, districtId: null as number | null, sex: '', ageGroup: '', from: '', to: '' });
  const query = { divisionId: flt.divisionId, districtId: flt.districtId, sex: flt.sex, ageGroup: flt.ageGroup, from: flt.from, to: flt.to };
  const { data, error, loading } = useApi<Dashboard>(can('report.view') ? '/admin/stats/dashboard' : null, { query }, [JSON.stringify(query)]);
  const [msg, setMsg] = useState<string | null>(null);

  if (!can('report.view')) {
    return (<><h1>{t('স্বাগতম', 'Welcome')}</h1><p className="sub">{t('বাম মেনু থেকে আপনার কাজের জায়গা বেছে নিন।', 'Pick your workspace from the menu on the left.')}</p><Link className="y-btn y-btn--primary" href="/admin/content">{t('কোর্স কনটেন্ট', 'Course content')}</Link></>);
  }
  const name = (x: { nameBn?: string; nameEn?: string }) => (lang === 'bn' ? x.nameBn : x.nameEn) ?? '';
  const sexName: Record<string, string> = { MALE: t('পুরুষ', 'Male'), FEMALE: t('নারী', 'Female'), OTHER: t('অন্যান্য', 'Other'), UNKNOWN: t('অজানা', 'Unknown') };
  const ageName = (k: string) => (k === 'unknown' ? t('অজানা', 'Unknown') : `${k.replace('-', '–')}`);
  const month = (m: string) => new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', { month: 'short', year: '2-digit' }).format(new Date(`${m}-01T00:00:00Z`));
  const top = Math.max(1, ...(data ? [data.funnel.registered ?? 0] : [1]));
  const csvHref = `/api/v1/admin/stats/crosstab.csv${toQuery(query)}`;

  return (
    <>
      <h1>{t('কর্মসূচি ড্যাশবোর্ড', 'Programme dashboard')}</h1>
      <p className="sub">{t('বিভাগ, লিঙ্গ ও বয়সভেদে নিবন্ধন থেকে সনদ পর্যন্ত যাত্রা।', 'The journey from registration to certificate, by division, sex and age.')}</p>
      <Card className="" title={t('ফিল্টার', 'Filters')} actions={<>
        {can('report.export') ? <a className="y-btn y-btn--soft y-btn--sm" href={csvHref}>⬇ {t('CSV রিপোর্ট', 'CSV report')}</a> : null}
        {can('stats.refresh') ? <Button variant="ghost" className="y-btn--sm" onClick={async () => { try { await api('/admin/stats/refresh', { body: {} }); setMsg(t('পাবলিক ড্যাশবোর্ড হালনাগাদ হয়েছে।', 'Public dashboard numbers refreshed.')); } catch (e) { setMsg(errorText(e)); } }}>{t('পাবলিক সংখ্যা হালনাগাদ', 'Refresh public numbers')}</Button> : null}
      </>}>
        <div className="adm-filters">
          <GeoSelect any divisionId={flt.divisionId} districtId={flt.districtId} onChange={(g) => setFlt((x) => ({ ...x, ...g }))} />
          <Field label={t('লিঙ্গ', 'Sex')}><select className="y-input" value={flt.sex} onChange={(e) => setFlt({ ...flt, sex: e.target.value })}><option value="">{t('সব', 'All')}</option><option value="FEMALE">{sexName.FEMALE}</option><option value="MALE">{sexName.MALE}</option><option value="OTHER">{sexName.OTHER}</option></select></Field>
          <Field label={t('বয়স', 'Age group')}><select className="y-input" value={flt.ageGroup} onChange={(e) => setFlt({ ...flt, ageGroup: e.target.value })}><option value="">{t('সব', 'All')}</option>{['<10', '10-14', '15-19', '20-24', '25+'].map((a) => <option key={a} value={a}>{ageName(a)}</option>)}</select></Field>
          <Field label={t('নিবন্ধন থেকে', 'Registered from')}><input className="y-input" type="date" value={flt.from} onChange={(e) => setFlt({ ...flt, from: e.target.value })} /></Field>
          <Field label={t('পর্যন্ত', 'to')}><input className="y-input" type="date" value={flt.to} onChange={(e) => setFlt({ ...flt, to: e.target.value })} /></Field>
        </div>
      </Card>
      {msg ? <div style={{ marginTop: 12 }}><Alert kind="info">{msg}</Alert></div> : null}
      {loading && !data ? <Spinner /> : null}
      <Alert>{error}</Alert>
      {data ? (
        <div className="y-stack" style={{ marginTop: 14 }}>
          <Card title={t('যাত্রার ধাপ (ফানেল)', 'Learner journey (funnel)')}>
            <div className="adm-funnel">
              {STAGES.map(([key, bn, en], i) => {
                const v = data.funnel[key];
                const prev = i ? data.funnel[STAGES[i - 1][0]] : null;
                return (
                  <div className="adm-funnel__row" key={key}>
                    <span>{t(bn, en)}</span>
                    <div className="adm-funnel__bar"><i style={{ width: `${((v ?? 0) / top) * 100}%` }} /></div>
                    <div className="adm-funnel__n">{f.n(v)}{prev ? <small>{prev ? f.pct(((v ?? 0) / prev) * 100) : ''} {t('আগের ধাপ থেকে', 'of previous')}</small> : null}</div>
                  </div>
                );
              })}
            </div>
            {data.suppressedBelow ? <p className="y-muted" style={{ marginBottom: 0 }}>{t(`গোপনীয়তার জন্য ${data.suppressedBelow}-এর কম সংখ্যা ফাঁকা দেখানো হয়।`, `Groups smaller than ${data.suppressedBelow} are hidden for privacy.`)}</p> : null}
          </Card>
          <div className="y-grid y-grid--2">
            <Card title={t('বিভাগভিত্তিক', 'By division')}><BarChart horizontal height={300} labels={data.byDivision.map(name)} series={[{ label: t('নিবন্ধিত', 'Registered'), data: data.byDivision.map((d) => d.registered) }, { label: t('সনদপ্রাপ্ত', 'Certified'), data: data.byDivision.map((d) => d.certified), color: '#2ecc71' }]} /></Card>
            <Card title={t('মাসভিত্তিক প্রবণতা', 'Monthly trend')}><LineChart height={300} labels={data.trend.map((x) => month(x.month))} series={[{ label: t('নিবন্ধিত', 'Registered'), data: data.trend.map((x) => x.registered) }, { label: t('সনদপ্রাপ্ত', 'Certified'), data: data.trend.map((x) => x.certified), color: '#2ecc71' }]} /></Card>
            <Card title={t('লিঙ্গভেদে', 'By sex')}><DoughnutChart labels={data.bySex.map((x) => sexName[x.key ?? ''] ?? x.key ?? '')} data={data.bySex.map((x) => x.registered)} /></Card>
            <Card title={t('বয়সভেদে', 'By age group')}><BarChart height={240} labels={data.byAgeGroup.map((x) => ageName(x.key ?? ''))} series={[{ label: t('নিবন্ধিত', 'Registered'), data: data.byAgeGroup.map((x) => x.registered) }, { label: t('সনদপ্রাপ্ত', 'Certified'), data: data.byAgeGroup.map((x) => x.certified), color: '#2ecc71' }]} /></Card>
          </div>
          {flt.divisionId ? (
            <Card title={t('জেলাভিত্তিক', 'By district')}>
              <div className="y-table-wrap"><table className="y-table"><thead><tr><th>{t('জেলা', 'District')}</th>{STAGES.map(([k, bn, en]) => <th key={k} className="num">{t(bn, en)}</th>)}</tr></thead>
                <tbody>{data.byDistrict.map((d) => <tr key={d.id}><td>{name(d)}</td>{STAGES.map(([k]) => <td key={k} className="num">{f.n(d[k])}</td>)}</tr>)}</tbody></table></div>
            </Card>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
