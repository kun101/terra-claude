// Fails when a pull request touches benchmark-protected files.
// Usage: node scripts/check-protected.mjs <base-ref> <head-ref>
import { execFileSync } from 'node:child_process';

const base = process.argv[2];
const head = process.argv[3] || 'HEAD';

if (!base) {
  console.error('Usage: node scripts/check-protected.mjs <base-ref> [head-ref]');
  process.exit(2);
}

const PROTECTED = ['.github/', 'public/vendor/', 'tests/e2e/smoke.spec.js'];

let changed = '';
try {
  changed = execFileSync('git', ['diff', '--name-only', base, head], { encoding: 'utf8' });
} catch (error) {
  console.error(`Unable to diff ${base}...${head}`);
  console.error(error.message);
  process.exit(2);
}

const files = changed
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean);

const violations = files.filter((file) =>
  PROTECTED.some((protectedPath) =>
    protectedPath.endsWith('/') ? file.startsWith(protectedPath) : file === protectedPath,
  ),
);

if (violations.length > 0) {
  console.error('Protected benchmark files were modified:');
  for (const file of violations) console.error(`  - ${file}`);
  console.error('\nProtected paths: .github/, public/vendor/, tests/e2e/smoke.spec.js');
  process.exit(1);
}

console.log(`Protected files untouched across ${files.length} changed file(s).`);
