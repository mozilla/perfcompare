import { useState } from 'react';

import useRawSearchParams from './useRawSearchParams';
import { SHOW_PROFILING_PARAM } from '../utils/profilingRuns';
import { currentUrlParams } from '../utils/tableStatePersistence';

// Whether profiling runs are hidden, mirrored in the URL without a rerender.
const useHideProfilingParam = () => {
  const [rawSearchParams, updateRawSearchParams] = useRawSearchParams();
  const [hideProfiling, setHideProfiling] = useState(
    !rawSearchParams.has(SHOW_PROFILING_PARAM),
  );

  const onHideProfilingChange = (hide: boolean) => {
    setHideProfiling(hide);
    const params = currentUrlParams();
    if (hide) {
      params.delete(SHOW_PROFILING_PARAM);
    } else {
      params.set(SHOW_PROFILING_PARAM, '1');
    }
    updateRawSearchParams(params);
  };

  return { hideProfiling, onHideProfilingChange };
};

export default useHideProfilingParam;
