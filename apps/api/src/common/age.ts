import { Prisma } from '../generated/prisma/client';

export const AGE_GROUPS = ['<10', '10-14', '15-19', '20-24', '25+', 'unknown'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

export function ageInYears(dob: Date, now = new Date()): number {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

export function ageGroupOf(dob: Date | null | undefined, now = new Date()): AgeGroup {
  if (!dob) return 'unknown';
  const a = ageInYears(dob, now);
  return a < 10 ? '<10' : a < 15 ? '10-14' : a < 20 ? '15-19' : a < 25 ? '20-24' : '25+';
}

/** SQL expression giving the age group of a user row aliased as `u`. */
export const AGE_GROUP_SQL = Prisma.sql`(CASE
  WHEN u."dateOfBirth" IS NULL THEN 'unknown'
  WHEN date_part('year', age(u."dateOfBirth")) < 10 THEN '<10'
  WHEN date_part('year', age(u."dateOfBirth")) < 15 THEN '10-14'
  WHEN date_part('year', age(u."dateOfBirth")) < 20 THEN '15-19'
  WHEN date_part('year', age(u."dateOfBirth")) < 25 THEN '20-24'
  ELSE '25+' END)`;
