import { chmodSync, copyFileSync } from 'node:fs';

// Package only the Node bundle, leaving the site and its dependencies private.
chmodSync('build-cli/perfcompare-cli.cjs', 0o755);
for (const file of ['package.json', 'README.md'])
  copyFileSync(`perfcompare-cli/${file}`, `build-cli/${file}`);
copyFileSync('LICENSE', 'build-cli/LICENSE');
