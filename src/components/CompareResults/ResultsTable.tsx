import { Suspense, useEffect, useMemo, useState } from 'react';

import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { useLoaderData, Await, useSearchParams } from 'react-router';

import type { LoaderReturnValue } from './loader';
import type { LoaderReturnValue as OverTimeLoaderReturnValue } from './overTimeLoader';
import ResultsControls from './ResultsControls';
import TableContent from './TableContent';
import TableHeader from './TableHeader';
import { MANN_WHITNEY_U } from '../../common/constants';
import useHideProfilingParam from '../../hooks/useHideProfilingParam';
import useInitializeTableStateFromCookies from '../../hooks/useInitializeTableStateFromCookies';
import useSearchTermParam from '../../hooks/useSearchTermParam';
import useSeededAdvancedColumns from '../../hooks/useSeededAdvancedColumns';
import useShowAlertingTestsParam from '../../hooks/useShowAlertingTestsParam';
import useTableFilters from '../../hooks/useTableFilters';
import useTableSort from '../../hooks/useTableSort';
import { Framework, TestVersion } from '../../types/types';
import {
  getColumnsConfiguration,
  toGridTemplateColumns,
} from '../../utils/rowTemplateColumns';
import { currentUrlParams } from '../../utils/tableStatePersistence';

type CombinedLoaderReturnValue = LoaderReturnValue | OverTimeLoaderReturnValue;
export default function ResultsTable() {
  const {
    results: resultsPromise,
    view,
    frameworkIds,
    generation,
    replicates,
    testVersion,
  } = useLoaderData<CombinedLoaderReturnValue>();

  const [, setSearchParams] = useSearchParams();

  const advancedColumns = useSeededAdvancedColumns();

  const columnsConfig = useMemo(
    () =>
      getColumnsConfiguration(
        false,
        testVersion ?? MANN_WHITNEY_U,
        advancedColumns,
      ),
    [testVersion, advancedColumns],
  );

  // On a fresh (uninitialized) URL, seed filter/sort from cookies into the URL
  // and mark it initialized, so shared links reproduce the same view.
  useInitializeTableStateFromCookies(columnsConfig);

  // This is our custom hook that manages table filters
  // and provides methods for clearing and toggling them.
  const { tableFilters, onClearFilter, onToggleFilter } =
    useTableFilters(columnsConfig);
  const { sortColumn, sortDirection, onToggleSort } =
    useTableSort(columnsConfig);

  const { initialSearchTerm, searchTerm, onSearchTermChange } =
    useSearchTermParam();
  const [frameworkSelection, setFrameworkSelection] =
    useState<Framework['id'][]>(frameworkIds);

  // Keep the selection in sync when the URL changes outside of the toolbar
  // (e.g. browser back/forward navigation).
  useEffect(() => {
    setFrameworkSelection(frameworkIds);
  }, [frameworkIds]);

  const [testVersionVal, setTestVersionVal] = useState<TestVersion>(
    testVersion ?? MANN_WHITNEY_U,
  );
  const [expandAll, setExpandAll] = useState(false);
  const { hideProfiling, onHideProfilingChange } = useHideProfilingParam();
  const {
    showAlertingTests,
    alertSummaryId,
    alertSummaryIdInUrl,
    onShowAlertingTestsChange,
  } = useShowAlertingTestsParam();

  // These writers build from the *live* URL (currentUrlParams) rather than a
  // render-time snapshot, so they preserve params written out-of-band — most
  // importantly the `initialized` marker and cookie-seeded filter/sort — that a
  // stale snapshot would drop (see useRawSearchParams / tableStatePersistence).
  const onFrameworkChange = (selection: Framework['id'][]) => {
    setFrameworkSelection(selection);
    const params = currentUrlParams();
    params.delete('framework');
    for (const frameworkId of selection) {
      params.append('framework', frameworkId.toString());
    }
    setSearchParams(params);
  };

  const onTestVersionChange = (testVersion: TestVersion): void => {
    setTestVersionVal(testVersion);
    const params = currentUrlParams();
    params.set('test_version', testVersion);
    if (testVersion !== MANN_WHITNEY_U) {
      params.delete('replicates');
    }
    setSearchParams(params);
  };

  const rowGridTemplateColumns = toGridTemplateColumns(columnsConfig);

  return (
    <Box data-testid='results-table' role='table' sx={{ paddingBottom: 3 }}>
      <Box
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 100,
          bgcolor: 'background.default',
        }}
      >
        <ResultsControls
          initialSearchTerm={initialSearchTerm}
          frameworkSelection={frameworkSelection}
          testType={testVersionVal}
          resultsPromise={resultsPromise}
          expandAll={expandAll}
          hideProfiling={hideProfiling}
          showAlertingTests={showAlertingTests}
          alertSummaryIdInUrl={alertSummaryIdInUrl}
          onSearchTermChange={onSearchTermChange}
          onFrameworkChange={onFrameworkChange}
          onTestVersionChange={onTestVersionChange}
          onExpandAllChange={setExpandAll}
          onHideProfilingChange={onHideProfilingChange}
          onShowAlertingTestsChange={onShowAlertingTestsChange}
        />
        <TableHeader
          columnsConfiguration={columnsConfig}
          filters={tableFilters}
          onToggleFilter={onToggleFilter}
          onClearFilter={onClearFilter}
          sortColumn={sortColumn}
          sortDirection={sortDirection}
          onToggleSort={onToggleSort}
        />
      </Box>
      {/* Using a key in Suspense makes it that it displays the fallback more
        consistently.
        See https://github.com/mozilla/perfcompare/pull/702#discussion_r1705274740
        for more explanation (and questioning) about this issue. */}
      <Suspense
        fallback={
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              marginTop: 3,
            }}
          >
            <CircularProgress />
          </Box>
        }
        key={generation}
      >
        <Await resolve={resultsPromise}>
          {(resolvedResults) => (
            <TableContent
              columnsConfiguration={columnsConfig}
              results={resolvedResults}
              view={view}
              replicates={replicates}
              rowGridTemplateColumns={rowGridTemplateColumns}
              filteringSearchTerm={searchTerm}
              tableFilters={tableFilters}
              sortColumn={sortColumn}
              sortDirection={sortDirection}
              testVersion={testVersion ?? MANN_WHITNEY_U}
              expandAll={expandAll}
              hideProfiling={hideProfiling}
              showAlertingTests={showAlertingTests}
              alertSummaryId={alertSummaryId}
            />
          )}
        </Await>
      </Suspense>
    </Box>
  );
}
