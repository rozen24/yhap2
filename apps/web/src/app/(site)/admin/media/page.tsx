'use client';
import { useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Empty, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

interface MediaRow { id: string; url: string; originalName: string; mimeType: string; sizeBytes: number; createdAt: string }

export default function MediaLibrary() {
  const { t } = useLang();
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const lib = useApi<{ total: number; items: MediaRow[] }>('/admin/media/library', { query: { search: search || undefined } }, [search]);
  const act = useAction();
  const file = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.append('file', f);
      await act.run(() => api('/admin/media', { form: fd }));
    }
    if (file.current) file.current.value = '';
    lib.reload();
  };
  const copy = async (url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(url); setTimeout(() => setCopied(null), 1800); } catch { window.prompt(t('ঠিকানা কপি করুন', 'Copy the address'), url); }
  };
  const remove = async (m: MediaRow) => {
    if (!window.confirm(t('ছবিটি মুছবেন? যেখানে ব্যবহৃত হয়েছে সেখানে আর দেখা যাবে না।', `Delete "${m.originalName}"? It will disappear wherever it is used.`))) return;
    if ((await act.run(async () => { await api(`/admin/media/${m.id}`, { method: 'DELETE' }); return true; })) !== undefined) lib.reload();
  };
  const kb = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  return (
    <>
      <h1>{t('ছবির লাইব্রেরি', 'Images')}</h1>
      <p className="sub">{t('এখানে আপলোড করা ছবি হোম পেজ ও পাঠে ব্যবহার করা যায়।', 'Images uploaded here can be used on the home page, in the header and footer, and in lessons.')}</p>
      <Alert>{act.error ?? lib.error}</Alert>
      <Card title={`${lib.data?.total ?? 0} ${t('ছবি', 'images')}`} actions={
        <div className="y-row">
          <input className="y-input" style={{ width: 220 }} placeholder={t('খুঁজুন…', 'Search…')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <input ref={file} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" hidden onChange={(e) => void upload(e.target.files)} />
          <Button busy={act.busy} onClick={() => file.current?.click()}>⬆ {t('আপলোড', 'Upload')}</Button>
        </div>
      }>
        {lib.loading && !lib.data ? <Spinner /> : null}
        {lib.data && !lib.data.items.length ? <Empty>{t('কোনো ছবি নেই।', 'No images yet.')}</Empty> : null}
        <div className="adm-media adm-media--large">
          {lib.data?.items.map((m) => (
            <div className="adm-media__card" key={m.id}>
              <a href={m.url} target="_blank" rel="noreferrer"><img src={m.url} alt="" loading="lazy" /></a>
              <b title={m.originalName}>{m.originalName}</b>
              <small>{kb(m.sizeBytes)} · {new Date(m.createdAt).toLocaleDateString()}</small>
              <div className="y-row">
                <Button variant="soft" className="y-btn--sm" onClick={() => void copy(m.url)}>{copied === m.url ? <Badge tone="green">✓</Badge> : null} {t('ঠিকানা কপি', 'Copy address')}</Button>
                {can('lesson.publish') ? <Button variant="ghost" className="y-btn--sm" onClick={() => void remove(m)}>🗑</Button> : null}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
