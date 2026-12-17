import { resultIsNoise } from './mannWhitneySummary';
import type {
  CombinedResultsItemType,
  CompareResultsItem,
  MannWhitneyResultsItem,
} from '../../types/state';
import { getPlatformShortName } from '../../utils/platform';

const PLATFORM_FILTER_VALUES = [
  { label: 'Windows', key: 'windows' },
  { label: 'macOS', key: 'osx' },
  { label: 'Linux', key: 'linux' },
  { label: 'Android', key: 'android' },
  { label: 'iOS', key: 'ios' },
];

export const platformFilter = {
  possibleValues: PLATFORM_FILTER_VALUES,
  matchesFunction(result: CombinedResultsItemType, valueKey: string) {
    const label = this.possibleValues.find(
      ({ key }) => key === valueKey,
    )?.label;
    return getPlatformShortName(result.platform) === label;
  },
};

export const mannWhitneyStatusFilter = {
  possibleValues: [
    { label: 'No changes', key: 'none' },
    { label: 'Improvement', key: 'improvement' },
    { label: 'Regression', key: 'regression' },
    { label: 'Noise', key: 'noise' },
  ],
  matchesFunction(result: MannWhitneyResultsItem, valueKey: string) {
    // Noise is mutually exclusive with the direction buckets: a noisy
    // (not-significant) row belongs to "Noise" only, so unchecking Noise
    // hides it, and the direction buckets match only real changes.
    if (valueKey === 'noise') {
      return resultIsNoise(result);
    }
    if (resultIsNoise(result)) {
      return false;
    }
    switch (valueKey) {
      case 'improvement':
        return result.direction_of_change === 'improvement';
      case 'regression':
        return result.direction_of_change === 'regression';
      default:
        return (
          !result.direction_of_change ||
          result.direction_of_change === 'no change'
        );
    }
  },
};

export const magnitudeFilter = {
  possibleValues: [
    { label: 'Negligible', key: 'negligible' },
    { label: 'Small', key: 'small' },
    { label: 'Moderate', key: 'moderate' },
    { label: 'Large', key: 'large' },
  ],
  matchesFunction(result: MannWhitneyResultsItem, valueKey: string) {
    return result.cliffs_interpretation === valueKey;
  },
};

export const significanceFilter = {
  possibleValues: [
    // Plain-language labels matching the cell text; the keys still
    // map to the backend's "significant" / "not significant"
    // interpretation.
    { label: 'Real', key: 'significant' },
    { label: 'Noise', key: 'not significant' },
  ],
  matchesFunction(result: MannWhitneyResultsItem, valueKey: string) {
    return result.mann_whitney_test?.interpretation === valueKey;
  },
};

export const studentTStatusFilter = {
  possibleValues: [
    { label: 'No changes', key: 'none' },
    { label: 'Improvement', key: 'improvement' },
    { label: 'Regression', key: 'regression' },
  ],
  matchesFunction(result: CompareResultsItem, valueKey: string) {
    switch (valueKey) {
      case 'improvement':
        return result.is_improvement;
      case 'regression':
        return result.is_regression;
      default:
        return !result.is_improvement && !result.is_regression;
    }
  },
};

export const confidenceFilter = {
  possibleValues: [
    { label: 'No value', key: 'none' },
    { label: 'Low', key: 'low' },
    { label: 'Medium', key: 'medium' },
    { label: 'High', key: 'high' },
  ],
  matchesFunction(result: CompareResultsItem, valueKey: string) {
    switch (valueKey) {
      case 'none':
        return !result.confidence_text;
      default: {
        const label = this.possibleValues.find(
          ({ key }) => key === valueKey,
        )?.label;
        return result.confidence_text === label;
      }
    }
  },
};
