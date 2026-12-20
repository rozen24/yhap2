import { makePrisma } from './client';
import { clearDemo } from './demo';

(async () => {
  const db = makePrisma();
  try {
    const r = await clearDemo(db);
    console.log(`Removed ${r.users} demo learners and ${r.certificates} certificates`);
  } finally {
    await db.$disconnect();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
