import { Suspense } from 'react';

import {
  Checkbox,
  FormControlLabel,
  Grid,
  Skeleton,
  Stack,
  Tooltip,
} from '@mui/material';
import { Container } from '@mui/system';
import { useLoaderData, Await } from 'react-router';
import { style } from 'typestyle';

import SubtestsBreadcrumbs from './SubtestsBreadcrumbs';
import SubtestsResultsTable from './SubtestsResultsTable';
import SubtestsRevisionHeader from './SubtestsRevisionHeader';
import AdvancedOptionsMenu from '.././AdvancedOptionsMenu';
import { DownloadButton, DisabledDownloadButton } from '.././DownloadButton';
import MannWhitneyUWarning from '.././MannWhitneyUWarning';
import SearchInput from '.././SearchInput';
import {
  subtestsView,
  subtestsOverTimeView,
  MANN_WHITNEY_U,
  STUDENT_T,
  RESULTS_TABLE_MAX_WIDTH,
} from '../../../common/constants';
import { useAppSelector } from '../../../hooks/app';
import useSearchTermParam from '../../../hooks/useSearchTermParam';
import useShowAlertingTestsParam from '../../../hooks/useShowAlertingTestsParam';
import { Strings } from '../../../resources/Strings';
import { Colors, Spacing } from '../../../styles';
import type {
  CompareResultsItem,
  SubtestsRevisionsHeader,
} from '../../../types/state';
import ToggleReplicatesButton from '../../Shared/ToggleReplicatesButton';
import {
  RetriggerButton,
  DisabledRetriggerButton,
} from '../Retrigger/RetriggerButton';
import { LoaderReturnValue } from '../subtestsLoader';
import { LoaderReturnValue as OvertimeLoaderReturnValue } from '../subtestsOverTimeLoader';

type SubtestsResultsHeaderProps = {
  loadedResults: CompareResultsItem[];
  view: typeof subtestsView | typeof subtestsOverTimeView;
  initialSearchTerm: string;
  showAlertingTests: boolean;
  alertSummaryIdInUrl: boolean;
  onSearchTermChange: (term: string) => void;
  onShowAlertingTestsChange: (checked: boolean) => void;
};

function SubtestsResultsHeader({
  loadedResults,
  view,
  initialSearchTerm,
  showAlertingTests,
  alertSummaryIdInUrl,
  onSearchTermChange,
  onShowAlertingTestsChange,
}: SubtestsResultsHeaderProps) {
  if (!loadedResults.length) return null;

  const subtestsHeader: SubtestsRevisionsHeader = {
    suite: loadedResults[0].suite,
    framework_id: loadedResults[0].framework_id,
    test: loadedResults[0].test,
    option_name: loadedResults[0].option_name,
    extra_options: loadedResults[0].extra_options,
    new_rev: loadedResults[0].new_rev,
    new_repo: loadedResults[0].new_repository_name,
    base_rev: loadedResults[0].base_rev,
    base_repo: loadedResults[0].base_repository_name,
    base_parent_signature: loadedResults[0].base_parent_signature,
    new_parent_signature: loadedResults[0].base_parent_signature,
    platform: loadedResults[0].platform,
    lower_is_better: loadedResults[0].lower_is_better,
  };

  return (
    <>
      <SubtestsRevisionHeader header={subtestsHeader} view={view} />
      <Grid container spacing={1}>
        <Grid
          sx={{ marginInlineEnd: 'auto' }}
          size={{
            xs: 12,
            md: 6,
          }}
        >
          <SearchInput
            defaultValue={initialSearchTerm}
            onChange={onSearchTermChange}
            strings={Strings.components.subtestsSearchResultsInput}
          />
        </Grid>
        {alertSummaryIdInUrl && (
          <Grid size='auto' sx={{ whiteSpace: 'nowrap' }}>
            <Tooltip
              title='Show only the subtests in the Perfherder alert summary this link came from'
              placement='top'
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={showAlertingTests}
                    onChange={(e) =>
                      onShowAlertingTestsChange(e.target.checked)
                    }
                    size='small'
                    slotProps={{
                      input: { 'aria-label': 'Show Alerting Tests' },
                    }}
                  />
                }
                label='Show Alerting Tests'
              />
            </Tooltip>
          </Grid>
        )}
        <Grid size='auto'>
          <DownloadButton resultsPromise={[loadedResults]} />
        </Grid>
        <Grid size='auto'>
          <RetriggerButton result={loadedResults[0]} variant='text' />
        </Grid>
        <Grid size='auto' sx={{ whiteSpace: 'nowrap' }}>
          <AdvancedOptionsMenu />
        </Grid>
      </Grid>
    </>
  );
}

type SubtestsResultsMainProps = {
  view: typeof subtestsView | typeof subtestsOverTimeView;
};

type CombinedLoaderReturnValue = LoaderReturnValue | OvertimeLoaderReturnValue;

function SubtestsResultsMain({ view }: SubtestsResultsMainProps) {
  const { results, replicates, testVersion } =
    useLoaderData<CombinedLoaderReturnValue>();
  const themeMode = useAppSelector((state) => state.theme.mode);

  const { initialSearchTerm, searchTerm, onSearchTermChange } =
    useSearchTermParam();
  const {
    showAlertingTests,
    alertSummaryId,
    alertSummaryIdInUrl,
    onShowAlertingTestsChange,
  } = useShowAlertingTestsParam();

  const themeColor100 =
    themeMode === 'light' ? Colors.Background300 : Colors.Background100Dark;

  const styles = {
    container: style({
      backgroundColor: themeColor100,
      margin: '0 auto',
      marginBottom: '80px',
      maxWidth: RESULTS_TABLE_MAX_WIDTH,
    }),
    title: style({
      margin: 0,
      marginBottom: Spacing.Medium,
      fontSize: '16px',
    }),
    replicates: style({
      marginRight: '10px',
    }),
  };

  const titleContainerSx = {
    alignItems: 'center',
    gap: 1,
    margin: `0 0 ${Spacing.Medium}px 0`,
    justifyContent: 'space-between',
  };

  return (
    <Container className={styles.container} data-testid='subtests-main'>
      <header>
        <Grid container sx={titleContainerSx}>
          <SubtestsBreadcrumbs view={view} />
          {testVersion === STUDENT_T && (
            <Grid className={styles.replicates}>
              <ToggleReplicatesButton />
            </Grid>
          )}
        </Grid>
        {testVersion === MANN_WHITNEY_U && (
          <MannWhitneyUWarning className={styles.title} />
        )}
        <Suspense
          fallback={
            <>
              <Stack spacing={1} sx={{ marginBottom: '12px' }}>
                <Skeleton
                  variant='rounded'
                  sx={{
                    // This fontSize value makes the skeleton match the height of the replaced element.
                    fontSize: '2.18em',
                    backgroundColor: 'secondary.main',
                  }}
                />
              </Stack>
              <Grid container spacing={1}>
                <Grid
                  sx={{ marginInlineEnd: 'auto' }}
                  size={{
                    xs: 12,
                    md: 6,
                  }}
                >
                  <SearchInput
                    defaultValue={initialSearchTerm}
                    onChange={onSearchTermChange}
                    strings={Strings.components.subtestsSearchResultsInput}
                  />
                </Grid>
                {alertSummaryIdInUrl && (
                  <Grid size='auto' sx={{ whiteSpace: 'nowrap' }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          disabled
                          checked={showAlertingTests}
                          size='small'
                        />
                      }
                      label='Show Alerting Tests'
                    />
                  </Grid>
                )}
                <Grid size='auto'>
                  <DisabledDownloadButton />
                </Grid>
                <Grid size='auto'>
                  <DisabledRetriggerButton />
                </Grid>
              </Grid>
            </>
          }
        >
          <Await resolve={results}>
            {(loadedResults: CompareResultsItem[]) => (
              <SubtestsResultsHeader
                loadedResults={loadedResults}
                view={view}
                initialSearchTerm={initialSearchTerm}
                showAlertingTests={showAlertingTests}
                alertSummaryIdInUrl={alertSummaryIdInUrl}
                onSearchTermChange={onSearchTermChange}
                onShowAlertingTestsChange={onShowAlertingTestsChange}
              />
            )}
          </Await>
        </Suspense>
      </header>
      <SubtestsResultsTable
        filteringSearchTerm={searchTerm}
        showAlertingTests={showAlertingTests}
        alertSummaryId={alertSummaryId}
        resultsPromise={results}
        replicates={replicates}
        testVersion={testVersion}
      />
    </Container>
  );
}

export default SubtestsResultsMain;
