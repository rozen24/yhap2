import { Db } from './client';

export const DEFAULT_COURSE = {
  slug: 'yhap-core',
  titleBn: 'যুব স্বাস্থ্য দূত প্রশিক্ষণ কোর্স',
  titleEn: 'Young Health Ambassador Training Course',
  descriptionBn: 'কিশোর-কিশোরী ও তরুণদের স্বাস্থ্য, পুষ্টি, মানসিক স্বাস্থ্য ও অধিকার বিষয়ে ২৪টি মডিউল।',
  descriptionEn: 'Twenty-four modules on adolescent and youth health, nutrition, mental health and rights.',
  passMarkPercent: 60,
  validityMonths: 24,
};

export async function ensureCourse(db: Db, publish = true) {
  return db.course.upsert({
    where: { slug: DEFAULT_COURSE.slug },
    create: { ...DEFAULT_COURSE, status: publish ? 'PUBLISHED' : 'DRAFT' },
    update: {},
  });
}
