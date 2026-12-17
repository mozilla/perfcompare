import { useMemo, memo } from 'react';

import { Virtuoso } from 'react-virtuoso';

import FilteredRowsNotice from './FilteredRowsNotice';
import NoResultsFound from './NoResultsFound';
import TableRevisionContent from './TableRevisionContent';
import { compareView, type compareOverTimeView } from '../../common/constants';
import { useAppSelector } from '../../hooks/app';
import { useRowsWithAlertingSubtests } from '../../hooks/useRowsWithAlertingSubtests';
import {
  filterResults,
  getFilterHiddenSummary,
} from '../../hooks/useTableFilters';
import { sortResults } from '../../hooks/useTableSort';
import { Strings } from '../../resources/Strings';
import type {
  CombinedResultsItemType,
  CompareResultsItem,
  MannWhitneyResultsItem,
} from '../../types/state';
import type { TableConfig, TestVersion } from '../../types/types';
import { rowHasAlert } from '../../utils/alertFilter';
import { isProfilingRun } from '../../utils/profilingRuns';
import { buildCrossPlatformLinks } from '../../utils/subtestsLinks';

// The data structure returned by processResults may look complex at first, so
// here are some extra explanation.
// In short it's a list of results, grouped first by tests, and then by revisions.
// This mimics the view we want to generate in the results page.
// We're using plain arrays to make it easier to iterate. This way the arrays are
// generated just once. There are 2 types of arrays in this structure:
// * the arrays that can grow with more results, more revisions, and more tests;
// * and the arrays of only 2 elements, that represent a key with its value.
// The arrays of the first type contain tuples, whose value is another array.
//
// Here is how this can look like:
// results = [
//   [ "header test 1", [
//     [ "revision1", [
//       { ...result1 },
//       { ...result2 },
//       ...
//     ]],
//     [ "revision2, [
//       ...
//     ]],
//  ]],
//  ["header test 2", [ ... ]],
//  ["header test 3", [ ... ]],
// ];

// This is the partial type that only contains the list of results grouped by revision.
//                                        revision      list of results for one test and revision
//                                              |               |
//                                              v               v
type ListOfResultsGroupedByRevisions = Array<[string, CompareResultsItem[]]>;
type ListOfMannWhitneyResultsGroupedByRevisions = Array<
  [string, MannWhitneyResultsItem[]]
>;

// This is the full type containing the list of all results grouped by test
// first, and by revisions second.
//  Test header (test name, options, etc)  All results for this header
//     |                                    |
//     v                                    v
type ListOfResultsGroupedByTest = Array<
  [
    string,
    (
      | ListOfResultsGroupedByRevisions
      | ListOfMannWhitneyResultsGroupedByRevisions
    ),
  ]
>;

type ListOfMannWhitneyResultsGroupedByTest = Array<
  [string, ListOfMannWhitneyResultsGroupedByRevisions]
>;

function processResults(
  results: CombinedResultsItemType[],
): ListOfResultsGroupedByTest | ListOfMannWhitneyResultsGroupedByTest {
  // This map will make it possible to group all results by test header first,
  // and by revision then.
  // Map<header, Map<revision, array of results>>
  const processedResults: Map<
    string,
    Map<string, CombinedResultsItemType[]>
  > = new Map();

  for (const result of results) {
    const {
      new_rev: newRevision,
      header_name: header,
      framework_id: frameworkId,
    } = result;

    // The framework is part of the group key: results for the same test coming
    // from different frameworks must not be merged under one header.
    const groupKey = `${header} ${frameworkId}`;

    let resultsForHeader = processedResults.get(groupKey);
    if (!resultsForHeader) {
      resultsForHeader = new Map();
      processedResults.set(groupKey, resultsForHeader);
    }

    const resultsForRevision = resultsForHeader.get(newRevision);
    if (!resultsForRevision) {
      resultsForHeader.set(newRevision, [result]);
    } else {
      resultsForRevision.push(result);
    }
  }

  // This command converts the Map of maps in an array of arrays.
  return Array.from(processedResults, ([header, resultsForHeader]) => [
    header,
    [...resultsForHeader],
  ]) as ListOfResultsGroupedByTest | ListOfMannWhitneyResultsGroupedByTest;
}

// This function implements the simple string search. It is passed to filterResults.
// searchTerm needs to be lowerCased already.
function resultMatchesSearchTerm(
  result: CombinedResultsItemType,
  lowerCasedSearchTerm: string,
) {
  return (
    result.suite.toLowerCase().includes(lowerCasedSearchTerm) ||
    result.extra_options.toLowerCase().includes(lowerCasedSearchTerm) ||
    result.option_name.toLowerCase().includes(lowerCasedSearchTerm) ||
    result.test.toLowerCase().includes(lowerCasedSearchTerm) ||
    result.new_rev.toLowerCase().includes(lowerCasedSearchTerm) ||
    result.platform.toLowerCase().includes(lowerCasedSearchTerm)
  );
}

const stringComparisonCollator = new Intl.Collator('en', {
  numeric: true,
  sensitivity: 'base',
});
// The default sort orders by header_name (which is a concatenation of suite,
// test and options), framework and platform, so that the order is stable when
// reloading the page.
function defaultSortFunction(
  itemA: CombinedResultsItemType,
  itemB: CombinedResultsItemType,
) {
  const keyA =
    itemA.header_name + ' ' + itemA.framework_id + ' ' + itemA.platform;
  const keyB =
    itemB.header_name + ' ' + itemB.framework_id + ' ' + itemB.platform;
  return stringComparisonCollator.compare(keyA, keyB);
}

const allRevisionsOption =
  Strings.components.comparisonRevisionDropdown.allRevisions.key;

type Props = {
  columnsConfiguration: TableConfig;
  results: CombinedResultsItemType[][];
  view: typeof compareView | typeof compareOverTimeView;
  rowGridTemplateColumns: string;
  // Filtering properties
  filteringSearchTerm: string;
  showAlertingTests: boolean;
  alertSummaryId: number | null;
  tableFilters: Map<string, Set<string>>; // ColumnID -> Set<Values to remove>
  // Sort properties
  sortColumn: null | string;
  sortDirection: 'asc' | 'desc' | null;
  replicates: boolean;
  testVersion: TestVersion;
  expandAll: boolean;
  hideProfiling: boolean;
};

function TableContent({
  columnsConfiguration,
  results,
  view,
  rowGridTemplateColumns,
  filteringSearchTerm,
  showAlertingTests,
  alertSummaryId,
  tableFilters,
  sortColumn,
  sortDirection,
  replicates,
  testVersion,
  expandAll,
  hideProfiling,
}: Props) {
  const activeComparison = useAppSelector(
    (state) => state.comparison.activeComparison,
  );

  const resultsForCurrentComparison = useMemo(
    () =>
      activeComparison === allRevisionsOption
        ? results.flat()
        : (results?.find((result) => result[0]?.new_rev === activeComparison) ??
          []),
    [
      results,
      activeComparison,
      testVersion, // trigger refetch for new testVersion selection
    ],
  );

  // Rows whose own alerts are empty but whose subtests alerted under this
  // summary. Without them the filter hides the only pointer to those alerts.
  const { rows: rowsWithAlertingSubtests, isLoading: checkingSubtests } =
    useRowsWithAlertingSubtests({
      results: resultsForCurrentComparison,
      view,
      replicates,
      testVersion,
      alertSummaryId,
      enabled: showAlertingTests,
    });

  // Narrowed before filtering, and reused by getFilterHiddenSummary below:
  // that computes searchOnlyResults.length - filteredCount, so scoping only
  // one side would make FilteredRowsNotice blame column filters for rows this
  // hid. buildCrossPlatformLinks deliberately keeps the unscoped rows.
  const alertingResults = useMemo(
    () =>
      showAlertingTests
        ? resultsForCurrentComparison.filter(
            (row) =>
              rowHasAlert(row, alertSummaryId) ||
              rowsWithAlertingSubtests.has(row),
          )
        : resultsForCurrentComparison,
    [
      resultsForCurrentComparison,
      showAlertingTests,
      alertSummaryId,
      rowsWithAlertingSubtests,
    ],
  );

  // Split after the alert filter, so a profiling run the alert filter already
  // removed isn't counted again as hidden by this checkbox.
  const { visibleResults, profilingRuns } = useMemo(() => {
    if (!hideProfiling) {
      return { visibleResults: alertingResults, profilingRuns: [] };
    }
    const visibleResults: CombinedResultsItemType[] = [];
    const profilingRuns: CombinedResultsItemType[] = [];
    for (const result of alertingResults) {
      (isProfilingRun(result) ? profilingRuns : visibleResults).push(result);
    }
    return { visibleResults, profilingRuns };
  }, [alertingResults, hideProfiling]);

  // The cross-platform links have to be built from rows the alert filter never
  // touched: narrowing to one summary usually leaves a test with a single
  // platform, and a group of one yields no link at all — removing "compare
  // across platforms" from exactly the rows an alert makes you want it on.
  // Profiling runs stay excluded, as they were before the filter existed.
  const resultsForCrossPlatformLinks = useMemo(
    () =>
      hideProfiling
        ? resultsForCurrentComparison.filter((row) => !isProfilingRun(row))
        : resultsForCurrentComparison,
    [resultsForCurrentComparison, hideProfiling],
  );

  const filteredResults = useMemo(() => {
    return filterResults(
      columnsConfiguration,
      visibleResults,
      filteringSearchTerm,
      tableFilters,
      resultMatchesSearchTerm,
    );
  }, [visibleResults, filteringSearchTerm, tableFilters, columnsConfiguration]);

  // Profiling runs matching the search; column filters are ignored so rows
  // hidden by both still count once (hiddenByFilters never sees them).
  const hiddenProfilingCount = useMemo(
    () =>
      profilingRuns.length
        ? filterResults(
            columnsConfiguration,
            profilingRuns,
            filteringSearchTerm,
            new Map(),
            resultMatchesSearchTerm,
          ).length
        : 0,
    [profilingRuns, filteringSearchTerm, columnsConfiguration],
  );

  // Which column filters are narrowing the view, and how many rows they hide
  // (excluding rows the search term already removed). Powers FilteredRowsNotice.
  const { activeFilters, hiddenCount: hiddenByFilters } = useMemo(
    () =>
      getFilterHiddenSummary(
        columnsConfiguration,
        visibleResults,
        filteringSearchTerm,
        tableFilters,
        resultMatchesSearchTerm,
        filteredResults.length,
      ),
    [
      columnsConfiguration,
      visibleResults,
      filteringSearchTerm,
      tableFilters,
      filteredResults,
    ],
  );

  // Built from the unfiltered rows, so that filtering by platform doesn't
  // shrink the set of platforms compared.
  const crossPlatformLinks = useMemo(
    () =>
      view === compareView
        ? buildCrossPlatformLinks(resultsForCrossPlatformLinks, testVersion)
        : undefined,
    [view, resultsForCrossPlatformLinks, testVersion],
  );

  const sortedResults = useMemo(() => {
    return sortResults(
      columnsConfiguration,
      filteredResults,
      sortColumn,
      sortDirection,
      defaultSortFunction,
    );
  }, [columnsConfiguration, filteredResults, sortColumn, sortDirection]);

  const processedResults = useMemo(() => {
    return processResults(sortedResults);
  }, [sortedResults]);

  // Gate here (rather than only inside FilteredRowsNotice) so that when there
  // is nothing to say no element enters the tree — otherwise its slot would
  // shift the React-generated ids of the rows below it.
  const hiddenCount = hiddenByFilters + hiddenProfilingCount;
  const notice =
    hiddenCount > 0 || alertSummaryId !== null ? (
      <FilteredRowsNotice
        hiddenCount={hiddenCount}
        activeFilters={activeFilters}
        profilingRunsHidden={hiddenProfilingCount > 0}
        alertSummaryId={alertSummaryId}
        checkingSubtests={checkingSubtests}
      />
    ) : null;

  if (!filteredResults.length) {
    return (
      <>
        {notice}
        <NoResultsFound />
      </>
    );
  }
  return (
    <>
      {notice}
      <Virtuoso
        useWindowScroll
        totalCount={processedResults.length}
        overscan={{
          /* These values are pretty arbitrary. The goal is to have more rows
           * rendered than the current viewport, so that when scrolling fast
           * (but not too fast) the white checkerboarding doesn't appear.
           */
          main: 5000,
          reverse: 5000,
        }}
        data={processedResults}
        computeItemKey={(_, [header]) => header}
        itemContent={(_, [, resultsForHeader]) => (
          <TableRevisionContent
            results={resultsForHeader}
            view={view}
            rowGridTemplateColumns={rowGridTemplateColumns}
            replicates={replicates}
            testVersion={testVersion}
            expandAll={expandAll}
            crossPlatformLinks={crossPlatformLinks}
            // Only while the table is narrowed to a summary: then the subtest
            // pill counts that summary's alerting subtests, not every one.
            alertSummaryId={showAlertingTests ? alertSummaryId : null}
          />
        )}
      />
    </>
  );
}

export default memo(TableContent);
