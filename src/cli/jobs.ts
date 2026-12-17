import type { CombinedResultsItemType } from '../types/state';

// Treeherder can repeat a job's run score once for each replicate. Only
// collapse rows when the IDs align with the scores and each ID has one score.
function jobScores(ids: number[], runs: number[]) {
  if (!runs.length || ids.length !== runs.length) return null;
  const scores = new Map<number, number>();
  for (const [i, id] of ids.entries()) {
    const score = runs[i];
    const previous = scores.get(id);
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !Number.isFinite(score) ||
      (previous !== undefined && previous !== score)
    ) {
      return null;
    }
    scores.set(id, score);
  }
  return scores;
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Count label permutations by subset size and rank sum. Use doubled midranks
// to keep ties exact. The caller caps the pooled sample size at 50, so every
// count (at most 50 choose 25) is an exactly representable integer.
function rankPermutationPValue(base: number[], head: number[]) {
  const values = [...base, ...head];
  const ranks = values.map(
    (value) =>
      2 * values.filter((other) => other < value).length +
      values.filter((other) => other === value).length +
      1,
  );
  const center = base.length * (values.length + 1);
  const distance = Math.abs(
    ranks.slice(0, base.length).reduce((a, b) => a + b, 0) - center,
  );
  const maxRank = 2 * values.length;
  const counts = Array.from(
    { length: base.length + 1 },
    (_, size) => new Float64Array(size * maxRank + 1),
  );
  counts[0][0] = 1;
  for (const [i, rank] of ranks.entries()) {
    for (let size = Math.min(i + 1, base.length); size > 0; size--) {
      const previous = counts[size - 1];
      for (let sum = 0; sum < previous.length; sum++) {
        counts[size][sum + rank] += previous[sum];
      }
    }
  }
  let total = 0;
  let extreme = 0;
  for (const [sum, count] of counts[base.length].entries()) {
    total += count;
    if (Math.abs(sum - center) >= distance) extreme += count;
  }
  return extreme / total;
}

export function checkJobs(row: CombinedResultsItemType, sensitivity = false) {
  const base = jobScores(
    row.base_retriggerable_job_ids ?? [],
    row.base_runs ?? [],
  );
  const head = jobScores(
    row.new_retriggerable_job_ids ?? [],
    row.new_runs ?? [],
  );
  if (!base || !head) {
    return {
      reason:
        'Run scores and job IDs do not identify one score per job on both sides.',
    };
  }
  if ([...base.keys()].some((id) => head.has(id))) {
    return { reason: 'Base and head share job IDs.' };
  }

  const baseScores = [...base.values()];
  const headScores = [...head.values()];
  const baseMedian = median(baseScores);
  const headMedian = median(headScores);
  const reason =
    Math.min(base.size, head.size) < 2
      ? 'Need at least two jobs per side for the permutation check.'
      : base.size + head.size > 50
        ? 'The exact permutation check supports up to 50 jobs across both sides.'
        : undefined;
  return {
    sensitivity: sensitivity
      ? {
          leaveOneOut: leaveOneOut(
            baseScores,
            headScores,
            baseMedian,
            headMedian,
          ),
          order: orderCheck(row),
        }
      : undefined,
    baseJobs: base.size,
    headJobs: head.size,
    baseMedian,
    headMedian,
    deltaPct: delta(baseMedian, headMedian),
    pValue: reason ? null : rankPermutationPValue(baseScores, headScores),
    reason,
  };
}

function delta(base: number, head: number) {
  return base === 0 ? null : ((head - base) / base) * 100;
}

// Deleting a score shifts the central indices by at most one. Sort once,
// then compute the median after each possible deletion in constant time.
function omittedMedians(scores: number[]) {
  const sorted = [...scores].sort((a, b) => a - b);
  const right = Math.floor((scores.length - 1) / 2);
  const left = Math.floor((scores.length - 2) / 2);
  return sorted.map(
    (_, i) =>
      (sorted[i <= left ? left + 1 : left] +
        sorted[i <= right ? right + 1 : right]) /
      2,
  );
}

function leaveOneOut(
  base: number[],
  head: number[],
  baseMedian: number,
  headMedian: number,
) {
  if (Math.min(base.length, head.length) < 2)
    return { reason: 'Need at least two jobs per side.' };
  const changes = [
    ...omittedMedians(base).map((m) => delta(m, headMedian)),
    ...omittedMedians(head).map((m) => delta(baseMedian, m)),
  ];
  let minPct = Infinity,
    maxPct = -Infinity;
  for (const change of changes) {
    if (change === null) return { reason: 'A base median is zero.' };
    minPct = Math.min(change, minPct);
    maxPct = Math.max(change, maxPct);
  }
  return { minPct, maxPct };
}

function byOrder(ids: number[], values: number[] | undefined) {
  if (
    !values?.length ||
    ids.length !== values.length ||
    !values.every(Number.isFinite)
  )
    return null;
  const first = new Map<number, number>();
  const rest: number[] = [];
  const repeated = new Set<number>();
  const hasLowerOrEqual = new Set<number>();
  for (const [i, value] of values.entries()) {
    const id = ids[i];
    const start = first.get(id);
    if (start === undefined) first.set(id, value);
    else {
      rest.push(value);
      repeated.add(id);
      if (value <= start) hasLowerOrEqual.add(id);
    }
  }
  if (repeated.size !== first.size) return null;
  return {
    firstLowest: first.size - hasLowerOrEqual.size,
    allMedian: median(values),
    remainingMedian: median(rest),
  };
}

function orderCheck(row: CombinedResultsItemType) {
  const base = byOrder(
    row.base_retriggerable_job_ids ?? [],
    row.base_runs_replicates,
  );
  const head = byOrder(
    row.new_retriggerable_job_ids ?? [],
    row.new_runs_replicates,
  );
  if (!base || !head)
    return {
      reason: 'Need aligned job IDs and at least two replicates per job.',
    };
  return {
    baseFirstLowest: base.firstLowest,
    headFirstLowest: head.firstLowest,
    allDeltaPct: delta(base.allMedian, head.allMedian),
    excludingFirstDeltaPct: delta(base.remainingMedian, head.remainingMedian),
  };
}
