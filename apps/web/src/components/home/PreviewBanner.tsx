'use client';
import { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useLang } from '@/lib/i18n';

/** Floats over a preview of the unpublished page, so nobody mistakes it for the live site. */
export function PreviewBanner() {
  const { t } = useLang();
  const { can } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/admin/home/publish', { body: {} });
      window.location.assign('/');
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <div className="preview-bar" role="status">
      <span className="preview-bar__tag">👁 {t('প্রিভিউ', 'Preview')}</span>
      <span className="preview-bar__text">{t('এটি অপ্রকাশিত খসড়া। দর্শকরা এটি দেখেন না।', 'This is the unpublished draft. Visitors do not see it.')}</span>
      {error ? <span className="preview-bar__error">{error}</span> : null}
      <a href="/admin/home">{t('সম্পাদনায় ফিরুন', 'Back to editor')}</a>
      {can('site.manage') ? <button type="button" onClick={() => void publish()} disabled={busy}>{busy ? '…' : t('এখনই প্রকাশ করুন', 'Publish now')}</button> : null}
      <a href="/">{t('প্রিভিউ বন্ধ', 'Exit preview')}</a>
    </div>
  );
}
