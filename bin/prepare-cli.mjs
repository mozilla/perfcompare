import { chmodSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';

// Package only the Node bundle, leaving the site and its dependencies private.
chmodSync('build-cli/perfcompare-cli.cjs', 0o755);
copyFileSync('perfcompare-cli/package.json', 'build-cli/package.json');
copyFileSync('LICENSE', 'build-cli/LICENSE');
const readme = readFileSync('README.md', 'utf8');
const usage = readme
  .split('### CLI usage')[1]
  ?.split('### Building the CLI')[0];
if (!usage) throw new Error('Missing CLI usage in README.md');
writeFileSync('build-cli/README.md', '# PerfCompare CLI' + usage);
