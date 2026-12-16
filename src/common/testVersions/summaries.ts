import { mannWhitneySummary } from './mannWhitneySummary';
import { studentTSummary } from './studentTSummary';
import type { CombinedResultsItemType } from '../../types/state';
import type { TestVersion } from '../../types/types';

// The React-free half of a TestVersionStrategy, shared with the CLI.
export interface TestVersionSummary {
  getAvgValues(result: CombinedResultsItemType): {
    baseAvg: number | null;
    newAvg: number | null;
  };
  getComparisonResult(result: CombinedResultsItemType): string;
  isRegression(result: CombinedResultsItemType): boolean;
  isImprovement(result: CombinedResultsItemType): boolean;
  // True when the change isn't statistically meaningful (Mann-Whitney-U only).
  isNoise(result: CombinedResultsItemType): boolean;
  // The change in percent shown in the rows, and how the rows format it.
  getDeltaPct(result: CombinedResultsItemType): number | null;
  formatDeltaPct(pct: number): string;
  needsMoreRuns(result: CombinedResultsItemType): boolean;
}

const summaries: Record<TestVersion, TestVersionSummary> = {
  'student-t': studentTSummary,
  'mann-whitney-u': mannWhitneySummary,
};

export function getSummary(testVersion: TestVersion): TestVersionSummary {
  return summaries[testVersion];
}
