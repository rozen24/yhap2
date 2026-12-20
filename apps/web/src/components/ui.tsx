'use client';
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useLang } from '@/lib/i18n';

export function Button({ variant = 'primary', busy, className = '', children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'soft'; busy?: boolean }) {
  return (
    <button className={`y-btn y-btn--${variant} ${className}`} disabled={disabled || busy} {...rest}>
      {busy ? <span className="y-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children, className = '' }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={`y-field ${className}`}>
      <span className="y-field__label">{label}</span>
      {children}
      {hint ? <span className="y-field__hint">{hint}</span> : null}
      {error ? <span className="y-field__error">{error}</span> : null}
    </label>
  );
}

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'info' | 'success' | 'warn'; children: ReactNode }) {
  if (!children) return null;
  return <div className={`y-alert y-alert--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function Badge({ tone = 'gray', children }: { tone?: 'gray' | 'blue' | 'green' | 'yellow' | 'red'; children: ReactNode }) {
  return <span className={`y-badge y-badge--${tone}`}>{children}</span>;
}

export function Card({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`y-card ${className}`}>
      {title || actions ? (
        <header className="y-card__head">
          <h2>{title}</h2>
          <div className="y-card__actions">{actions}</div>
        </header>
      ) : null}
      {children}
    </section>
  );
}

export const Spinner = () => <div className="y-loading" role="status" aria-label="Loading"><span className="y-spin y-spin--lg" /></div>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="y-empty">{children}</p>;

export function Pager({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  const { t } = useLang();
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="y-pager">
      <span>{t(`মোট ${total}`, `${total} total`)}</span>
      <Button variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>←</Button>
      <span>{page} / {pages}</span>
      <Button variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>→</Button>
    </div>
  );
}

export function Modal({ open, title, onClose, children, wide }: { open: boolean; title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="y-modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`y-modal__box ${wide ? 'y-modal__box--wide' : ''}`} role="dialog" aria-modal="true">
        <header><h2>{title}</h2><button className="y-modal__x" onClick={onClose} aria-label="Close">×</button></header>
        <div className="y-modal__body">{children}</div>
      </div>
    </div>
  );
}

export function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div className="y-seg" role="group" aria-label="Language">
      <button aria-pressed={lang === 'bn'} onClick={() => setLang('bn')}>বাংলা</button>
      <button aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
    </div>
  );
}
