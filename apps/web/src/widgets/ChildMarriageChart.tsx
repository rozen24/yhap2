'use client';
import { useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';
import { useLang } from '@/lib/i18n';

Chart.register(...registerables);

// Share of women aged 20-24 first married or in union before 18 (percent). Moved here unchanged from the old dashboard.html.
const LABELS = {
  en: ['Bangladesh', 'Nepal', 'Afghanistan', 'India', 'Bhutan', 'Pakistan', 'Sri Lanka', 'Maldives', 'South Asia', 'World'],
  bn: ['বাংলাদেশ', 'নেপাল', 'আফগানিস্তান', 'ভারত', 'ভুটান', 'পাকিস্তান', 'শ্রীলঙ্কা', 'মালদ্বীপ', 'দক্ষিণ এশিয়া', 'বিশ্ব'],
};
const VALUES = [51, 40, 28, 27, 26, 18, 10, 2, 29, 20];
const PALETTE = ['#ff0000', '#A78BFA', '#34D399', '#60A5FA', '#F59E0B', '#FB7185', '#F97316', '#22D3EE', '#2563EB', '#9CA3AF'];
const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

/** Breaks a multi-word label over several lines so it fits under its bar. */
const wrap = (s: string, max = 10): string | string[] => {
  if (s.length <= max) return s;
  const words = s.split(' ');
  if (words.length === 1) return s;
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (test.length > max) { if (line) out.push(line); line = w; } else line = test;
  }
  if (line) out.push(line);
  return out;
};

export default function ChildMarriageChart() {
  const { lang } = useLang();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const num = (v: number | string) => (lang === 'bn' ? String(v).replace(/\d/g, (d) => BN_DIGITS[Number(d)]) : String(v));
    const top = VALUES.indexOf(Math.max(...VALUES)); // the highest bar gets a heavy outline
    const chart = new Chart(ref.current, {
      type: 'bar',
      data: {
        labels: LABELS[lang].map((l) => wrap(l)),
        datasets: [{
          label: '% of women 20–24 first married/union before 18',
          data: VALUES,
          backgroundColor: PALETTE,
          borderColor: (c) => (c.dataIndex === top ? '#000000' : 'rgba(0,0,0,0.15)'),
          borderWidth: (c) => (c.dataIndex === top ? 3 : 1),
          borderRadius: 6,
          barPercentage: 0.65,
          categoryPercentage: 0.7,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { suggestedMin: 0, suggestedMax: 100, ticks: { callback: (v) => `${num(v)}%` } },
          x: { ticks: { autoSkip: false, maxRotation: 0, minRotation: 0, padding: 6 } },
        },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${num(Number(c.raw))}%` } } },
        animation: { duration: 900, easing: 'easeOutCubic' },
      },
    });
    return () => chart.destroy();
  }, [lang]);

  return (
    <div style={{ position: 'relative', width: '100%', height: 'clamp(300px, 60vw, 500px)' }}>
      <canvas ref={ref} role="img" aria-label="Child marriage before 18: Bangladesh vs South Asia vs World" />
    </div>
  );
}
