'use client';
import { useState } from 'react';
import { Alert, Card, Empty, Field, Pager, Spinner } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { useFmt, useLang } from '@/lib/i18n';
import type { Paged } from '@/lib/types';

interface Entry { id: number; action: string; entityType: string | null; entityId: string | null; actorName: string | null; ip: string | null; createdAt: string; after: unknown }

export default function AuditPage() {
  const { t } = useLang();
  const f = useFmt();
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const list = useApi<Paged<Entry>>('/admin/audit', { query: { action, page, limit: 50 } }, [action, page]);
  return (
    <>
      <h1>{t('অডিট লগ', 'Audit log')}</h1>
      <p className="sub">{t('কে কখন কী বদলেছে তার রেকর্ড।', 'A record of who changed what, and when.')}</p>
      <Card actions={<Field label={t('কাজের ধরন', 'Action contains')}><input className="y-input" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} placeholder="lesson.publish" /></Field>}>
        {list.loading && !list.data ? <Spinner /> : null}
        <Alert>{list.error}</Alert>
        {list.data?.items.length ? (
          <div className="y-table-wrap"><table className="y-table"><thead><tr><th>{t('সময়', 'When')}</th><th>{t('কে', 'Who')}</th><th>{t('কাজ', 'Action')}</th><th>{t('বিষয়', 'Target')}</th><th>IP</th></tr></thead>
            <tbody>{list.data.items.map((e) => <tr key={e.id}><td>{f.dateTime(e.createdAt)}</td><td>{e.actorName ?? '–'}</td><td><code>{e.action}</code></td><td>{e.entityType ?? ''} {e.entityId ? `#${e.entityId.slice(0, 8)}` : ''}</td><td>{e.ip ?? ''}</td></tr>)}</tbody></table></div>
        ) : list.data ? <Empty>{t('কোনো রেকর্ড নেই।', 'No entries.')}</Empty> : null}
        {list.data ? <Pager page={page} limit={50} total={list.data.total} onPage={setPage} /> : null}
      </Card>
    </>
  );
}
