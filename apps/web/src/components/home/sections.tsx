/* eslint-disable @typescript-eslint/no-explicit-any */
import type { CSSProperties } from 'react';
import { isExternal, type HomeItem, type HomeSectionData } from '@/lib/home';
import { DashboardSection } from './Dashboard';
import { Duo, Heading, Paragraphs, Rich } from './rich';

const bgClass = (s: HomeSectionData) => `section--${s.settings.background === 'alt' ? 'alt' : 'plain'}`;
const bnNum = (n: number | string) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const two = (n: number) => String(n).padStart(2, '0');
const target = (url: string | null | undefined) => (url && isExternal(url) ? { target: '_blank', rel: 'noopener noreferrer' } : {});
const vars = (o: Record<string, string | null | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as CSSProperties;

export function HeroSection({ s }: { s: HomeSectionData }) {
  const buttons: Array<{ labelBn: string; labelEn: string; url: string; style: string }> = s.settings.buttons ?? [];
  return (
    <section className="hero" id={s.anchor ?? undefined}>
      <div className="hero-slide slide-1 active">
        <div className="hero-bg" />
        <div className="hero-inner">
          <div className="hero-content">
            <h1 className="hero-title">
              <span className="bn"><Rich text={s.titleBn ?? s.titleEn} /></span>
              <span className="en"><Rich text={s.titleEn ?? s.titleBn} /></span>
            </h1>
            <p className="hero-desc"><Duo bn={s.bodyBn} en={s.bodyEn} /></p>
            {buttons.length ? (
              <div className="hero-actions">
                {buttons.map((b, i) => (
                  <a key={i} className={b.style === 'outline' ? 'btn-outline' : 'btn-primary'} href={b.url} {...target(b.url)}>
                    <span className="bn">{b.labelBn || b.labelEn}</span><span className="en">{b.labelEn || b.labelBn}</span>
                  </a>
                ))}
              </div>
            ) : null}
          </div>
          <div className="hero-visual">
            <div className="hero-photo">
              {s.imageUrl ? (
                <>
                  <img className="bn-block" src={s.imageUrl} alt={s.imageAltBn ?? ''} loading="eager" decoding="async" />
                  <img className="en-block" src={s.imageUrlEn ?? s.imageUrl} alt={s.imageAltEn ?? s.imageAltBn ?? ''} loading="eager" decoding="async" />
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function TextImageSection({ s }: { s: HomeSectionData }) {
  const c = s.settings;
  return (
    <section className={`section about-section ${bgClass(s)}`} id={s.anchor ?? undefined}>
      <div className="section-inner">
        <div className={`about-grid${c.imageSide === 'left' ? ' image-left' : ''}`}>
          <div className="about-text">
            <Heading className="section-title" bn={s.titleBn} en={s.titleEn} />
            <div className="about-bullets">
              {s.items.map((i) => (
                <div className="about-bullet fade-up" key={i.id}>
                  <div className="about-bullet-dot" />
                  <p className="bn"><Rich text={i.bodyBn ?? i.bodyEn} /></p>
                  <p className="en"><Rich text={i.bodyEn ?? i.bodyBn} /></p>
                </div>
              ))}
            </div>
          </div>
          {s.imageUrl ? (
            <div className="about-visual fade-up">
              <div className="age-diagram">
                <Duo as="div" className="age-diagram-title" bn={c.cardTitleBn} en={c.cardTitleEn} />
                <div className="stages-img-wrap">
                  <img className="stages-img bn-block" src={s.imageUrl} alt={s.imageAltBn ?? ''} loading="lazy" decoding="async" />
                  <img className="stages-img en-block" src={s.imageUrlEn ?? s.imageUrl} alt={s.imageAltEn ?? s.imageAltBn ?? ''} loading="lazy" decoding="async" />
                </div>
                <Duo as="div" className="age-diagram-note" bn={c.noteBn} en={c.noteEn} />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

const CardIcon = ({ i }: { i: HomeItem }) => (i.imageUrl ? <img src={i.imageUrl} alt={i.imageAlt ?? ''} loading="lazy" /> : <>{i.icon}</>);

export function CardsSection({ s }: { s: HomeSectionData }) {
  const variant: string = s.settings.variant ?? 'pillar';
  const cols = `cols-${s.settings.columns ?? 3}`;
  const joined = s.settings.joinPrevious === true;

  if (variant === 'definition') {
    return (
      <section className={`section about-section ${bgClass(s)}${joined ? ' is-joined' : ''}`} id={s.anchor ?? undefined}>
        <div className="section-inner">
          {s.titleBn || s.titleEn ? <div className="def-cards-header fade-up"><Heading as="h3" className="def-cards-title" bn={s.titleBn} en={s.titleEn} /></div> : null}
          <div className={`def-cards cols-${s.settings.columns ?? 4}`}>
            {s.items.map((i) => (
              <div className="def-card fade-up" key={i.id} style={vars({ '--card-accent': i.accent ?? '#1CABE2', '--card-bg-light': `color-mix(in srgb, ${i.accent ?? '#1CABE2'} 10%, #ffffff)`, '--card-bg-dark': `color-mix(in srgb, ${i.accent ?? '#1CABE2'} 14%, transparent)` })}>
                {i.icon || i.imageUrl ? <div className="def-card-top"><div className="def-card-icon"><CardIcon i={i} /></div></div> : null}
                <Duo as="h4" className="def-card-title" bn={i.titleBn} en={i.titleEn} />
                <Duo as="p" className="def-card-body" bn={i.bodyBn} en={i.bodyEn} />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (variant === 'role') {
    return (
      <section className={`section role-section ${bgClass(s)}${joined ? ' is-joined' : ''}`} id={s.anchor ?? undefined}>
        <div className="section-inner">
          <Heading className="section-title" bn={s.titleBn} en={s.titleEn} />
          <div className={`role-cards ${s.settings.columns === 2 ? '' : cols}`.trim()}>
            {s.items.map((i, n) => (
              <div className="role-card fade-up" key={i.id} style={vars({ '--rc-accent': i.accent ?? '#1CABE2', '--rc-accent2': i.accent2 ?? i.accent ?? '#00C9B1' })}>
                <div className="role-card-header">
                  <div className="role-num"><span className="bn">{bnNum(two(n + 1))}</span><span className="en">{two(n + 1)}</span></div>
                  {i.icon || i.imageUrl ? <div className="role-header-icon"><CardIcon i={i} /></div> : null}
                </div>
                <div className="role-card-body">
                  <Duo as="h3" className="role-card-title" bn={i.titleBn} en={i.titleEn} />
                  <Duo as="p" className="role-card-desc" bn={i.bodyBn} en={i.bodyEn} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={`section pillars-section ${bgClass(s)}${joined ? ' is-joined' : ''}`} id={s.anchor ?? undefined}>
      <div className="section-inner">
        <Heading className="section-title" bn={s.titleBn} en={s.titleEn} />
        <div className={`pillars-grid ${cols}`}>
          {s.items.map((i) => (
            <div className="pillar-card fade-up" key={i.id}>
              {i.icon || i.imageUrl ? <div className="pillar-icon"><CardIcon i={i} /></div> : null}
              <Duo as="h3" className="pillar-title" bn={i.titleBn} en={i.titleEn} />
              <Duo as="p" className="pillar-desc" bn={i.bodyBn} en={i.bodyEn} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function StepsSection({ s }: { s: HomeSectionData }) {
  const callout = s.settings.callout as { icon: string; labelBn: string; labelEn: string; textBn: string; textEn: string } | null;
  return (
    <section className={`section how-section ${bgClass(s)}`} id={s.anchor ?? undefined}>
      <div className="section-inner">
        <div className="steps-header">
          <div>
            <Duo as="div" className="section-label" bn={s.labelBn} en={s.labelEn} />
            <Heading className="section-title" bn={s.titleBn} en={s.titleEn} />
          </div>
          {callout && (callout.textBn || callout.textEn) ? (
            <div className="steps-eligibility fade-up">
              <div className="elig-icon">{callout.icon}</div>
              <div>
                <Duo as="div" className="elig-label" bn={callout.labelBn} en={callout.labelEn} />
                <Duo as="div" className="elig-text" bn={callout.textBn} en={callout.textEn} />
              </div>
            </div>
          ) : null}
        </div>
        <div className="journey">
          {s.items.map((i, n) => {
            const final = i.data.final === true;
            return (
              <div className={`journey-step${final ? ' journey-step--final' : ''} fade-up`} key={i.id} style={vars({ '--step-color': i.accent ?? '#1CABE2' })}>
                <div className={`js-connector${final ? ' js-connector--none' : ''}`}>{final ? null : <div className="js-line" />}</div>
                <div className={`js-bubble${final ? ' js-bubble--final' : ''}`}>
                  <span className="js-num"><span className="bn">{bnNum(two(n + 1))}</span><span className="en">{two(n + 1)}</span></span>
                  <span className="js-icon">{i.icon}</span>
                </div>
                <div className={`js-card${final ? ' js-card--final' : ''}`}>
                  <div className="js-card-inner">
                    <Duo as="h4" className="js-title" bn={i.titleBn} en={i.titleEn} />
                    <p className="js-desc bn"><Rich text={i.bodyBn ?? i.bodyEn} />{i.data.badgeBn ? <> <span className="js-validity bn">{i.data.badgeBn}</span></> : null}</p>
                    <p className="js-desc en"><Rich text={i.bodyEn ?? i.bodyBn} />{i.data.badgeEn ? <> <span className="js-validity en">{i.data.badgeEn}</span></> : null}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function CtaSection({ s }: { s: HomeSectionData }) {
  return (
    <section className="section cta-section" id={s.anchor ?? undefined}>
      <div className="section-inner cta-inner">
        <Heading className="cta-heading" bn={s.titleBn} en={s.titleEn} />
        <div className="cta-actions">
          {s.items.map((i) => (
            <a key={i.id} className={`cta-btn cta-btn-${i.data.style === 'ghost' ? 'ghost' : 'primary'}`} href={i.url ?? '#'} {...target(i.url)}>
              {i.icon} <span className="bn">{i.titleBn ?? i.titleEn}</span><span className="en">{i.titleEn ?? i.titleBn}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ContactsSection({ s }: { s: HomeSectionData }) {
  return (
    <section className={`section helpline-section ${bgClass(s)}`} id={s.anchor ?? undefined}>
      <div className="section-inner">
        <Duo as="div" className="section-label" bn={s.labelBn} en={s.labelEn} />
        <Heading className="section-title" bn={s.titleBn} en={s.titleEn} />
        {s.bodyBn || s.bodyEn ? <p className="section-desc"><Duo bn={s.bodyBn} en={s.bodyEn} /></p> : null}
        <div className="helpline-grid">
          {s.items.map((i) => {
            const phone: string = i.data.phone ?? '';
            return (
              <a key={i.id} href={i.url || (phone ? `tel:${phone}` : '#')} className="helpline-card" {...target(i.url)}>
                {i.imageUrl ? <div className="helpline-logo"><img src={i.imageUrl} alt={i.imageAlt ?? ''} loading="lazy" /></div> : null}
                <div className="helpline-name"><Duo bn={i.titleBn} en={i.titleEn} /></div>
                <div className="helpline-desc"><Duo bn={i.bodyBn} en={i.bodyEn} /></div>
                {phone ? <span className="helpline-call">📞 {phone}</span> : null}
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function RichTextSection({ s }: { s: HomeSectionData }) {
  return (
    <section className={`section ${bgClass(s)}`} id={s.anchor ?? undefined}>
      <div className="section-inner">
        <div className={`rich-block${s.settings.align === 'center' ? ' is-center' : ''}`}>
          <Duo as="div" className="section-label" bn={s.labelBn} en={s.labelEn} />
          <Heading className="section-title" bn={s.titleBn} en={s.titleEn} />
          <div className="bn"><Paragraphs text={s.bodyBn ?? s.bodyEn} /></div>
          <div className="en"><Paragraphs text={s.bodyEn ?? s.bodyBn} /></div>
          {s.imageUrl ? <img className="rich-image" src={s.imageUrl} alt={s.imageAltEn ?? s.imageAltBn ?? ''} loading="lazy" /> : null}
        </div>
      </div>
    </section>
  );
}

/** One section of the page, chosen by its type. */
export function SectionView({ s }: { s: HomeSectionData }) {
  switch (s.type) {
    case 'HERO': return <HeroSection s={s} />;
    case 'TEXT_IMAGE': return <TextImageSection s={s} />;
    case 'CARDS': return <CardsSection s={s} />;
    case 'STEPS': return <StepsSection s={s} />;
    case 'CTA': return <CtaSection s={s} />;
    case 'DASHBOARD': return <DashboardSection s={s} />;
    case 'CONTACTS': return <ContactsSection s={s} />;
    case 'RICH_TEXT': return <RichTextSection s={s} />;
    default: return null; // LOGOS belong to the footer
  }
}
