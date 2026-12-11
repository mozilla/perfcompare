import { useRef, useState } from 'react';

import useRawSearchParams from './useRawSearchParams';
import { parseAlertSummaryId } from '../utils/alertFilter';
import { currentUrlParams } from '../utils/tableStatePersistence';

// Optional, and does two things. Its *presence* drives the "Show Alerting
// Tests" checkbox, so /compare-results?...&alertSummaryId=49145 arrives with
// the table already narrowed. Its *value*, when it names an id, narrows
// further to that one alert summary; without a value the filter keeps every
// row that alerted.
const ALERT_SUMMARY_ID_PARAM = 'alertSummaryId';

// Whether the table is narrowed to alerting tests, and to which summary,
// mirrored in the URL so a shared link reproduces the view. Like the search
// term and the column filters this writes from the live URL and never triggers
// a loader refetch — the filtering is entirely client-side.
const useShowAlertingTestsParam = () => {
  const [rawSearchParams, updateRawSearchParams] = useRawSearchParams();
  const initialValue = rawSearchParams.get(ALERT_SUMMARY_ID_PARAM);

  // A usable id is what makes the filter meaningful, so an absent, empty or
  // malformed value all leave the feature switched off entirely.
  const initialId = parseAlertSummaryId(initialValue);
  const [showAlertingTests, setShowAlertingTests] = useState(
    initialId !== null,
  );
  const [alertSummaryId, setAlertSummaryId] = useState(initialId);
  // Remembered so unticking and reticking doesn't discard an id the URL
  // arrived with. Ticking without one writes the param empty: presence is what
  // the checkbox means, and there is no id to invent.
  const lastSeenValue = useRef(initialValue ?? '');
  // Whether the URL named a usable id when this view loaded, which is what
  // decides if the checkbox is rendered. Captured at mount rather than read
  // live: unticking removes the param, and a control that erased itself on
  // first use could never be switched back on.
  const alertSummaryIdInUrl = useRef(initialId !== null);

  const onShowAlertingTestsChange = (checked: boolean) => {
    setShowAlertingTests(checked);
    const params = currentUrlParams();
    if (checked) {
      params.set(ALERT_SUMMARY_ID_PARAM, lastSeenValue.current);
      setAlertSummaryId(parseAlertSummaryId(lastSeenValue.current));
    } else {
      lastSeenValue.current = params.get(ALERT_SUMMARY_ID_PARAM) ?? '';
      params.delete(ALERT_SUMMARY_ID_PARAM);
      setAlertSummaryId(null);
    }
    updateRawSearchParams(params);
  };

  return {
    showAlertingTests,
    alertSummaryId,
    alertSummaryIdInUrl: alertSummaryIdInUrl.current,
    onShowAlertingTestsChange,
  };
};

export default useShowAlertingTestsParam;
