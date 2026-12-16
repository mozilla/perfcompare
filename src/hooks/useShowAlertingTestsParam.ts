import { useState } from 'react';

import useRawSearchParams from './useRawSearchParams';
import { parseAlertSummaryId } from '../utils/alertFilter';
import { currentUrlParams } from '../utils/tableStatePersistence';

// Optional. Its presence offers the "Show Alerting Tests" checkbox and ticks
// it, so /compare-results?...&alertSummaryId=49145 arrives with the table
// narrowed to that summary. A malformed or empty value leaves the feature off
// entirely — there is no id to filter by.
const ALERT_SUMMARY_ID_PARAM = 'alertSummaryId';

// Whether the table is narrowed to alerting tests, and to which summary.
// Unlike the search term and the column filters this hook never writes the
// URL: the parameter is set by whoever linked here and the checkbox only
// switches the filter on and off locally. Filtering is entirely client-side,
// so nothing here triggers a loader refetch.
// Two readers of the same URL, on purpose. useRawSearchParams gives a value
// that only changes when the component re-renders, which is what decides
// whether the checkbox is offered at all — a live read there would make the
// control flicker on any unrelated history.replaceState. currentUrlParams()
// reads window.location at the moment of the click, which is what the retick
// needs: other controls may have rewritten the query since this render.
const useShowAlertingTestsParam = () => {
  const [rawSearchParams] = useRawSearchParams();

  // A usable id is what makes the filter meaningful, so an absent, empty or
  // malformed value all leave the feature switched off entirely.
  const initialId = parseAlertSummaryId(
    rawSearchParams.get(ALERT_SUMMARY_ID_PARAM),
  );
  const [showAlertingTests, setShowAlertingTests] = useState(
    initialId !== null,
  );
  const [alertSummaryId, setAlertSummaryId] = useState(initialId);

  // Unticking turns the filter off but leaves the parameter alone: the id
  // records which summary this view is about, so it survives the toggle and
  // stays in a link copied while the box is clear. That also means the URL is
  // the only memory needed — reticking reads the id back from it — and that
  // the checkbox can be offered from a live read, since nothing erases it.
  const onShowAlertingTestsChange = (checked: boolean) => {
    setShowAlertingTests(checked);
    setAlertSummaryId(
      checked
        ? parseAlertSummaryId(currentUrlParams().get(ALERT_SUMMARY_ID_PARAM))
        : null,
    );
  };

  return {
    showAlertingTests,
    alertSummaryId,
    alertSummaryIdInUrl: initialId !== null,
    onShowAlertingTestsChange,
  };
};

export default useShowAlertingTestsParam;
