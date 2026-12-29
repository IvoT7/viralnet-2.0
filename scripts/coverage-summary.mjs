// Prints the coverage of the three packages as a Markdown table. CI puts it on the summary page of a run.
//   npm run test:cov && node scripts/coverage-summary.mjs
import { existsSync, readFileSync } from 'node:fs';

const reports = {
  Engine: 'packages/engine/coverage/coverage-summary.json',
  Server: 'apps/server/coverage/coverage-summary.json',
  Web: 'apps/web/coverage/web/coverage-summary.json',
};
const kinds = ['lines', 'branches', 'functions', 'statements'];

console.log('## Test coverage\n');
console.log(`| Part | ${kinds.join(' | ')} |`);
console.log(`| --- |${' ---: |'.repeat(kinds.length)}`);
for (const [name, file] of Object.entries(reports)) {
  const total = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).total : null;
  console.log(`| ${name} | ${kinds.map((kind) => (total ? `${total[kind].pct}%` : 'no report')).join(' | ')} |`);
}
