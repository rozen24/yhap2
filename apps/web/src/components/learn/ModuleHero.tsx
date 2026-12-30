'use client';
import { Fragment, useEffect, useState, type CSSProperties } from 'react';
import { plainText, resolveHero, sizeForWidth, splitBr, type HeroLayout, type HeroSizeKey } from '@/lib/hero';
import { numberFor, type Lang } from './format';
import './module-hero.css';

export interface HeroData {
  icon: string | null;
  titleBn: string; titleEn: string; descBn: string | null; descEn: string | null;
  heroImageUrl: string | null; heroImageUrlEn: string | null; heroMode: 'BACKGROUND' | 'BANNER'; heroOverlay: number; heroLayout: HeroLayout | null;
  heroStatShow: boolean; heroStatBg: string; heroStatColor: string; heroStatX: number; heroStatY: number;
}
interface Props { data: HeroData; lang: Lang; index: number; count: number; total: number; done: number; pct: number; forceSize?: HeroSizeKey }

const safeImage = (u: string | null | undefined) => (u && /^(\/(?!\/)|https:\/\/)[^\s"'()<>\\]+$/.test(u) ? u : null);

export function BrText({ text }: { text: string }) {
  return <>{splitBr(text).map((part, i) => <Fragment key={i}>{i ? <br /> : null}{part}</Fragment>)}</>;
}

function useScreenSize(force?: HeroSizeKey): HeroSizeKey {
  const [size, setSize] = useState<HeroSizeKey>(() => (typeof window === 'undefined' ? 'lg' : sizeForWidth(window.innerWidth)));
  useEffect(() => {
    if (force) return;
    const read = () => setSize(sizeForWidth(window.innerWidth));
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, [force]);
  return force ?? size;
}

export function ModuleHero({ data, lang, index, count, total, done, pct, forceSize }: Props) {
  const N = numberFor(lang);
  const T = (bn: string, en: string) => (lang === 'bn' ? bn : en);
  const size = useScreenSize(forceSize);
  const image = safeImage(lang === 'en' ? data.heroImageUrlEn || data.heroImageUrl : data.heroImageUrl || data.heroImageUrlEn);
  const r = resolveHero(data.heroLayout, size, { overlay: data.heroOverlay ?? 55, titleBn: data.titleBn, titleEn: data.titleEn, descBn: data.descBn, descEn: data.descEn });
  const title = T(r.titleBn, r.titleEn);
  const desc = T(r.descBn ?? '', r.descEn ?? '');
  const stats = [
    [N(total), T('মোট পাঠ', 'Lessons')],
    [N(done), T('সম্পন্ন', 'Done')],
    [`${N(pct)}%`, T('অগ্রগতি', 'Progress')],
  ];

  if (image && data.heroMode === 'BANNER') {
    return (
      <div className="module-banner">
        <h1 className="module-banner__sr">{plainText(title)}</h1>
        {desc ? <p className="module-banner__sr">{plainText(desc)}</p> : null}
        <img className="module-banner__img" src={image} alt="" />
        {data.heroStatShow ? (
          <ul className="module-stats" aria-label={T('মডিউলের তথ্য', 'Module summary')} style={{ left: `${data.heroStatX}%`, top: `${data.heroStatY}%`, '--stat-bg': data.heroStatBg, '--stat-fg': data.heroStatColor } as CSSProperties}>
            {stats.map(([n, l]) => <li key={l}><b>{n}</b><span>{l}</span></li>)}
          </ul>
        ) : null}
      </div>
    );
  }

  const style = image ? ({ '--hero-image': `url("${image}")`, '--ov-l': r.overlayLeft / 100, '--ov-r': r.overlayRight / 100, '--pos': `${r.posX}%` } as CSSProperties) : undefined;
  return (
    <div className={`module-hero is-${size}${image ? ' has-image' : ''}`} style={style}>
      <div className="module-hero__inner">
        <div className="module-tag">
          <span className="module-tag__dot" aria-hidden="true" />
          <span className={lang}>{T(`মডিউল ${N(index + 1)} / ${N(count)}`, `Module ${N(index + 1)} of ${N(count)}`)}</span>
        </div>
        <h1 className={`module-hero__title ${lang}`}><BrText text={title} /></h1>
        {desc ? <p className={`module-hero__desc ${lang}`}><BrText text={desc} /></p> : null}
        <div className="module-hero__stats">
          {stats.map(([n, l]) => <div className="stat" key={l}><div className="stat__num">{n}</div><div className={`stat__label ${lang}`}>{l}</div></div>)}
        </div>
      </div>
      <div className="module-hero__deco" aria-hidden="true">{data.icon}</div>
    </div>
  );
}
