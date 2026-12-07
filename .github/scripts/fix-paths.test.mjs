import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { disallowedPaths, testTampering } from './fix-paths.mjs';

describe('disallowedPaths', () => {
  it('allows application code, tests and type declarations', () => {
    assert.deepEqual(
      disallowedPaths(
        [
          'src/components/App.tsx',
          'src/__tests__/App.test.tsx',
          'src/__tests__/__snapshots__/App.test.tsx.snap',
          '@types/state.d.ts',
        ],
        'apply',
      ),
      [],
    );
  });

  it('allows tool configuration in proposals only', () => {
    const files = [
      'eslint.config.mjs',
      'tsconfig.json',
      'jest.config.ts',
      'babel.config.json',
      'webpack/webpack.config.js',
    ];
    assert.deepEqual(disallowedPaths(files, 'apply'), files);
    assert.deepEqual(disallowedPaths(files, 'propose'), []);
  });

  it('never allows dependencies, CI or workflow files', () => {
    const files = [
      'package.json',
      'package-lock.json',
      '.github/workflows/dependency-pr-review.yml',
      '.github/scripts/run-checks.mjs',
      '.circleci/config.yml',
      '.npmrc',
    ];
    assert.deepEqual(disallowedPaths(files, 'apply'), files);
    assert.deepEqual(disallowedPaths(files, 'propose'), files);
  });

  it('allows browser test changes in proposals only', () => {
    assert.deepEqual(disallowedPaths(['e2e/smoke.spec.ts'], 'apply'), [
      'e2e/smoke.spec.ts',
    ]);
    assert.deepEqual(disallowedPaths(['e2e/smoke.spec.ts'], 'propose'), []);
  });
});

describe('testTampering', () => {
  const diff = (file, lines, deleted = false) =>
    [
      `diff --git a/${file} b/${file}`,
      ...(deleted ? ['deleted file mode 100644'] : []),
      `--- a/${file}`,
      `+++ b/${file}`,
      '@@ -1,1 +1,1 @@',
      ...lines,
    ].join('\n');

  it('accepts ordinary code and test changes', () => {
    const patch = [
      diff('src/utils/format.ts', ['-const a = 1;', '+const a = 2;']),
      diff('src/__tests__/format.test.ts', [
        "+  it('formats dates', () => {",
        "+    expect(skipped('x.skip(')).toBe(true);",
      ]),
    ].join('\n');
    assert.deepEqual(testTampering(patch), []);
  });

  it('rejects deleted test files', () => {
    assert.deepEqual(
      testTampering(diff('src/__tests__/App.test.tsx', ['-it()'], true)),
      ['deletes the test file src/__tests__/App.test.tsx'],
    );
  });

  it('rejects skipped and focused tests', () => {
    for (const line of [
      "+  it.skip('renders', () => {",
      "+describe.only('menu', () => {",
      "+  test.todo('later');",
      "+  xit('renders', () => {",
      "+  fdescribe('menu', () => {",
    ]) {
      assert.equal(
        testTampering(diff('src/__tests__/App.test.tsx', [line])).length,
        1,
        line,
      );
    }
  });
});
