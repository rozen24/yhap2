/* eslint-disable @typescript-eslint/no-explicit-any */
export type QType = 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE';
export interface Opt { textBn: string; textEn: string; isCorrect: boolean }
export interface Q { type: QType; textBn: string; textEn: string; explanationBn: string; explanationEn: string; points: number; options: Opt[] }

/** A saved question also carries id, assessmentId, position, questionId. The API rejects those when sent back, so keep only what the editor edits. */
export function fromServerQuestion(q: any): Q {
  return {
    type: q.type, textBn: q.textBn ?? '', textEn: q.textEn ?? '',
    explanationBn: q.explanationBn ?? '', explanationEn: q.explanationEn ?? '', points: q.points ?? 1,
    options: (q.options ?? []).map((o: any) => ({ textBn: o.textBn ?? '', textEn: o.textEn ?? '', isCorrect: !!o.isCorrect })),
  };
}

export function toQuestionBody(q: Q) {
  return {
    type: q.type, textBn: q.textBn, textEn: q.textEn,
    explanationBn: q.explanationBn || undefined, explanationEn: q.explanationEn || undefined, points: q.points,
    options: q.options.map((o) => ({ textBn: o.textBn, textEn: o.textEn, isCorrect: o.isCorrect })),
  };
}
