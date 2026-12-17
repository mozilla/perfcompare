import fetchMock from '@fetch-mock/jest';

import { parseCommand } from '../cli/args';
import { compare } from '../cli/compare';
import { checkJobs } from '../cli/jobs';
import { markdown } from '../cli/markdown';
import { fftkde } from '../utils/kde.js';
import getTestData from './utils/fixtures';

const base = 'a'.repeat(40);
const head = 'b'.repeat(40);
const endpoint = 'https://treeherder.mozilla.org/api/perfcompare/results/';

function command(...args: string[]) {
  const parsed = parseCommand([
    'compare',
    base,
    head,
    '--framework',
    '13',
    ...args,
  ]);
  if ('message' in parsed) throw new Error('Expected a comparison command');
  return parsed;
}

function queryFor(params: Record<string, string>) {
  return ({ url }: { url: string }) => {
    const request = new URL(url);
    return (
      request.origin + request.pathname === endpoint &&
      Object.entries(params).every(
        ([key, value]) => request.searchParams.get(key) === value,
      )
    );
  };
}

it('includes Student-T replicates without changing how the result is requested', async () => {
  const { testCompareData } = getTestData();
  const row = {
    ...testCompareData[0],
    framework_id: 13,
    suite: 'speedometer3',
    extra_options: '',
  };
  fetchMock.get(
    queryFor({
      test_version: 'student-t',
      replicates: 'false',
      framework: '13',
    }),
    [row, { ...row, extra_options: 'gecko-profile' }],
  );

  const output = await compare(
    command('--use-test', 'student-t', '--suite', 'sp3', '--details', '--raw'),
  );

  expect(output.totalRows).toBe(1);
  expect(output.results[0]).toMatchObject({
    suite: 'speedometer3',
    deltaPct: row.delta_percentage,
    details: { isMeaningful: row.is_meaningful },
    raw: { baseReplicates: row.base_runs_replicates },
  });
  expect(fetchMock.callHistory.calls()).toHaveLength(1);
});

it('requests subtests with the same parent signatures and default test as the website', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = {
    ...testCompareMannWhitneyData[0],
    framework_id: 13,
    extra_options: '',
    has_subtests: true,
    base_signature_id: 123,
    new_signature_id: 456,
  };
  fetchMock
    .get(
      queryFor({
        no_subtests: 'true',
        test_version: 'mann-whitney-u',
        replicates: 'true',
      }),
      [row],
    )
    .get(
      queryFor({
        base_parent_signature: '123',
        new_parent_signature: '456',
        test_version: 'mann-whitney-u',
        replicates: 'true',
      }),
      [{ ...row, test: 'subtest' }],
    );

  const output = await compare(command('--signature', '123', '--subtests'));

  expect(output.results[0]).toMatchObject({ test: 'subtest' });
  expect(new URL(output.url).pathname).toBe('/subtests-compare-results');
});

it('opens a Lando URL, sorts by effect size, and counts hidden or incomparable rows', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = {
    ...testCompareMannWhitneyData[0],
    suite: 'speedometer3',
    framework_id: 13,
    extra_options: '',
    mann_whitney_test: { interpretation: 'significant', pvalue: 0.01 },
    base_runs: [1, 2],
    new_runs: [3, 4],
    base_runs_replicates: [1, 2],
    new_runs_replicates: [3, 4],
    base_retriggerable_job_ids: [1, 2],
    new_retriggerable_job_ids: [3, 4],
    direction_of_change: 'improvement',
  } as const;
  fetchMock
    .get('https://lando.moz.tools/landing_jobs/132997', { commit_id: base })
    .get('https://lando.moz.tools/landing_jobs/132998', { commit_id: head })
    .get(
      `https://treeherder.mozilla.org/api/project/try/push/?revision=${base}`,
      { results: [{ revision: base }] },
    )
    .get(
      `https://treeherder.mozilla.org/api/project/try/push/?revision=${head}`,
      { results: [{ revision: head }] },
    )
    .get(
      queryFor({ base_revision: base, new_revision: head, framework: '13' }),
      [
        { ...row, cliffs_delta: 0.1 },
        { ...row, cliffs_delta: -0.7 },
        { ...row, extra_options: 'etw-profile' },
        {
          ...row,
          base_runs: [],
          base_runs_replicates: [],
          base_retriggerable_job_ids: [],
          base_standard_stats: { mean: 0 },
        },
      ],
    );

  const url =
    'https://perf.compare/compare-lando-results?landoInstance=lando-prod-2025&baseLando=132997&newLando=132998&baseRepo=try&newRepo=try&framework=13&sort=magnitude%7Cdesc';
  const parsed = parseCommand([url]);
  if ('message' in parsed) throw new Error('Expected a comparison command');
  const output = await compare(parsed);

  expect(output.counts).toMatchObject({
    improvements: 2,
    incomparable: 1,
    hiddenProfiling: 1,
  });
  expect(output.results.map(({ cliffsDelta }) => cliffsDelta)).toEqual([
    -0.7, 0.1,
  ]);
  const all = await compare({ ...parsed, changesOnly: false });
  expect(all.results.at(-1)).toMatchObject({
    status: 'incomparable',
    base: { mean: null, jobs: 0 },
  });
  expect(markdown(all)).toContain('base N/A');
});

it('drills into one subtest across a suite without emitting the raw samples', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = {
    ...testCompareMannWhitneyData[0],
    suite: 'speedometer3',
    framework_id: 13,
    extra_options: '',
    has_subtests: true,
  };
  fetchMock
    .get(queryFor({ no_subtests: 'true' }), [
      { ...row, base_signature_id: 123, new_signature_id: 456 },
      { ...row, base_signature_id: 234, new_signature_id: 567 },
    ])
    .get(
      queryFor({ base_parent_signature: '123', new_parent_signature: '456' }),
      [
        { ...row, test: 'Charts-chartjs/total' },
        { ...row, test: 'Charts-observable-plot/total' },
      ],
    )
    .get(
      queryFor({ base_parent_signature: '234', new_parent_signature: '567' }),
      [{ ...row, test: 'Charts-chartjs/total' }],
    );

  const output = await compare(
    command('--suite', 'sp3', '--subtest', 'chartjs', '--details'),
  );

  expect(output.results.map(({ test }) => test)).toEqual([
    'Charts-chartjs/total',
    'Charts-chartjs/total',
  ]);
  expect(output.results[0].parent).toMatchObject({
    baseParentSignature: '123',
  });
  expect(output.results[0].details).toBeDefined();
  expect(output.results[0]).not.toHaveProperty('raw');
});

it('opens a subtest link with one comparison request', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = { ...testCompareMannWhitneyData[0], test: 'example' };
  fetchMock.get(
    queryFor({ base_parent_signature: '123', new_parent_signature: '456' }),
    [row],
  );
  const parsed = parseCommand([
    `https://perf.compare/subtests-compare-results?baseRev=${base}&newRev=${head}&framework=13&baseParentSignature=123&newParentSignature=456&search=example`,
  ]);
  if ('message' in parsed) throw new Error('Expected a comparison command');

  const output = await compare(parsed);

  expect(output.results).toHaveLength(1);
  expect(output.results[0].test).toBe('example');
  expect(fetchMock.callHistory.calls()).toHaveLength(1);
});

it('fetches subtest counts for the overview rows it displays', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = {
    ...testCompareMannWhitneyData[0],
    framework_id: 13,
    has_subtests: true,
    mann_whitney_test: { interpretation: 'significant', pvalue: 0.01 },
    base_runs: [1],
    new_runs: [2],
  };
  fetchMock
    .get(queryFor({ no_subtests: 'true' }), [
      {
        ...row,
        base_signature_id: 123,
        new_signature_id: 456,
        direction_of_change: 'improvement',
      },
      {
        ...row,
        base_signature_id: 234,
        new_signature_id: 567,
        direction_of_change: 'no change',
      },
    ])
    .get(
      queryFor({ base_parent_signature: '123', new_parent_signature: '456' }),
      [
        { ...row, direction_of_change: 'regression' },
        { ...row, direction_of_change: 'no change' },
      ],
    );

  const output = await compare(command('--subtest-counts'));

  expect(output.totalRows).toBe(2);
  expect(output.results).toHaveLength(1);
  expect(output.results[0].subtestCounts).toMatchObject({
    total: 2,
    regressions: 1,
    other: 1,
  });
  expect(markdown(output)).toContain('1 other (2 total)');
  expect(fetchMock.callHistory.calls()).toHaveLength(2);
});

it('separates replicate spread from the website run delta and preserves raw order', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = {
    ...testCompareMannWhitneyData[0],
    extra_options: '',
    base_runs: [10, 10, 10, 10],
    new_runs: [11, 11, 11, 11],
    base_runs_replicates: [12, 8, 10, 14],
    new_runs_replicates: [12, 12, 12, 12],
  };
  fetchMock.get(queryFor({ no_subtests: 'true' }), [
    row,
    { ...row, base_runs: [], base_runs_replicates: [] },
  ]);
  const output = await compare(command('--spread', '--raw'));
  expect(output.results[0]).toMatchObject({
    deltaPct: 10,
    spread: {
      source: 'replicates',
      base: { min: 8, q1: 9.5, median: 11, q3: 12.5, max: 14 },
      head: { median: 12 },
    },
    raw: { baseReplicates: [12, 8, 10, 14] },
  });
  expect(output.results[1].spread?.base).toBeNull();
  expect(markdown(output)).toContain('run median');
});

it('distinguishes a single KDE peak from insufficient data', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  jest
    .mocked(fftkde)
    .mockImplementation(
      jest.requireActual<typeof import('../utils/kde.js')>('../utils/kde.js')
        .fftkde,
    );
  const trials = Array.from({ length: 51 }, (_, i) => 10 + (i - 25) / 100);
  const row = {
    ...testCompareMannWhitneyData[0],
    extra_options: '',
    base_runs: trials,
    new_runs: trials,
    base_runs_replicates: trials,
    new_runs_replicates: trials,
  };
  fetchMock.get(queryFor({ no_subtests: 'true' }), [
    row,
    { ...row, base_runs: [], base_runs_replicates: [] },
  ]);
  const output = await compare(command('--modes'));
  expect(output.results[0].modes?.base).toHaveLength(1);
  expect(output.results[0].modes?.head).toHaveLength(1);
  expect(output.results[1].modes).toBeNull();
});

it('rejects unavailable Student-T sorts and warns on inherited sorts', () => {
  expect(() =>
    command('--use-test', 'student-t', '--sort', 'significance'),
  ).toThrow('Unsupported sort');
  const parsed = parseCommand([
    `https://perf.compare/compare-results?baseRev=${base}&newRev=${head}&sort=magnitude%7Cdesc&replicates=`,
    '--use-test',
    'student-t',
  ]);
  expect(parsed).toMatchObject({
    replicates: false,
    sort: { key: 'changes' },
    notes: [expect.stringContaining('magnitude')],
  });
});

it('checks the rank difference using one score per job and rejects conflicting scores per ID', () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = {
    ...testCompareMannWhitneyData[0],
    base_runs: [1, 1, 2, 2],
    new_runs: [3, 3, 4, 4],
    base_retriggerable_job_ids: [11, 11, 12, 12],
    new_retriggerable_job_ids: [13, 13, 14, 14],
  };
  expect(checkJobs(row)).toMatchObject({
    baseJobs: 2,
    headJobs: 2,
    baseMedian: 1.5,
    headMedian: 3.5,
    pValue: 1 / 3,
  });
  expect(checkJobs({ ...row, new_runs: [2, 2, 3, 3] }).pValue).toBe(2 / 3);
  expect(checkJobs({ ...row, base_runs: [1, 5, 2, 2] })).toHaveProperty(
    'reason',
  );
});

it('checks each job deletion and interleaved replicate order without treating ties as strict lows', () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = {
    ...testCompareMannWhitneyData[0],
    base_runs: [10, 20, 10, 20],
    new_runs: [20, 30, 20, 30],
    base_retriggerable_job_ids: [1, 2, 1, 2],
    new_retriggerable_job_ids: [3, 4, 3, 4],
    base_runs_replicates: [1, 2, 2, 2],
    new_runs_replicates: [2, 3, 4, 4],
  };
  expect(checkJobs(row, true)).toMatchObject({
    sensitivity: {
      leaveOneOut: { minPct: 25, maxPct: 150 },
      order: {
        baseFirstLowest: 1,
        headFirstLowest: 2,
        allDeltaPct: 75,
        excludingFirstDeltaPct: 100,
      },
    },
  });
  expect(
    checkJobs({ ...row, new_runs_replicates: [1] }, true).sensitivity?.order
      .reason,
  ).toContain('aligned');
  expect(
    checkJobs({ ...row, new_retriggerable_job_ids: [1, 4, 1, 4] }, true),
  ).toEqual({ reason: 'Base and head share job IDs.' });
});

it('applies linked filters, includes unflagged matches and preserves the link on request', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = {
    ...testCompareMannWhitneyData[0],
    platform: 'windows11-64',
    extra_options: '',
    cliffs_interpretation: 'small',
    direction_of_change: 'improvement',
    mann_whitney_test: { interpretation: 'not significant' },
  };
  fetchMock.get(queryFor({ no_subtests: 'true' }), [
    row,
    { ...row, platform: 'linux64' },
    { ...row, extra_options: 'etw-profile' },
    { ...row, cliffs_interpretation: 'large' },
  ]);
  const parsed = parseCommand([
    `https://perf.compare/compare-results?baseRev=${base}&newRev=${head}&framework=13&filter_platform=windows,osx&filter_status=noise&filter_magnitude=small`,
    '--sensitivity',
  ]);
  if ('message' in parsed) throw Error('Expected a command');
  const output = await compare(parsed);
  expect(output.counts).toMatchObject({
    improvements: 0,
    noise: 1,
    hiddenProfiling: 1,
  });
  expect(output.results).toHaveLength(1);
  expect(output.results[0]).toMatchObject({
    status: 'improvement',
    noise: true,
  });
  expect(output.testSource).toBe('website default');
  expect(markdown(output)).not.toContain('https://');
  expect(markdown(output, true)).toContain('filter_status=noise');
});

it('uses visible columns for significance and Student-T confidence filters', () => {
  const { testCompareData, testCompareMannWhitneyData } = getTestData();
  const link = `https://perf.compare/compare-results?baseRev=${base}&newRev=${head}&framework=13`;
  const parse = (query: string) => {
    const parsed = parseCommand([link + query]);
    if ('message' in parsed) throw Error('Expected a command');
    return parsed;
  };
  const student = parse('&test_version=student-t&filter_confidence=high');
  expect(student.testSource).toBe('URL');
  expect(
    student.filters.matches({
      ...testCompareData[0],
      confidence_text: 'Medium',
    }),
  ).toBe(false);
  const hidden = parse('&filter_significance=significant');
  expect(hidden.filters.applied.size).toBe(0);
  const shown = parse(
    '&advanced_columns=significance&filter_significance=significant',
  );
  expect(
    shown.filters.matches({
      ...testCompareMannWhitneyData[0],
      mann_whitney_test: {
        pvalue: 0.8,
        interpretation: 'not significant',
      },
    }),
  ).toBe(false);
  expect(command('--use-test', 'student-t').testSource).toBe('command line');
});

it('keeps unflagged peers and missing cells when limiting whole subtests', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const template = {
    ...testCompareMannWhitneyData[0],
    framework_id: 13,
    suite: 'speedometer3',
    has_subtests: true,
    extra_options: '',
    base_runs: [10],
    new_runs: [11],
    direction_of_change: 'improvement',
    mann_whitney_test: { interpretation: 'significant', pvalue: 0.01 },
  };
  const windows = {
    ...template,
    platform: 'windows11-64',
    base_signature_id: 1,
    new_signature_id: 1,
  };
  const linux = {
    ...template,
    platform: 'linux64',
    base_signature_id: 2,
    new_signature_id: 2,
  };
  const mac = {
    ...template,
    platform: 'macosx1500',
    base_signature_id: 3,
    new_signature_id: 3,
  };
  const noise = {
    direction_of_change: 'no change',
    mann_whitney_test: { interpretation: 'not significant', pvalue: 0.6 },
  };
  fetchMock
    .get(queryFor({ no_subtests: 'true' }), [windows, linux, mac])
    .get(queryFor({ base_parent_signature: '1' }), [
      { ...windows, test: 'A', new_runs: [15] },
      { ...windows, test: 'B' },
    ])
    .get(queryFor({ base_parent_signature: '2' }), [
      { ...linux, test: 'A', ...noise },
      { ...linux, test: 'C', ...noise },
    ])
    .get(queryFor({ base_parent_signature: '3' }), [{ ...mac, test: 'B' }]);
  const parsed = command('--suite', 'sp3', '--matrix', '--limit', '1');
  const output = await compare(parsed);
  expect(output.matrix).toMatchObject({
    totalTests: 3,
    omittedByLimit: 1,
    tests: [
      {
        test: 'A',
        agreement: 'partial-improvement',
        cells: [{ status: 'improvement' }, { status: 'noise' }, null],
      },
    ],
  });
  expect(markdown(output)).toContain('N/A');
  const all = await compare({
    ...parsed,
    changesOnly: false,
    limit: undefined,
  });
  expect(all.matrix?.tests).toHaveLength(3);
  expect(markdown(all)).toContain('Consistent improvement');
  expect(() => command('--suite', 'sp3', '--matrix', '--raw')).toThrow(
    'individual diagnostics',
  );
});

it('summarizes common sample counts and diagnostics without hiding warnings', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const row = {
    ...testCompareMannWhitneyData[0],
    base_runs: [1, 2],
    new_runs: [3, 4],
    base_runs_replicates: [1, 2],
    new_runs_replicates: [3, 4],
    base_retriggerable_job_ids: [1, 2],
    new_retriggerable_job_ids: [3, 4],
    ks_warning: 'Inspect distribution',
    graphs_link: 'https://example.org/graph',
  };
  fetchMock.get(queryFor({ no_subtests: 'true' }), [row, row]);
  const output = await compare(command('--details'));
  const text = markdown(output);
  expect(text).toContain('2 jobs, 2 trials per side');
  expect(text).toContain('Inspect distribution');
  expect(text).not.toContain('https://example.org');
  expect(markdown(output, true)).toContain('https://example.org/graph');
  expect(output.results[0].details?.graph).toBe(row.graphs_link);
});

it('rejects conflicting cache policies', () => {
  expect(() => command('--refresh', '--no-cache')).toThrow(
    'Choose --refresh or --no-cache',
  );
});

it('matches full names without changing default substring filters or the sp3 alias', async () => {
  const { testCompareMannWhitneyData } = getTestData();
  const parent = {
    ...testCompareMannWhitneyData[0],
    framework_id: 13,
    suite: 'speedometer3',
    platform: 'linux64',
    extra_options: '',
    has_subtests: true,
    base_signature_id: 11,
    new_signature_id: 22,
  };
  fetchMock
    .get(queryFor({ no_subtests: 'true' }), [
      parent,
      { ...parent, suite: 'speedometer3-other', base_signature_id: 33 },
      { ...parent, platform: 'linux64-extra', base_signature_id: 44 },
    ])
    .get(queryFor({ base_parent_signature: '11' }), [
      { ...parent, test: 'TodoMVC-React-Complex-DOM/total' },
      { ...parent, test: 'TodoMVC-Preact-Complex-DOM/total' },
    ]);
  const exact = await compare(
    command(
      '--suite',
      'SP3',
      '--platform',
      'Linux64',
      '--subtest',
      'todomvc-react-complex-dom/total',
      '--exact',
    ),
  );
  expect(exact.warnings).toEqual([]);
  expect(exact.results.map((r) => r.test)).toEqual([
    'TodoMVC-React-Complex-DOM/total',
  ]);
  const loose = await compare(
    command('--signature', '11', '--subtest', 'React-Complex'),
  );
  expect(loose.results).toHaveLength(2);
  expect(() => command('--exact')).toThrow('--suite');
  expect(() => command('--subtest', ' ')).toThrow('nonempty');
});

const site = `https://perf.compare/compare-results?baseRev=${base}&newRev=${head}&framework=13`;

function parseLink(link: string, ...args: string[]) {
  const parsed = parseCommand([link, ...args]);
  if ('message' in parsed) throw new Error('Expected a comparison command');
  return parsed;
}

function mockTwoPlatformSuite() {
  const { testCompareMannWhitneyData } = getTestData();
  const template = {
    ...testCompareMannWhitneyData[0],
    framework_id: 13,
    suite: 'speedometer3',
    has_subtests: true,
    extra_options: '',
    direction_of_change: 'improvement',
    mann_whitney_test: { interpretation: 'significant', pvalue: 0.01 },
  };
  const windows = {
    ...template,
    platform: 'windows11-64',
    base_signature_id: 1,
    new_signature_id: 1,
  };
  const linux = {
    ...template,
    platform: 'linux64',
    base_signature_id: 2,
    new_signature_id: 2,
  };
  fetchMock
    .get(queryFor({ no_subtests: 'true' }), [windows, linux])
    .get(queryFor({ base_parent_signature: '1' }), [{ ...windows, test: 'A' }])
    .get(queryFor({ base_parent_signature: '2' }), [{ ...linux, test: 'A' }]);
}

it("reads the website's Mann-Whitney CD and CLES sorts as magnitude", () => {
  const cd = parseLink(
    `${site}&advanced_columns=cliffs_delta&sort=delta%7Casc`,
  );
  expect(cd.sort).toEqual({ key: 'magnitude', direction: 'asc' });
  expect(parseLink(`${site}&sort=effects%7Cdesc`).sort.key).toBe('magnitude');
  expect(
    parseLink(`${site}&sort=delta%7Cdesc&test_version=student-t`).sort.key,
  ).toBe('delta');
  expect(parseLink(`${site}&sort=delta`, '--sort', 'delta').sort.key).toBe(
    'delta',
  );
});

it("applies an overview link's search to suite rows when drilling into subtests", async () => {
  mockTwoPlatformSuite();
  const output = await compare(
    parseLink(`${site}&search=linux64`, '--suite', 'sp3', '--matrix', '--all'),
  );
  expect(output.matrix?.tests).toHaveLength(1);
  expect(output.matrix?.columns).toHaveLength(1);
});

it('links a multi-platform matrix to the cross-platform subtests view', async () => {
  mockTwoPlatformSuite();
  const output = await compare(
    command('--suite', 'sp3', '--matrix', '--subtest', 'A'),
  );
  const url = new URL(output.url);
  expect(url.pathname).toBe('/subtests-cross-platform-results');
  expect(url.searchParams.get('sigs')).toBe('1.2');
  expect(url.searchParams.get('baseRev')).toBe(base);
  expect(url.searchParams.get('search')).toBe('a');
});

it('marks every generated link as initialized', async () => {
  mockTwoPlatformSuite();
  const output = await compare(command('--suite', 'sp3'));
  expect(new URL(output.url).searchParams.get('initialized')).toBe('1');
});

it('writes the magnitude sort as the column the linked layout shows', async () => {
  mockTwoPlatformSuite();
  const sortFor = async (columns: string) =>
    new URL(
      (
        await compare(
          parseLink(
            `${site}&advanced_columns=${columns}`,
            '--sort',
            'magnitude',
          ),
        )
      ).url,
    ).searchParams.get('sort');
  expect(await sortFor('cliffs_delta')).toBe('delta|desc');
  expect(await sortFor('cles')).toBe('effects|desc');
  expect(await sortFor('significance')).toBe('magnitude|desc');
});

it('round-trips a cross-platform matrix link', async () => {
  mockTwoPlatformSuite();
  const first = await compare(
    command('--suite', 'sp3', '--matrix', '--subtest', 'A'),
  );
  const parsed = parseLink(first.url);
  expect(parsed).toMatchObject({
    matrix: true,
    childSearch: 'a',
    parentSearch: '',
    directParents: [
      { framework: 13, baseParentSignature: '1', newParentSignature: '1' },
      { framework: 13, baseParentSignature: '2', newParentSignature: '2' },
    ],
  });
  const second = await compare(parsed);
  expect(second.url).toBe(first.url);
  expect(second.matrix?.columns).toEqual(first.matrix?.columns);
  expect(second.matrix?.tests).toEqual(first.matrix?.tests);
});

it('parses cross-platform links', () => {
  const link = `https://perf.compare/subtests-cross-platform-results?baseRev=${base}&newRev=${head}&framework=13&sigs=1.2_3`;
  expect(parseLink(link).directParents).toEqual([
    { framework: 13, baseParentSignature: '1', newParentSignature: '1' },
    { framework: 13, baseParentSignature: '2', newParentSignature: '3' },
  ]);
  expect(parseLink(link, '--subtest', 'A', '--details').matrix).toBe(false);
  expect(parseLink(`${link}&filter_status=regression`).notes).toContain(
    'Inactive or unsupported website filter "filter_status" was ignored.',
  );
  expect(() => parseLink(link.replace('1.2_3', '1.x'))).toThrow('sigs');
  expect(() => parseLink(`${link}&framework=1`)).toThrow('one framework');
});

it("keeps a link's search scoped to the table it came from", () => {
  expect(
    parseLink(`${site}&search=linux64`, '--suite', 'sp3', '--matrix'),
  ).toMatchObject({
    parentSearch: 'linux64',
    childSearch: '',
  });
  expect(
    parseLink(
      `https://perf.compare/subtests-compare-results?baseRev=${base}&newRev=${head}&framework=13&baseParentSignature=1&newParentSignature=1&search=todo`,
    ),
  ).toMatchObject({ parentSearch: '', childSearch: 'todo' });
});
