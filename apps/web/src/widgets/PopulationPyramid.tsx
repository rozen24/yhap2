'use client';
import { useEffect, useRef } from 'react';
import { Chart, registerables, type Plugin } from 'chart.js';

Chart.register(...registerables);

// Bangladesh population by age group and sex, Population and Housing Census 2022 (percent of population).
// Moved here unchanged from the old dashboard.html.
const MALE = [-7.63, -7.41, -7.82, -8.5, -8.27, -7.92, -6.46, -6.68, -6.04, -4.92, -4.14, -3.78, -2.78, -2.59, -1.77, -1.26, -0.56, -0.18, -0.12, -0.06, -0.01];
const FEMALE = [7.95, 7.92, 8.51, 8.07, 6.72, 7.92, 6.46, 5.66, 6.04, 5.12, 4.13, 4.0, 2.96, 3.01, 2.15, 1.57, 0.67, 0.46, 0.17, 0.08, 0.01];
const LABELS = {
  bn: ['০-৪', '৫-৯', '১০-১৪', '১৫-১৯', '২০-২৪', '২৫-২৯', '৩০-৩৪', '৩৫-৩৯', '৪০-৪৪', '৪৫-৪৯', '৫০-৫৪', '৫৫-৫৯', '৬০-৬৪', '৬৫-৬৯', '৭০-৭৪', '৭৫-৭৯', '৮০-৮৪', '৮৫-৮৯', '৯০-৯৪', '৯৫-৯৯', '১০০+'],
  en: ['0-4', '5-9', '10-14', '15-19', '20-24', '25-29', '30-34', '35-39', '40-44', '45-49', '50-54', '55-59', '60-64', '65-69', '70-74', '75-79', '80-84', '85-89', '90-94', '95-99', '100+'],
};
const TEXT = {
  bn: { male: 'পুরুষ', female: 'মহিলা', x: 'জনসংখ্যা (মিলিয়নে)', y: 'বয়স গ্রুপ', ref: 'POPULATION & HOUSING CENSUS 2022' },
  en: { male: 'Male', female: 'Female', x: 'Population (Millions)', y: 'Age Group', ref: 'POPULATION & HOUSING CENSUS 2022' },
};
const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const toBn = (n: number | string) => String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
const YOUTH_BANDS = new Set([2, 3, 4]); // 10-14, 15-19, 20-24: the ages the programme works with

const youthBand: Plugin<'bar'> = {
  id: 'ageBandHighlightBg',
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea, scales } = chart;
    const y = scales.y;
    ctx.save();
    LABELS.en.forEach((_, i) => {
      if (!YOUTH_BANDS.has(i)) return;
      const cur = y.getPixelForValue(i);
      const next = i < LABELS.en.length - 1 ? y.getPixelForValue(i + 1) : cur + (cur - y.getPixelForValue(Math.max(0, i - 1)));
      const height = Math.max(12, Math.abs(next - cur));
      const top = cur - height / 2;
      ctx.fillStyle = 'rgba(253,92,48,0.12)';
      ctx.fillRect(chartArea.left, top, chartArea.right - chartArea.left, height);
      ctx.strokeStyle = 'rgba(253,92,48,0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(chartArea.left, top, chartArea.right - chartArea.left, height);
    });
    ctx.restore();
  },
};

export default function PopulationPyramid({ lang }: { lang: 'bn' | 'en' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const tx = TEXT[lang];
    const num = (v: number) => (lang === 'bn' ? toBn(Math.abs(v)) : String(Math.abs(v)));
    const colors = (base: string, highlight: string) => LABELS[lang].map((_, i) => (YOUTH_BANDS.has(i) ? highlight : base));
    const chart = new Chart(ref.current, {
      type: 'bar',
      data: {
        labels: LABELS[lang],
        datasets: [
          { label: tx.male, data: MALE, backgroundColor: colors('#2563EB', '#1D4ED8') },
          { label: tx.female, data: FEMALE, backgroundColor: colors('#F97316', '#EA580C') },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        scales: {
          x: { stacked: true, ticks: { callback: (v) => num(Number(v)) }, title: { display: true, text: tx.x } },
          y: { stacked: true, ticks: { autoSkip: false, font: { size: 10 } }, title: { display: true, text: tx.y } },
        },
        plugins: {
          legend: { position: 'top' },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${num(Number(c.raw))}%` } },
        },
      },
      plugins: [youthBand],
    });
    return () => chart.destroy();
  }, [lang]);

  return (
    <div style={{ width: '100%', maxHeight: 900, position: 'relative', height: 700 }}>
      <canvas ref={ref} role="img" aria-label={TEXT[lang].ref} style={{ display: 'block', boxSizing: 'border-box', height: 700, width: '100%' }} />
    </div>
  );
}
