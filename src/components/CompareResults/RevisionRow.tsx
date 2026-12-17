import { useId, useState, useEffect } from 'react';

import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import TimelineIcon from '@mui/icons-material/Timeline';
import { IconButton, Box } from '@mui/material';
import Tooltip from '@mui/material/Tooltip';
import { style } from 'typestyle';

import AlertSummaryBadge from './AlertSummaryBadge';
import { RetriggerButton } from './Retrigger/RetriggerButton';
import RevisionRowExpandable from './RevisionRowExpandable';
import { compareView, compareOverTimeView } from '../../common/constants';
import { getStrategy } from '../../common/testVersions';
import useAdvancedColumns from '../../hooks/useAdvancedColumns';
import useExpandedRowOptions from '../../hooks/useExpandedRowOptions';
import { useSubtestRegressionCount } from '../../hooks/useSubtestRegressionCount';
import { Strings } from '../../resources/Strings';
import { FontSize, Spacing } from '../../styles';
import type {
  CombinedResultsItemType,
  CompareResultsItem,
} from '../../types/state';
import type { TestVersion } from '../../types/types';
import { formatNumber } from '../../utils/format';
import { getPlatformAndVersion, getBrowserDisplay } from '../../utils/platform';
import { determineSign } from '../../utils/revisionRowHelpers';
import {
  getSubtestsCompareOverTimeLink,
  getSubtestsCompareWithBaseLink,
  withAlertSummaryId,
} from '../../utils/subtestsLinks';
import { getPlatformIcon } from '../Shared/Icons/platformIcons';
import SubtestsIcon from '../Shared/Icons/SubtestsIcon';

const typography = style({
  fontFamily: 'SF Pro',
  fontStyle: 'normal',
  fontWeight: 400,
  fontSize: '16px',
  lineHeight: '1.5',
});

const browserName = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexDirection: 'column',
  padding: '10px 0px',
});

const revisionRow = style({
  borderRadius: '4px 0px 0px 4px',
  display: 'grid',
  // Keep this gap in sync with the header grid in TableHeader.
  columnGap: `${Spacing.Small}px`,
  margin: `${Spacing.Small}px 0px 0px 0px`,
  $nest: {
    '.cell': {
      display: 'flex',
      padding: `${Spacing.xSmall}px 0`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    '.confidence': {
      gap: '10px',
      justifyContent: 'center',
      paddingInlineStart: '15%',
    },
    '.significance': {
      gap: '10px',
      justifyContent: 'center',
    },
    '.expand-button-container': {
      justifyContent: 'right',
    },
    '.platform': {
      borderRadius: '4px 0 0 4px',
      paddingLeft: Spacing.xLarge,
      justifyContent: 'left',
    },
    '.platform-container': {
      alignItems: 'flex-end',
      display: 'flex',
    },
    '.retrigger-button': {
      borderRadius: '0px 4px 4px 0px',
      cursor: 'not-allowed',
    },
    '.status': {
      justifyContent: 'center',
    },
    '.total-runs': {
      gap: '8px',
      cursor: 'pointer',
    },
    '.row-buttons': {
      borderRadius: '0px 4px 4px 0px',
      display: 'flex',
      justifyContent: 'flex-end',
      $nest: {
        '.download': {
          cursor: 'not-allowed',
        },
      },
    },
    '.status-hint': {
      display: 'inline-flex',
      gap: '6px',
      borderRadius: '4px',
      padding: '4px 10px',
      alignItems: 'center',
    },

    '.status-hint .MuiSvgIcon-root': {
      height: '16px',
    },

    '.status-hint-regression .MuiSvgIcon-root': {
      // We need to move the icon a bit lower so that it _looks_ centered.
      marginTop: '2px',
    },
  },
});

// Inline padding on the badge strip. Predates the Spacing scale and has no
// token, but the alert group's indent is derived from it below rather than
// repeating the number.
const BADGE_STRIP_INLINE_PADDING = 5;

const BADGE_GAP = 6;

const subtestCountsRow = style({
  display: 'flex',
  gap: `${BADGE_GAP}px`,
  justifyContent: 'flex-end',
  gridColumn: '1 / -2',
  flexWrap: 'wrap',
  padding: `0 ${BADGE_STRIP_INLINE_PADDING}px ${Spacing.xSmall}px`,
});

const alertSummaryGroup = style({
  display: 'flex',
  gap: `${BADGE_GAP}px`,
  flexWrap: 'wrap',
  marginInlineEnd: 'auto',
  // Matches .platform's indent, less the padding the strip already adds.
  marginInlineStart: `${Spacing.xLarge - BADGE_STRIP_INLINE_PADDING}px`,
});

const loadingMessage = style({
  fontSize: '0.75rem',
  textAlign: 'right',
  gridColumn: '1 / -2',
  padding: `0 0 ${Spacing.xSmall}px`,
});

const pillStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  borderRadius: '4px',
  padding: '2px 8px',
  fontSize: '0.75rem',
  cursor: 'pointer',
  color: 'inherit',
  textDecoration: 'none',
};

const regressionPill = style(pillStyle);

const improvementPill = style(pillStyle);

const alertPill = style(pillStyle);

function RevisionRow(props: RevisionRowProps) {
  const id = useId();

  const {
    result,
    view,
    gridTemplateColumns,
    replicates,
    testVersion,
    expandAll,
    alertSummaryId = null,
  } = props;
  const {
    platform,
    base_measurement_unit: baseUnit,
    new_measurement_unit: newUnit,
    base_runs: baseRuns,
    new_runs: newRuns,
    graphs_link: graphLink,
    base_app: baseApp,
    new_app: newApp,
    new_runs_replicates: newRunsReplicates,
    base_runs_replicates: baseRunsReplicates,
    alerts,
  } = result;

  const platformIcon = getPlatformIcon(platform);
  const platformNameAndVersion = getPlatformAndVersion(platform);
  const baseRunsCount = replicates
    ? baseRunsReplicates.length
    : baseRuns.length;
  const newRunsCount = replicates ? newRunsReplicates.length : newRuns.length;
  const strategy = getStrategy(testVersion);
  const advancedColumns = useAdvancedColumns();
  const expandedRow = useExpandedRowOptions();
  const { baseAvg: baseAvgValue, newAvg: newAvgValue } =
    strategy.getAvgValues(result);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(expandAll);
  }, [expandAll]);

  const { counts: subtestCounts, isLoading: subtestsLoading } =
    useSubtestRegressionCount({
      result,
      view,
      replicates,
      testVersion,
      alertSummaryId,
    });

  const toggleIsExpanded = () => {
    setExpanded(!expanded);
  };

  // Note that the return type is different depending on the view we're in
  const subtestsCompareLink =
    view === compareView
      ? getSubtestsCompareWithBaseLink(
          result,
          testVersion,
          advancedColumns,
          expandedRow,
        )
      : getSubtestsCompareOverTimeLink(
          result,
          testVersion,
          advancedColumns,
          expandedRow,
        );

  // Full-width rows added under the data row: the loading message and the
  // strip of badges and subtest pills. Both can be present at once.
  const showSubtestStrip = subtestCounts !== null || Boolean(alerts?.length);
  const extraGridRows = (subtestsLoading ? 1 : 0) + (showSubtestStrip ? 1 : 0);

  // Only the alerting pill carries alertSummaryId, deliberately: the subtests
  // icon and the regression/improvement pills are about the subtests at large,
  // and narrowing those to one summary would hide the very rows they count.
  //
  // And only when every alerting subtest belongs to the same summary: the
  // parameter names one, so with several the link would hide the rest.
  const subtestAlertsLink =
    subtestCounts?.alertSummaryIds.length === 1
      ? withAlertSummaryId(
          subtestsCompareLink,
          subtestCounts.alertSummaryIds[0],
        )
      : subtestsCompareLink;

  return (
    <>
      <Box
        className={`revisionRow ${revisionRow} ${typography}`}
        sx={{ gridTemplateColumns, backgroundColor: 'revisionRow.background' }}
        role='row'
      >
        <div className='platform cell' role='cell'>
          <Tooltip
            style={{ cursor: 'pointer' }}
            placement='bottom'
            title={platform}
            arrow
          >
            <div className='platform-container'>
              {platformIcon}
              <span>
                {platformNameAndVersion === 'Unspecified'
                  ? platform
                  : platformNameAndVersion}
              </span>
            </div>
          </Tooltip>
        </div>
        <div className={`${browserName} cell`} role='cell'>
          {baseAvgValue
            ? `${formatNumber(baseAvgValue)} ${baseUnit ?? ''}`
            : 'N/A'}{' '}
          {getBrowserDisplay(baseApp, newApp, expanded) && (
            <span className={FontSize.xSmall}>({baseApp})</span>
          )}
        </div>
        <div className='comparison-sign cell' role='cell'>
          {baseAvgValue && newAvgValue
            ? determineSign(baseAvgValue, newAvgValue)
            : '  '}
        </div>
        <div className={`${browserName} cell`} role='cell'>
          {newAvgValue
            ? `${formatNumber(newAvgValue)} ${newUnit ?? ''}`
            : 'N/A'}{' '}
          {getBrowserDisplay(baseApp, newApp, expanded) && (
            <span className={FontSize.xSmall}>({newApp})</span>
          )}
        </div>
        {strategy.renderColumns(result, advancedColumns)}
        <div
          className='total-runs cell'
          title={`Base runs: ${baseRunsCount}, New runs: ${newRunsCount}`}
          role='cell'
        >
          <span>
            <span>B:</span>
            <strong>{baseRunsCount}</strong>
          </span>
          <span>
            <span>N:</span>
            <strong>{newRunsCount}</strong>
          </span>
        </div>
        <div className='row-buttons cell'>
          {result.has_subtests && (
            <div className='subtests' role='cell'>
              <div className='subtests-link-button-container'>
                <IconButton
                  title={Strings.components.revisionRow.title.subtestsLink}
                  color='primary'
                  size='small'
                  href={subtestsCompareLink}
                  target='_blank'
                >
                  <SubtestsIcon />
                </IconButton>
              </div>
            </div>
          )}

          <div className='graph' role='cell'>
            <div className='graph-link-button-container'>
              <IconButton
                title={Strings.components.revisionRow.title.graphLink}
                color='primary'
                size='small'
                href={graphLink}
                target='_blank'
              >
                <TimelineIcon />
              </IconButton>
            </div>
          </div>
          <div
            className='retrigger-button'
            role='cell'
            data-testid='retrigger-jobs-button'
          >
            <div className='retrigger-button-container'>
              <RetriggerButton
                result={result as CompareResultsItem}
                variant='icon'
              />
            </div>
          </div>
        </div>
        <Box
          className='cell'
          role='cell'
          sx={{
            backgroundColor: 'background.default',
            // Span every row the grid actually has. While the subtests are
            // being fetched a row with its own alert shows both the loading
            // message and the badge strip, so a fixed span of 2 left the last
            // column of the third row uncovered and the row background
            // showing through on the right.
            ...(extraGridRows > 0 && {
              gridRow: `span ${1 + extraGridRows}`,
            }),
          }}
        >
          <div
            className='expand-button-container'
            onClick={toggleIsExpanded}
            data-testid='expand-revision-button'
          >
            <IconButton
              title={
                expanded
                  ? Strings.components.expandableRow.title.shrink
                  : Strings.components.expandableRow.title.expand
              }
              color='primary'
              size='small'
              aria-expanded={expanded}
              aria-controls={id}
            >
              {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            </IconButton>
          </div>
        </Box>
        {subtestsLoading && (
          <div className={loadingMessage}>
            Fetching subtests regressions and improvements...
          </div>
        )}
        {showSubtestStrip && (
          <div className={subtestCountsRow}>
            {alerts?.length ? (
              <div className={alertSummaryGroup}>
                <AlertSummaryBadge alerts={alerts} className={alertPill} />
              </div>
            ) : null}
            {(subtestCounts?.alertCount ?? 0) > 0 && (
              <Box
                component='a'
                href={subtestAlertsLink}
                target='_blank'
                rel='noreferrer'
                sx={{ backgroundColor: 'status.alert' }}
                className={alertPill}
              >
                {subtestCounts?.alertCount} subtest{' '}
                {subtestCounts?.alertCount === 1 ? 'alert' : 'alerts'}
              </Box>
            )}
            {(subtestCounts?.regressionCount ?? 0) > 0 && (
              <Box
                component='a'
                href={subtestsCompareLink}
                target='_blank'
                rel='noreferrer'
                sx={{ backgroundColor: 'status.regression' }}
                className={regressionPill}
              >
                {subtestCounts?.regressionCount} subtest{' '}
                {subtestCounts?.regressionCount === 1
                  ? 'regression'
                  : 'regressions'}
              </Box>
            )}
            {(subtestCounts?.improvementCount ?? 0) > 0 && (
              <Box
                component='a'
                href={subtestsCompareLink}
                target='_blank'
                rel='noreferrer'
                sx={{ backgroundColor: 'status.improvement' }}
                className={improvementPill}
              >
                {subtestCounts?.improvementCount} subtest{' '}
                {subtestCounts?.improvementCount === 1
                  ? 'improvement'
                  : 'improvements'}
              </Box>
            )}
          </div>
        )}
      </Box>
      {expanded && (
        <RevisionRowExpandable
          id={id}
          result={result}
          testVersion={testVersion}
        />
      )}
    </>
  );
}

interface RevisionRowProps {
  result: CombinedResultsItemType;
  gridTemplateColumns: string;
  view: typeof compareView | typeof compareOverTimeView;
  replicates: boolean;
  testVersion: TestVersion;
  expandAll: boolean;
  // Set while the table is narrowed to one Perfherder alert summary: the
  // subtest alert pill then counts only that summary's alerting subtests.
  alertSummaryId?: number | null;
}

export default RevisionRow;
