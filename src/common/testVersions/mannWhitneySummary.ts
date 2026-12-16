import type {
  CombinedResultsItemType,
  MannWhitneyResultsItem,
} from '../../types/state';
import { capitalize } from '../../utils/helpers';
import { shapiroWilkTest } from '../../utils/shapiroWilk';

const SW_NORMALITY_THRESHOLD = 0.2;

type NormalityResult = 'both' | 'one' | 'neither';

// Shapiro-Wilk is run twice (base + new) per call and cell renderers invoke
// this for every row on every render. Cache by the (stable) result object so
// the test runs once per result rather than once per render.
//
// A WeakMap is a lookup table whose keys are objects (here, the result object).
// "Weak" means it does not keep those objects alive: once a result is no longer
// used anywhere else (e.g. the user loads new data), it gets garbage-collected
// and its cache entry disappears on its own — so this cache never leaks memory
// and needs no manual cleanup.
// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakMap
const normalityCache = new WeakMap<MannWhitneyResultsItem, NormalityResult>();

export function checkDistributionNormality(
  result: MannWhitneyResultsItem,
): NormalityResult {
  const cached = normalityCache.get(result);
  if (cached !== undefined) return cached;

  const baseResult = shapiroWilkTest(result.base_runs);
  const newResult = shapiroWilkTest(result.new_runs);
  const baseNormal =
    baseResult !== null && baseResult.pvalue > SW_NORMALITY_THRESHOLD;
  const newNormal =
    newResult !== null && newResult.pvalue > SW_NORMALITY_THRESHOLD;
  const value: NormalityResult =
    baseNormal && newNormal
      ? 'both'
      : baseNormal || newNormal
        ? 'one'
        : 'neither';

  normalityCache.set(result, value);
  return value;
}

export function isDistributionNormal(result: MannWhitneyResultsItem): boolean {
  return checkDistributionNormality(result) !== 'neither';
}

function medianOf(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

// Δ median as a signed percentage of the base median, computed from the raw
// runs. This is the same basis as the expanded panel's "Δ median" blurb
// (bootstrapMedianDiffCI's point estimate is median(new) - median(base) over
// the same runs), so the column and the panel always agree.
//
// Cached by the (stable) result object (see the WeakMap note on normalityCache
// above): this is called per row on every render and, in the Δ Median % sort
// comparator, on every comparison — recomputing the median (which sorts both
// run arrays) each time would be wasteful.
const medianDiffPctCache = new WeakMap<MannWhitneyResultsItem, number | null>();

export function medianDiffPct(result: MannWhitneyResultsItem): number | null {
  const cached = medianDiffPctCache.get(result);
  if (cached !== undefined) return cached;

  const baseMedian = medianOf(result.base_runs ?? []);
  const newMedian = medianOf(result.new_runs ?? []);
  let value: number | null;
  if (baseMedian === null || newMedian === null) {
    // No data to compute from → "-".
    value = null;
  } else if (baseMedian === 0) {
    // A zero base median yields 0% rather than an undefined division.
    value = 0;
  } else {
    value = ((newMedian - baseMedian) / baseMedian) * 100;
  }

  medianDiffPctCache.set(result, value);
  return value;
}

export function formatMedianDiffPct(pct: number): string {
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

// Single source of truth for the check, used by the Status cell /
// filter and the Significance cell.
export function resultIsNoise(result: MannWhitneyResultsItem): boolean {
  return result.mann_whitney_test?.interpretation === 'not significant';
}

export const mannWhitneySummary = {
  getAvgValues(result: CombinedResultsItemType) {
    const resultItem = result as MannWhitneyResultsItem;
    return {
      baseAvg: resultItem.base_standard_stats?.mean ?? null,
      newAvg: resultItem.new_standard_stats?.mean ?? null,
    };
  },

  getComparisonResult(result: CombinedResultsItemType) {
    return capitalize(
      (result as MannWhitneyResultsItem).direction_of_change ?? '',
    );
  },

  isRegression(result: CombinedResultsItemType): boolean {
    return (
      (result as MannWhitneyResultsItem).direction_of_change === 'regression'
    );
  },

  isImprovement(result: CombinedResultsItemType): boolean {
    return (
      (result as MannWhitneyResultsItem).direction_of_change === 'improvement'
    );
  },

  isNoise(result: CombinedResultsItemType): boolean {
    return resultIsNoise(result as MannWhitneyResultsItem);
  },

  getDeltaPct(result: CombinedResultsItemType): number | null {
    return medianDiffPct(result as MannWhitneyResultsItem);
  },

  formatDeltaPct: formatMedianDiffPct,

  needsMoreRuns(): boolean {
    return false;
  },
};
