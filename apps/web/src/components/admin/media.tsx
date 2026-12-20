'use client';
import { useRef, useState } from 'react';
import { Alert, Button, Modal, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

interface MediaRow { id: string; url: string; originalName: string; mimeType: string; sizeBytes: number; createdAt: string }

/** The image library as a pop-up: pick a picture you uploaded before, or upload a new one. */
export function MediaPickerModal({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (url: string) => void }) {
  const { t } = useLang();
  const [search, setSearch] = useState('');
  const lib = useApi<{ total: number; items: MediaRow[] }>(open ? '/admin/media/library' : null, { query: { search: search || undefined } }, [open, search]);
  const act = useAction();
  const file = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.[0]) return;
    const fd = new FormData();
    fd.append('file', files[0]);
    const r = await act.run(() => api<{ url: string }>('/admin/media', { form: fd }));
    if (file.current) file.current.value = '';
    if (r) { onPick(r.url); onClose(); }
  };

  return (
    <Modal open={open} onClose={onClose} wide title={t('ছবি বাছাই করুন', 'Choose an image')}>
      <div className="y-row" style={{ marginBottom: 12 }}>
        <input className="y-input" style={{ flex: 1, minWidth: 180 }} placeholder={t('ফাইলের নাম খুঁজুন…', 'Search by file name…')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" hidden onChange={(e) => void upload(e.target.files)} />
        <Button busy={act.busy} onClick={() => file.current?.click()}>⬆ {t('নতুন ছবি আপলোড', 'Upload new image')}</Button>
      </div>
      <Alert>{act.error ?? lib.error}</Alert>
      {lib.loading && !lib.data ? <Spinner /> : null}
      {lib.data && !lib.data.items.length ? <p className="y-muted">{t('এখনও কোনো ছবি আপলোড হয়নি।', 'No images uploaded yet. Use the upload button.')}</p> : null}
      <div className="adm-media">
        {lib.data?.items.map((m) => (
          <button type="button" key={m.id} className="adm-media__item" onClick={() => { onPick(m.url); onClose(); }} title={m.originalName}>
            <img src={m.url} alt="" loading="lazy" />
            <span>{m.originalName}</span>
          </button>
        ))}
      </div>
      <p className="y-muted" style={{ marginTop: 12 }}>{t('ছবি এখানে না থাকলে নিচের ঘরে ঠিকানা লিখুন, যেমন /logos/logo1.jpg', 'Images that live in the site folder (apps/web/public) can be used by typing their address in the field, for example /logos/logo1.jpg.')}</p>
    </Modal>
  );
}

/** A picture field: preview, choose from the library, or type an address. */
export function ImageField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <div className="y-field">
      <span className="y-field__label">{label}</span>
      <div className="adm-image">
        <div className="adm-image__preview">{value ? <img src={value} alt="" /> : <span>{t('ছবি নেই', 'No image')}</span>}</div>
        <div className="adm-image__body">
          <input className="y-input" value={value} placeholder="/api/v1/media/… or /logos/logo1.jpg or https://…" onChange={(e) => onChange(e.target.value.trim())} />
          <div className="y-row">
            <Button type="button" variant="soft" className="y-btn--sm" onClick={() => setOpen(true)}>🖼 {t('লাইব্রেরি থেকে বাছুন / আপলোড', 'Choose / upload')}</Button>
            {value ? <Button type="button" variant="ghost" className="y-btn--sm" onClick={() => onChange('')}>{t('সরান', 'Remove')}</Button> : null}
          </div>
        </div>
      </div>
      {hint ? <span className="y-field__hint">{hint}</span> : null}
      <MediaPickerModal open={open} onClose={() => setOpen(false)} onPick={onChange} />
    </div>
  );
}
