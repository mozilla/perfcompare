import type { CombinedResultsItemType } from '../types/state';

const PROFILER_OPTIONS = new Set(['simpleperf']);

// Profiled jobs are tagged with a "<profiler>-profile" option (gecko-, etw-,
// perf-, samply-profile...) or simpleperf. The profiler's overhead skews timings.
export const isProfilingRun = (
  result: Pick<CombinedResultsItemType, 'extra_options'>,
) =>
  result.extra_options
    .split(/\s+/)
    .some(
      (option) => option.endsWith('-profile') || PROFILER_OPTIONS.has(option),
    );

// Profiling runs are hidden unless this param is present.
export const SHOW_PROFILING_PARAM = 'show_profiling';
