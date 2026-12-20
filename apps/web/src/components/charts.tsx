'use client';
import {
  ArcElement, BarElement, CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';

ChartJS.register(ArcElement, BarElement, CategoryScale, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip);
ChartJS.defaults.font.family = "'Hind Siliguri', system-ui, sans-serif";
ChartJS.defaults.color = '#3D5A6C';

export const PALETTE = ['#1CABE2', '#00689D', '#FFC20E', '#2ECC71', '#0D47A1', '#69CEEC', '#E8618C', '#8E6FD8'];

const num = (v: number | null | undefined) => (v == null ? 0 : v);

export function BarChart({ labels, series, horizontal, height = 280 }: { labels: string[]; series: { label: string; data: (number | null)[]; color?: string }[]; horizontal?: boolean; height?: number }) {
  const options: ChartOptions<'bar'> = {
    indexAxis: horizontal ? 'y' : 'x', responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: series.length > 1, position: 'bottom' } },
    scales: { x: { grid: { display: !horizontal } }, y: { beginAtZero: true, grid: { display: horizontal ? false : true } } },
  };
  return (
    <div style={{ height }}>
      <Bar options={options} data={{ labels, datasets: series.map((s, i) => ({ label: s.label, data: s.data.map(num), backgroundColor: s.color ?? PALETTE[i % PALETTE.length], borderRadius: 4, maxBarThickness: 28 })) }} />
    </div>
  );
}

export function DoughnutChart({ labels, data, height = 240 }: { labels: string[]; data: (number | null)[]; height?: number }) {
  return (
    <div style={{ height }}>
      <Doughnut
        options={{ responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom' } } }}
        data={{ labels, datasets: [{ data: data.map(num), backgroundColor: PALETTE, borderWidth: 2, borderColor: '#fff' }] }}
      />
    </div>
  );
}

export function LineChart({ labels, series, height = 260 }: { labels: string[]; series: { label: string; data: (number | null)[]; color?: string }[]; height?: number }) {
  return (
    <div style={{ height }}>
      <Line
        options={{ responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }}
        data={{
          labels,
          datasets: series.map((s, i) => {
            const c = s.color ?? PALETTE[i % PALETTE.length];
            return { label: s.label, data: s.data.map(num), borderColor: c, backgroundColor: `${c}22`, fill: i === 0, tension: 0.35, pointRadius: 3 };
          }),
        }}
      />
    </div>
  );
}
