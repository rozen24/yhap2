'use client';
import { useEffect, useState, type MouseEvent } from 'react';
import { useAuth } from '@/lib/auth';
import { isExternal, type HomeData, type HomeSectionData, type MenuNode } from '@/lib/home';
import { useLang } from '@/lib/i18n';
import { Duo } from './rich';
import { SectionView } from './sections';

const linkProps = (n: Pick<MenuNode, 'url' | 'newTab'>) => ({ href: n.url, ...(n.newTab || isExternal(n.url) ? { target: '_blank', rel: 'noopener noreferrer' } : {}) });

/** Cards and bullets fade in as they scroll into view, like on the original page. */
function useFadeUp(dep: unknown) {
  useEffect(() => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); } }), { threshold: 0.12 });
    document.querySelectorAll('.fade-up:not(.visible)').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [dep]);
}

function FooterBlock({ s, links }: { s: HomeSectionData; links: MenuNode[] }) {
  const light = s.settings.style === 'light';
  return (
    <footer className={light ? 'footer--light' : undefined} id={s.anchor ?? undefined}>
      <div className="footer-inner">
        {s.titleBn || s.titleEn ? <h2 className="footer-partner-title"><span className="bn">{s.titleBn ?? s.titleEn}</span><span className="en">{s.titleEn ?? s.titleBn}</span></h2> : null}
        {s.type === 'RICH_TEXT' ? (
          <div className="rich-block is-center"><Duo as="p" bn={s.bodyBn} en={s.bodyEn} /></div>
        ) : (
          <div className={`footer-partners${light ? ' footer2' : ''}`}>
            {s.items.map((i) => (
              <div className="partner-logo" key={i.id}>
                {i.url ? <a {...linkProps({ url: i.url, newTab: true })}><img src={i.imageUrl ?? ''} alt={i.imageAlt ?? ''} loading="lazy" /></a> : <img src={i.imageUrl ?? ''} alt={i.imageAlt ?? ''} loading="lazy" />}
              </div>
            ))}
          </div>
        )}
        {links.length ? <nav className="footer-links">{links.map((l) => <a key={l.id} {...linkProps(l)}><span className="bn">{l.labelBn}</span><span className="en">{l.labelEn}</span></a>)}</nav> : null}
      </div>
    </footer>
  );
}

export function HomeView({ data }: { data: HomeData }) {
  const { site, menu } = data;
  const { lang, setLang, theme, toggleTheme } = useLang();
  const { user, isStaff } = useAuth();
  const [open, setOpen] = useState(false);
  const [openSub, setOpenSub] = useState<number | null>(null);
  const [showTop, setShowTop] = useState(false);
  useFadeUp(data);

  // the site's default language applies until a visitor picks one
  useEffect(() => {
    try { if (site.defaultLanguage === 'en' && !localStorage.getItem('yhap_lang')) setLang('en'); } catch { /* private mode */ }
  }, [site.defaultLanguage, setLang]);
  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open]);

  const cta = user
    ? { href: isStaff ? '/admin' : '/learn', bn: isStaff ? 'অ্যাডমিন' : 'আমার কোর্স', en: isStaff ? 'Admin' : 'My course' }
    : { href: '/login', bn: site.loginLabelBn, en: site.loginLabelEn };
  /** Goes to a link from the phone menu after releasing its scroll lock. */
  const go = (e: MouseEvent<HTMLAnchorElement>, url: string) => {
    setOpen(false);
    document.body.style.overflow = '';
    if (!url.startsWith('#') || url === '#') return;
    let id = url.slice(1);
    try { id = decodeURIComponent(id); } catch { /* keep it as typed */ }
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    window.requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.replaceState(null, '', url);
    });
  };
  const switchers = (
    <>
      {site.showLanguageToggle ? (
        <div className="lang-toggle">
          <button type="button" className={`lang-btn${lang === 'bn' ? ' active' : ''}`} onClick={() => setLang('bn')}>বাং</button>
          <button type="button" className={`lang-btn${lang === 'en' ? ' active' : ''}`} onClick={() => setLang('en')}>EN</button>
        </div>
      ) : null}
      {site.showThemeToggle ? <button type="button" className="theme-btn" onClick={toggleTheme} title="Toggle theme">{theme === 'dark' ? '🌙' : '☀️'}</button> : null}
    </>
  );

  return (
    <>
      <nav className="navbar">
        <div className="nav-inner">
          <a href="/" className="logo-wrap">
            {site.logoUrl ? <img className="logo-img" src={site.logoUrl} alt="" /> : null}
            <div className="logo-yhap">
              <span className="logo-yhap-title bn">{site.brandTitleBn}</span>
              <span className="logo-yhap-title en">{site.brandTitleEn}</span>
              {site.brandSubtitle ? <span className="logo-yhap-sub">{site.brandSubtitle}</span> : null}
            </div>
          </a>
          <ul className="nav-links">
            {menu.header.map((m, i) => (
              <li className={`nav-item${i === 0 ? ' active' : ''}`} key={m.id}>
                <a className="nav-link" {...linkProps(m)}><span className="bn">{m.labelBn}</span><span className="en">{m.labelEn}</span></a>
                {m.children.length ? <ul className="nav-sub">{m.children.map((c) => <li key={c.id}><a {...linkProps(c)}><span className="bn">{c.labelBn}</span><span className="en">{c.labelEn}</span></a></li>)}</ul> : null}
              </li>
            ))}
          </ul>
          <div className="nav-controls">
            {switchers}
            <a href={cta.href} className="cta-login"><span className="bn">{cta.bn}</span><span className="en">{cta.en}</span></a>
          </div>
          <button type="button" className="hamburger" aria-label="Menu" onClick={() => setOpen(true)}><span /><span /><span /></button>
        </div>
      </nav>

      <div className={`sidebar-overlay${open ? ' open' : ''}`} style={{ display: open ? 'block' : undefined }} onClick={() => setOpen(false)} />
      <div className={`sidebar${open ? ' open' : ''}`} aria-hidden={!open}>
        <div className="sidebar-head">
          <strong style={{ color: '#fff', fontSize: 15 }}><span className="bn">{site.brandTitleBn}</span><span className="en">{site.brandTitleEn}</span></strong>
          <button type="button" className="sidebar-close" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
        </div>
        <div className="sidebar-nav">
          {menu.header.map((m) => {
            const hasSub = m.children.length > 0;
            return (
              <div className="sidebar-nav-item" key={m.id}>
                <a
                  className="sidebar-nav-link"
                  {...linkProps(m)}
                  aria-expanded={hasSub ? openSub === m.id : undefined}
                  onClick={(e) => {
                    if (hasSub) { e.preventDefault(); setOpenSub(openSub === m.id ? null : m.id); }
                    else go(e, m.url);
                  }}
                >
                  <span className="bn">{m.labelBn}</span><span className="en">{m.labelEn}</span>
                  {hasSub ? <span aria-hidden="true">{openSub === m.id ? '▾' : '▸'}</span> : null}
                </a>
                {hasSub ? (
                  <div className={`sidebar-sub${openSub === m.id ? ' open' : ''}`}>
                    {m.url && m.url !== '#' ? (
                      <a {...linkProps(m)} onClick={(e) => go(e, m.url)}><span className="bn">{m.labelBn}</span><span className="en">{m.labelEn}</span></a>
                    ) : null}
                    {m.children.map((c) => (
                      <a key={c.id} {...linkProps(c)} onClick={(e) => go(e, c.url)}><span className="bn">{c.labelBn}</span><span className="en">{c.labelEn}</span></a>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="sidebar-footer">
          {switchers}
          <a href={cta.href} className="cta-login" style={{ flex: 1, textAlign: 'center' }} onClick={() => { setOpen(false); document.body.style.overflow = ''; }}>
            <span className="bn">{cta.bn}</span><span className="en">{cta.en}</span>
          </a>
        </div>
      </div>

      {data.sections.map((s) => <SectionView key={s.id} s={s} />)}
      {data.footer.map((s, i) => <FooterBlock key={s.id} s={s} links={i === 0 ? menu.footer : []} />)}
      {!data.footer.length && menu.footer.length ? (
        <footer><div className="footer-inner"><nav className="footer-links" style={{ marginTop: 0 }}>{menu.footer.map((l) => <a key={l.id} {...linkProps(l)}><span className="bn">{l.labelBn}</span><span className="en">{l.labelEn}</span></a>)}</nav></div></footer>
      ) : null}

      <button type="button" className={`scroll-top${showTop ? ' show' : ''}`} aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>↑</button>
    </>
  );
}
