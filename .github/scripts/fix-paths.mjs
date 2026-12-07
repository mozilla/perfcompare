// Decides which files the agent may change when it fixes a dependency PR.
//
// The agent fixes the code to work with the updated packages. It must never
// change the dependencies themselves, CI, or this workflow: a fix touching
// those is rejected and nothing is pushed.
//
// Usage:
//   git diff --cached --name-only | node .github/scripts/fix-paths.mjs \
//     --mode apply|propose [--patch fix.patch]
//
// Exits with status 1 and lists the offending files if any are not allowed,
// or, with --patch, if the change deletes or skips tests.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Not the tool configuration: the checks that verify a fix read it, so a fix
// that may change it could make the checks pass by redefining them.
const ALLOWED = [/^src\//, /^@types\//];

// Proposed fixes are only shown in the comment, never pushed, so a human reads
// them before anything lands.
const ALLOWED_IN_PROPOSALS = [
  /^e2e\//,
  /^webpack\//,
  /^eslint\.config\.mjs$/,
  /^tsconfig\.json$/,
  /^jest\.config\.ts$/,
  /^babel\.config\.json$/,
];

const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;
const SKIPPED_TEST =
  /\b(?:(?:it|test|describe)\.(?:skip|only|todo)|x(?:it|test|describe)|f(?:it|describe))\s*\(/;

export function disallowedPaths(files, mode) {
  const allowed =
    mode === 'propose' ? [...ALLOWED, ...ALLOWED_IN_PROPOSALS] : ALLOWED;
  return files.filter((file) => !allowed.some((pattern) => pattern.test(file)));
}

// Ways a fix can turn the unit tests green without fixing anything, found in
// a unified diff (`git diff --no-renames`).
export function testTampering(patch) {
  const problems = [];
  let file = null;
  for (const line of patch.split('\n')) {
    const header = /^diff --git a\/(.+) b\//.exec(line);
    if (header) {
      file = header[1];
    } else if (line.startsWith('deleted file mode') && TEST_FILE.test(file)) {
      problems.push(`deletes the test file ${file}`);
    } else if (
      line.startsWith('+') &&
      !line.startsWith('+++') &&
      SKIPPED_TEST.test(line)
    ) {
      problems.push(
        `skips or focuses tests in ${file}: ${line.slice(1).trim()}`,
      );
    }
  }
  return problems;
}

function main() {
  const option = (name) => {
    const index = process.argv.indexOf(name);
    return index === -1 ? undefined : process.argv[index + 1];
  };
  const mode = option('--mode') ?? 'apply';
  const patch = option('--patch');
  const files = readFileSync(0, 'utf8').split('\n').filter(Boolean);
  const rejected = disallowedPaths(files, mode);
  if (rejected.length > 0) {
    console.log(
      `The fix changes files it may not change:\n${rejected.join('\n')}`,
    );
    process.exit(1);
  }
  const tampering = patch ? testTampering(readFileSync(patch, 'utf8')) : [];
  if (tampering.length > 0) {
    console.log(`The fix hides failing tests:\n${tampering.join('\n')}`);
    process.exit(1);
  }
  console.log(`${files.length} changed file(s), all allowed.`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
