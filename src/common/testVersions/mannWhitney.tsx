import ThumbDownIcon from '@mui/icons-material/ThumbDown';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import WarningIcon from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';

import {
  platformFilter,
  mannWhitneyStatusFilter,
  magnitudeFilter,
  significanceFilter,
} from './columnFilters';
import {
  checkDistributionNormality,
  formatMedianDiffPct,
  mannWhitneySummary,
  medianDiffPct,
  resultIsNoise,
} from './mannWhitneySummary';
import PValCliffsDeltaComp from '../../components/CompareResults/PValCliffsDeltaComp';
import { FontSize } from '../../styles';
import {
  CombinedResultsItemType,
  MannWhitneyResultsItem,
} from '../../types/state';
import { AdvancedColumns, TableConfig } from '../../types/types';
import { bootstrapMedianDiffCI } from '../../utils/bootstrap-ci';
import { adaptUnit, formatNumber } from '../../utils/format';
import { capitalize } from '../../utils/helpers';
import { getBrowserDisplay } from '../../utils/platform';
import {
  determineSign,
  determineStatusHintClass,
} from '../../utils/revisionRowHelpers';
import { defaultSortFunction } from '../../utils/sortFunctions';
import {
  tooltipBaseMean,
  tooltipMagnitude,
  tooltipMedianDiff,
  tooltipNewMean,
  tooltipSignificance,
  tooltipStatusMannWhitney,
  tooltipTotalRuns,
} from '../constants';

const tooltipCliffsDelta = (
  <span>
    Cliff&apos;s Delta (CD) shows how different the New and Base results are. A
    score near 0 means little difference. A score above 0.47 or below -0.47
    means a large difference. A negative score means New values are usually
    higher. See the{' '}
    <a
      href='https://firefox-source-docs.mozilla.org/testing/perfdocs/perfcompare.html#cliffs-delta'
      target='_blank'
      rel='noreferrer'
    >
      documentation
    </a>{' '}
    for more information on how to interpret the Cliff’s Delta score.
  </span>
);

const tooltipEffectSize = (
  <span>
    The Common Language Effect Size (CLES) shows the chance that a New value is
    lower than a Base value. A score near 50% means New and Base are about
    equally likely to be higher. The farther the score is from 50%, the clearer
    the difference. See the{' '}
    <a
      href='https://firefox-source-docs.mozilla.org/testing/perfdocs/perfcompare.html#cliffs-delta'
      target='_blank'
      rel='noreferrer'
    >
      documentation
    </a>{' '}
    for more information on how to interpret the CLES score.
  </span>
);

// Status cell: the direction of change (Improvement/Regression/No change),
// with a "Noise" label above it when the result isn't statistically
// significant. The Significance column is hidden by default (it's an advanced
// column), so this keeps the noise signal visible in the simplified view.
// Shared by the main and subtests rows so they render identically.
function renderStatusCell(
  directionOfChange: MannWhitneyResultsItem['direction_of_change'],
  isNoise: boolean,
) {
  const isImprovement = directionOfChange === 'improvement';
  const isRegression = directionOfChange === 'regression';
  return (
    <div className='status cell' role='cell'>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 0.5,
        }}
      >
        {isNoise ? (
          <Box
            className='noise-label'
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              borderRadius: '4px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: 600,
              lineHeight: 1.2,
              textTransform: 'uppercase',
              letterSpacing: '0.02em',
              color: 'text.secondary',
              bgcolor: 'action.hover',
            }}
          >
            Noise
          </Box>
        ) : null}
        <Box
          sx={{
            bgcolor: isImprovement
              ? 'status.improvement'
              : isRegression
                ? 'status.regression'
                : 'none',
          }}
          className={`status-hint ${determineStatusHintClass(
            isImprovement,
            isRegression,
          )}`}
        >
          {isImprovement ? <ThumbUpIcon color='success' /> : null}
          {isRegression ? <ThumbDownIcon color='error' /> : null}
          {capitalize(directionOfChange ?? '')}
        </Box>
      </Box>
    </div>
  );
}

// Magnitude cell — the plain-language Cliff's Delta interpretation
// (negligible/small/moderate/large). Shown only in the simplified view; the
// numeric CD column covers it once advanced columns are on. Shared by the
// main and subtests rows.
function renderMagnitudeCell(interpretation: string) {
  return (
    <div className='magnitude cell' role='cell'>
      {interpretation ? capitalize(interpretation) : '-'}
    </div>
  );
}

// Significance cell — plain-language "Real" / "Noise" from the Mann-Whitney-U
// interpretation. Only shown when the (advanced) Significance column is on.
// Shared by the main and subtests rows.
function renderSignificanceCell(interpretation: string | null | undefined) {
  return (
    <div className='significance cell' role='cell'>
      {interpretation === 'significant'
        ? 'Real'
        : interpretation === 'not significant'
          ? 'Noise'
          : '-'}
    </div>
  );
}

// Δ Median % cell, shared by the main and subtests rows. Shows the run-based
// median difference; a warning icon flags non-normal distributions, and "-"
// when the value can't be computed.
function renderMedianDiffCell(result: MannWhitneyResultsItem) {
  const pct = medianDiffPct(result);
  const normality = checkDistributionNormality(result);
  return (
    <div className='median-diff cell' role='cell'>
      {pct === null ? (
        '-'
      ) : (
        <span
          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
        >
          {formatMedianDiffPct(pct)}
          {normality !== 'both' && (
            <WarningIcon
              titleAccess="Distribution shapes aren't normal."
              sx={{ fontSize: '0.9rem', opacity: 0.5, ml: '4px' }}
            />
          )}
        </span>
      )}
    </div>
  );
}

export { isDistributionNormal, medianDiffPct } from './mannWhitneySummary';

export const mannWhitneyStrategy = {
  ...mannWhitneySummary,
  getColumns(
    isSubtestTable: boolean,
    advancedColumns: AdvancedColumns,
  ): TableConfig {
    const {
      cliffsDelta: showCliffsDelta,
      cles: showCles,
      significance: showSignificance,
    } = advancedColumns;
    // Whether an effect-size advanced column (CD/CLES) is showing — used to
    // widen Δ Median %, hide the plain-language Magnitude column, and abbreviate
    // the Significance header so it doesn't crowd Total Trials. Significance is
    // its own independent toggle and doesn't affect these.
    const anyAdvanced = showCliffsDelta || showCles;
    const platformConfig = isSubtestTable
      ? {
          name: 'Subtests',
          key: 'subtests',
          gridWidth: '1.25fr',
          sortFunction: defaultSortFunction,
        }
      : {
          name: 'Platform',
          filter: true,
          key: 'platform',
          gridWidth: '1.25fr',
          ...platformFilter,
        };

    const colWidthMultiply = isSubtestTable ? 1 : 2.5;

    return [
      platformConfig,
      {
        name: 'Base',
        key: 'base',
        gridWidth: '.75fr',
        tooltip: tooltipBaseMean,
      },
      { key: 'comparisonSign', gridWidth: '0.25fr' },
      { name: 'New', key: 'new', gridWidth: '.75fr', tooltip: tooltipNewMean },
      {
        name: 'Δ Median',
        key: 'median-diff',
        gridWidth: '1fr',
        sortFunction(
          resultA: MannWhitneyResultsItem,
          resultB: MannWhitneyResultsItem,
        ) {
          // Normalize so positive means "improved" regardless of whether lower
          // or higher is better. Uses the same run-based Δ median % the cell
          // displays, so sort order matches the shown values.
          const normalizedDiffPct = (r: MannWhitneyResultsItem) => {
            const pct = medianDiffPct(r) ?? 0;
            return r.lower_is_better ? -pct : pct;
          };

          return normalizedDiffPct(resultB) - normalizedDiffPct(resultA);
        },
        tooltip: tooltipMedianDiff,
      },
      {
        name: 'Status',
        filter: true,
        key: 'status',
        gridWidth: '1fr',
        ...mannWhitneyStatusFilter,
        tooltip: tooltipStatusMannWhitney,
      },
      ...(!anyAdvanced
        ? [
            {
              name: 'Magnitude',
              filter: true,
              key: 'magnitude',
              gridWidth: '1.25fr',
              ...magnitudeFilter,
              sortFunction(
                resultA: MannWhitneyResultsItem,
                resultB: MannWhitneyResultsItem,
              ) {
                // The interpretation buckets derive from |Cliff's Delta|, so
                // sorting by that magnitude matches the label order
                // (negligible → large).
                return (
                  Math.abs(resultA.cliffs_delta) -
                  Math.abs(resultB.cliffs_delta)
                );
              },
              tooltip: tooltipMagnitude,
            },
          ]
        : []),
      ...(showCliffsDelta
        ? [
            {
              name: 'CD',
              key: 'delta',
              gridWidth: '1fr',
              sortFunction(
                resultA: MannWhitneyResultsItem,
                resultB: MannWhitneyResultsItem,
              ) {
                return (
                  Math.abs(resultA.cliffs_delta) -
                  Math.abs(resultB.cliffs_delta)
                );
              },
              tooltip: tooltipCliffsDelta,
            },
          ]
        : []),
      ...(showCles
        ? [
            {
              name: 'CLES',
              key: 'effects',
              gridWidth: '.75fr',
              sortFunction(
                resultA: MannWhitneyResultsItem,
                resultB: MannWhitneyResultsItem,
              ) {
                return (
                  Math.abs((resultA.cles?.cles ?? 0.5) - 0.5) -
                  Math.abs((resultB.cles?.cles ?? 0.5) - 0.5)
                );
              },
              tooltip: tooltipEffectSize,
            },
          ]
        : []),
      // Significance is a power-user column, hidden by default and toggled from
      // the "Advanced columns" dropdown. The noise signal is still surfaced in
      // the simplified view via the Status cell / filter below. When shown
      // alongside CD/CLES the header is crowded, so abbreviate to "Sig";
      // otherwise the full "Significance" label fits.
      ...(showSignificance
        ? [
            {
              name: anyAdvanced ? 'Sig' : 'Significance',
              key: 'significance',
              filter: true,
              gridWidth: '1fr',
              tooltip: tooltipSignificance,
              ...significanceFilter,
              sortFunction(
                resultA: MannWhitneyResultsItem,
                resultB: MannWhitneyResultsItem,
              ) {
                return (
                  Math.abs(resultA.mann_whitney_test?.pvalue ?? 0) -
                  Math.abs(resultB.mann_whitney_test?.pvalue ?? 0)
                );
              },
            },
          ]
        : []),

      {
        name: 'Total Trials',
        key: 'trials',
        gridWidth: '1fr',
        tooltip: tooltipTotalRuns,
      },
      { key: 'buttons', gridWidth: `calc(${colWidthMultiply} * 34px)` },
      { key: 'expand', gridWidth: '34px' },
    ] as TableConfig;
  },

  renderSubtestColumns(
    result: CombinedResultsItemType,
    expanded: boolean,
    advancedColumns: AdvancedColumns,
  ) {
    const {
      test,
      cliffs_delta,
      cliffs_interpretation,
      mann_whitney_test,
      cles,
      direction_of_change,
      base_measurement_unit: baseUnit,
      new_measurement_unit: newUnit,
      base_app: baseApp,
      new_app: newApp,
    } = result as MannWhitneyResultsItem;
    const clesVal = cles?.cles != null ? (cles.cles * 100).toFixed(2) : null;
    const baseAvgValue =
      (result as MannWhitneyResultsItem).base_standard_stats?.mean ?? 0;
    const newAvgValue =
      (result as MannWhitneyResultsItem).new_standard_stats?.mean ?? 0;
    return (
      <>
        <div title={test} className='subtests subtests-mannwhitney' role='cell'>
          {test}
        </div>
        <div className='mann-witney-browser-name cell' role='cell'>
          {formatNumber(baseAvgValue)} {baseUnit}
          {getBrowserDisplay(baseApp, newApp, expanded) && (
            <span className={FontSize.xSmall}>({baseApp})</span>
          )}
        </div>
        <div className='comparison-sign cell' role='cell'>
          {determineSign(baseAvgValue, newAvgValue)}
        </div>
        <div className='mann-witney-browser-name cell' role='cell'>
          {formatNumber(newAvgValue)} {newUnit}
          {getBrowserDisplay(baseApp, newApp, expanded) && (
            <span className={FontSize.xSmall}>({newApp})</span>
          )}
        </div>
        {renderMedianDiffCell(result as MannWhitneyResultsItem)}
        {renderStatusCell(
          direction_of_change,
          resultIsNoise(result as MannWhitneyResultsItem),
        )}
        {!advancedColumns.cliffsDelta &&
          !advancedColumns.cles &&
          renderMagnitudeCell(cliffs_interpretation)}
        {advancedColumns.cliffsDelta && (
          <div className='delta cell' role='cell'>
            {' '}
            {cliffs_delta || '-'}
          </div>
        )}
        {advancedColumns.cles && (
          <div className='effects cell' role='cell'>
            {clesVal !== null ? `${clesVal}% ` : '-'}
          </div>
        )}
        {advancedColumns.significance &&
          renderSignificanceCell(mann_whitney_test?.interpretation)}
      </>
    );
  },

  renderExpandedLeft() {
    return null;
  },

  renderExpandedRight(result: CombinedResultsItemType) {
    const mwResult = result as MannWhitneyResultsItem;
    const { cles, cles_direction, mann_whitney_u_cles } = mwResult.cles ?? {
      cles: '',
      cles_direction: '',
      mann_whitney_u_cles: '',
    };
    const { cliffs_delta, cliffs_interpretation } = mwResult;
    const pValue = mwResult.mann_whitney_test?.pvalue;
    const p_value_cles = mwResult.mann_whitney_test?.interpretation
      ? capitalize(mwResult.mann_whitney_test.interpretation)
      : '';

    const baseRuns = mwResult.base_runs ?? [];
    const newRuns = mwResult.new_runs ?? [];
    // A BCa CI needs at least 2 runs per side (see bootstrapMedianDiffCI);
    // with fewer it returns null and we render no interval rather than NaNs.
    const ci =
      baseRuns.length >= 2 && newRuns.length >= 2
        ? bootstrapMedianDiffCI(baseRuns, newRuns)
        : null;
    const rawUnit =
      mwResult.base_measurement_unit ?? mwResult.new_measurement_unit ?? 'ms';
    const { fmt, displayUnit } = ci
      ? adaptUnit([ci.medianDiff, ci.ciLow, ci.ciHigh], rawUnit)
      : adaptUnit([], rawUnit);
    const ciCrossesZero = ci && ci.ciLow < 0 && ci.ciHigh > 0;
    // Same run-based Δ median % the column shows, formatted identically.
    const pctDiff = medianDiffPct(mwResult);
    const summary = ci ? (
      <span>
        <strong>Δ median</strong> = {fmt(ci.medianDiff)} {displayUnit}
        {pctDiff !== null ? ` (${formatMedianDiffPct(pctDiff)})` : ''} 95% CI [
        {fmt(ci.ciLow)}, {fmt(ci.ciHigh)}]
        {ciCrossesZero
          ? ' ⚠ interval includes zero — effect direction uncertain'
          : ''}
      </span>
    ) : null;
    const confidenceInterval = ci && (
      <span>
        <strong>Confidence Interval</strong>: We are 95% confident the median
        difference is between <strong>{fmt(ci.ciLow)}</strong> and{' '}
        <strong>{fmt(ci.ciHigh)}</strong>
      </span>
    );

    return (
      <>
        <PValCliffsDeltaComp
          cliffs_delta={cliffs_delta}
          cliffs_interpretation={cliffs_interpretation}
          pValue={pValue}
          p_value_cles={p_value_cles}
          cles={cles}
          cles_direction={cles_direction}
        />
        <Alert severity='info'>
          <strong>Effect Size:</strong> {mann_whitney_u_cles}
        </Alert>
        {summary && <Alert severity='info'>{summary}</Alert>}
        {confidenceInterval && (
          <Alert severity='info'>{confidenceInterval}</Alert>
        )}
      </>
    );
  },

  renderExpandedBottom() {
    // The Mann-Whitney-U statistics table and data warnings are now rendered
    // (and individually gated) by RevisionRowExpandable's two-column expanded
    // grid, so there is nothing to render from the strategy's bottom slot.
    return null;
  },

  renderColumns(
    result: CombinedResultsItemType,
    advancedColumns: AdvancedColumns,
  ) {
    const mwResult = result as MannWhitneyResultsItem;
    const {
      cliffs_delta,
      cliffs_interpretation,
      direction_of_change,
      mann_whitney_test,
      cles,
    } = mwResult;
    const clesValue =
      cles?.cles != null ? `${(cles.cles * 100).toFixed(2)} %` : '-';

    return (
      <>
        {renderMedianDiffCell(mwResult)}
        {renderStatusCell(direction_of_change, resultIsNoise(mwResult))}
        {!advancedColumns.cliffsDelta &&
          !advancedColumns.cles &&
          renderMagnitudeCell(cliffs_interpretation)}
        {advancedColumns.cliffsDelta && (
          <div className='delta cell' role='cell'>
            {cliffs_delta || '-'}
          </div>
        )}
        {advancedColumns.cles && (
          <div className='effects cell' role='cell'>
            {clesValue}
          </div>
        )}
        {advancedColumns.significance &&
          renderSignificanceCell(mann_whitney_test?.interpretation)}
      </>
    );
  },
};
