import { createHash, randomUUID } from 'node:crypto';
import {
  mkdir,
  readFile,
  readdir,
  rename,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ttl = { lando: 86400000, prefix: 600000, results: 120000 };
type Kind = keyof typeof ttl;
export type RequestCache = <T>(
  kind: Kind,
  key: unknown,
  fetchData: () => Promise<T>,
) => Promise<T>;

export const uncached: RequestCache = (_kind, _key, fetchData) => fetchData();

function cacheDirectory() {
  const root =
    process.env.PERFCOMPARE_CLI_CACHE_DIR ||
    join(
      process.env.XDG_CACHE_HOME ||
        (process.platform === 'win32' && process.env.LOCALAPPDATA) ||
        join(homedir(), '.cache'),
      'perfcompare-cli',
    );
  return join(root, 'v1');
}

// Prune once on a cache miss. Ignore other files, including concurrent writers.
async function prune(dir: string) {
  for (const name of await readdir(dir)) {
    const match = /^(lando|prefix|results)-[a-f0-9]{64}\.json$/.exec(name);
    if (!match) continue;
    const path = join(dir, name);
    const age = Date.now() - (await stat(path)).mtimeMs;
    if (age >= ttl[match[1] as Kind]) await unlink(path);
  }
}

export function diskCache(refresh: boolean): RequestCache {
  const dir = cacheDirectory();
  let setup: Promise<void> | undefined;
  return async <T>(kind: Kind, key: unknown, fetchData: () => Promise<T>) => {
    const hash = createHash('sha256').update(JSON.stringify(key)).digest('hex');
    const path = join(dir, kind + '-' + hash + '.json');
    if (!refresh) {
      try {
        const age = Date.now() - (await stat(path)).mtimeMs;
        if (age >= 0 && age < ttl[kind]) {
          const data: unknown = JSON.parse(await readFile(path, 'utf8'));
          if (
            kind === 'results'
              ? Array.isArray(data)
              : typeof data === 'string' && /^[a-f0-9]{40}$/i.test(data)
          )
            return data as T;
        }
      } catch {
        // Missing, unreadable or malformed entries are cache misses.
      }
    }
    const data = await fetchData();
    const temp = path + '.' + randomUUID() + '.tmp';
    try {
      setup ??= mkdir(dir, { recursive: true, mode: 0o700 }).then(() =>
        prune(dir).catch(() => {}),
      );
      await setup;
      await writeFile(temp, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
      await rename(temp, path);
    } catch {
      // Never lose a successful comparison because the cache is unavailable.
      await unlink(temp).catch(() => {});
    }
    return data;
  };
}
