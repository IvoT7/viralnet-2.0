// Compares the texts in dictionary.ts with the code of the website. Stops with an error when a key that
// the code uses is missing (the page would show "cmd.news" instead of the text), or when nothing uses a key.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const APP = 'apps/web/src/app';
const dictionary = readFileSync(join(APP, 'core/i18n/dictionary.ts'), 'utf8');
const keys = new Set([...dictionary.matchAll(/^ {2}'?([\w.+-]+)'?: \{/gm)].map((m) => m[1]));
const sections = new Set([...keys].map((key) => key.split('.')[0]));

const code = readdirSync(APP, { recursive: true })
  .filter((file) => /\.(ts|html)$/.test(file) && !/(\.spec|dictionary)\.ts$/.test(file))
  .map((file) => ({ file, text: readFileSync(join(APP, file), 'utf8') }));
const all = code.map((c) => c.text).join('\n');

const missing = code.flatMap(({ file, text }) =>
  [...text.matchAll(/'([a-zA-Z][\w-]*(?:\.[\w-]+)+)'/g)]
    .map((m) => m[1])
    .filter((key) => sections.has(key.split('.')[0]) && !keys.has(key))
    .map((key) => `${key} (${file})`),
);
// Keys can also be put together: 'iv.' + type, or `policy.${id}`.
const starts = [...all.matchAll(/['`]([\w.]+\.)['$]/g)].map((m) => m[1]);
const unused = [...keys].filter((key) => !all.includes(`'${key}'`) && !starts.some((start) => key.startsWith(start)));

for (const key of missing) console.error(`Missing in dictionary.ts: ${key}`);
for (const key of unused) console.error(`Not used anywhere: ${key}`);
if (keys.size < 100) console.error('Found almost no keys: did dictionary.ts change its shape?');
if (missing.length || unused.length || keys.size < 100) process.exit(1);
console.log(`${keys.size} texts, all of them used and none missing.`);
