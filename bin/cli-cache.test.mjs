import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

// Record the requests made by each fresh process without contacting CI.
const mock = `
import {appendFileSync} from 'node:fs';
globalThis.fetch=async url=>{
 const {pathname,searchParams}=new URL(url);
 appendFileSync(process.env.LOG,pathname+'\\n');
 if(process.env.FAIL==='dns')throw new TypeError('fetch failed',{cause:Object.assign(new Error('getaddrinfo ENOTFOUND '+new URL(url).hostname),{code:'ENOTFOUND'})});
 if(process.env.FAIL==='timeout')throw new DOMException('Aborted','TimeoutError');
 if(process.env.FAIL)return new Response('',{status:500});
 const hash=(pathname.endsWith('/1')?'a':'b').repeat(40);
 if(pathname.includes('landing_jobs'))return Response.json({commit_id:hash});
 if(pathname.includes('/push/'))return Response.json({results:[{revision:searchParams.get('revision').padEnd(40,'a')}]});
 return Response.json([]);
};
`;
test('reuses successful responses across processes and honors cache policies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'perfcompare-cli-'));
  try {
    const root = join(dir, 'v1');
    const env = {
      ...process.env,
      PERFCOMPARE_CLI_CACHE_DIR: dir,
      LOG: join(dir, 'log'),
      NODE_OPTIONS:
        '--import=data:text/javascript;base64,' +
        Buffer.from(mock).toString('base64'),
    };
    let input;
    const run = (...args) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          ['build-cli/perfcompare-cli.cjs', ...args, '--json'],
          {
            env,
            input,
            encoding: 'utf8',
            timeout: 15000,
            windowsHide: true,
            stdio: 'pipe',
          },
        ),
      );
    const requests = () =>
      readFileSync(env.LOG, 'utf8').trim().split('\n').length;
    const url =
      'https://perf.compare/compare-lando-results?baseLando=1&newLando=2&framework=13';
    run(url, '--no-cache');
    assert.deepEqual(readdirSync(dir), ['log']);
    const fresh = run(url);
    assert.equal(requests(), 10);
    assert.deepEqual(run(url, '--suite', 'sp3', '--details').base, fresh.base);
    assert.equal(requests(), 10);
    run(url, '--use-test', 'student-t');
    assert.equal(requests(), 11);
    run(url, '--refresh');
    assert.equal(requests(), 16);
    run(url, '--no-cache');
    assert.equal(requests(), 21);
    for (const name of readdirSync(root).filter((n) =>
      n.startsWith('results-'),
    ))
      utimesSync(join(root, name), 0, 0);
    env.FAIL = '1';
    assert.throws(() => run(url), /500/);
    delete env.FAIL;
    assert.deepEqual(run(url), fresh);
    assert.equal(requests(), 23);
    const name = readdirSync(root).find((n) => n.startsWith('results-'));
    writeFileSync(join(root, name), 'invalid');
    assert.deepEqual(run(url), fresh);
    assert.equal(requests(), 24);
    const revs = ['compare', 'abc', 'def', '--framework', '13'];
    run(...revs);
    run(...revs);
    assert.equal(requests(), 27);
    run(...revs, '--repo', 'mozilla-central');
    assert.equal(requests(), 30);
    input = '\uFEFF' + url + '\r\n';
    assert.deepEqual(run('-'), fresh);
    input = url + '\n' + url;
    assert.throws(() => run('-'), /one HTTPS comparison URL/);
    env.FAIL = 'dns';
    assert.throws(() => run(url, '--no-cache'), /Lando job .*ENOTFOUND/);
    assert.throws(
      () => run(...revs, '--no-cache'),
      /Treeherder lookup .*ENOTFOUND/,
    );
    env.FAIL = 'timeout';
    assert.throws(
      () =>
        run(
          'compare',
          'a'.repeat(40),
          'b'.repeat(40),
          '--framework',
          '13',
          '--no-cache',
        ),
      /Treeherder browsertime.*timed out after 30 seconds/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
