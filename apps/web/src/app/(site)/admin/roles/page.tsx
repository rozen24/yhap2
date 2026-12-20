'use client';
import { Badge, Card, Spinner } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

interface Role { key: string; name: string; description: string | null; scopable: boolean; permissions: { key: string; group: string; description: string | null }[] }

export default function RolesPage() {
  const { t } = useLang();
  const roles = useApi<Role[]>('/admin/roles');
  const staff = roles.data?.filter((r) => r.key !== 'LEARNER') ?? [];
  const perms = new Map<string, { group: string; description: string | null }>();
  roles.data?.forEach((r) => r.permissions.forEach((p) => perms.set(p.key, p)));
  const groups = [...new Set([...perms.values()].map((p) => p.group))];
  return (
    <>
      <h1>{t('ভূমিকা ও অনুমতি', 'Roles & permissions')}</h1>
      <p className="sub">{t('কে কী করতে পারে তার তালিকা। এলাকা-সীমিত ভূমিকা শুধু নিজের বিভাগ/জেলার তথ্য দেখে।', 'Who can do what. Area-limited roles only see their own division or district.')}</p>
      {!roles.data ? <Spinner /> : (
        <>
          <div className="y-grid y-grid--3" style={{ marginBottom: 14 }}>
            {staff.map((r) => <Card key={r.key} title={<>{r.name} {r.scopable ? <Badge tone="yellow">{t('এলাকা সীমা সম্ভব', 'area-limited')}</Badge> : null}</>}><p style={{ margin: 0 }}>{r.description}</p></Card>)}
          </div>
          <Card>
            <div className="y-table-wrap"><table className="y-table">
              <thead><tr><th>{t('অনুমতি', 'Permission')}</th>{staff.map((r) => <th key={r.key} style={{ textAlign: 'center' }}>{r.name}</th>)}</tr></thead>
              <tbody>{groups.map((g) => (
                <>
                  <tr key={g}><td colSpan={staff.length + 1} style={{ background: '#f2f7fa', fontWeight: 700 }}>{g}</td></tr>
                  {[...perms.entries()].filter(([, p]) => p.group === g).map(([key, p]) => (
                    <tr key={key}><td><code>{key}</code><div className="y-muted" style={{ fontSize: 13 }}>{p.description}</div></td>{staff.map((r) => <td key={r.key} style={{ textAlign: 'center', color: '#1f9d57', fontWeight: 700 }}>{r.permissions.some((x) => x.key === key) ? '✓' : ''}</td>)}</tr>
                  ))}
                </>
              ))}</tbody></table></div>
          </Card>
        </>
      )}
    </>
  );
}
