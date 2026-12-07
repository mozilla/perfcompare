import Box from '@mui/material/Box';

import { Strings } from '../../resources/Strings';
import type { ResultAlert } from '../../types/state';
import { getPerfherderAlertURL } from '../../utils/helpers';

interface AlertSummaryBadgeProps {
  alerts: ResultAlert[] | null | undefined;
  className: string;
}

function AlertSummaryBadge({ alerts, className }: AlertSummaryBadgeProps) {
  if (!alerts?.length) {
    return null;
  }

  const summaryIds = [...new Set(alerts.map((alert) => alert.summary_id))];

  return (
    <>
      {summaryIds.map((summaryId) => (
        <Box
          key={summaryId}
          component='a'
          href={getPerfherderAlertURL(summaryId)}
          target='_blank'
          rel='noreferrer'
          data-testid='alert-summary-badge'
          className={className}
          title={Strings.components.alertSummaryBadge.ariaLabel(summaryId)}
          aria-label={Strings.components.alertSummaryBadge.ariaLabel(summaryId)}
          sx={{ backgroundColor: 'action.hover' }}
        >
          {Strings.components.alertSummaryBadge.label(summaryId)}
        </Box>
      ))}
    </>
  );
}

export default AlertSummaryBadge;
