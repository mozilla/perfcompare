import type { CombinedResultsItemType } from '../types/state';

// Profiled jobs are tagged with a "<profiler>-profile" option (gecko-, etw-,
// perf-, samply-profile...). The profiler's overhead skews their timings.
export const isProfilingRun = (
  result: Pick<CombinedResultsItemType, 'extra_options'>,
) =>
  result.extra_options
    .split(/\s+/)
    .some((option) => option.endsWith('-profile'));

// Profiling runs are hidden unless this param is present.
export const SHOW_PROFILING_PARAM = 'show_profiling';
