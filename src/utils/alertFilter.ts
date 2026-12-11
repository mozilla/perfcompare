import type { CombinedResultsItemType } from '../types/state';

// The `alertSummaryId` URL param, when it names a usable id. An empty or
// malformed value still switches the "Show Alerting Tests" checkbox on — its
// presence is what does that — but leaves the filter unnarrowed.
export function parseAlertSummaryId(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return id > 0 ? id : null;
}

// Whether a row survives the "Show Alerting Tests" filter. With an id, only
// rows belonging to that alert summary; without one, any row that alerted at
// all.
export function rowHasAlert(
  row: CombinedResultsItemType,
  alertSummaryId: number | null,
) {
  const alerts = row.alerts;
  if (!alerts?.length) {
    return false;
  }
  return (
    alertSummaryId === null ||
    alerts.some((alert) => alert.summary_id === alertSummaryId)
  );
}
