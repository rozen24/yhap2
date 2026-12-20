'use client';
import { Badge, Button } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

export interface PublishStatus { hasChanges: boolean; publishedAt: string | null; publishedBy: string | null }

/** Edits are a draft. This bar shows whether visitors still see the old page, and lets you preview, publish or discard. */
export function PublishBar({ status, onChanged }: { status: PublishStatus; onChanged: () => void }) {
  const { t, lang } = useLang();
  const act = useAction();
  const when = status.publishedAt ? new Date(status.publishedAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : null;
  const run = async (path: string) => { if ((await act.run(async () => { await api(path, { body: {} }); return true; })) !== undefined) onChanged(); };
  const discard = () => { if (window.confirm(t('অপ্রকাশিত সব পরিবর্তন বাতিল করে প্রকাশিত পাতায় ফিরে যাবেন?', 'Throw away all unpublished changes and go back to the live page?'))) void run('/admin/home/discard'); };
  return (
    <div className={`hm-publish${status.hasChanges ? ' is-dirty' : ''}`} role="status">
      <div className="hm-publish__text">
        <b>{status.hasChanges ? <>● {t('অপ্রকাশিত পরিবর্তন আছে', 'You have unpublished changes')}</> : <>✓ {t('সাইট হালনাগাদ আছে', 'The live site is up to date')}</>}</b>
        <small>
          {status.hasChanges ? t('দর্শকরা এখনও আগের পাতা দেখছেন। প্রিভিউ দেখে প্রকাশ করুন।', 'Visitors still see the previous page. Preview, then publish.') : t('আপনার সব পরিবর্তন সাইটে আছে।', 'All your changes are on the site.')}
          {when ? ` · ${t('সর্বশেষ প্রকাশ', 'Last published')}: ${when}${status.publishedBy ? ` ${t('— প্রকাশক', 'by')} ${status.publishedBy}` : ''}` : ''}
        </small>
        {act.error ? <small className="y-error">{act.error}</small> : null}
      </div>
      <div className="y-row">
        <a className="y-btn y-btn--soft" href="/?preview=1" target="_blank" rel="noreferrer">👁 {t('প্রিভিউ', 'Preview draft')} ↗</a>
        {status.hasChanges ? <Button variant="ghost" busy={act.busy} onClick={discard}>{t('পরিবর্তন বাতিল', 'Discard changes')}</Button> : null}
        <Button busy={act.busy} disabled={!status.hasChanges} onClick={() => void run('/admin/home/publish')}>{t('প্রকাশ করুন', 'Publish')}</Button>
        {!status.hasChanges ? <Badge tone="green">{t('লাইভ', 'Live')}</Badge> : null}
      </div>
    </div>
  );
}
