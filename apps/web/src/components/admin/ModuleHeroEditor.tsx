'use client';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { ModuleHero } from '@/components/learn/ModuleHero';
import { Field } from '@/components/ui';
import { SIZE_WIDTH, resolveHero, type HeroLayout, type HeroSize, type HeroSizeKey } from '@/lib/hero';
import { useLang } from '@/lib/i18n';
import { ColorField } from './fields';
import { ImageField } from './media';

export interface ModuleForm {
  titleBn: string; titleEn: string; descriptionBn: string; descriptionEn: string; icon: string;
  heroImageUrl: string; heroImageUrlEn: string; heroMode: 'BACKGROUND' | 'BANNER'; heroOverlay: number; heroLayout: HeroLayout;
  heroStatShow: boolean; heroStatBg: string; heroStatColor: string; heroStatX: number; heroStatY: number;
}

const safeImage = (u: string) => (/^(\/(?!\/)|https:\/\/)[^\s"'()<>\\]+$/.test(u) ? u : '');
const clamp95 = (v: number) => Math.max(0, Math.min(95, Math.round(v)));

function ScaledFrame({ width, children }: { width: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ scale: 1, height: 0, left: 0 });
  useEffect(() => {
    const o = outer.current, i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const scale = Math.min(1, o.clientWidth / width);
      setBox({ scale, height: i.offsetHeight * scale, left: Math.max(0, (o.clientWidth - width * scale) / 2) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o); ro.observe(i);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={outer} className="mhf" style={{ height: box.height || undefined }}>
      <div ref={inner} className="mhf__inner" style={{ width, left: box.left, transform: `scale(${box.scale})` }}>{children}</div>
    </div>
  );
}

export function ModuleHeroEditor({ form: f, onChange }: { form: ModuleForm; onChange: (patch: Partial<ModuleForm>) => void }) {
  const { t, lang } = useLang();
  const [size, setSize] = useState<HeroSizeKey>('lg');
  const [previewLang, setPreviewLang] = useState<'bn' | 'en'>(lang);
  const stageRef = useRef<HTMLDivElement>(null);

  const image = safeImage(f.heroImageUrl) || safeImage(f.heroImageUrlEn);
  const layout = f.heroLayout ?? {};
  const mine: HeroSize = layout[size] ?? {};
  const base = { overlay: f.heroOverlay, titleBn: f.titleBn, titleEn: f.titleEn, descBn: f.descriptionBn || null, descEn: f.descriptionEn || null };
  const r = resolveHero(layout, size, base);
  const inherited = resolveHero({ ...layout, [size]: { ...mine, titleBn: null, titleEn: null, descBn: null, descEn: null } }, size, base);
  const hasNumbers = mine.overlayLeft != null || mine.overlayRight != null || mine.posX != null;
  const custom = size === 'lg' || hasNumbers;

  const setMine = (patch: HeroSize) => onChange({ heroLayout: { ...layout, [size]: { ...mine, ...patch } } });
  const toggleCustom = (on: boolean) => {
    if (on) { setMine({ overlayLeft: r.overlayLeft, overlayRight: r.overlayRight, posX: r.posX }); return; }
    const { overlayLeft, overlayRight, posX, ...rest } = mine;
    void overlayLeft; void overlayRight; void posX;
    const next = { ...layout };
    if (Object.keys(rest).length) next[size] = rest; else delete next[size];
    onChange({ heroLayout: next });
  };
  const slider = (label: string, key: 'overlayLeft' | 'overlayRight' | 'posX', hint?: string) => (
    <Field label={`${label}: ${r[key]}%`} hint={hint}>
      <input type="range" min={0} max={key === 'posX' ? 100 : 90} step={key === 'posX' ? 1 : 5} value={r[key]} disabled={!custom} onChange={(e) => setMine({ [key]: Number(e.target.value) })} />
    </Field>
  );

  const startDrag = (e: PointerEvent<HTMLUListElement>) => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box) return;
    const sx = e.clientX, sy = e.clientY, x0 = f.heroStatX, y0 = f.heroStatY;
    const move = (ev: globalThis.PointerEvent) => onChange({ heroStatX: clamp95(x0 + ((ev.clientX - sx) / box.width) * 100), heroStatY: clamp95(y0 + ((ev.clientY - sy) / box.height) * 100) });
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };

  const sizeName: Record<HeroSizeKey, string> = { lg: t('বড় স্ক্রিন (lg)', 'Large (lg)'), md: t('মাঝারি (md)', 'Medium (md)'), sm: t('ছোট / ফোন (sm)', 'Small (sm)') };
  const sizeHint: Record<HeroSizeKey, string> = { lg: '1024px+', md: '640–1023px', sm: '< 640px' };

  return (
    <>
      <ImageField label={t('ব্যানার ছবি (বাংলা পাতার জন্য)', 'Banner picture (Bengali page)')} value={f.heroImageUrl} onChange={(v) => onChange({ heroImageUrl: v })} hint={t('প্রস্তাবিত মাপ ১৬০০×৭৩০ পিক্সেল।', 'Suggested size 1600×730 px.')} />
      <ImageField label={t('ইংরেজি পাতার জন্য ছবি (ঐচ্ছিক)', 'Picture for the English page (optional)')} value={f.heroImageUrlEn} onChange={(v) => onChange({ heroImageUrlEn: v })} hint={t('না দিলে বাংলা ছবিই দেখাবে।', 'If empty, the Bengali picture is used.')} />

      {image ? (
        <>
          <Field label={t('ছবি কীভাবে দেখাবে', 'How the picture is used')}>
            <div className="y-stack">
              <label className="y-check"><input type="radio" name="heroMode" checked={f.heroMode === 'BACKGROUND'} onChange={() => onChange({ heroMode: 'BACKGROUND' })} /><span>{t('ব্যাকগ্রাউন্ড: ছবির উপরে মডিউলের শিরোনাম ও বিবরণ দেখান', 'Background: show the module title and description on top of the picture')}</span></label>
              <label className="y-check"><input type="radio" name="heroMode" checked={f.heroMode === 'BANNER'} onChange={() => onChange({ heroMode: 'BANNER' })} /><span>{t('পুরো ব্যানার ছবি: ছবিতে শিরোনাম ও লেখা আছে, ছবিটি সম্পূর্ণ দেখান', 'Full banner picture: the picture already contains the title and text, show it whole')}</span></label>
            </div>
          </Field>

          {f.heroMode === 'BACKGROUND' ? (
            <>
              <div className="mh-bar">
                <div className="hm-seg" role="tablist" aria-label={t('স্ক্রিনের মাপ', 'Screen size')}>
                  {(['lg', 'md', 'sm'] as HeroSizeKey[]).map((s) => (
                    <button key={s} type="button" role="tab" aria-selected={size === s} className={size === s ? 'is-on' : ''} onClick={() => setSize(s)} title={sizeHint[s]}>{sizeName[s]}</button>
                  ))}
                </div>
                <div className="hm-seg" aria-label={t('প্রিভিউর ভাষা', 'Preview language')}>
                  <button type="button" className={previewLang === 'bn' ? 'is-on' : ''} onClick={() => setPreviewLang('bn')}>বাংলা</button>
                  <button type="button" className={previewLang === 'en' ? 'is-on' : ''} onClick={() => setPreviewLang('en')}>English</button>
                </div>
              </div>
              <p className="mh-note">{t(`এই মাপের স্ক্রিন: ${sizeHint[size]}। প্রিভিউ ${SIZE_WIDTH[size]}px চওড়ায় দেখানো হচ্ছে।`, `Screens ${sizeHint[size]}. The preview is drawn ${SIZE_WIDTH[size]}px wide, like a real screen.`)}</p>

              {size !== 'lg' ? (
                <label className="y-check"><input type="checkbox" checked={custom} onChange={(e) => toggleCustom(e.target.checked)} /><span>{t('এই স্ক্রিনে আলাদা ছবির সেটিং ব্যবহার করুন', 'Use different picture settings on this screen size')}</span></label>
              ) : null}
              <div className="adm-bi">
                {slider(t('ওভারলে গাঢ়ত্ব: বাম পাশ', 'Overlay darkness: left side'), 'overlayLeft', t('লেখা যেদিকে, সেদিক গাঢ় করলে পড়া সহজ হয়।', 'Darken the side with the text to make it easy to read.'))}
                {slider(t('ওভারলে গাঢ়ত্ব: ডান পাশ', 'Overlay darkness: right side'), 'overlayRight')}
              </div>
              {slider(t('ছবির অবস্থান (বাম ↔ ডান)', 'Picture position (left ↔ right)'), 'posX', t('০ = ছবির বাম দিক দেখা যাবে, ১০০ = ডান দিক।', '0 = show the left of the picture, 100 = the right.'))}

              {size === 'lg' ? (
                <p className="mh-note">{t('বড় স্ক্রিনে উপরের শিরোনাম ও বিবরণ ব্যবহার হয়। নতুন লাইনের জন্য <br> লিখুন।', 'Large screens use the Title and Description fields above. Type <br> for a new line.')}</p>
              ) : (
                <div className="y-stack">
                  <div className="adm-bi">
                    <Field label={`${t('এই স্ক্রিনের শিরোনাম', 'Title for this size')} · বাংলা`} hint={t('খালি রাখলে বড় স্ক্রিনেরটাই চলবে।', 'Empty = same as the larger size.')}><input className="y-input" value={mine.titleBn ?? ''} placeholder={inherited.titleBn} onChange={(e) => setMine({ titleBn: e.target.value })} /></Field>
                    <Field label={`${t('এই স্ক্রিনের শিরোনাম', 'Title for this size')} · English`}><input className="y-input" value={mine.titleEn ?? ''} placeholder={inherited.titleEn} onChange={(e) => setMine({ titleEn: e.target.value })} /></Field>
                  </div>
                  <div className="adm-bi">
                    <Field label={`${t('এই স্ক্রিনের বিবরণ', 'Description for this size')} · বাংলা`}><textarea className="y-input" rows={3} value={mine.descBn ?? ''} placeholder={inherited.descBn ?? ''} onChange={(e) => setMine({ descBn: e.target.value })} /></Field>
                    <Field label={`${t('এই স্ক্রিনের বিবরণ', 'Description for this size')} · English`}><textarea className="y-input" rows={3} value={mine.descEn ?? ''} placeholder={inherited.descEn ?? ''} onChange={(e) => setMine({ descEn: e.target.value })} /></Field>
                  </div>
                </div>
              )}

              <ScaledFrame width={SIZE_WIDTH[size]}>
                <ModuleHero
                  lang={previewLang} forceSize={size} index={0} count={24} total={11} done={1} pct={9}
                  data={{
                    icon: f.icon || null, titleBn: f.titleBn, titleEn: f.titleEn, descBn: f.descriptionBn || null, descEn: f.descriptionEn || null,
                    heroImageUrl: f.heroImageUrl, heroImageUrlEn: f.heroImageUrlEn, heroMode: 'BACKGROUND', heroOverlay: f.heroOverlay, heroLayout: layout,
                    heroStatShow: f.heroStatShow, heroStatBg: f.heroStatBg, heroStatColor: f.heroStatColor, heroStatX: f.heroStatX, heroStatY: f.heroStatY,
                  }}
                />
              </ScaledFrame>
            </>
          ) : (
            <>
              <label className="y-check"><input type="checkbox" checked={f.heroStatShow} onChange={(e) => onChange({ heroStatShow: e.target.checked })} /><span>{t('ছবির উপরে মোট পাঠ, সম্পন্ন ও অগ্রগতি দেখান', 'Show lessons, done and progress on the picture')}</span></label>
              {f.heroStatShow ? (
                <>
                  <div className="adm-bi">
                    <ColorField label={t('ব্যাকগ্রাউন্ড রঙ', 'Background colour')} value={f.heroStatBg} onChange={(v) => onChange({ heroStatBg: v })} />
                    <ColorField label={t('লেখার রঙ', 'Text colour')} value={f.heroStatColor} onChange={(v) => onChange({ heroStatColor: v })} />
                  </div>
                  <div className="adm-bi">
                    <Field label={`${t('বাম থেকে দূরত্ব', 'From the left')}: ${f.heroStatX}%`}><input type="range" min={0} max={95} value={f.heroStatX} onChange={(e) => onChange({ heroStatX: Number(e.target.value) })} /></Field>
                    <Field label={`${t('উপর থেকে দূরত্ব', 'From the top')}: ${f.heroStatY}%`}><input type="range" min={0} max={95} value={f.heroStatY} onChange={(e) => onChange({ heroStatY: Number(e.target.value) })} /></Field>
                  </div>
                </>
              ) : null}
              <p className="mh-note">{t('সংখ্যাগুলো টেনে ছবির ফাঁকা জায়গায় বসান।', 'Drag the numbers to the empty space in your picture.')}</p>
              <div className="mhero-stage" ref={stageRef}>
                <img src={image} alt="" draggable={false} />
                {f.heroStatShow ? (
                  <ul className="mhero-stats" onPointerDown={startDrag} style={{ left: `${f.heroStatX}%`, top: `${f.heroStatY}%`, '--stat-bg': f.heroStatBg, '--stat-fg': f.heroStatColor } as CSSProperties}>
                    {[['11', t('মোট পাঠ', 'Lessons')], ['1', t('সম্পন্ন', 'Done')], ['9%', t('অগ্রগতি', 'Progress')]].map(([n, l]) => <li key={l}><b>{n}</b><span>{l}</span></li>)}
                  </ul>
                ) : null}
              </div>
            </>
          )}
        </>
      ) : null}
    </>
  );
}
