import { makePrisma } from './client';
import { ensureCourse } from './course-defaults';
import { seedDemo } from './demo';
import { ensureSiteDefaults, ensureSuperAdmin, seedCore } from './seed-core';
import { importLegacy } from '../tools/import-legacy';
import { applyHomeDefaults } from '../src/home/home.defaults';

async function main() {
  const db = makePrisma();
  try {
    await seedCore(db);
    console.log('✔ roles, permissions and geography');
    const admin = await ensureSuperAdmin(db);
    if (admin) console.log(`✔ Super Admin ready: ${admin.phone}`);
    await ensureCourse(db);
    await ensureSiteDefaults(db);
    console.log('✔ homepage content (helplines)');
    const home = await applyHomeDefaults(db);
    console.log(home.applied ? '✔ home page: menu, sections and footer loaded from the original index.html' : '✔ home page already set up (left as it is)');
    console.log('✔ course shell (slug: yhap-core)');
    if (process.env.SEED_LEGACY !== 'false') await importLegacy(db);
    if (['1', 'true', 'yes'].includes((process.env.SEED_DEMO ?? '').toLowerCase())) {
      const r = await seedDemo(db, Number(process.env.SEED_DEMO_COUNT) || 600);
      console.log(`✔ demo data: ${r.users} learners, ${r.enrollments} enrollments, ${r.certificates} certificates (remove with npm run db:clear-demo)`);
    }
  } finally {
    await db.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
