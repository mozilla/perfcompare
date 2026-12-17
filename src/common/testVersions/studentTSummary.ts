import type {
  CombinedResultsItemType,
  CompareResultsItem,
} from '../../types/state';
import { formatDelta } from '../../utils/format';

export const studentTSummary = {
  getAvgValues(result: CombinedResultsItemType) {
    const resultItem = result as CompareResultsItem;
    return {
      baseAvg: resultItem.base_avg_value,
      newAvg: resultItem.new_avg_value,
    };
  },

  getComparisonResult(result: CombinedResultsItemType) {
    return (result as CompareResultsItem).new_is_better ? 'better' : 'worse';
  },

  isRegression(result: CombinedResultsItemType): boolean {
    return (result as CompareResultsItem).is_regression === true;
  },

  isImprovement(result: CombinedResultsItemType): boolean {
    return (result as CompareResultsItem).is_improvement === true;
  },

  isNoise(): boolean {
    return false;
  },

  getDeltaPct(result: CombinedResultsItemType): number | null {
    return (result as CompareResultsItem).delta_percentage ?? null;
  },

  formatDeltaPct(pct: number): string {
    return `${formatDelta(pct)} %`;
  },

  needsMoreRuns(result: CombinedResultsItemType): boolean {
    return (result as CompareResultsItem).more_runs_are_needed === true;
  },
};
