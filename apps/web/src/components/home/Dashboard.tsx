'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from 'react';
import { numberFor } from '@/components/learn/format';
import type { HomeItem, HomeSectionData } from '@/lib/home';
import { useLang } from '@/lib/i18n';
import { Duo, Heading } from './rich';
import { chartRows, highlightRows, kpiValue, type PublicStats, type Row } from './live';

const BLUE = '#1CABE2';
const COLORS = { gender: [BLUE, '#EC407A', '#F5A623'], age: [BLUE, '#80BD41', '#F5A623'] };

function useLiveStats(enabled: boolean) {
  const [stats, setStats] = useState<PublicStats | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetch('/api/v1/public/stats').then((r) => (r.ok ? r.json() : null)).then((d) => alive && setStats(d)).catch(() => undefined);
    return () => { alive = false; };
  }, [enabled]);
  return stats;
}

/** Draws the numbers on bars, slices and points, without needing a plugin. */
const valueLabels = {
  id: 'valueLabels',
  afterDatasetsDraw(chart: any, _a: any, opts: any) {
    const { ctx } = chart;
    const meta = chart.getDatasetMeta(0);
    const data: number[] = chart.data.datasets[0].data;
    const total = data.reduce((a, b) => a + b, 0) || 1;
    const fmt = (n: number) => n.toLocaleString('en-US');
    ctx.save();
    ctx.font = '700 11px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    meta.data.forEach((el: any, i: number) => {
      if (opts.kind === 'bar') { ctx.fillStyle = opts.color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(fmt(data[i]), el.x + 6, el.y); }
      else if (opts.kind === 'doughnut') { const p = el.tooltipPosition(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 12px "Plus Jakarta Sans", sans-serif'; if (data[i] / total > 0.04) ctx.fillText(`${((data[i] / total) * 100).toFixed(1)}%`, p.x, p.y); }
      else if (opts.kind === 'line' && (data.length <= 14 || i % 2 === 0)) { ctx.fillStyle = opts.color; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.font = '700 10px "Plus Jakarta Sans", sans-serif'; ctx.fillText(fmt(data[i]), el.x, el.y - 6); }
    });
    ctx.restore();
  },
};

function ChartCanvas({ kind, rows, xTitle, yTitle, dark }: { kind: 'division' | 'gender' | 'age' | 'trend'; rows: Row[]; xTitle?: string; yTitle?: string; dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify([kind, rows, xTitle, yTitle, dark]);
  useEffect(() => {
    let chart: any;
    let alive = true;
    (async () => {
      const { Chart, registerables } = await import('chart.js');
      if (!alive || !ref.current) return;
      Chart.register(...registerables);
      const tc = dark ? '#93C5DA' : '#3D5A6C';
      const gc = dark ? 'rgba(255,255,255,0.08)' : 'rgba(13,27,42,0.08)';
      const cardBg = getComputedStyle(document.documentElement).getPropertyValue('--bg-card').trim() || '#fff';
      const labels = rows.map((r) => r.label);
      const values = rows.map((r) => r.value);
      const total = values.reduce((a, b) => a + b, 0) || 1;
      const k = (v: number) => (v >= 1000 ? `${v / 1000}K` : v);
      Chart.defaults.font.family = "'Plus Jakarta Sans','Hind Siliguri',sans-serif";
      let config: any;
      if (kind === 'division') {
        config = {
          type: 'bar', data: { labels, datasets: [{ data: values, backgroundColor: BLUE, borderRadius: 4, barThickness: 15 }] },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, layout: { padding: { right: 44 } },
            plugins: { legend: { display: false }, valueLabels: { kind: 'bar', color: tc } },
            scales: { x: { suggestedMax: Math.max(...values, 1) * 1.15, grid: { color: gc }, ticks: { color: tc, callback: k }, title: { display: !!yTitle, text: yTitle, color: tc, font: { size: 11 } } }, y: { grid: { display: false }, ticks: { color: tc, font: { weight: 600 } } } } },
          plugins: [valueLabels],
        };
      } else if (kind === 'trend') {
        config = {
          type: 'line', data: { labels, datasets: [{ data: values, borderColor: BLUE, backgroundColor: 'rgba(28,171,226,0.12)', fill: true, tension: 0.35, borderWidth: 2.5, pointBackgroundColor: BLUE, pointRadius: 4, pointHoverRadius: 6 }] },
          options: { responsive: true, maintainAspectRatio: false, layout: { padding: { top: 18 } },
            plugins: { legend: { display: false }, valueLabels: { kind: 'line', color: tc } },
            scales: { x: { grid: { display: false }, ticks: { color: tc }, title: { display: !!xTitle, text: xTitle, color: tc, font: { size: 11 } } }, y: { beginAtZero: true, suggestedMax: Math.max(...values, 1) * 1.15, grid: { color: gc }, ticks: { color: tc, callback: k }, title: { display: !!yTitle, text: yTitle, color: tc, font: { size: 11 } } } } },
          plugins: [valueLabels],
        };
      } else {
        config = {
          type: 'doughnut',
          data: { labels: rows.map((r) => `${r.label}: ${r.value.toLocaleString('en-US')} (${((r.value / total) * 100).toFixed(1)}%)`), datasets: [{ data: values, backgroundColor: COLORS[kind], borderColor: cardBg, borderWidth: 3 }] },
          options: { responsive: true, maintainAspectRatio: false, cutout: '66%', plugins: { legend: { position: 'bottom', labels: { color: tc, boxWidth: 12, padding: 12, font: { size: 11 } } }, valueLabels: { kind: 'doughnut' } } },
          plugins: [valueLabels],
        };
      }
      chart = new Chart(ref.current, config);
    })();
    return () => { alive = false; chart?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <canvas ref={ref} />;
}

function ChartCard({ item, stats }: { item: HomeItem; stats: PublicStats | null }) {
  const { lang, theme } = useLang();
  const f = numberFor(lang);
  const { rows, live, waiting } = chartRows(item, stats, lang);
  const kind = item.data.chart as 'division' | 'gender' | 'age' | 'trend';
  const donut = kind === 'gender' || kind === 'age';
  const total = rows.reduce((a, r) => a + r.value, 0);
  return (
    <div className="dash-card">
      <div className="dash-card-title bn">{item.titleBn ?? item.titleEn}{live ? <span className="dash-live-tag">live</span> : null}</div>
      <div className="dash-card-title en">{item.titleEn ?? item.titleBn}{live ? <span className="dash-live-tag">live</span> : null}</div>
      <div className="chart-box chart-box-tall">
        {rows.length ? <ChartCanvas kind={kind} rows={rows} xTitle={item.data.xTitle} yTitle={item.data.yTitle} dark={theme === 'dark'} /> : <div className="chart-empty">{waiting ? '…' : lang === 'bn' ? 'এখনও তথ্য নেই' : 'No data yet'}</div>}
        {donut && rows.length ? <div className="donut-center"><small className="bn">মোট</small><small className="en">TOTAL</small><b>{f(total)}</b></div> : null}
      </div>
      {item.data.noteBn || item.data.noteEn ? <div className="dash-ratio"><Duo bn={item.data.noteBn} en={item.data.noteEn} /></div> : null}
    </div>
  );
}

function HighlightsCard({ item, stats }: { item: HomeItem; stats: PublicStats | null }) {
  const { lang } = useLang();
  const f = numberFor(lang);
  const d = item.data;
  const { top, bottom } = highlightRows(item, stats, lang);
  const list = (rows: Row[]) => rows.map((r, i) => <div className="hl-row" key={r.label}><span>{i + 1}. {r.label}</span><b>{f(r.value)}</b></div>);
  return (
    <div className="dash-card">
      <div className="dash-card-title bn">{item.titleBn ?? item.titleEn}</div>
      <div className="dash-card-title en">{item.titleEn ?? item.titleBn}</div>
      <div className="hl-grid">
        <div className="hl-card"><div className="hl-head"><span className="hl-badge hl-up">📈</span><Duo className="hl-title" bn={d.topTitleBn} en={d.topTitleEn} /></div>{list(top)}</div>
        <div className="hl-card"><div className="hl-head"><span className="hl-badge hl-down">📉</span><Duo className="hl-title" bn={d.bottomTitleBn} en={d.bottomTitleEn} /></div>{list(bottom)}</div>
      </div>
    </div>
  );
}

export function DashboardSection({ s }: { s: HomeSectionData }) {
  const { lang } = useLang();
  const stats = useLiveStats(s.items.some((i) => i.data.source === 'live'));
  const kpis = s.items.filter((i) => i.data.kind === 'kpi');
  const charts = s.items.filter((i) => i.data.kind === 'chart');
  const highlights = s.items.filter((i) => i.data.kind === 'highlights');
  const row1 = charts.slice(0, 3);
  const rest = charts.slice(3);
  return (
    <section className={`section dashboard-section section--${s.settings.background === 'alt' ? 'alt' : 'plain'}`} id={s.anchor ?? undefined}>
      <div className="section-inner dash-inner">
        <div className="dash-header">
          <div>
            <Duo as="div" className="section-label" bn={s.labelBn} en={s.labelEn} />
            <Heading className="dash-title" bn={s.titleBn} en={s.titleEn} />
          </div>
        </div>
        {kpis.length ? (
          <div className="kpi-grid">
            {kpis.map((i) => {
              const v = kpiValue(i, stats, lang);
              return (
                <div key={i.id} className={`kpi-card kpi-${i.data.color ?? 'blue'}`}>
                  <div className="kpi-icon">{i.icon}</div>
                  <div>
                    <Duo as="div" className="kpi-label" bn={i.titleBn} en={i.titleEn} />
                    <div className="kpi-value">{v.value}</div>
                    {v.sub ? <div className="kpi-sub">{v.sub}</div> : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
        {row1.length ? <div className="dash-grid-3">{row1.map((i) => <ChartCard key={i.id} item={i} stats={stats} />)}</div> : null}
        {rest.length || highlights.length ? (
          <div className="dash-grid-2">
            {rest[0] ? <ChartCard item={rest[0]} stats={stats} /> : null}
            {highlights.map((i) => <HighlightsCard key={i.id} item={i} stats={stats} />)}
          </div>
        ) : null}
        {rest.slice(1).length ? <div className="dash-grid-3">{rest.slice(1).map((i) => <ChartCard key={i.id} item={i} stats={stats} />)}</div> : null}
      </div>
    </section>
  );
}
