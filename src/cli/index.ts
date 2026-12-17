import { readFileSync } from 'node:fs';

import { parseCommand } from './args';
import { diskCache, uncached } from './cache';
import { compare } from './compare';
import { markdown } from './markdown';

declare const CLI_VERSION: string;

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && (args[0] === '--version' || args[0] === '-V')) {
    console.log(CLI_VERSION);
    return;
  }
  if (args[0] === '-') {
    if (process.stdin.isTTY)
      throw new Error('Pipe a comparison URL to perfcompare-cli -.');
    const url = readFileSync(0, 'utf8')
      .replace(/^\uFEFF/, '')
      .trim();
    if (!/^https:\/\//i.test(url) || /[\r\n]/.test(url))
      throw new Error('Expected one HTTPS comparison URL on stdin.');
    args[0] = url;
  }
  const command = parseCommand(args);
  if ('message' in command) {
    console.log(command.message);
    return;
  }
  const cache = command.noCache ? uncached : diskCache(command.refresh);
  const comparison = await compare(command, cache);
  console.log(
    command.json
      ? JSON.stringify(comparison)
      : markdown(comparison, command.link),
  );
  for (const warning of comparison.warnings) console.error(warning);
  if (comparison.warnings.length) process.exitCode = 1;
}

process.stdout.on('error', (error) => {
  if ('code' in error && error.code === 'EPIPE') process.exit(0);
  throw error;
});

void main().catch((error: unknown) => {
  console.error(
    'perfcompare-cli: ' +
      (error instanceof Error ? error.message : String(error)),
  );
  process.exitCode = 1;
});
