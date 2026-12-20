export const bnNum = new Intl.NumberFormat('bn-BD');
export const enNum = new Intl.NumberFormat('en-US');
export type Lang = 'bn' | 'en';
export const numberFor = (lang: Lang) => (x: number) => (lang === 'bn' ? bnNum : enNum).format(x);

/** Every module quiz needs this share of correct answers (the API enforces it). */
export const MODULE_QUIZ_PASS_PERCENT = 80;
