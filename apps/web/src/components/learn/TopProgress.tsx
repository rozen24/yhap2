import { bnNum, enNum } from './format';

export interface TopProgressProps {
  /** Where the learner is: null on pages outside the modules (assessments, certificates, account). */
  module: { index: number; count: number; lessonIndex: number | null; lessonCount: number; pct: number; kind?: 'overview' | 'quiz' } | null;
  overall: { done: number; total: number; pct: number };
}

/** The progress block in the top bar: "Module 1/24 · Lesson 2/11", the bar, and "Module 1 progress: 9%". */
export function TopProgress({ module: m, overall }: TopProgressProps) {
  return (
    <div className="topbar__progress">
      <div className="progress-labels">
        {m ? (
          <>
            <span className="progress-label bn">
              মডিউল <strong>{bnNum.format(m.index + 1)}</strong>/{bnNum.format(m.count)} ·{' '}
              {m.lessonIndex !== null ? <>পাঠ <strong>{bnNum.format(m.lessonIndex + 1)}</strong>/{bnNum.format(m.lessonCount)}</> : (m.kind === 'quiz' ? 'কুইজ' : 'পরিচিতি')}
            </span>
            <span className="progress-label en">
              Module <strong>{enNum.format(m.index + 1)}</strong>/{enNum.format(m.count)} ·{' '}
              {m.lessonIndex !== null ? <>Lesson <strong>{enNum.format(m.lessonIndex + 1)}</strong>/{enNum.format(m.lessonCount)}</> : (m.kind === 'quiz' ? 'Quiz' : 'Overview')}
            </span>
          </>
        ) : (
          <>
            <span className="progress-label bn">কোর্সের অগ্রগতি</span>
            <span className="progress-label en">Course progress</span>
          </>
        )}
      </div>
      <div className="progress-track" role="progressbar" aria-valuenow={overall.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Overall course progress: ${overall.pct}%`}>
        <div className="progress-fill" id="topProgress" style={{ width: `${overall.pct}%` }} />
      </div>
      {m ? (
        <>
          <p className="progress-sub bn">মডিউল {bnNum.format(m.index + 1)} অগ্রগতি: <strong>{bnNum.format(m.pct)}%</strong></p>
          <p className="progress-sub en">Module {enNum.format(m.index + 1)} progress: <strong>{enNum.format(m.pct)}%</strong></p>
        </>
      ) : (
        <>
          <p className="progress-sub bn">{bnNum.format(overall.done)} / {bnNum.format(overall.total)} টি পাঠ সম্পন্ন</p>
          <p className="progress-sub en">{enNum.format(overall.done)} / {enNum.format(overall.total)} lessons completed</p>
        </>
      )}
    </div>
  );
}
