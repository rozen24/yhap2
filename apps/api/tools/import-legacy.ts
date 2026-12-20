/**
 * Loads tools/legacy-content.json (made by extract-legacy.ts) into the database:
 * one course, 24 modules and every lesson with Bengali and English bodies.
 * Safe to run again: lessons already edited in the admin panel are never overwritten.
 *
 *   npm run legacy:import            add what is missing
 *   npm run legacy:import -- --force refresh lessons nobody has edited yet
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Db, makePrisma } from '../prisma/client';
import { ensureCourse } from '../prisma/course-defaults';
import { sanitizeLessonHtml } from '../src/common/html';

interface LegacyLesson {
  legacyKey: string; position: number; titleBn: string; titleEn: string; bodyBn: string; bodyEn: string; widgets: string[]; placeholder: boolean;
}
interface LegacyModule {
  legacyKey: string; position: number; icon: string | null; titleBn: string; titleEn: string; descriptionBn: string | null; descriptionEn: string | null; lessons: LegacyLesson[];
}

export const LEGACY_FILE = join(__dirname, 'legacy-content.json');

const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;
const minutes = (html: string) => {
  const words = html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.min(60, Math.max(2, Math.round(words / 110)));
};

export async function importLegacy(db: Db, opts: { force?: boolean; log?: (s: string) => void } = {}) {
  const log = opts.log ?? console.log;
  if (!existsSync(LEGACY_FILE)) {
    log('· no tools/legacy-content.json found (run npm run legacy:extract) — skipping course import');
    return null;
  }
  const data = JSON.parse(readFileSync(LEGACY_FILE, 'utf8')) as { modules: LegacyModule[] };
  const course = await ensureCourse(db, true);
  const stats = { modules: 0, created: 0, refreshed: 0, keptEdited: 0, published: 0, drafts: 0, lostImages: 0, lostTables: 0, lostSvg: 0 };

  for (const m of data.modules) {
    const fields = { position: m.position, icon: m.icon, titleBn: m.titleBn, titleEn: m.titleEn, descriptionBn: m.descriptionBn, descriptionEn: m.descriptionEn };
    const mod = await db.courseModule.upsert({
      where: { legacyKey: m.legacyKey },
      create: { ...fields, courseId: course.id, legacyKey: m.legacyKey, status: 'PUBLISHED' },
      update: opts.force ? fields : {},
    });
    stats.modules++;

    for (const l of m.lessons) {
      const bodyBn = sanitizeLessonHtml(l.bodyBn);
      const bodyEn = sanitizeLessonHtml(l.bodyEn);
      for (const [src, dst] of [[l.bodyBn, bodyBn], [l.bodyEn, bodyEn]]) {
        stats.lostImages += Math.max(0, count(src, /<img\b/g) - count(dst, /<img\b/g));
        stats.lostTables += Math.max(0, count(src, /<table\b/g) - count(dst, /<table\b/g));
        stats.lostSvg += Math.max(0, count(src, /<svg\b/g) - count(dst, /<svg\b/g));
      }
      const live = !l.placeholder;
      const now = new Date();
      const content = {
        position: l.position, titleBn: l.titleBn, titleEn: l.titleEn, bodyBn, bodyEn, widgets: l.widgets,
        estimatedMinutes: live ? minutes(bodyEn || bodyBn) : null,
        ...(live
          ? { status: 'PUBLISHED' as const, liveTitleBn: l.titleBn, liveTitleEn: l.titleEn, liveBodyBn: bodyBn, liveBodyEn: bodyEn, publishedVersion: 1, publishedAt: now }
          : { status: 'DRAFT' as const }),
      };
      const existing = await db.lesson.findUnique({ where: { legacyKey: l.legacyKey } });
      if (!existing) {
        await db.lesson.create({
          data: {
            ...content, moduleId: mod.id, legacyKey: l.legacyKey, version: 1,
            revisions: { create: { version: 1, titleBn: l.titleBn, titleEn: l.titleEn, bodyBn, bodyEn, note: 'Imported from the old dashboard.html' } },
          },
        });
        stats.created++;
      } else if (opts.force && existing.version === 1) {
        await db.lesson.update({ where: { id: existing.id }, data: { ...content, moduleId: mod.id } });
        stats.refreshed++;
      } else if (opts.force) {
        stats.keptEdited++;
      }
      live ? stats.published++ : stats.drafts++;
    }
  }
  log(`✔ course "${course.slug}": ${stats.modules} modules, ${stats.created} lessons added, ${stats.refreshed} refreshed, ${stats.keptEdited} kept (edited in admin); ${stats.published} live, ${stats.drafts} draft`);
  if (stats.lostImages || stats.lostTables || stats.lostSvg) {
    log(`⚠ sanitizer removed ${stats.lostImages} images, ${stats.lostTables} tables, ${stats.lostSvg} svg elements`);
  }
  return stats;
}

if (require.main === module) {
  (async () => {
    const db = makePrisma();
    try {
      await importLegacy(db, { force: process.argv.includes('--force') });
    } finally {
      await db.$disconnect();
    }
  })().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
