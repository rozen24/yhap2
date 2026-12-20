/**
 * Loads the home page that came with the project (src/home/home-defaults.json, made from your index.html).
 *
 *   npm run home:import            fills an empty database, leaves an existing home page alone
 *   npm run home:import -- --force replaces the whole home page, menu and footer with the original
 */
import { makePrisma } from '../prisma/client';
import { applyHomeDefaults } from '../src/home/home.defaults';

async function main() {
  const force = process.argv.includes('--force');
  const db = makePrisma();
  try {
    const r = await applyHomeDefaults(db, { force });
    const [sections, items, menu] = await Promise.all([db.homeSection.count(), db.homeSectionItem.count(), db.menuItem.count()]);
    console.log(r.applied ? `✔ home page loaded: ${sections} sections, ${items} items, ${menu} menu links` : `home page already exists (${sections} sections). Use --force to replace it with the original.`);
  } finally {
    await db.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
