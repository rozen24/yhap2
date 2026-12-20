'use client';
import { useState, type FormEvent } from 'react';
import { GeoSelect } from '@/components/GeoSelect';
import { Alert, Badge, Button, Card, Empty, Field, Modal, Pager, Spinner } from '@/components/ui';
import { api, toQuery } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/hooks';
import { useFmt, useLang } from '@/lib/i18n';
import type { GeoUnit, Paged } from '@/lib/types';

interface Row { id: string; fullName: string; phone: string; email: string | null; sex: string | null; age: number | null; ageGroup: string; status: string; createdAt: string; division: GeoUnit | null; district: GeoUnit | null; roles: string[]; enrollment: { status: string; completedLessons: number } | null }
interface Detail extends Omit<Row, 'roles'> { institution: string | null; guardianPhone: string | null; lastLoginAt: string | null; roles: { id: number; scopeType: string; role: { key: string; name: string }; scopeGeo: GeoUnit | null }[]; enrollments: { id: string; status: string; completedLessons: number; course: { titleEn: string; titleBn: string } }[]; certificates: { id: string; serial: string; type: string; status: string }[] }
interface RoleDef { key: string; name: string; scopable: boolean; privileged: boolean }

const STATUS_TONE: Record<string, 'green' | 'yellow' | 'red'> = { ACTIVE: 'green', PENDING: 'yellow', SUSPENDED: 'red' };

export default function UsersPage() {
  const { t, lang } = useLang();
  const f = useFmt();
  const { can } = useAuth();
  const [flt, setFlt] = useState({ search: '', divisionId: null as number | null, districtId: null as number | null, sex: '', ageGroup: '', status: '', role: '' });
  const [page, setPage] = useState(1);
  const query = { ...flt, page, limit: 20 };
  const list = useApi<Paged<Row> & { canViewPii: boolean }>('/admin/users', { query }, [JSON.stringify(query)]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const name = (g: GeoUnit | null) => (g ? (lang === 'bn' ? g.nameBn : g.nameEn) : '–');
  const set = (patch: Partial<typeof flt>) => { setFlt((x) => ({ ...x, ...patch })); setPage(1); };

  return (
    <>
      <h1>{t('ব্যবহারকারী', 'Users')}</h1>
      <p className="sub">{t('শিক্ষার্থী ও কর্মীদের তালিকা। আপনার ভূমিকা অনুযায়ী আপনি শুধু নিজের এলাকার তথ্য দেখতে পারেন।', 'Learners and staff. Depending on your role you may only see your own area.')}</p>
      <Card title={t('খুঁজুন ও ফিল্টার', 'Search & filter')} actions={<>
        {can('user.export') ? <a className="y-btn y-btn--soft y-btn--sm" href={`/api/v1/admin/users/export.csv${toQuery({ ...flt })}`}>⬇ CSV</a> : null}
        {can('user.manage') && can('role.assign') ? <Button className="y-btn--sm" onClick={() => setCreating(true)}>+ {t('কর্মী যোগ করুন', 'Add staff')}</Button> : null}
      </>}>
        <div className="adm-filters">
          <Field label={t('নাম / ফোন / ইমেইল', 'Name / phone / email')}><input className="y-input" value={flt.search} onChange={(e) => set({ search: e.target.value })} /></Field>
          <GeoSelect any divisionId={flt.divisionId} districtId={flt.districtId} onChange={(g) => set(g)} />
          <Field label={t('লিঙ্গ', 'Sex')}><select className="y-input" value={flt.sex} onChange={(e) => set({ sex: e.target.value })}><option value="">{t('সব', 'All')}</option><option value="FEMALE">{t('নারী', 'Female')}</option><option value="MALE">{t('পুরুষ', 'Male')}</option><option value="OTHER">{t('অন্যান্য', 'Other')}</option></select></Field>
          <Field label={t('বয়স', 'Age')}><select className="y-input" value={flt.ageGroup} onChange={(e) => set({ ageGroup: e.target.value })}><option value="">{t('সব', 'All')}</option>{['<10', '10-14', '15-19', '20-24', '25+'].map((a) => <option key={a}>{a}</option>)}</select></Field>
          <Field label={t('অবস্থা', 'Status')}><select className="y-input" value={flt.status} onChange={(e) => set({ status: e.target.value })}><option value="">{t('সব', 'All')}</option><option>ACTIVE</option><option>PENDING</option><option>SUSPENDED</option></select></Field>
        </div>
      </Card>
      <div style={{ marginTop: 14 }}>
        <Card>
          {list.loading && !list.data ? <Spinner /> : null}
          <Alert>{list.error}</Alert>
          {list.data ? (
            list.data.items.length ? (
              <div className="y-table-wrap"><table className="y-table"><thead><tr><th>{t('নাম', 'Name')}</th><th>{t('ফোন', 'Phone')}</th><th>{t('লিঙ্গ/বয়স', 'Sex / age')}</th><th>{t('এলাকা', 'Area')}</th><th>{t('অগ্রগতি', 'Progress')}</th><th>{t('অবস্থা', 'Status')}</th></tr></thead>
                <tbody>{list.data.items.map((u) => (
                  <tr key={u.id} style={{ cursor: 'pointer' }} onClick={() => setOpenId(u.id)}>
                    <td><b>{u.fullName}</b>{u.roles.filter((r) => r !== 'LEARNER').map((r) => <span key={r} style={{ marginLeft: 6 }}><Badge tone="blue">{r}</Badge></span>)}</td>
                    <td>{u.phone}</td>
                    <td>{u.sex ? u.sex[0] + u.sex.slice(1).toLowerCase() : '–'} · {u.ageGroup}</td>
                    <td>{name(u.district)}, {name(u.division)}</td>
                    <td>{u.enrollment ? `${u.enrollment.status.toLowerCase()} · ${f.n(u.enrollment.completedLessons)}` : '–'}</td>
                    <td><Badge tone={STATUS_TONE[u.status] ?? 'gray'}>{u.status}</Badge></td>
                  </tr>))}</tbody></table></div>
            ) : <Empty>{t('কোনো ফলাফল নেই।', 'No results.')}</Empty>
          ) : null}
          {list.data ? <Pager page={page} limit={20} total={list.data.total} onPage={setPage} /> : null}
        </Card>
      </div>
      {openId ? <UserModal id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} /> : null}
      {creating ? <StaffModal onClose={() => setCreating(false)} onDone={() => { setCreating(false); list.reload(); }} /> : null}
    </>
  );
}

function UserModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { t, lang } = useLang();
  const f = useFmt();
  const { can } = useAuth();
  const d = useApi<Detail>(`/admin/users/${id}`);
  const roles = useApi<RoleDef[]>(can('role.assign') ? '/admin/roles' : null);
  const act = useAction();
  const [role, setRole] = useState({ roleKey: '', divisionId: null as number | null, districtId: null as number | null, scope: 'GLOBAL' });
  const u = d.data;
  const def = roles.data?.find((r) => r.key === role.roleKey);
  const geoName = (g: GeoUnit | null | undefined) => (g ? (lang === 'bn' ? g.nameBn : g.nameEn) : '–');
  const after = async (fn: () => Promise<unknown>) => { if ((await act.run(async () => { await fn(); return true; })) !== undefined) { d.reload(); onChanged(); } };

  const assign = (e: FormEvent) => {
    e.preventDefault();
    const scopeGeoId = role.scope === 'DISTRICT' ? role.districtId : role.scope === 'DIVISION' ? role.divisionId : undefined;
    void after(() => api(`/admin/users/${id}/roles`, { body: { roleKey: role.roleKey, scopeType: role.scope, scopeGeoId } }));
  };

  return (
    <Modal open wide title={u?.fullName ?? '…'} onClose={onClose}>
      {!u ? <Spinner /> : (
        <div className="y-stack">
          <div className="y-grid y-grid--2">
            <div><b>{t('ফোন', 'Phone')}:</b> {u.phone}<br /><b>{t('ইমেইল', 'Email')}:</b> {u.email ?? '–'}<br /><b>{t('অভিভাবক', 'Guardian')}:</b> {u.guardianPhone ?? '–'}<br /><b>{t('প্রতিষ্ঠান', 'Institution')}:</b> {u.institution ?? '–'}</div>
            <div><b>{t('লিঙ্গ/বয়স', 'Sex / age')}:</b> {u.sex ?? '–'} · {u.age ?? '–'} ({u.ageGroup})<br /><b>{t('এলাকা', 'Area')}:</b> {geoName(u.district)}, {geoName(u.division)}<br /><b>{t('নিবন্ধন', 'Registered')}:</b> {f.dateTime(u.createdAt)}<br /><b>{t('শেষ লগইন', 'Last sign-in')}:</b> {f.dateTime(u.lastLoginAt)}</div>
          </div>
          <div className="y-row"><Badge tone={STATUS_TONE[u.status] ?? 'gray'}>{u.status}</Badge>
            {can('user.manage') && u.status === 'ACTIVE' ? <Button variant="danger" className="y-btn--sm" busy={act.busy} onClick={() => { if (confirm(t('এই অ্যাকাউন্ট স্থগিত করবেন?', 'Suspend this account?'))) void after(() => api(`/admin/users/${id}/status`, { method: 'PATCH', body: { status: 'SUSPENDED' } })); }}>{t('স্থগিত করুন', 'Suspend')}</Button> : null}
            {can('user.manage') && u.status === 'SUSPENDED' ? <Button variant="soft" className="y-btn--sm" busy={act.busy} onClick={() => void after(() => api(`/admin/users/${id}/status`, { method: 'PATCH', body: { status: 'ACTIVE' } }))}>{t('সচল করুন', 'Reactivate')}</Button> : null}
          </div>
          <Alert>{act.error}</Alert>
          <section><h3>{t('অগ্রগতি ও সনদ', 'Progress & certificates')}</h3>
            {u.enrollments.length ? u.enrollments.map((e) => <p key={e.id} style={{ margin: '4px 0' }}>{lang === 'bn' ? e.course.titleBn : e.course.titleEn}: <Badge tone="blue">{e.status}</Badge> · {f.n(e.completedLessons)} {t('পাঠ', 'lessons')}</p>) : <p className="y-muted">{t('এখনও শুরু করেননি।', 'Not started yet.')}</p>}
            {u.certificates.map((c) => <p key={c.id} style={{ margin: '4px 0' }}>🎓 {c.serial} · {c.type} · <Badge tone={c.status === 'VALID' ? 'green' : 'red'}>{c.status}</Badge></p>)}
          </section>
          <section><h3>{t('ভূমিকা', 'Roles')}</h3>
            <div className="y-row">{u.roles.map((r) => (
              <span key={r.id} className="y-badge y-badge--blue">{r.role.name}{r.scopeGeo ? ` · ${geoName(r.scopeGeo)}` : ''}
                {can('role.assign') && r.role.key !== 'LEARNER' ? <button title="Remove" style={{ border: 0, background: 'none', cursor: 'pointer', marginLeft: 6 }} onClick={() => void after(() => api(`/admin/users/${id}/roles/${r.id}`, { method: 'DELETE' }))}>×</button> : null}</span>
            ))}</div>
            {can('role.assign') && roles.data ? (
              <form onSubmit={assign} className="y-stack" style={{ marginTop: 12 }}>
                <div className="y-grid y-grid--2">
                  <Field label={t('ভূমিকা যোগ করুন', 'Add role')}><select className="y-input" value={role.roleKey} onChange={(e) => setRole({ roleKey: e.target.value, divisionId: null, districtId: null, scope: 'GLOBAL' })} required><option value="">–</option>{roles.data.filter((r) => r.key !== 'LEARNER' && (!r.privileged || can('role.manage'))).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></Field>
                  {def?.scopable ? <Field label={t('এলাকা সীমা', 'Limit to area')}><select className="y-input" value={role.scope} onChange={(e) => setRole({ ...role, scope: e.target.value })}><option value="GLOBAL">{t('সারাদেশ', 'Nationwide')}</option><option value="DIVISION">{t('বিভাগ', 'A division')}</option><option value="DISTRICT">{t('জেলা', 'A district')}</option></select></Field> : null}
                </div>
                {def?.scopable && role.scope !== 'GLOBAL' ? <div className="y-grid y-grid--2"><GeoSelect divisionId={role.divisionId} districtId={role.districtId} onChange={(g) => setRole({ ...role, ...g })} required /></div> : null}
                <div><Button type="submit" variant="soft" busy={act.busy} disabled={!role.roleKey}>{t('ভূমিকা দিন', 'Grant role')}</Button></div>
              </form>
            ) : null}
          </section>
        </div>
      )}
    </Modal>
  );
}

function StaffModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t } = useLang();
  const { can } = useAuth();
  const roles = useApi<RoleDef[]>('/admin/roles');
  const act = useAction();
  const [f, setF] = useState({ fullName: '', phone: '', email: '', password: '', roleKey: 'EDITOR' });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await act.run(() => api('/admin/users', { body: { ...f, email: f.email || undefined } }))) onDone();
  };
  return (
    <Modal open title={t('নতুন কর্মী', 'New staff account')} onClose={onClose}>
      <form className="y-stack" onSubmit={submit}>
        <Field label={t('নাম', 'Full name')}><input className="y-input" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} required /></Field>
        <Field label={t('মোবাইল', 'Mobile')}><input className="y-input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" required /></Field>
        <Field label={t('ইমেইল (ঐচ্ছিক)', 'Email (optional)')}><input className="y-input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('শুরুর পাসওয়ার্ড', 'Starting password')} hint={t('কমপক্ষে ৮ অক্ষর, একটি অক্ষর ও একটি সংখ্যা', 'At least 8 characters with a letter and a number')}><input className="y-input" type="text" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={8} /></Field>
        <Field label={t('ভূমিকা', 'Role')}><select className="y-input" value={f.roleKey} onChange={(e) => setF({ ...f, roleKey: e.target.value })}>{roles.data?.filter((r) => r.key !== 'LEARNER' && (!r.privileged || can('role.manage'))).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></Field>
        <p className="y-muted" style={{ margin: 0 }}>{t('এলাকা-সীমিত ভূমিকা (কোঅর্ডিনেটর, বিশ্লেষক) অ্যাকাউন্ট তৈরির পর ব্যবহারকারীর পাতা থেকে যোগ করুন।', 'Area-limited roles (coordinator, analyst) can be added from the user page after the account exists.')}</p>
        <Alert>{act.error}</Alert>
        <Button type="submit" busy={act.busy}>{t('তৈরি করুন', 'Create account')}</Button>
      </form>
    </Modal>
  );
}
