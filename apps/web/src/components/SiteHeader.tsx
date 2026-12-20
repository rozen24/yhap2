'use client';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { useLang } from '@/lib/i18n';
import { LangSwitch } from './ui';

export function Brand() {
  const { t } = useLang();
  return (
    <Link href="/" className="site-brand">
      <span className="site-brand__mark">YHAP</span>
      <span>
        {t('যুব স্বাস্থ্য দূত', 'Young Health Ambassador')}
        <small>{t('স্বাস্থ্য ও পরিবার কল্যাণ মন্ত্রণালয় × ইউনিসেফ', 'MoHFW × UNICEF Bangladesh')}</small>
      </span>
    </Link>
  );
}

export function SiteHeader({ nav }: { nav?: boolean }) {
  const { t } = useLang();
  const { user, loading, logout, isStaff } = useAuth();
  return (
    <header className="site-head">
      <div className="site-head__in">
        <Brand />
        {nav ? (
          <nav className="site-nav" aria-label="Sections">
            <a href="#how">{t('কীভাবে কাজ করে', 'How it works')}</a>
            <a href="#dashboard">{t('ড্যাশবোর্ড', 'Dashboard')}</a>
            <a href="#help">{t('হেল্পলাইন', 'Helplines')}</a>
          </nav>
        ) : null}
        <LangSwitch />
        {loading ? null : user ? (
          <>
            {/* /learn is a separate app shell, so it needs a full page load */}
            <a className="y-btn y-btn--primary y-btn--sm" href="/learn">{t('শেখা চালিয়ে যান', 'Continue learning')}</a>
            {isStaff ? <Link className="y-btn y-btn--ghost y-btn--sm" href="/admin">{t('অ্যাডমিন', 'Admin')}</Link> : null}
            <button className="y-btn y-btn--ghost y-btn--sm" onClick={() => void logout()}>{t('লগআউট', 'Sign out')}</button>
          </>
        ) : (
          <>
            <Link className="y-btn y-btn--ghost y-btn--sm" href="/login">{t('লগইন', 'Sign in')}</Link>
            <Link className="y-btn y-btn--primary y-btn--sm" href="/register">{t('নিবন্ধন', 'Register')}</Link>
          </>
        )}
      </div>
    </header>
  );
}
