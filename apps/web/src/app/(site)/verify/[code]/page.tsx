'use client';
import { useParams } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { Spinner } from '@/components/ui';
import { useApi } from '@/lib/hooks';
import { useFmt, useLang } from '@/lib/i18n';

interface Check { valid: boolean; status: 'VALID' | 'EXPIRED' | 'REVOKED'; type: 'COMPLETION' | 'FINAL'; serial: string; holderName: string; courseTitleBn: string; courseTitleEn: string; issuedAt: string; expiresAt: string | null }

export default function VerifyPage() {
  const { code } = useParams<{ code: string }>();
  const { t, lang } = useLang();
  const f = useFmt();
  const { data, error, loading } = useApi<Check>(`/certificates/verify/${encodeURIComponent(code)}`);
  const status = data?.status;
  const color = status === 'VALID' ? '#1f9d57' : status === 'EXPIRED' ? '#c28a00' : '#c93a3a';
  const title = status === 'VALID' ? t('সনদটি বৈধ', 'This certificate is valid') : status === 'EXPIRED' ? t('সনদের মেয়াদ শেষ', 'This certificate has expired') : t('সনদটি বাতিল করা হয়েছে', 'This certificate was revoked');

  return (
    <>
      <SiteHeader />
      <div className="auth-wrap">
        <div className="auth-card cert-check">
          {loading ? <Spinner /> : data ? (
            <>
              <div className="cert-check__icon" style={{ background: color }}>{status === 'VALID' ? '✓' : '!'}</div>
              <h1>{title}</h1>
              <dl>
                <dt>{t('নাম', 'Name')}</dt><dd>{data.holderName}</dd>
                <dt>{t('সনদ', 'Certificate')}</dt><dd>{data.type === 'FINAL' ? t('যুব স্বাস্থ্য দূত সনদ', 'Young Health Ambassador Certificate') : t('সমাপ্তি সনদ', 'Certificate of Completion')}</dd>
                <dt>{t('কোর্স', 'Course')}</dt><dd>{lang === 'bn' ? data.courseTitleBn : data.courseTitleEn}</dd>
                <dt>{t('ক্রমিক নং', 'Serial')}</dt><dd>{data.serial}</dd>
                <dt>{t('প্রদানের তারিখ', 'Issued')}</dt><dd>{f.date(data.issuedAt)}</dd>
                {data.expiresAt ? (<><dt>{t('মেয়াদ', 'Valid until')}</dt><dd>{f.date(data.expiresAt)}</dd></>) : null}
              </dl>
            </>
          ) : (
            <>
              <div className="cert-check__icon" style={{ background: '#c93a3a' }}>?</div>
              <h1>{t('সনদ পাওয়া যায়নি', 'Certificate not found')}</h1>
              <p>{error ?? t('কোডটি ঠিক আছে কি না আবার দেখুন।', 'Please check the code and try again.')}</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
