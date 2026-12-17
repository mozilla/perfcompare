import type { Comparison } from './compare';
import { formatDelta } from './results';
import { MANN_WHITNEY_U } from '../common/constants';
import { formatNumber } from '../utils/format';
import { getPlatformAndVersion } from '../utils/platform';
import { agreementLabels } from '../utils/subtestMatrix';

function cell(text: string | number | null | undefined) {
  return String(text ?? '-')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('|', '\\|')
    .replace(/[\r\n]+/g, ' ');
}

type Row = Comparison['results'][number];
function sampleLabel(row: Row) {
  const pair = (a: number | null, b: number | null) =>
    a === b ? String(a ?? '-') : (a ?? '-') + '\u2192' + (b ?? '-');
  const jobs = pair(row.base.jobs, row.head.jobs),
    trials = pair(row.base.trials, row.head.trials);
  return (row.missing ? row.missing + ' N/A; ' : '') + jobs + ' / ' + trials;
}

function renderMatrix(
  matrix: NonNullable<Comparison['matrix']>,
  test: Comparison['test'],
  changesOnly: boolean,
) {
  const { suite, columns, tests, totalTests, hiddenPlatforms, omittedByLimit } =
    matrix;
  const lines = [
    cell(suite) +
      ' | ' +
      tests.length +
      ' of ' +
      totalTests +
      ' comparable subtests.' +
      (changesOnly ? ' Use --all for unflagged tests.' : ''),
  ];
  if (omittedByLimit) lines.push(omittedByLimit + ' tests omitted by --limit.');
  if (hiddenPlatforms.length)
    lines.push(
      'No comparable data on ' + hiddenPlatforms.map(cell).join(', ') + '.',
    );
  if (!tests.length) return lines;
  const directions = new Set(
    tests.flatMap((t) => t.cells.flatMap((c) => (c ? [c.lowerIsBetter] : []))),
  );
  const common = directions.size === 1 ? [...directions][0] : null;
  const label = test === MANN_WHITNEY_U ? 'Run median' : 'Mean';
  lines.push(
    label +
      ' change' +
      (common == null
        ? ''
        : common
          ? ', lower is better'
          : ', higher is better') +
      '. Missing cells use N/A.',
  );
  const table = (values: string[]) =>
    '| ' + values.map(cell).join(' | ') + ' |';
  lines.push(
    '',
    table([
      'Subtest',
      ...(common == null ? ['Better'] : []),
      ...columns.map((col) => col.label + (col.error ? ' (failed)' : '')),
      'Agreement',
    ]),
    table([
      '---',
      ...(common == null ? ['---'] : []),
      ...columns.map(() => '---:'),
      '---',
    ]),
  );
  for (const row of tests) {
    const values = row.cells.map((c) => {
      if (!c) return 'N/A';
      const delta = c.deltaPct == null ? '-' : formatDelta(c.deltaPct, test);
      const status = c.status === 'none' ? 'unflagged' : c.status;
      return delta + ' ' + status;
    });
    const better = new Set(
      row.cells.flatMap((c) =>
        c
          ? [
              c.lowerIsBetter == null
                ? '?'
                : c.lowerIsBetter
                  ? 'lower'
                  : 'higher',
            ]
          : [],
      ),
    );
    lines.push(
      table([
        row.test,
        ...(common == null ? [[...better].join('/')] : []),
        ...values,
        agreementLabels[row.agreement],
      ]),
    );
  }
  return lines;
}

function diagnostics(row: Row, includeLink: boolean) {
  const d = row.details;
  if (!d) return [];
  const number = (n: number | null | undefined) =>
    n == null ? 'N/A' : formatNumber(n);
  const pair = (a: number | null | undefined, b: number | null | undefined) =>
    number(a) + '\u2192' + number(b);
  const lines = [
    '- Mean ' +
      [row.base, row.head]
        .map((side) =>
          side.mean == null
            ? 'N/A'
            : number(side.mean) + ' ' + cell(side.unit ?? ''),
        )
        .join(' \u2192 ') +
      ', SD ' +
      pair(
        d.baseStats?.stddev ?? d.baseStddev,
        d.headStats?.stddev ?? d.headStddev,
      ),
  ];
  if (d.baseStats || d.headStats)
    lines.push(
      '- Trial median ' +
        pair(d.baseStats?.median, d.headStats?.median) +
        ', min ' +
        pair(d.baseStats?.min, d.headStats?.min) +
        ', max ' +
        pair(d.baseStats?.max, d.headStats?.max),
    );
  if (d.commonLanguageEffectSize?.mann_whitney_u_cles)
    lines.push('- ' + cell(d.commonLanguageEffectSize.mann_whitney_u_cles));
  const p = (v: number | null | undefined) =>
    v === 0 ? 'rounded to 0' : v == null ? 'N/A' : String(v);
  if (d.shapiroWilkBase || d.shapiroWilkHead)
    lines.push(
      '- Shapiro-Wilk p ' +
        p(d.shapiroWilkBase?.pvalue) +
        '\u2192' +
        p(d.shapiroWilkHead?.pvalue) +
        (d.ksTest ? ', KS p ' + p(d.ksTest.pvalue) : ''),
    );
  for (const warning of [...(d.shapiroWilkWarnings ?? []), d.ksWarning])
    if (warning) lines.push('- ' + cell(warning));
  if (row.tValue != null)
    lines.push(
      '- t=' +
        number(row.tValue) +
        ', confident ' +
        (d.isConfident ?? 'N/A') +
        ', meaningful ' +
        (d.isMeaningful ?? 'N/A'),
    );
  if (d.runNormality)
    lines.push('- Run normality (website check): ' + d.runNormality + '.');
  if (includeLink && d.graph) lines.push('- [History](' + d.graph + ')');
  return lines;
}

export function markdown(comparison: Comparison, includeLink = false) {
  const { base, head, test, totalRows, results, url, counts, notes } =
    comparison;
  const revisions = `${base.repo}/${base.revision.slice(0, 12)} → ${head.repo}/${head.revision.slice(0, 12)}`;
  const lines = [
    `${includeLink ? `[${revisions}](${url})` : revisions} · ${comparison.frameworks.join(', ')} · ${test} (${comparison.testSource})`,
    '',
    `${counts.regressions} regressions, ${counts.improvements} improvements, ${counts.noise} noise, ${counts.incomparable} incomparable, ${counts.other} other. ${counts.hiddenProfiling} profiling rows hidden.`,
  ];
  if (counts.hiddenProfilingParents) {
    lines.push(
      `${counts.hiddenProfilingParents} profiling suite rows excluded before subtest lookup.`,
    );
  }
  for (const note of notes) lines.push(note);
  if (!totalRows)
    return [
      ...lines,
      '',
      comparison.warnings.length
        ? 'Results incomplete. Check the request errors.'
        : 'No matching performance results.',
    ].join('\n');
  if (comparison.matrix)
    return [
      ...lines,
      ...renderMatrix(comparison.matrix, test, comparison.changesOnly),
    ].join('\n');
  if (!results.length) {
    return [
      ...lines,
      '',
      'No flagged changes. Use --all to inspect the matching rows.',
    ].join('\n');
  }
  if (results.length < totalRows) {
    lines.push(`Showing ${results.length} of ${totalRows} rows.`);
    if (comparison.changesOnly)
      lines.push('Use --all to include unflagged rows.');
    if (comparison.omittedByLimit)
      lines.push(`${comparison.omittedByLimit} rows omitted by --limit.`);
  }

  const commonOptions = results.every(
    (row) => row.options === results[0].options,
  )
    ? results[0].options
    : undefined;
  if (commonOptions) lines.push(`Options: ${cell(commonOptions)}.`);
  const sameCounts =
    results.length > 1 &&
    results.every(
      (r) =>
        !r.missing &&
        r.base.jobs === r.head.jobs &&
        r.base.trials === r.head.trials &&
        r.base.jobs === results[0].base.jobs &&
        r.base.trials === results[0].base.trials,
    );
  if (sameCounts)
    lines.push(
      (results[0].base.jobs ?? 'Unknown') +
        ' jobs, ' +
        results[0].base.trials +
        ' trials per side.',
    );
  const direction = results[0].lowerIsBetter;
  const sharedDirection =
    direction != null &&
    results.every((row) => row.lowerIsBetter === direction);
  if (sharedDirection)
    lines.push(direction ? 'Lower is better.' : 'Higher is better.');
  const deltaLabel = test === MANN_WHITNEY_U ? 'Δ run median' : 'Δ mean';
  lines.push(
    '',
    `| Metric | Platform | ${deltaLabel} | Status | Evidence | ${sameCounts ? '' : 'Jobs / trials (base\u2192head) | '}Signature |`,
    '| --- | --- | ---: | --- | --- | ' +
      (sameCounts ? '' : '--- | ') +
      '--- |',
  );
  const platforms = new Map<string, Set<string>>();
  for (const row of results) {
    const label = getPlatformAndVersion(row.platform);
    const ids = platforms.get(label) ?? new Set<string>();
    ids.add(row.platform);
    platforms.set(label, ids);
  }

  for (const row of results) {
    const evidence = [
      row.noise ? 'noise' : row.significance,
      row.pValue == null
        ? null
        : row.pValue === 0
          ? 'p rounds to 0'
          : `p=${row.pValue}`,
      row.cliffsDelta == null ? null : `CD ${row.cliffsDelta}`,
      row.confidence,
      row.needsMoreRuns ? 'needs more runs' : null,
    ]
      .filter(Boolean)
      .join(', ');
    const app =
      row.base.app === row.head.app
        ? row.head.app
        : `${row.base.app || '-'}→${row.head.app || '-'}`;
    const platformName = getPlatformAndVersion(row.platform);
    const platform =
      platformName === 'Unspecified' ||
      (platforms.get(platformName)?.size ?? 0) > 1
        ? row.platform
        : platformName;
    const signature =
      row.base.signature === row.head.signature
        ? row.base.signature
        : `${row.base.signature ?? '-'}→${row.head.signature ?? '-'}`;
    const metric = [
      row.suite,
      row.test,
      sharedDirection || row.lowerIsBetter == null
        ? ''
        : row.lowerIsBetter
          ? 'lower better'
          : 'higher better',
      comparison.frameworks.length > 1 ? row.framework : '',
      app === 'firefox' ? '' : app,
      commonOptions === undefined ? row.options : '',
    ]
      .filter(Boolean)
      .join(' / ');
    lines.push(
      `| ${[metric, platform, row.deltaPct == null ? '-' : formatDelta(row.deltaPct, test), row.status, evidence || '-', ...(sameCounts ? [] : [sampleLabel(row)]), signature].map(cell).join(' | ')} |`,
    );
  }
  for (const row of results) {
    if (
      !row.spread &&
      !row.details &&
      !row.raw &&
      row.modes === undefined &&
      !row.jobCheck &&
      !row.subtestCounts
    )
      continue;
    lines.push(
      '',
      `#### ${cell(row.test || row.suite)} \u00b7 ${cell(getPlatformAndVersion(row.platform))} \u00b7 ${row.base.signature ?? row.head.signature ?? row.platform}`,
    );
    if (row.subtestCounts) {
      const subtests = row.subtestCounts;
      lines.push(
        `- Subtests: ${subtests.improvements} improvements, ${subtests.regressions} regressions, ${subtests.noise} noise, ${subtests.incomparable} incomparable, ${subtests.other} other (${subtests.total} total).`,
      );
    }
    if (row.jobCheck) {
      const job = row.jobCheck;
      if (job.baseMedian !== undefined) {
        const delta =
          job.deltaPct == null
            ? '-'
            : formatDelta(job.deltaPct, MANN_WHITNEY_U);
        const p =
          job.pValue == null ? '' : `, nominal p=${job.pValue.toPrecision(3)}`;
        lines.push(
          `- Job-level median: ${formatNumber(job.baseMedian)}→${formatNumber(job.headMedian)} (${delta}, ${job.baseJobs}→${job.headJobs} jobs${p}).`,
        );
      }
      if (job.sensitivity) {
        const { leaveOneOut, order } = job.sensitivity;
        const pct = (value: number | null) =>
          value === null ? 'N/A' : formatDelta(value, MANN_WHITNEY_U);
        lines.push(
          leaveOneOut.minPct === undefined
            ? '- Leave one job out: ' + leaveOneOut.reason
            : `- Leave one job out: ${pct(leaveOneOut.minPct)} to ${pct(leaveOneOut.maxPct)}.`,
        );
        lines.push(
          order.baseFirstLowest === undefined
            ? '- Replicate order: ' + order.reason
            : `- First listed replicate strictly lowest in ${order.baseFirstLowest}/${job.baseJobs} base and ${order.headFirstLowest}/${job.headJobs} head jobs. Replicate median change ${pct(order.allDeltaPct)}, excluding each first ${pct(order.excludingFirstDeltaPct)}.`,
        );
      }
      if (job.reason) lines.push(`- Job-level check: ${job.reason}`);
    }
    if (row.spread) {
      const { source, base, head } = row.spread;
      const describe = (s: typeof base) =>
        s
          ? [s.min, s.q1, s.median, s.q3, s.max].map(formatNumber).join(' / ')
          : 'N/A';
      lines.push(
        `- ${source} (min / Q1 / median / Q3 / max) ${describe(base)} \u2192 ${describe(head)}`,
      );
    }
    lines.push(...diagnostics(row, includeLink));
    if (row.modes !== undefined) {
      const modes = row.modes;
      const peaks = (list: NonNullable<Row['modes']>['base']) =>
        list
          .map(
            (m) =>
              m.label +
              ' ' +
              formatNumber(m.peak) +
              ' (' +
              formatNumber(100 * m.fraction) +
              '%)',
          )
          .join(', ');
      lines.push(
        modes
          ? '- Modes: ' +
              cell(modes.verdict.text) +
              '. ' +
              peaks(modes.base) +
              ' \u2192 ' +
              peaks(modes.head)
          : '- No mode analysis available.',
      );
      for (const pair of modes?.pairs ?? [])
        lines.push(
          '- ' +
            pair.base +
            '\u2192' +
            pair.head +
            ' ' +
            pair.status +
            (pair.ci
              ? ', median difference ' +
                formatNumber(pair.ci.medianDiff) +
                ' CI [' +
                formatNumber(pair.ci.ciLow) +
                ', ' +
                formatNumber(pair.ci.ciHigh) +
                ']'
              : ', no CI'),
        );
    }
    if (row.raw) {
      lines.push(`- Raw: ${cell(JSON.stringify(row.raw))}`);
    }
  }
  return lines.join('\n');
}
