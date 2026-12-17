import { parseArgs } from 'node:util';

import { websiteFilters } from './filters';
import {
  DEFAULT_TEST_VERSION,
  DEFAULT_FRAMEWORK_ID,
  frameworks,
  MANN_WHITNEY_U,
  repoMap,
  STUDENT_T,
} from '../common/constants';
import { isLandoInstance } from '../logic/lando';
import { SHOW_PROFILING_PARAM } from '../utils/profilingRuns';
import {
  CROSS_PLATFORM_SIGNATURES_PARAM,
  decodeParentSignatures,
} from '../utils/subtestsLinks';

const testVersions = [MANN_WHITNEY_U, STUDENT_T];
const revisionPattern = /^[a-f\d]{1,40}$/i;
const idPattern = /^\d+$/;
const sortKeys = ['changes', 'magnitude', 'delta', 'significance'] as const;

function comparisonLink(value: string) {
  const url = new URL(value);
  const route = url.pathname.replace(/\/$/, '');
  if (
    ![
      'https://perf.compare',
      'https://main--mozilla-perfcompare.netlify.app',
    ].includes(url.origin) ||
    ![
      '/compare-results',
      '/compare-lando-results',
      '/subtests-compare-results',
      '/subtests-cross-platform-results',
    ].includes(route)
  ) {
    throw new Error(
      'Use a PerfCompare revision, Lando, subtest or cross-platform comparison URL.',
    );
  }
  const params = url.searchParams;
  if (params.has('fakedata')) {
    throw new Error(
      'This URL uses simulated website data. The CLI only queries real Treeherder results.',
    );
  }
  if (
    ['baseRev', 'newRev', 'baseLando', 'newLando', 'newRepo'].some(
      (key) => params.getAll(key).length > 1,
    )
  ) {
    throw new Error(
      'Choose a PerfCompare URL with one base and one head revision.',
    );
  }
  return { url, params, route };
}

export const help = `Usage:
  perfcompare-cli --rev1 BASE --rev2 HEAD [options]
  perfcompare-cli compare BASE HEAD [options]
  perfcompare-cli "PERFCOMPARE_URL" [options]
  perfcompare-cli - [options]    Read one comparison URL from stdin

Options:
  --refresh            Fetch fresh data and update the disk cache
  --no-cache           Skip both reading and writing the disk cache
  --repo NAME          Repository for both revisions (default: try)
  --base-repo NAME     Repository for the base revision
  --new-repo NAME      Repository for the head revision
  --framework NAME     Framework name or ID, repeatable (default: all)
  --suite NAME         Filter by suite name, including sp3 for Speedometer 3
  --platform NAME      Filter by Treeherder platform
  --exact              Match full suite, subtest and Treeherder platform names (case-insensitive)
  --signature ID       Match a base or head signature ID, repeatable
  --matrix             Group subtests across platforms, showing changed tests (--all for every test)
  --subtests           Compare subtests for the selected suite or signatures
  --subtest NAME       Filter subtests by name and drill down
  --subtest-counts     Count subtest changes for the displayed suite rows
  --changes-only       Show rows flagged as improvements or regressions
  --all                Show all matching rows
  --sort KEY           changes, magnitude, delta or significance, with optional |asc or |desc
  --limit N            Show at most N rows
  --use-test NAME      Statistical test (default: ${DEFAULT_TEST_VERSION})
  --list-tests         List supported statistical tests
  --spread             Show trial ranges, quartiles and medians on each side
  --details            Include statistical diagnostics (add --link for history)
  --raw                Include raw runs, replicates and job IDs
  --modes              Include KDE mode comparisons for the selected rows
  --link               Include the website URL in Markdown (always in JSON)
  --sensitivity        Include job checks, leave-one-out and first-replicate analysis
  --job-check          Check the change using one score per Treeherder job
  --show-profiling     Include jobs run with profiling enabled
  --json               Output JSON (default: Markdown)
  -V, --version        Show the CLI version
  -h, --help           Show this help`;

export function parseCommand(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      refresh: { type: 'boolean' },
      'no-cache': { type: 'boolean' },
      rev1: { type: 'string' },
      rev2: { type: 'string' },
      repo: { type: 'string' },
      'base-repo': { type: 'string' },
      'new-repo': { type: 'string' },
      framework: { type: 'string', multiple: true },
      exact: { type: 'boolean' },
      suite: { type: 'string' },
      platform: { type: 'string' },
      signature: { type: 'string', multiple: true },
      matrix: { type: 'boolean' },
      subtests: { type: 'boolean' },
      subtest: { type: 'string' },
      'subtest-counts': { type: 'boolean' },
      'changes-only': { type: 'boolean' },
      all: { type: 'boolean' },
      sort: { type: 'string' },
      limit: { type: 'string' },
      'use-test': { type: 'string' },
      'list-tests': { type: 'boolean' },
      spread: { type: 'boolean' },
      details: { type: 'boolean' },
      raw: { type: 'boolean' },
      modes: { type: 'boolean' },
      link: { type: 'boolean' },
      sensitivity: { type: 'boolean' },
      'job-check': { type: 'boolean' },
      'show-profiling': { type: 'boolean' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.refresh && values['no-cache'])
    throw new Error('Choose --refresh or --no-cache.');
  if (values.help || !args.length) return { message: help } as const;
  if (values['list-tests']) {
    return {
      message: values.json
        ? JSON.stringify({ default: DEFAULT_TEST_VERSION, tests: testVersions })
        : testVersions
            .map(
              (test) =>
                test + (test === DEFAULT_TEST_VERSION ? ' (default)' : ''),
            )
            .join('\n'),
    } as const;
  }

  let baseRev = values.rev1;
  let newRev = values.rev2;
  const positional =
    positionals[0] === 'compare' ? positionals.slice(1) : positionals;
  const link =
    positional.length === 1 && /^https?:/i.test(positional[0])
      ? comparisonLink(positional[0])
      : undefined;
  if (link) {
    if (baseRev !== undefined || newRev !== undefined) {
      throw new Error('Supply the comparison URL or revision arguments.');
    }
    baseRev = link.params.get('baseRev') ?? undefined;
    newRev = link.params.get('newRev') ?? undefined;
  } else if (positionals.length) {
    if (
      positionals[0] !== 'compare' ||
      positionals.length !== 3 ||
      baseRev !== undefined ||
      newRev !== undefined
    ) {
      throw new Error(
        'Use a PerfCompare URL, --rev1 BASE --rev2 HEAD, or compare BASE HEAD.',
      );
    }
    [, baseRev, newRev] = positionals;
  }
  const isLandoLink = link?.route === '/compare-lando-results';
  const landoInstance = isLandoLink
    ? (link.params.get('landoInstance') ?? 'lando-prod')
    : undefined;
  if (landoInstance !== undefined && !isLandoInstance(landoInstance)) {
    throw new Error(`Unknown Lando instance "${landoInstance}".`);
  }
  function revision(hash: string | undefined, landoId?: string | null) {
    if (landoId) {
      if (!idPattern.test(landoId))
        throw new Error('Lando job IDs must be numeric.');
      return { landoId };
    }
    if (!hash || !revisionPattern.test(hash)) {
      throw new Error(
        'Provide two hexadecimal revision hashes or prefixes, or a comparison URL.',
      );
    }
    return { hash: hash.toLowerCase() };
  }

  const baseRevision = revision(
    baseRev,
    isLandoLink ? link.params.get('baseLando') : undefined,
  );
  const newRevision = revision(
    newRev,
    isLandoLink ? link.params.get('newLando') : undefined,
  );
  const repos = Object.values(repoMap);
  function parseRepo(value: string) {
    const repo = repos.find((repo) => repo === value);
    if (!repo)
      throw new Error(
        `Unknown repository "${value}". Choose from ${repos.join(', ')}.`,
      );
    return repo;
  }
  const baseRepo = parseRepo(
    values['base-repo'] ?? values.repo ?? link?.params.get('baseRepo') ?? 'try',
  );
  const newRepo = parseRepo(
    values['new-repo'] ?? values.repo ?? link?.params.get('newRepo') ?? 'try',
  );
  const requestedTest =
    values['use-test'] ??
    link?.params.get('test_version') ??
    DEFAULT_TEST_VERSION;
  const test = testVersions.find((test) => test === requestedTest);
  if (!test)
    throw new Error(
      `Unknown test "${requestedTest}". Run --list-tests for supported tests.`,
    );

  const linkFrameworks = link?.params.getAll('framework');
  const requestedFrameworks =
    values.framework ??
    (linkFrameworks?.length
      ? linkFrameworks
      : link
        ? [String(DEFAULT_FRAMEWORK_ID)]
        : undefined);
  const selectedFrameworks =
    requestedFrameworks?.map((value) => {
      const framework = frameworks.find(
        ({ id, name }) => name === value || String(id) === value,
      );
      if (!framework) {
        throw new Error(
          `Unknown framework "${value}". Choose from ${frameworks.map(({ name }) => name).join(', ')}.`,
        );
      }
      return framework;
    }) ?? frameworks;
  const frameworkIds = [...new Set(selectedFrameworks.map(({ id }) => id))];

  let limit: number | undefined;
  if (values.limit !== undefined) {
    limit = Number(values.limit);
    if (
      !/^\d+$/.test(values.limit) ||
      !Number.isSafeInteger(limit) ||
      limit < 1
    ) {
      throw new Error('--limit requires a positive integer.');
    }
  }
  const signatures = [...new Set(values.signature)];
  if (signatures.some((value) => !idPattern.test(value))) {
    throw new Error('--signature requires numeric signature IDs.');
  }
  for (const name of ['suite', 'subtest', 'platform'] as const) {
    if (values[name] !== undefined && !values[name].trim())
      throw new Error('--' + name + ' requires a nonempty name.');
  }
  if (values.exact && !values.suite && !values.subtest && !values.platform)
    throw new Error('Use --exact with --suite, --subtest or --platform.');
  const suite = values.suite?.trim().toLowerCase();
  const subtest = values.subtest?.trim().toLowerCase();
  const isSubtestLink = link?.route === '/subtests-compare-results';
  const isCrossPlatformLink =
    link?.route === '/subtests-cross-platform-results';
  const directParents = isSubtestLink
    ? [
        {
          baseParentSignature: link.params.get('baseParentSignature') ?? '',
          newParentSignature: link.params.get('newParentSignature') ?? '',
        },
      ]
    : isCrossPlatformLink
      ? decodeParentSignatures(
          link.params.get(CROSS_PLATFORM_SIGNATURES_PARAM) ?? '',
        )
      : undefined;
  if (
    directParents &&
    (frameworkIds.length !== 1 ||
      directParents.some(
        (parent) =>
          !idPattern.test(parent.baseParentSignature) ||
          !idPattern.test(parent.newParentSignature),
      ))
  ) {
    throw new Error(
      'A subtest URL must specify one framework and both parent signatures.',
    );
  }
  const diagnostics = Boolean(
    values.raw ||
    values.details ||
    values.modes ||
    values.spread ||
    values.sensitivity ||
    values['job-check'],
  );
  const matrix = values.matrix ?? (isCrossPlatformLink && !diagnostics);
  if (matrix && diagnostics) {
    throw new Error(
      'For individual diagnostics use --subtest NAME without --matrix.',
    );
  }
  const subtests = Boolean(
    matrix || values.subtests || subtest || directParents,
  );
  if (subtests && !directParents && !suite && !signatures.length) {
    throw new Error(
      'Scope subtests with --suite or --signature for the parent result.',
    );
  }
  if (subtests && values['subtest-counts']) {
    throw new Error('--subtest-counts applies to suite results.');
  }
  if (values.all && values['changes-only']) {
    throw new Error('Choose --all or --changes-only.');
  }
  // A link's search applies to the table it came from: suite rows, or the
  // subtests of a subtest or cross-platform link.
  const search = link?.params.get('search')?.trim() ?? '';
  const filters = websiteFilters(
    link?.params ?? new URLSearchParams(),
    test,
    isCrossPlatformLink
      ? 'crossPlatform'
      : isSubtestLink
        ? 'subtests'
        : 'results',
  );
  const notes = filters.notes;
  const requestedSort = values.sort ?? link?.params.get('sort') ?? 'changes';
  const [requestedKey, direction, extra] = requestedSort.split('|');
  // The website's Mann-Whitney CD (`delta`) and CLES (`effects`) columns rank
  // like magnitude; the CLI's own `delta` is the percentage change.
  const key =
    values.sort === undefined &&
    test === MANN_WHITNEY_U &&
    (requestedKey === 'delta' || requestedKey === 'effects')
      ? 'magnitude'
      : requestedKey;
  const sortKey = sortKeys.find(
    (value) =>
      value === key &&
      (test === MANN_WHITNEY_U ||
        (value !== 'magnitude' && value !== 'significance')),
  );
  const sortDirection =
    direction ?? (sortKey === 'significance' ? 'asc' : 'desc');
  if (
    !sortKey ||
    extra !== undefined ||
    !['asc', 'desc'].includes(sortDirection)
  ) {
    if (values.sort !== undefined)
      throw new Error(`Unsupported sort "${requestedSort}" for ${test}.`);
    notes.push(
      `Website sort "${requestedSort}" is not applied. Showing changes first.`,
    );
  }
  const sort =
    sortKey !== undefined &&
    extra === undefined &&
    (sortDirection === 'asc' || sortDirection === 'desc')
      ? { key: sortKey, direction: sortDirection }
      : ({ key: 'changes', direction: 'desc' } as const);
  const focused = Boolean(
    filters.applied.size ||
    suite ||
    values.platform ||
    signatures.length ||
    search ||
    subtests ||
    values.details ||
    values.spread ||
    values.raw ||
    values.modes ||
    values.sensitivity ||
    values['job-check'] ||
    values['show-profiling'],
  );
  return {
    refresh: values.refresh ?? false,
    noCache: values['no-cache'] ?? false,
    baseRevision,
    newRevision,
    landoInstance,
    baseRepo,
    newRepo,
    test,
    testSource: values['use-test']
      ? 'command line'
      : link?.params.has('test_version')
        ? 'URL'
        : 'website default',
    filters,
    advancedColumns: link?.params.get('advanced_columns'),
    link: values.link ?? false,
    frameworkIds,
    exact: values.exact ?? false,
    suite: suite === 'sp3' ? 'speedometer3' : suite,
    platform: values.platform?.trim().toLowerCase(),
    signatures,
    matrix,
    subtests,
    subtest,
    directParents: directParents?.map((parent) => ({
      framework: frameworkIds[0],
      ...parent,
    })),
    parentSearch: directParents ? '' : search,
    childSearch: directParents ? search : '',
    sort,
    notes,
    changesOnly:
      values['changes-only'] ??
      (!values.all && (matrix ? !subtest && !search : !focused)),
    limit,
    spread: values.spread ?? false,
    details: values.details ?? false,
    raw: values.raw ?? false,
    modes: values.modes ?? false,
    sensitivity: values.sensitivity ?? false,
    jobCheck: Boolean(values['job-check'] || values.sensitivity),
    subtestCounts: values['subtest-counts'] ?? false,
    replicates:
      test === MANN_WHITNEY_U ||
      (Boolean(link?.params.has('replicates')) &&
        (!values['use-test'] || link?.params.get('test_version') === test)),
    showProfiling:
      values['show-profiling'] ??
      link?.params.has(SHOW_PROFILING_PARAM) ??
      false,
    json: values.json ?? false,
  };
}

export type CompareCommand = Exclude<
  ReturnType<typeof parseCommand>,
  { message: string }
>;
