'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { numberFor } from '@/components/learn/format';
import { SidebarModules } from '@/components/learn/SidebarModules';
import { TopProgress } from '@/components/learn/TopProgress';
import { COURSE_SLUG } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CourseCtx, type LessonNav } from '@/lib/course';
import { useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { Outline, Overview } from '@/lib/types';

const lessonHref = (id: number) => `/learn/lesson/${id}`;
const moduleHref = (id: number) => `/learn/module/${id}`;
const quizHref = (id: number) => `/learn/quiz/${id}`;

export default function LearnShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t, lang, setLang, theme, toggleTheme } = useLang();
  const N = numberFor(lang);
  const pathname = usePathname();
  const router = useRouter();
  const outline = useApi<Outline>(user ? `/courses/${COURSE_SLUG}/outline` : null);
  const overview = useApi<Overview>(user ? `/learning/courses/${COURSE_SLUG}` : null);
  const identity = useApi<{ status: string }>(user ? '/identity/me' : null);
  const reloadIdentity = identity.reload;
  useEffect(() => { if (pathname.startsWith('/learn/identity')) reloadIdentity(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  const [openModule, setOpenModule] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [nav, setNav] = useState<LessonNav | null>(null);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    if (!loading && !user) window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }, [loading, user]);
  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const modules = outline.data?.modules ?? [];
  const status = overview.data?.lessons ?? {};
  const moduleStates = overview.data?.moduleStates ?? [];
  const lessonId = Number(pathname.match(/^\/learn\/lesson\/(\d+)/)?.[1]) || null;
  const moduleRouteId = Number(pathname.match(/^\/learn\/module\/(\d+)/)?.[1]) || null;
  const quizRouteId = Number(pathname.match(/^\/learn\/quiz\/(\d+)/)?.[1]) || null;
  const quizModuleId = quizRouteId ? (moduleStates.find((s) => s.quiz?.id === quizRouteId)?.moduleId ?? null) : null;
  const activeIdx = modules.findIndex((m) => (lessonId ? m.lessons.some((l) => l.id === lessonId) : m.id === (moduleRouteId ?? quizModuleId)));
  const active = activeIdx >= 0 ? modules[activeIdx] : null;
  const lessonIdx = active && lessonId ? active.lessons.findIndex((l) => l.id === lessonId) : -1;
  // Only one module is open at a time, and the module you are in opens by itself.
  useEffect(() => { if (active) setOpenModule(active.id); }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(() => overview.reload(), [overview.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  const ctx = useMemo(() => ({ outline: outline.data, overview: overview.data, refresh, setNav }), [outline.data, overview.data, refresh]);

  if (loading || !user) return <div className="lx-boot">…</div>;

  const total = overview.data?.totalLessons ?? outline.data?.totalLessons ?? 0;
  const done = Object.values(status).filter((s) => s === 'COMPLETED').length;
  const overallPct = total ? Math.round((done / total) * 100) : 0;
  const modDone = active ? active.lessons.filter((l) => status[String(l.id)] === 'COMPLETED').length : 0;
  const modPct = active && active.lessons.length ? Math.round((modDone / active.lessons.length) * 100) : 0;

  // Back / next follow the old dashboard (lesson → lesson, a module's overview between modules),
  // with the module quiz after its last lesson.
  const activeState = active ? moduleStates.find((s) => s.moduleId === active.id) : undefined;
  const activeQuizHref = activeState?.quiz ? quizHref(activeState.quiz.id) : null;
  const afterModule = active ? (modules[activeIdx + 1] ? moduleHref(modules[activeIdx + 1].id) : '/learn/assessment') : null;
  let prevHref: string | null = null;
  let nextHref: string | null = null;
  if (active && lessonIdx >= 0) {
    prevHref = lessonIdx > 0 ? lessonHref(active.lessons[lessonIdx - 1].id) : moduleHref(active.id);
    nextHref = lessonIdx < active.lessons.length - 1 ? lessonHref(active.lessons[lessonIdx + 1].id) : (activeQuizHref ?? afterModule);
  } else if (active) {
    prevHref = modules[activeIdx - 1] ? moduleHref(modules[activeIdx - 1].id) : null;
    nextHref = activeState?.locked ? null : active.lessons[0] ? lessonHref(active.lessons[0].id) : (activeQuizHref ?? afterModule);
  }
  const needsComplete = !!lessonId && !!nav && !nav.completed;
  const toQuiz = !!activeQuizHref && nextHref === activeQuizHref;
  const toAssessment = nextHref === '/learn/assessment';
  const goNext = async () => {
    if (!nextHref) return;
    if (needsComplete && nav) {
      setMoving(true);
      const ok = await nav.complete();
      setMoving(false);
      if (!ok) return;
    }
    router.push(nextHref);
  };
  const primaryLabel = needsComplete
    ? toQuiz ? t('সম্পন্ন করে কুইজ দিন', 'Complete & take the quiz') : toAssessment ? t('সম্পন্ন করে মূল্যায়নে যান', 'Complete & go to assessment') : t('সম্পন্ন করে পরবর্তী পাঠ', 'Complete & Next Lesson')
    : toQuiz ? t('কুইজ দিন', 'Take the quiz') : toAssessment ? t('মূল্যায়নে যান', 'Go to assessment') : t('পরবর্তী পাঠ', 'Next Lesson');
  const barLabel = active
    ? t(`মডিউল ${N(activeIdx + 1)} — ${lessonId ? `পাঠ ${N(lessonIdx + 1)}` : 'পরিচিতি'}`, `Module ${N(activeIdx + 1)} — ${lessonId ? `Lesson ${N(lessonIdx + 1)}` : 'Overview'}`)
    : '';

  const toggleSidebar = () => (window.innerWidth <= 900 ? setMobileOpen((o) => !o) : setCollapsed((c) => !c));
  const enrollment = overview.data?.enrollment?.status;
  const extra = (href: string, icon: string, bn: string, en: string, doneState = false) => (
    <button type="button" className={`module-trigger${pathname.startsWith(href) ? ' is-active' : ''}`} onClick={() => router.push(href)}>
      <span className="module-status" data-state={doneState ? 'done' : undefined} aria-hidden="true">{doneState ? '✓' : icon}</span>
      <span className="module-info"><span className={`module-title ${lang}`}>{t(bn, en)}</span></span>
    </button>
  );

  return (
    <CourseCtx.Provider value={ctx}>
      <div className="l-dashboard" id="dashboard" style={collapsed ? { gridTemplateColumns: '0 1fr' } : undefined}>
        <header className="topbar" role="banner">
          <button className="topbar__toggle" id="sidebarToggle" type="button" aria-controls="sidebar" aria-expanded={!collapsed} aria-label="Toggle course sidebar" onClick={toggleSidebar}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="18" rx="1" /><path d="M14 7h7M14 12h7M14 17h7" /></svg>
            <span className="bn">সমস্ত মডিউল ও পাঠ</span>
            <span className="en">All Modules &amp; Lessons</span>
          </button>
          <TopProgress
            module={active ? { index: activeIdx, count: modules.length, lessonIndex: lessonIdx >= 0 ? lessonIdx : null, lessonCount: active.lessons.length, pct: modPct, kind: quizRouteId ? 'quiz' : 'overview' } : null}
            overall={{ done, total, pct: overallPct }}
          />
          <div className="topbar__right">
            <a className="ghost-btn" href="/"><span aria-hidden="true">←</span><span className="bn">হোম</span><span className="en">Home</span></a>
            <div className="lang-switcher" role="group" aria-label="Language">
              <button className="lang-switcher__btn" type="button" aria-pressed={lang === 'bn'} onClick={() => setLang('bn')}>বাং</button>
              <button className="lang-switcher__btn" type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
            </div>
            <button className="theme-btn" type="button" onClick={toggleTheme} aria-label={t('থিম বদলান', 'Toggle theme')}>{theme === 'dark' ? '🌙' : '☀️'}</button>
            <button className="avatar" type="button" title={t('আমার অ্যাকাউন্ট', 'My account')} onClick={() => router.push('/learn/profile')}>{user.fullName.trim().charAt(0).toUpperCase()}</button>
          </div>
        </header>

        <nav className="sidebar" id="sidebar" data-collapsed={collapsed} data-mobile-open={mobileOpen} aria-label={t('কোর্স মডিউল', 'Course modules')}>
          <div className="sidebar__scroll">
            {outline.loading && !outline.data ? <p className="lx-side-note">…</p> : null}
            <SidebarModules
              modules={modules}
              status={status}
              activeModuleId={active?.id ?? null}
              activeLessonId={lessonId}
              openModuleId={openModule}
              lang={lang}
              moduleStates={moduleStates}
              activeQuizId={quizRouteId}
              onToggleModule={(id, wasOpen) => { setOpenModule(wasOpen ? null : id); router.push(moduleHref(id)); }}
              onOpenLesson={(id) => router.push(lessonHref(id))}
              onOpenQuiz={(id) => router.push(quizHref(id))}
            />
            <div className="module-group lx-side-extra">
              {extra('/learn/assessment', '★', 'কুইজ ও চূড়ান্ত মূল্যায়ন', 'Quizzes & final assessment', enrollment === 'PASSED' || enrollment === 'CERTIFIED')}
              {extra('/learn/identity', '🪪', 'পরিচয় যাচাই', 'Identity verification', identity.data?.status === 'APPROVED')}
              {extra('/learn/certificates', '🎓', 'শপথ ও সনদ', 'Oath & certificates', enrollment === 'CERTIFIED')}
              {extra('/learn/profile', '👤', 'আমার অ্যাকাউন্ট', 'My account')}
            </div>
          </div>
        </nav>

        <main className="main" id="main">
          <div className="content-area" id="contentArea" tabIndex={-1}>
            {outline.error && !outline.data ? <div className="lx-page"><p className="lx-error">{outline.error}</p></div> : children}
          </div>
          {active && !quizRouteId ? (
            <footer className="bottom-nav">
              <div className="bottom-nav__info"><strong>{barLabel}</strong></div>
              <div className="bottom-nav__btns">
                <button className="nav-btn" type="button" disabled={!prevHref} onClick={() => prevHref && router.push(prevHref)}>← {t('আগের পাঠ', 'Prev Lesson')}</button>
                <button className="nav-btn nav-btn--primary" type="button" disabled={!nextHref || moving || !!nav?.busy} onClick={() => void goNext()}>{primaryLabel} →</button>
              </div>
            </footer>
          ) : null}
        </main>
        <div className={`sidebar-overlay${mobileOpen ? ' is-visible' : ''}`} onClick={() => setMobileOpen(false)} aria-hidden="true" />
      </div>
    </CourseCtx.Provider>
  );
}
