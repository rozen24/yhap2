'use client';
import { useState } from 'react';
import { Alert, Badge, Button, Card, Empty, Field, Modal, Pager, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/hooks';
import { useFmt, useLang } from '@/lib/i18n';
import type { Paged } from '@/lib/types';

interface Row { id: string; serial: string; type: string; status: 'VALID' | 'REVOKED' | 'EXPIRED'; issuedAt: string; expiresAt: string | null; revokedReason: string | null; user: { id: string; fullName: string } }

export default function CertificatesAdmin() {
  const { t } = useLang();
  const f = useFmt();
  const { can } = useAuth();
  const [flt, setFlt] = useState({ search: '', status: '', type: '' });
  const [page, setPage] = useState(1);
  const list = useApi<Paged<Row>>('/admin/certificates', { query: { ...flt, page, limit: 20 } }, [JSON.stringify(flt), page]);
  const [revoking, setRevoking] = useState<Row | null>(null);
  const [reason, setReason] = useState('');
  const act = useAction();
  const revoke = async () => {
    if (revoking && (await act.run(() => api(`/admin/certificates/${revoking.id}/revoke`, { body: { reason } })))) { setRevoking(null); setReason(''); list.reload(); }
  };
  return (
    <>
      <h1>{t('সনদ', 'Certificates')}</h1>
      <p className="sub">{t('ইস্যু করা সব সনদ। ভুলবশত দেওয়া সনদ বাতিল করা যায়; যাচাই পাতায় সঙ্গে সঙ্গে তা দেখা যাবে।', 'Every certificate issued. Revoke one issued in error and the public check page reflects it immediately.')}</p>
      <Card>
        <div className="adm-filters" style={{ marginBottom: 12 }}>
          <Field label={t('খুঁজুন (সিরিয়াল / নাম)', 'Search (serial / name)')}><input className="y-input" value={flt.search} onChange={(e) => { setFlt({ ...flt, search: e.target.value }); setPage(1); }} /></Field>
          <Field label={t('অবস্থা', 'Status')}><select className="y-input" value={flt.status} onChange={(e) => { setFlt({ ...flt, status: e.target.value }); setPage(1); }}><option value="">{t('সব', 'All')}</option><option>VALID</option><option>EXPIRED</option><option>REVOKED</option></select></Field>
          <Field label={t('ধরন', 'Type')}><select className="y-input" value={flt.type} onChange={(e) => { setFlt({ ...flt, type: e.target.value }); setPage(1); }}><option value="">{t('সব', 'All')}</option><option>COMPLETION</option><option>FINAL</option></select></Field>
        </div>
        {list.loading && !list.data ? <Spinner /> : null}
        <Alert>{list.error}</Alert>
        {list.data?.items.length ? (
          <div className="y-table-wrap"><table className="y-table"><thead><tr><th>{t('সিরিয়াল', 'Serial')}</th><th>{t('নাম', 'Holder')}</th><th>{t('ধরন', 'Type')}</th><th>{t('প্রদান', 'Issued')}</th><th>{t('মেয়াদ', 'Expires')}</th><th>{t('অবস্থা', 'Status')}</th><th /></tr></thead>
            <tbody>{list.data.items.map((c) => (
              <tr key={c.id}><td><code>{c.serial}</code></td><td>{c.user.fullName}</td><td>{c.type}</td><td>{f.date(c.issuedAt)}</td><td>{f.date(c.expiresAt)}</td>
                <td><Badge tone={c.status === 'VALID' ? 'green' : c.status === 'EXPIRED' ? 'yellow' : 'red'}>{c.status}</Badge>{c.revokedReason ? <div className="y-muted" style={{ fontSize: 12.5 }}>{c.revokedReason}</div> : null}</td>
                <td className="y-row" style={{ flexWrap: 'nowrap' }}><a className="y-btn y-btn--ghost y-btn--sm" href={`/api/v1/certificates/${c.id}/view`} target="_blank" rel="noreferrer">{t('দেখুন', 'View')}</a>
                  {can('certificate.revoke') && c.status !== 'REVOKED' ? <Button variant="danger" className="y-btn--sm" onClick={() => setRevoking(c)}>{t('বাতিল', 'Revoke')}</Button> : null}</td></tr>))}</tbody></table></div>
        ) : list.data ? <Empty>{t('কোনো সনদ নেই।', 'No certificates.')}</Empty> : null}
        {list.data ? <Pager page={page} limit={20} total={list.data.total} onPage={setPage} /> : null}
      </Card>
      <Modal open={!!revoking} title={t('সনদ বাতিল', 'Revoke certificate')} onClose={() => setRevoking(null)}>
        <div className="y-stack">
          <p style={{ margin: 0 }}>{revoking?.serial} · {revoking?.user.fullName}</p>
          <Field label={t('কারণ', 'Reason')}><input className="y-input" value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} /></Field>
          <Alert>{act.error}</Alert>
          <Button variant="danger" busy={act.busy} disabled={reason.trim().length < 3} onClick={() => void revoke()}>{t('বাতিল করুন', 'Revoke')}</Button>
        </div>
      </Modal>
    </>
  );
}
