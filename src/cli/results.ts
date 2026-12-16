import { frameworkMap, MANN_WHITNEY_U } from '../common/constants';
import {
  checkDistributionNormality,
  mannWhitneySummary,
} from '../common/testVersions/mannWhitneySummary';
import { studentTSummary } from '../common/testVersions/studentTSummary';
import type {
  CombinedResultsItemType,
  CompareResultsItem,
  MannWhitneyResultsItem,
} from '../types/state';
import type { TestVersion } from '../types/types';
import {
  DEFAULT_VALLEY_THRESHOLD,
  quantileSorted,
  sharedBandwidthFor,
} from '../utils/kdeAnalysis';
import { compareModes, modeVerdict } from '../utils/modeComparison';

export function summarize(
  result: CombinedResultsItemType,
  test: TestVersion,
  replicates: boolean,
) {
  const isMannWhitney = test === MANN_WHITNEY_U;
  const strategy = isMannWhitney ? mannWhitneySummary : studentTSummary;
  const { baseAvg, newAvg } = strategy.getAvgValues(result);
  const baseTrials =
    (replicates ? result.base_runs_replicates : result.base_runs)?.length ?? 0;
  const headTrials =
    (replicates ? result.new_runs_replicates : result.new_runs)?.length ?? 0;
  const hasBase = Boolean(
    baseTrials ||
    result.base_runs?.length ||
    result.base_runs_replicates?.length,
  );
  const hasHead = Boolean(
    headTrials || result.new_runs?.length || result.new_runs_replicates?.length,
  );
  const mw = isMannWhitney ? (result as MannWhitneyResultsItem) : undefined;
  const student = isMannWhitney ? undefined : (result as CompareResultsItem);
  const status =
    !hasBase || !hasHead
      ? 'incomparable'
      : strategy.isRegression(result)
        ? 'regression'
        : strategy.isImprovement(result)
          ? 'improvement'
          : (mw?.direction_of_change ?? (student ? 'no flag' : 'unclassified'));
  const comparable = status !== 'incomparable';

  return {
    framework: frameworkMap[result.framework_id],
    suite: result.suite,
    test: result.test || undefined,
    platform: result.platform,
    options: [result.option_name, result.extra_options]
      .filter(Boolean)
      .join(' '),
    base: {
      app: result.base_app,
      mean: hasBase ? (baseAvg ?? null) : null,
      unit: result.base_measurement_unit,
      signature: result.base_signature_id,
      trials: baseTrials,
      jobs: jobCount(result.base_retriggerable_job_ids, hasBase),
    },
    head: {
      app: result.new_app,
      mean: hasHead ? (newAvg ?? null) : null,
      unit: result.new_measurement_unit,
      signature: result.new_signature_id,
      trials: headTrials,
      jobs: jobCount(result.new_retriggerable_job_ids, hasHead),
    },
    missing:
      !hasBase && !hasHead
        ? 'both'
        : !hasBase
          ? 'base'
          : !hasHead
            ? 'head'
            : undefined,
    hasSubtests: result.has_subtests,
    lowerIsBetter: result.lower_is_better,
    deltaPct: comparable ? strategy.getDeltaPct(result) : null,
    status,
    ...(comparable &&
      mw && {
        noise: strategy.isNoise(result),
        significance: mw.mann_whitney_test?.interpretation ?? null,
        pValue: mw.mann_whitney_test?.pvalue ?? null,
        magnitude: mw.cliffs_interpretation ?? null,
        cliffsDelta: mw.cliffs_delta ?? null,
      }),
    ...(comparable &&
      student && {
        confidence: student.confidence_text ?? null,
        tValue: student.confidence ?? null,
        needsMoreRuns: strategy.needsMoreRuns(result),
      }),
  };
}

function jobCount(ids: number[] | undefined, hasData: boolean) {
  const jobIds = ids?.filter((id) => Number.isSafeInteger(id) && id > 0) ?? [];
  return jobIds.length ? new Set(jobIds).size : hasData ? null : 0;
}

function spread(values: number[] | undefined) {
  if (!values?.length || !values.every(Number.isFinite)) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return {
    min: sorted[0],
    q1: quantileSorted(sorted, 0.25),
    median: quantileSorted(sorted, 0.5),
    q3: quantileSorted(sorted, 0.75),
    max: sorted[sorted.length - 1],
  };
}

export function trialSpread(
  result: CombinedResultsItemType,
  replicates: boolean,
) {
  return {
    source: replicates ? 'replicates' : 'runs',
    base: spread(replicates ? result.base_runs_replicates : result.base_runs),
    head: spread(replicates ? result.new_runs_replicates : result.new_runs),
  };
}

export function rawSamples(result: CombinedResultsItemType) {
  return {
    baseRuns: result.base_runs ?? [],
    headRuns: result.new_runs ?? [],
    baseReplicates: result.base_runs_replicates ?? null,
    headReplicates: result.new_runs_replicates ?? null,
    baseJobIds: result.base_retriggerable_job_ids ?? [],
    headJobIds: result.new_retriggerable_job_ids ?? [],
  };
}

export function resultDetails(
  result: CombinedResultsItemType,
  test: TestVersion,
  missing: ReturnType<typeof summarize>['missing'],
) {
  const mw =
    test === MANN_WHITNEY_U ? (result as MannWhitneyResultsItem) : undefined;
  const student = mw ? undefined : (result as CompareResultsItem);
  const hasBase = missing !== 'both' && missing !== 'base';
  const hasHead = missing !== 'both' && missing !== 'head';
  return {
    graph: result.graphs_link,
    ...(mw && {
      baseStats: hasBase ? mw.base_standard_stats : undefined,
      headStats: hasHead ? mw.new_standard_stats : undefined,
      shapiroWilkBase: hasBase ? mw.shapiro_wilk_test_base : undefined,
      shapiroWilkHead: hasHead ? mw.shapiro_wilk_test_new : undefined,
      ...(!missing && {
        commonLanguageEffectSize: mw.cles,
        runNormality: checkDistributionNormality(mw),
        shapiroWilkWarnings: mw.shapiro_wilk_warnings,
        ksTest: mw.ks_test,
        ksWarning: mw.ks_warning,
      }),
    }),
    ...(student && {
      baseStddev: hasBase ? student.base_stddev : undefined,
      headStddev: hasHead ? student.new_stddev : undefined,
      isConfident: missing ? undefined : student.is_confident,
      isMeaningful: missing ? undefined : student.is_meaningful,
    }),
  };
}

export function resultModes(result: CombinedResultsItemType) {
  const base = result.base_runs_replicates?.length
    ? result.base_runs_replicates
    : (result.base_runs ?? []);
  const head = result.new_runs_replicates?.length
    ? result.new_runs_replicates
    : (result.new_runs ?? []);
  const bandwidth = sharedBandwidthFor(
    base,
    head,
    result.base_parent_signature !== null,
  );
  const lowerIsBetter = result.lower_is_better ?? true;
  const analysis = compareModes(
    base,
    head,
    DEFAULT_VALLEY_THRESHOLD,
    bandwidth,
    lowerIsBetter,
    true,
  );
  if (!analysis) return null;
  const { baseModes, newModes, pairs, unmatchedBase, unmatchedNew } = analysis;
  return {
    verdict:
      baseModes.peakLocs.length === 1 && newModes.peakLocs.length === 1
        ? { kind: 'neutral', text: 'One peak per side at default smoothing' }
        : modeVerdict(analysis, lowerIsBetter),
    base: baseModes.peakLocs.map((peak, i) => ({
      label: baseModes.letters[i],
      peak,
      fraction: baseModes.fracs[i],
    })),
    head: newModes.peakLocs.map((peak, i) => ({
      label: newModes.letters[i],
      peak,
      fraction: newModes.fracs[i],
    })),
    pairs: pairs.map((pair) => ({
      base: baseModes.letters[pair.baseIdx],
      head: newModes.letters[pair.newIdx],
      significant: pair.sig,
      status: analysis.improvements.includes(pair)
        ? 'improvement'
        : analysis.regressions.includes(pair)
          ? 'regression'
          : 'no reliable change',
      ci: pair.ci,
    })),
    unmatchedBase: unmatchedBase.map(
      ({ modeIdx }) => baseModes.letters[modeIdx],
    ),
    unmatchedHead: unmatchedNew.map(({ modeIdx }) => newModes.letters[modeIdx]),
  };
}

export function formatDelta(delta: number, test: TestVersion) {
  const strategy =
    test === MANN_WHITNEY_U ? mannWhitneySummary : studentTSummary;
  return strategy.formatDeltaPct(delta);
}
