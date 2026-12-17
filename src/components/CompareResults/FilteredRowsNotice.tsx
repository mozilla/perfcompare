import Alert from '@mui/material/Alert';
import Link from '@mui/material/Link';

import type { ActiveColumnFilter } from '../../hooks/useTableFilters';
import { Strings } from '../../resources/Strings';
import { getPerfherderAlertURL } from '../../utils/helpers';

interface FilteredRowsNoticeProps {
  // How many rows the column filters are hiding (search-hidden rows excluded).
  hiddenCount: number;
  // The columns doing the hiding, with the value labels they exclude.
  activeFilters: ActiveColumnFilter[];
  profilingRunsHidden?: boolean;
  // Set when the table is narrowed to one Perfherder alert summary. Null when
  // "Show Alerting Tests" is off, or on without a specific summary.
  alertSummaryId?: number | null;
  // True while the rows whose subtests alerted are still being looked up.
  checkingSubtests?: boolean;
}

// Tells the user why the table is showing fewer rows than the comparison holds
// — column filters, a Perfherder alert summary, or both — so it doesn't read
// as missing data. Renders nothing when neither applies.
function FilteredRowsNotice({
  hiddenCount,
  activeFilters,
  profilingRunsHidden = false,
  alertSummaryId = null,
  checkingSubtests = false,
}: FilteredRowsNoticeProps) {
  if (hiddenCount <= 0 && alertSummaryId === null) {
    return null;
  }

  const reasons = [
    ...activeFilters.map(
      (filter) => `${filter.name}: ${filter.excludedLabels.join(', ')}`,
    ),
    ...(profilingRunsHidden
      ? [Strings.components.filteredRowsNotice.profilingRuns]
      : []),
  ].join(' • ');

  return (
    <Alert
      severity='info'
      data-testid='filtered-rows-notice'
      sx={{ marginTop: 2 }}
    >
      {alertSummaryId !== null && (
        <>
          {Strings.components.filteredRowsNotice.alertSummary(alertSummaryId)}{' '}
          <Link
            href={getPerfherderAlertURL(alertSummaryId)}
            target='_blank'
            rel='noreferrer'
          >
            {Strings.components.filteredRowsNotice.alertSummaryLink}
          </Link>
        </>
      )}
      {hiddenCount > 0 && (
        <>
          {alertSummaryId !== null && ' '}
          {Strings.components.filteredRowsNotice.summary(hiddenCount)}
          {reasons ? ` — ${reasons}` : ''}
        </>
      )}
      {checkingSubtests && (
        <> {Strings.components.filteredRowsNotice.checkingSubtests}</>
      )}
    </Alert>
  );
}

export default FilteredRowsNotice;
