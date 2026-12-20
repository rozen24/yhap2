'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Brand } from '@/components/SiteHeader';
import { LangSwitch, Spinner } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useLang } from '@/lib/i18n';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, loading, can, isStaff, logout } = useAuth();
  const { t } = useLang();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) window.location.assign(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, pathname]);
  useEffect(() => setOpen(false), [pathname]);

  if (loading || !user) return <Spinner />;
  if (!isStaff) {
    return (
      <div className="auth-wrap"><div className="auth-card"><h1>{t('প্রবেশাধিকার নেই', 'No access')}</h1><p>{t('এই এলাকা শুধু কর্মসূচির কর্মীদের জন্য।', 'This area is for programme staff only.')}</p><a className="y-btn y-btn--primary" href="/learn">{t('শেখার পাতায় যান', 'Go to my learning')}</a></div></div>
    );
  }

  const groups: { title: string; links: { href: string; label: string; icon: string; perm: string }[] }[] = [
    { title: t('শুরু', 'Start'), links: [{ href: '/admin', label: t('ওভারভিউ', 'Overview'), icon: '◉', perm: '*' }, { href: '/admin/analytics', label: t('বিশ্লেষণ', 'Analytics'), icon: '▦', perm: 'report.view' }] },
    {
      title: t('ওয়েবসাইট', 'Website'),
      links: [
        { href: '/admin/home', label: t('হোম পেজ', 'Home page'), icon: '🏠', perm: 'site.manage' },
        { href: '/admin/media', label: t('ছবির লাইব্রেরি', 'Images'), icon: '🖼', perm: 'media.upload' },
        { href: '/admin/site', label: t('শপথ ও সনদের লেখা', 'Oath & certificate text'), icon: '📜', perm: 'site.manage' },
      ],
    },
    {
      title: t('LMS', 'LMS'),
      links: [
        { href: '/admin/users', label: t('ব্যবহারকারী', 'Users'), icon: '👥', perm: 'user.read' },
        { href: '/admin/content', label: t('কোর্স কনটেন্ট', 'Course content'), icon: '📚', perm: 'content.read_draft' },
        { href: '/admin/assessments', label: t('কুইজ ও মূল্যায়ন', 'Quizzes'), icon: '✎', perm: 'assessment.manage' },
        { href: '/admin/identity', label: t('পরিচয় যাচাই', 'Identity review'), icon: '🪪', perm: 'identity.review' },
        { href: '/admin/certificates', label: t('সনদ', 'Certificates'), icon: '🎓', perm: 'certificate.read' },
      ],
    },
    {
      title: t('সিস্টেম', 'System'),
      links: [
        { href: '/admin/roles', label: t('ভূমিকা ও অনুমতি', 'Roles & permissions'), icon: '🔑', perm: 'role.assign' },
        { href: '/admin/audit', label: t('অডিট লগ', 'Audit log'), icon: '☰', perm: 'audit.read' },
      ],
    },
  ];
  const roleNames = user.roles.filter((r) => r.key !== 'LEARNER').map((r) => r.key.replace('_', ' ').toLowerCase()).join(', ');

  return (
    <div className="adm">
      <aside className="adm-rail" data-open={open}>
        <Brand />
        {groups.map((g) => {
          const links = g.links.filter((l) => l.perm === '*' || can(l.perm));
          return links.length ? (
            <div key={g.title}>
              <div className="adm-rail__group">{g.title}</div>
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="adm-link" aria-current={(l.href === '/admin' ? pathname === '/admin' : pathname.startsWith(l.href)) ? 'page' : undefined}>
                  <span aria-hidden>{l.icon}</span>{l.label}
                </Link>
              ))}
            </div>
          ) : null;
        })}
        <div style={{ marginTop: 'auto' }}><a className="adm-link" href="/learn/profile">👤 {t('আমার অ্যাকাউন্ট', 'My account')}</a><a className="adm-link" href="/learn">📖 {t('শেখার পাতা', 'Learner view')}</a><Link className="adm-link" href="/">🏠 {t('পাবলিক সাইট', 'Public site')}</Link></div>
      </aside>
      <div className="adm-main">
        <div className="adm-top">
          <button className="adm-menu" onClick={() => setOpen((o) => !o)} aria-label="Menu">☰</button>
          <div className="adm-top__who">{user.fullName}<small>{roleNames}</small></div>
          <LangSwitch />
          <button className="y-btn y-btn--ghost y-btn--sm" onClick={async () => { await logout(); window.location.assign('/login'); }}>{t('লগআউট', 'Sign out')}</button>
        </div>
        <div className="adm-page">{children}</div>
      </div>
    </div>
  );
}
