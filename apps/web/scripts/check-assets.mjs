// Lists the images your pages expect that are not in apps/web/public yet: the lesson images and the home page images.
//   npm run assets:check
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const lists = [
  ['lesson images', join(here, '..', '..', 'api', 'tools', 'legacy-assets.txt'), 'npm run legacy:extract'],
  ['home page images', join(here, '..', '..', 'api', 'tools', 'home-assets.txt'), 'npm run home:extract'],
];
for (const [name, list, fix] of lists) {
  if (!existsSync(list)) {
    console.log(`No ${name} list found. Run \`${fix}\` in apps/api first.`);
    continue;
  }
  const wanted = readFileSync(list, 'utf8').split('\n').filter(Boolean);
  const missing = wanted.filter((p) => !existsSync(join(here, '..', 'public', decodeURI(p))));
  console.log(`${wanted.length - missing.length} of ${wanted.length} ${name} found in apps/web/public`);
  if (missing.length) {
    console.log('  Missing (copy these from your old website folder, keeping the same sub-folders):');
    for (const m of missing.slice(0, 25)) console.log('    ' + m);
    if (missing.length > 25) console.log(`    ... and ${missing.length - 25} more`);
  }
}
