'use client';
import type { GeoUnit } from '@/lib/types';
import { useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import { Field } from './ui';

interface Props {
  divisionId: number | null;
  districtId: number | null;
  onChange: (v: { divisionId: number | null; districtId: number | null }) => void;
  required?: boolean;
  any?: boolean; // show an "All" option (filters)
}

export function GeoSelect({ divisionId, districtId, onChange, required, any }: Props) {
  const { t, lang } = useLang();
  const divisions = useApi<GeoUnit[]>('/geo/divisions');
  const districts = useApi<GeoUnit[]>(divisionId ? `/geo/${divisionId}/children` : null, {}, [divisionId]);
  const name = (u: GeoUnit) => (lang === 'bn' ? u.nameBn : u.nameEn);
  return (
    <>
      <Field label={t('বিভাগ', 'Division')}>
        <select className="y-input" required={required} value={divisionId ?? ''} onChange={(e) => onChange({ divisionId: e.target.value ? Number(e.target.value) : null, districtId: null })}>
          <option value="">{any ? t('সব বিভাগ', 'All divisions') : t('বিভাগ বাছাই করুন', 'Select division')}</option>
          {divisions.data?.map((d) => <option key={d.id} value={d.id}>{name(d)}</option>)}
        </select>
      </Field>
      <Field label={t('জেলা', 'District')}>
        <select className="y-input" required={required} disabled={!divisionId} value={districtId ?? ''} onChange={(e) => onChange({ divisionId, districtId: e.target.value ? Number(e.target.value) : null })}>
          <option value="">{any ? t('সব জেলা', 'All districts') : t('জেলা বাছাই করুন', 'Select district')}</option>
          {divisionId ? districts.data?.map((d) => <option key={d.id} value={d.id}>{name(d)}</option>) : null}
        </select>
      </Field>
    </>
  );
}
