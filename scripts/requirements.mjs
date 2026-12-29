// Which tests check which requirement? Reads the ids in the names of the tests, for example "(FR-10)" or "(FR-08–10)",
// prints a Markdown table (CI puts it on the summary page of a run) and stops with an error when a requirement has no test.
//   node scripts/requirements.mjs
import { readdirSync, readFileSync } from 'node:fs';

const FOLDERS = ['packages/engine/src', 'apps/server/src', 'apps/server/test', 'apps/web/src', 'apps/web/e2e'];
const requirements = [...readFileSync('docs/specification.md', 'utf8').matchAll(/^\|\s*\**(N?FR-\d\d)\**\s*\|\s*([^|]+?)\s*\|(?:\s*([^|]+?)\s*\|)?/gm)];

const tests = new Map(requirements.map(([, id]) => [id, new Set()]));
for (const folder of FOLDERS) {
  for (const file of readdirSync(folder, { recursive: true })) {
    if (!/(spec|e2e|contract)\.ts$/.test(file) || file.includes('generated')) continue;
    const names = [...readFileSync(`${folder}/${file}`, 'utf8').matchAll(/(?:describe|it|test)(?:\.\w+)*(?:\([^)]*\))?\(\s*(['"`])(.*?)\1/g)].map((m) => m[2]);
    for (const [, kind, first, last] of names.join('\n').matchAll(/\b(N?FR)-(\d\d)(?:[–-](\d\d))?/g)) {
      for (let n = Number(first); n <= Number(last ?? first); n++) {
        tests.get(`${kind}-${String(n).padStart(2, '0')}`)?.add(`${folder.split('/')[1]}: ${file.replace(/^.*[\\/]/, '')}`);
      }
    }
  }
}

console.log('## Requirements and their tests\n\n| Requirement | | Tests |\n| --- | --- | --- |');
for (const [, id, module, text] of requirements) console.log(`| ${id} | ${text ?? module} | ${[...tests.get(id)].sort().join('<br>') || '**none**'} |`);
const without = [...tests].filter(([, files]) => files.size === 0).map(([id]) => id);
if (requirements.length === 0) without.push('docs/specification.md has no requirements any more?');
if (without.length) {
  console.error(`No test names these requirements: ${without.join(', ')}`);
  process.exit(1);
}
