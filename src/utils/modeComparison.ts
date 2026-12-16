import { bootstrapMedianDiffCI } from './bootstrap-ci';
import { matchModes, splitByMode } from './kde.js';
import { computeModeInfo, safeKde, type ModeInfo } from './kdeAnalysis';

export type Verdict = {
  text: string;
  kind: 'improvement' | 'regression' | 'mixed' | 'neutral';
};

// Significance test ported from kde-widget.js: CI sits entirely on one side
// AND isn't the degenerate [0, 0] interval.
function isSignificant(ciLow: number, ciHigh: number): boolean {
  return (
    (ciHigh <= 0 && (ciLow < 0 || ciHigh < 0)) ||
    (ciLow >= 0 && (ciLow > 0 || ciHigh > 0))
  );
}

type PairResult = {
  baseIdx: number;
  newIdx: number;
  ci: { medianDiff: number; ciLow: number; ciHigh: number } | null;
  sig: boolean;
};

// Pre-resolved "nearest peer on the other side" + improved/regressed flag for
// each unmatched mode. Computed once during blurb assembly so the JSX rows
// don't have to .reduce() over peak locations on every parent re-render.
type UnmatchedRow = {
  modeIdx: number;
  improved: boolean;
};

type Blurb = {
  pairs: PairResult[];
  improvements: PairResult[];
  regressions: PairResult[];
  unmatchedBase: UnmatchedRow[]; // base modes with no new pair
  unmatchedNew: UnmatchedRow[]; // new modes with no base pair
  baseModes: ModeInfo;
  newModes: ModeInfo;
};

export function compareModes(
  baseValues: number[],
  newValues: number[],
  vt: number,
  sharedBw: number | undefined,
  lowerIsBetter: boolean,
  includeSingleMode = false,
): Blurb | null {
  const bKde = safeKde(baseValues, sharedBw);
  const nKde = safeKde(newValues, sharedBw);
  if (!bKde || !nKde) return null;
  const bModes = computeModeInfo(bKde.x, bKde.y, vt);
  const nModes = computeModeInfo(nKde.x, nKde.y, vt);
  if (!bModes.peakLocs.length || !nModes.peakLocs.length) return null;

  // Single-mode-on-both-sides: the Δ-median alert already covers it.
  const single = bModes.peakLocs.length === 1 && nModes.peakLocs.length === 1;
  if (single) {
    if (!includeSingleMode) return null;
    return {
      baseModes: bModes,
      newModes: nModes,
      pairs: [],
      improvements: [],
      regressions: [],
      unmatchedBase: [],
      unmatchedNew: [],
    };
  }

  const m = matchModes(
    bModes.peakLocs,
    bModes.fracs,
    nModes.peakLocs,
    nModes.fracs,
  );

  const baseSplits = splitByMode(baseValues, bModes.boundaries);
  const newSplits = splitByMode(newValues, nModes.boundaries);

  const pairs: PairResult[] = m.pairs.map(([baseIdx, newIdx]) => {
    const left = baseSplits[baseIdx] ?? [];
    const right = newSplits[newIdx] ?? [];
    const ci =
      left.length >= 2 && right.length >= 2
        ? bootstrapMedianDiffCI(left, right)
        : null;
    const sig = ci ? isSignificant(ci.ciLow, ci.ciHigh) : false;
    return { baseIdx, newIdx, ci, sig };
  });

  // Pre-resolve each unmatched mode's nearest peer on the other side and
  // whether the move counts as an improvement. "Improved" depends on the
  // metric direction: for lower-is-better, moving to a smaller value is
  // better; for higher-is-better it flips.
  const isImproved = (movedTo: number, movedFrom: number) =>
    lowerIsBetter ? movedTo < movedFrom : movedTo > movedFrom;

  const ub: UnmatchedRow[] = m.ub.map((modeIdx) => {
    const baseLoc = bModes.peakLocs[modeIdx];
    const nearestNew = nModes.peakLocs.reduce((a, b) =>
      Math.abs(b - baseLoc) < Math.abs(a - baseLoc) ? b : a,
    );
    return { modeIdx, improved: isImproved(nearestNew, baseLoc) };
  });
  const un: UnmatchedRow[] = m.un.map((modeIdx) => {
    const newLoc = nModes.peakLocs[modeIdx];
    const nearestBase = bModes.peakLocs.reduce((a, b) =>
      Math.abs(b - newLoc) < Math.abs(a - newLoc) ? b : a,
    );
    return { modeIdx, improved: isImproved(newLoc, nearestBase) };
  });

  // Pair improvement/regression also depends on the metric direction.
  const isPairImprovement = (p: PairResult) =>
    p.sig &&
    !!p.ci &&
    (lowerIsBetter ? p.ci.medianDiff < 0 : p.ci.medianDiff > 0);
  const isPairRegression = (p: PairResult) =>
    p.sig &&
    !!p.ci &&
    (lowerIsBetter ? p.ci.medianDiff > 0 : p.ci.medianDiff < 0);

  return {
    pairs,
    improvements: pairs.filter(isPairImprovement),
    regressions: pairs.filter(isPairRegression),
    unmatchedBase: ub,
    unmatchedNew: un,
    baseModes: bModes,
    newModes: nModes,
  };
}

// Returns the verdict's semantic kind + text. The caller maps `kind` to a
// theme-aware color so this function stays pure (and stable across renders).
// Phrasing is metric-direction-aware: a new path appearing at the worse end
// (highest x for lower-is-better, lowest x for higher-is-better) counts as a
// regression signal.
export function modeVerdict(blurb: Blurb, lowerIsBetter: boolean): Verdict {
  const sigCount = blurb.pairs.filter((p) => p.sig).length;
  if (
    blurb.unmatchedBase.length === 0 &&
    blurb.unmatchedNew.length === 0 &&
    sigCount === 0
  ) {
    return { text: 'No reliable change in any mode', kind: 'neutral' };
  }

  const bN = blurb.baseModes.peakLocs.length;
  const nN = blurb.newModes.peakLocs.length;
  const betterEnd = (n: number) => (lowerIsBetter ? 0 : n - 1);
  const worseEnd = (n: number) => (lowerIsBetter ? n - 1 : 0);

  // A new path appearing at the worse end of the new distribution leans
  // regression; a base path on the better end going missing also leans
  // regression. A base path on the worse end going missing leans improvement.
  const newWorsePaths = blurb.unmatchedNew.filter(
    (r) => r.modeIdx === worseEnd(nN),
  ).length;
  const lostBetterPaths = blurb.unmatchedBase.filter(
    (r) => r.modeIdx === betterEnd(bN) && bN > 1,
  ).length;
  const elimWorsePaths = blurb.unmatchedBase.filter(
    (r) => r.modeIdx === worseEnd(bN),
  ).length;

  if (
    blurb.regressions.length === 0 &&
    newWorsePaths === 0 &&
    lostBetterPaths === 0 &&
    (blurb.improvements.length > 0 || elimWorsePaths > 0)
  ) {
    return { text: 'Overall improvement', kind: 'improvement' };
  }
  if (
    blurb.improvements.length === 0 &&
    elimWorsePaths === 0 &&
    (blurb.regressions.length > 0 || newWorsePaths > 0 || lostBetterPaths > 0)
  ) {
    return { text: 'Overall regression', kind: 'regression' };
  }
  return { text: '⚠ Mixed results', kind: 'mixed' };
}
