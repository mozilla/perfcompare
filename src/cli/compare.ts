import type { CompareCommand } from './args';
import { uncached, type RequestCache } from './cache';
import { checkJobs } from './jobs';
import { matrixView } from './matrix';
import {
  rawSamples,
  resultDetails,
  resultModes,
  summarize,
  trialSpread,
} from './results';
import { compareView, frameworkMap, MANN_WHITNEY_U } from '../common/constants';
import { fetchRevisionFromLandoId, type LandoInstance } from '../logic/lando';
import {
  fetchCompareResults,
  fetchRecentRevisions,
  fetchSubtestsCompareResults,
} from '../logic/treeherder';
import type { CombinedResultsItemType } from '../types/state';
import type { AdvancedColumns, Framework } from '../types/types';
import { parseAdvancedColumns } from '../utils/advancedColumnsUrl';
import { isProfilingRun, SHOW_PROFILING_PARAM } from '../utils/profilingRuns';
import type { PlatformSubtestResults } from '../utils/subtestMatrix';
import { getCrossPlatformSubtestsLink } from '../utils/subtestsLinks';
import { INITIALIZED_PARAM } from '../utils/tableStatePersistence';

const requestTimeout = () => AbortSignal.timeout(30_000);

function lookupPush(repository: string, hash: string) {
  return fetchRecentRevisions({ repository, hash }, requestTimeout()).catch(
    (error: unknown) => {
      throw new Error(
        `Treeherder lookup for ${repository}/${hash}: ${errorMessage(error)}`,
      );
    },
  );
}

async function resolveRevision(
  repository: string,
  revision: CompareCommand['baseRevision'],
  landoInstance?: LandoInstance,
) {
  if (revision.landoId !== undefined) {
    const job = await fetchRevisionFromLandoId(
      revision.landoId,
      landoInstance,
      requestTimeout(),
    ).catch((error: unknown) => {
      throw new Error(
        `Lando job ${revision.landoId} (${landoInstance}): ${errorMessage(error)}`,
      );
    });
    const pushes = await lookupPush(repository, job.commit_id);
    if (!pushes.length) {
      throw new Error(
        `Lando job ${revision.landoId} landed as ${job.commit_id}, but the push is not available on ${repository} in Treeherder.`,
      );
    }
    return job.commit_id;
  }
  const { hash } = revision;
  const pushes = await lookupPush(repository, hash);
  if (!pushes.length)
    throw new Error(`Revision ${hash} was not found on ${repository}.`);
  if (pushes.length > 1)
    throw new Error(
      `Revision prefix ${hash} is ambiguous on ${repository}. Use a longer hash.`,
    );
  return pushes[0].revision;
}

type Parent = {
  framework: Framework['id'];
  baseParentSignature: string;
  newParentSignature: string;
};
type ResultRow = CombinedResultsItemType;
type Summary = ReturnType<typeof summarize>;

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (error.name === 'TimeoutError')
    return 'Request timed out after 30 seconds. Check connectivity and retry.';
  if (error.message !== 'fetch failed' && !error.cause) return error.message;
  const cause = error.cause;
  const code =
    cause && typeof cause === 'object' && 'code' in cause
      ? String(cause.code)
      : undefined;
  const detail = cause instanceof Error ? cause.message : '';
  const reason =
    code && !detail.includes(code)
      ? [code, detail].filter(Boolean).join(' ')
      : detail;
  return (
    (reason || error.message) +
    '. Check network access, DNS and proxy settings.'
  );
}

function includes(value: string | undefined, query: string | undefined) {
  return !query || Boolean(value?.toLowerCase().includes(query));
}

function matchesSearch(row: ResultRow, search: string, subtests: boolean) {
  if (!search) return true;
  const fields = subtests
    ? [row.test]
    : [
        row.test,
        row.suite,
        row.extra_options,
        row.option_name,
        row.new_rev,
        row.platform,
      ];
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((term) =>
      term.startsWith('-')
        ? term.length === 1 ||
          !fields.some((field) => includes(field, term.slice(1)))
        : fields.some((field) => includes(field, term)),
    );
}

function isChange({ status, noise }: Summary) {
  return !noise && (status === 'regression' || status === 'improvement');
}

function countResults(rows: Summary[]) {
  const counts = {
    regressions: 0,
    improvements: 0,
    noise: 0,
    incomparable: 0,
    other: 0,
  };
  for (const row of rows) {
    if (row.noise) counts.noise++;
    else if (row.status === 'regression') counts.regressions++;
    else if (row.status === 'improvement') counts.improvements++;
    else if (row.status === 'incomparable') counts.incomparable++;
    else counts.other++;
  }
  return counts;
}

function parentFor(row: ResultRow): Parent | null {
  if (!row.has_subtests || !row.base_signature_id || !row.new_signature_id) {
    return null;
  }
  return {
    framework: row.framework_id,
    baseParentSignature: String(row.base_signature_id),
    newParentSignature: String(row.new_signature_id),
  };
}

function parentKey(parent: Parent) {
  return `${parent.framework}/${parent.baseParentSignature}/${parent.newParentSignature}`;
}

// The website hides Magnitude while CD or CLES shows; both rank rows the same.
function magnitudeColumn({ cliffsDelta, cles }: AdvancedColumns) {
  return cliffsDelta ? 'delta' : cles ? 'effects' : 'magnitude';
}

function ordered(command: CompareCommand, a: Summary, b: Summary) {
  const { key, direction } = command.sort;
  const delta = (row: Summary) =>
    row.deltaPct == null ? null : Math.abs(row.deltaPct);
  if (key === 'changes') {
    const rank = (row: Summary) => Number(isChange(row));
    return (
      (rank(b) - rank(a) || (delta(b) ?? -1) - (delta(a) ?? -1)) *
      (direction === 'asc' ? -1 : 1)
    );
  }
  const value = (row: Summary) => {
    if (key === 'magnitude')
      return row.cliffsDelta == null ? null : Math.abs(row.cliffsDelta);
    if (key === 'significance') return row.pValue ?? null;
    return delta(row);
  };
  const left = value(a);
  const right = value(b);
  if (left == null) return right == null ? 0 : 1;
  if (right == null) return -1;
  return (left - right) * (direction === 'asc' ? 1 : -1);
}

export async function compare(
  command: CompareCommand,
  request: RequestCache = uncached,
) {
  const { baseRepo, newRepo, frameworkIds, test, replicates } = command;
  const resolve = (repo: string, revision: CompareCommand['baseRevision']) => {
    if (revision.hash?.length === 40) return revision.hash;
    return request(
      revision.landoId !== undefined ? 'lando' : 'prefix',
      [repo, revision, command.landoInstance],
      () => resolveRevision(repo, revision, command.landoInstance),
    );
  };
  const [baseRev, newRev] = await Promise.all([
    resolve(baseRepo, command.baseRevision),
    resolve(newRepo, command.newRevision),
  ]);
  const params = {
    baseRepo,
    baseRev,
    newRepo,
    newRev,
    testVersion: test,
    replicates,
  };
  const warnings: string[] = [];
  const notes = [...command.notes];
  const summarizeRow = (row: ResultRow) => summarize(row, test, replicates);

  async function fetchParents() {
    const outcomes = await Promise.allSettled(
      frameworkIds.map((framework) =>
        request('results', { ...params, framework }, () =>
          fetchCompareResults({
            ...params,
            framework,
            signal: requestTimeout(),
          }),
        ),
      ),
    );
    const results = outcomes.flatMap((outcome, i): ResultRow[] => {
      if (outcome.status === 'fulfilled') return outcome.value;
      warnings.push(
        `Treeherder ${frameworkMap[frameworkIds[i]]}: ${errorMessage(outcome.reason)}`,
      );
      return [];
    });
    if (warnings.length === frameworkIds.length)
      throw new Error(warnings.join('\n'));
    return results;
  }

  async function fetchSubtests(parents: Parent[]) {
    const uniqueParents = [
      ...new Map(parents.map((parent) => [parentKey(parent), parent])).values(),
    ];
    const byParent = new Map<string, ResultRow[]>();
    for (let i = 0; i < uniqueParents.length; i += 4) {
      const batch = uniqueParents.slice(i, i + 4);
      const outcomes = await Promise.allSettled(
        batch.map((parent) =>
          request('results', { ...params, ...parent }, () =>
            fetchSubtestsCompareResults({
              ...params,
              ...parent,
              signal: requestTimeout(),
            }),
          ),
        ),
      );
      for (const [index, outcome] of outcomes.entries()) {
        const key = parentKey(batch[index]);
        if (outcome.status === 'fulfilled') byParent.set(key, outcome.value);
        else
          warnings.push(
            `Treeherder subtests for ${key}: ${errorMessage(outcome.reason)}`,
          );
      }
    }
    return byParent;
  }

  const matchesName = (name: string | undefined, query: string | undefined) =>
    command.exact && query
      ? name?.toLowerCase() === query
      : includes(name, query);
  const includesRow = (row: ResultRow) =>
    matchesName(row.suite, command.suite) &&
    matchesName(row.platform, command.platform);
  const scope = command.directSubtests
    ? []
    : (await fetchParents()).filter(
        (row) =>
          includesRow(row) &&
          (!command.signatures.length ||
            command.signatures.some(
              (id) =>
                id === String(row.base_signature_id) ||
                id === String(row.new_signature_id),
            )) &&
          matchesSearch(row, command.search, false),
      );
  const unprofiled = scope.filter(
    (row) => command.showProfiling || !isProfilingRun(row),
  );
  const hiddenParents = scope.length - unprofiled.length;
  const visible = unprofiled.filter(command.filters.matches);
  if (
    command.matrix &&
    new Set(
      visible
        .filter(parentFor)
        .map((row) => JSON.stringify([row.framework_id, row.suite, row.test])),
    ).size > 1
  ) {
    throw new Error('Select a single suite, test and framework for --matrix.');
  }
  const parents = command.directSubtests
    ? [command.directSubtests]
    : command.subtests
      ? visible.map(parentFor).filter((parent) => parent !== null)
      : [];

  const matrixPlatforms: PlatformSubtestResults[] = [];
  let rows = visible.map((row) => ({ row, parent: null as Parent | null }));
  let hiddenProfiling = hiddenParents;
  if (command.subtests) {
    const subtests = await fetchSubtests(parents);
    const matches = parents.flatMap((parent) =>
      (subtests.get(parentKey(parent)) ?? [])
        .filter(
          (row) =>
            includesRow(row) &&
            matchesName(row.test, command.subtest) &&
            (!command.directSubtests ||
              matchesSearch(row, command.search, true)) &&
            (!command.directSubtests ||
              !command.signatures.length ||
              command.signatures.includes(String(row.base_signature_id)) ||
              command.signatures.includes(String(row.new_signature_id))),
        )
        .map((row) => ({ row, parent })),
    );
    rows = matches.filter(
      ({ row }) => command.showProfiling || !isProfilingRun(row),
    );
    hiddenProfiling = matches.length - rows.length;
    if (command.directSubtests)
      rows = rows.filter(({ row }) => command.filters.matches(row));
    if (command.matrix) {
      const byParent = new Map<string, PlatformSubtestResults>();
      for (const row of visible) {
        const parent = parentFor(row);
        if (!parent) continue;
        const key = parentKey(parent);
        byParent.set(key, {
          ...parent,
          platform: row.platform,
          results: [],
          error: subtests.has(key) ? undefined : 'Fetch failed',
        });
      }
      if (command.directSubtests && rows.length)
        byParent.set(parentKey(command.directSubtests), {
          ...command.directSubtests,
          platform: rows[0].row.platform,
          results: [],
        });
      for (const { row, parent } of rows)
        if (parent) byParent.get(parentKey(parent))?.results.push(row);
      matrixPlatforms.push(...byParent.values());
    }
    if (!parents.length && visible.length) {
      notes.push(
        'The matching suite rows have no comparable parent signatures with subtests.',
      );
    }
  }

  const matching = rows.map(({ row, parent }) => ({
    row,
    parent,
    summary: summarizeRow(row),
  }));
  matching.sort((a, b) => ordered(command, a.summary, b.summary));
  const eligible = matching.filter(
    ({ summary }) => !command.changesOnly || isChange(summary),
  );
  const matrix = command.matrix
    ? matrixView(
        matrixPlatforms,
        matching.map(({ row }) => row),
        command,
      )
    : undefined;
  const selected = matrix ? [] : eligible.slice(0, command.limit);
  const displayedParents = selected.map(({ row }) =>
    command.subtestCounts ? parentFor(row) : null,
  );
  const subtestCounts = await fetchSubtests(
    displayedParents.filter((parent) => parent !== null),
  );
  const counts = countResults(matching.map(({ summary }) => summary));

  const linkParent = parents.length === 1 ? parents[0] : undefined;
  const crossPlatformLink =
    command.matrix && parents.length > 1
      ? getCrossPlatformSubtestsLink(visible, test)
      : null;
  const url = new URL(
    crossPlatformLink ??
      (linkParent ? 'subtests-compare-results' : compareView),
    'https://perf.compare',
  );
  if (crossPlatformLink) {
    for (const [key, value] of Object.entries({
      baseRev,
      baseRepo,
      newRev,
      newRepo,
    }))
      url.searchParams.set(key, value);
    if (command.subtest) url.searchParams.set('search', command.subtest);
  } else {
    url.search = new URLSearchParams({
      baseRev,
      baseRepo,
      newRev,
      newRepo,
      test_version: test,
    }).toString();
    if (!linkParent || command.directSubtests) {
      for (const [key, value] of command.filters.applied)
        url.searchParams.set(key, value);
      if (command.advancedColumns)
        url.searchParams.set('advanced_columns', command.advancedColumns);
    }
    if (replicates) url.searchParams.set('replicates', '');
    if (command.showProfiling) url.searchParams.set(SHOW_PROFILING_PARAM, '');
    const search = linkParent
      ? [command.subtest, command.directSubtests ? command.search : undefined]
      : [command.suite, command.platform, command.search];
    if (search.some(Boolean))
      url.searchParams.set('search', search.filter(Boolean).join(' '));
    if (command.sort.key === 'magnitude') {
      const column = magnitudeColumn(parseAdvancedColumns(url.searchParams));
      url.searchParams.set('sort', `${column}|${command.sort.direction}`);
    }
    if (linkParent) {
      url.searchParams.set('framework', String(linkParent.framework));
      url.searchParams.set(
        'baseParentSignature',
        linkParent.baseParentSignature,
      );
      url.searchParams.set('newParentSignature', linkParent.newParentSignature);
    } else {
      for (const id of frameworkIds)
        url.searchParams.append('framework', String(id));
    }
  }
  // Otherwise the website seeds the recipient's saved filters and sort.
  url.searchParams.set(INITIALIZED_PARAM, '1');

  return {
    base: {
      revision: baseRev,
      repo: baseRepo,
      landoId: command.baseRevision.landoId,
    },
    head: {
      revision: newRev,
      repo: newRepo,
      landoId: command.newRevision.landoId,
    },
    test,
    testSource: command.testSource,
    deltaBasis: test === MANN_WHITNEY_U ? 'run median' : 'mean',
    trialSource: replicates ? 'replicates' : 'runs',
    frameworks: frameworkIds.map((id) => frameworkMap[id]),
    url: url.href,
    totalRows: matching.length,
    counts: {
      ...counts,
      hiddenProfiling,
      ...(command.subtests &&
        !command.directSubtests && { hiddenProfilingParents: hiddenParents }),
    },
    changesOnly: command.changesOnly,
    matrix,
    omittedByLimit: matrix?.omittedByLimit ?? eligible.length - selected.length,
    notes,
    warnings,
    results: selected.map(({ row, parent, summary }, i) => {
      const countParent = displayedParents[i];
      const children = countParent && subtestCounts.get(parentKey(countParent));
      return {
        ...summary,
        ...(parent && { parent }),
        ...(children && {
          subtestCounts: {
            total: children.length,
            ...countResults(children.map(summarizeRow)),
          },
        }),
        ...(command.details && {
          details: resultDetails(row, test, summary.missing),
        }),
        ...(command.spread && { spread: trialSpread(row, replicates) }),
        ...(command.raw && { raw: rawSamples(row) }),
        ...(command.modes && { modes: resultModes(row) }),
        ...(command.jobCheck && {
          jobCheck: checkJobs(row, command.sensitivity),
        }),
      };
    }),
  };
}

export type Comparison = Awaited<ReturnType<typeof compare>>;
