import { isProfilingRun } from '../utils/profilingRuns';

describe('isProfilingRun', () => {
  it.each([
    'fission gecko-profile webrender',
    'etw-profile fission webrender',
    'fission perf-profile webrender',
    'fission samply-profile webrender',
    'fission simpleperf webrender',
  ])('detects "%s"', (extra_options) => {
    expect(isProfilingRun({ extra_options })).toBe(true);
  });

  it.each(['', 'fission webrender', 'e10s fission stylo webrender', 'profile'])(
    'ignores "%s"',
    (extra_options) => {
      expect(isProfilingRun({ extra_options })).toBe(false);
    },
  );
});
