import { ReactElement } from 'react';

import fetchMock from '@fetch-mock/jest';
import userEvent from '@testing-library/user-event';

import { compareView, compareOverTimeView } from '../../common/constants';
import { isDistributionNormal } from '../../common/testVersions/mannWhitney';
import { loader } from '../../components/CompareResults/loader';
import { loader as overTimeLoader } from '../../components/CompareResults/overTimeLoader';
import RevisionRow from '../../components/CompareResults/RevisionRow';
import { useSubtestRegressionCount } from '../../hooks/useSubtestRegressionCount';
import { Strings } from '../../resources/Strings';
import { CompareResultsItem, MannWhitneyResultsItem } from '../../types/state';
import { Platform } from '../../types/types';
import getTestData from '../utils/fixtures';
import {
  screen,
  renderWithRouter,
  enableAdvancedColumns,
  enableExpandedRowOptions,
} from '../utils/test-utils';

jest.mock('../../hooks/useSubtestRegressionCount');
const mockUseSubtestRegressionCount = useSubtestRegressionCount as jest.Mock;

// Default to no subtest counts so existing tests are unaffected.
beforeEach(() => {
  mockUseSubtestRegressionCount.mockReturnValue({
    counts: null,
    isLoading: false,
  });
});

function renderWithRoute(component: ReactElement) {
  fetchMock
    .get('begin:https://treeherder.mozilla.org/api/perfcompare/results/', [])
    .get('begin:https://treeherder.mozilla.org/api/project/', {
      results: [],
    });

  return renderWithRouter(component, {
    route: '/compare-results/',
    search: '?baseRev=spam&baseRepo=mozilla-central&framework=2',
    loader,
  });
}

describe('<RevisionRow>', () => {
  it.each([
    {
      platform: 'linux1804-32-shippable-qr',
      shortName: 'Linux 18.04',
      hasIcon: true,
    },
    {
      platform: 'macosx1014-64-shippable-qr',
      shortName: 'macOS 10.14',
      hasIcon: true,
    },
    {
      platform: 'windows2012-64-shippable',
      shortName: 'Windows 2012',
      hasIcon: true,
    },
    {
      platform: 'android-5-0-aarch64-release',
      shortName: 'Android',
      hasIcon: true,
    },
    {
      platform: 'android-hw-p6-13-0-android-aarch64-shippable-qr',
      shortName: 'Pixel 6',
      hasIcon: true,
    },
    {
      platform: 'i am not an operating system',
      shortName: 'i am not an operating system',
      hasIcon: false,
    },
  ])(
    'shows correct platform info for platform "$platform"',
    async ({ platform, shortName, hasIcon }) => {
      const {
        testCompareData: [rowData],
      } = getTestData();

      rowData.platform = platform as Platform;
      renderWithRoute(
        <RevisionRow
          result={rowData}
          view={compareView}
          gridTemplateColumns='none'
          replicates={false}
          testVersion='student-t'
          expandAll={false}
        />,
      );
      const shortNameNode = await screen.findByText(shortName);
      expect(shortNameNode).toBeInTheDocument();
      const previousNode = shortNameNode.previousSibling;
      /* eslint-disable jest/no-conditional-expect */
      if (hasIcon) {
        expect(previousNode?.nodeName).toBe('svg');
      } else {
        expect(previousNode).toBeNull();
      }
      /* eslint-enable */
    },
  );
});

describe('Subtest count pills', () => {
  it.each([
    { count: 1, label: '1 subtest regression' },
    { count: 3, label: '3 subtest regressions' },
  ])(
    'displays "$label" for regressionCount $count',
    async ({ count, label }) => {
      mockUseSubtestRegressionCount.mockReturnValue({
        counts: {
          regressionCount: count,
          improvementCount: 0,
          alertCount: 0,
          alertSummaryIds: [],
        },
        isLoading: false,
      });
      const {
        testCompareData: [rowData],
      } = getTestData();

      renderWithRoute(
        <RevisionRow
          result={rowData}
          view={compareView}
          gridTemplateColumns='none'
          replicates={false}
          testVersion='mann-whitney-u'
          expandAll={false}
        />,
      );

      expect(await screen.findByText(label)).toBeInTheDocument();
    },
  );

  it.each([
    { count: 1, label: '1 subtest improvement' },
    { count: 3, label: '3 subtest improvements' },
  ])(
    'displays "$label" for improvementCount $count',
    async ({ count, label }) => {
      mockUseSubtestRegressionCount.mockReturnValue({
        counts: {
          regressionCount: 0,
          improvementCount: count,
          alertCount: 0,
          alertSummaryIds: [],
        },
        isLoading: false,
      });
      const {
        testCompareData: [rowData],
      } = getTestData();

      renderWithRoute(
        <RevisionRow
          result={rowData}
          view={compareView}
          gridTemplateColumns='none'
          replicates={false}
          testVersion='mann-whitney-u'
          expandAll={false}
        />,
      );

      expect(await screen.findByText(label)).toBeInTheDocument();
    },
  );
});

describe('Expanded row', () => {
  // Several tests assert the (advanced) MWU expanded-row components, which are
  // hidden by default; enable them. No-op for Student-T expanded rows.
  beforeEach(() => enableExpandedRowOptions());

  it('should display "Show 39 more" and "Show less" for base runs when row is expanded', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { testCompareDataWithReplicatesMultipleValues: rowData } =
      getTestData();

    renderWithRoute(
      <RevisionRow
        result={rowData[0] as CompareResultsItem}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);

    const showMoreButton = await screen.findByText(/Show 39 more/);

    expect(showMoreButton).toBeInTheDocument();
    await user.click(showMoreButton);

    const showLessButton = await screen.findByText(/Show less/);

    expect(showLessButton).toBeInTheDocument();
  });

  it('should display direction of change for in RevisionRowExpandable mann-whitney-u testVersion when expanded', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { mockMannWhitneyResultData } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={mockMannWhitneyResultData}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);

    const noChangeText = await screen.findAllByText(/Regression/);
    expect(noChangeText[0]).toBeInTheDocument();
  });

  it('should display direction of change in RevisionRowExpandable for student-t testVersion when expanded', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { testCompareData } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={testCompareData[0]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);

    const betterText = await screen.findByText(/Improvement/);
    expect(betterText).toBeInTheDocument();

    renderWithRoute(
      <RevisionRow
        result={testCompareData[2]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={false}
      />,
    );
    const expandRow = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRow);

    const improveText = await screen.findByText(/Improvement/);
    expect(improveText).toBeInTheDocument();
  });

  it('should display new stats for mann-whitney-u testVersion', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { testCompareMannWhitneyData: rowData } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={rowData[0]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);

    const normalityTestHeader = await screen.findByText(/Normality Test/);
    expect(normalityTestHeader).toBeInTheDocument();

    const goodnessFitTestHeader =
      await screen.findByText(/Goodness of Fit Test/);
    expect(goodnessFitTestHeader).toBeInTheDocument();

    const cliffsDeltaHeader = await screen.findByText(/Cliff's Delta/);
    expect(cliffsDeltaHeader).toBeInTheDocument();
  });

  it('should display mann_whitney_test.interpretation for significance for mann-whitney-u testVersion', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { testCompareMannWhitneyData: rowData } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={rowData[0]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);

    const notSignificant = await screen.findAllByText(/Not significant/);
    expect(notSignificant[0]).toBeInTheDocument();
  });

  it('should handle empty mann_whitney_test.interpretation for significance for mann-whitney-u testVersion', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { testCompareMannWhitneyData: rowData } = getTestData();
    const resultNoInterpretation = { ...rowData[0], mann_whitney_test: null };
    renderWithRoute(
      <RevisionRow
        result={resultNoInterpretation}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);
    const emptySignificant = await screen.findAllByText(/-/);
    expect(emptySignificant[0]).toBeInTheDocument();
  });

  it('should display median diff and 95% CI alerts when base/new runs are present', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { testCompareMannWhitneyData: rowData } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={rowData[0]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);

    // Wait for the expanded panel before reading alert text content.
    await screen.findByText(/Cliff's Delta/);

    // The summary alert is "Δ median = +7.60 ms (+1.1%) 95% CI [..., ...]". The
    // median-of-new minus median-of-base is 712.44 - 704.84 = +7.60.
    const alerts = screen.getAllByRole('alert');
    const summaryAlert = alerts.find((alert) =>
      alert.textContent?.includes('Δ median'),
    );
    expect(summaryAlert).toBeDefined();
    expect(summaryAlert?.textContent).toContain('+7.60');
    expect(summaryAlert?.textContent).toContain('ms');

    // The confidence-interval alert is "Confidence Interval: We are 95% ...".
    const ciAlert = alerts.find((alert) =>
      alert.textContent?.includes('Confidence Interval'),
    );
    expect(ciAlert).toBeDefined();
    expect(ciAlert?.textContent).toContain(
      'We are 95% confident the median difference is between',
    );
  });

  it('should not render the CI alerts when base/new runs are empty', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { testCompareMannWhitneyData: rowData } = getTestData();

    // rowData[3] has empty base_runs / new_runs, so bootstrapMedianDiffCI is
    // skipped and neither alert should render.
    renderWithRoute(
      <RevisionRow
        result={rowData[3]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);

    // Other content from renderExpandedRight is present, so the panel is
    // expanded — but there should be no Δ median or Confidence Interval alert.
    await screen.findByText(/Cliff's Delta/);
    expect(screen.queryByText(/Δ median/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Confidence Interval/)).not.toBeInTheDocument();
  });

  it('should mark the median diff alert as not significant when CI straddles zero', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { testCompareMannWhitneyData: rowData } = getTestData();

    // Identical base and new arrays produce a bootstrap CI symmetric around
    // zero, so the difference is not statistically significant.
    const overlapping: MannWhitneyResultsItem = {
      ...rowData[0],
      base_runs: [100, 110, 120],
      new_runs: [100, 110, 120],
    };

    renderWithRoute(
      <RevisionRow
        result={overlapping}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);

    await screen.findByText(/Cliff's Delta/);
    const alerts = screen.getAllByRole('alert');
    const summaryAlert = alerts.find((alert) =>
      alert.textContent?.includes('Δ median'),
    );
    expect(summaryAlert?.textContent).toContain('interval includes zero');
  });

  it('should display mean for base or new in row headers for mann-whitney-u testVersion', async () => {
    enableAdvancedColumns();
    const { testCompareMannWhitneyData: rowData } = getTestData();
    renderWithRoute(
      <RevisionRow
        result={rowData[0]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );

    const roles = await screen.findAllByRole('cell');
    const baseMean = roles[1]?.childNodes[0];
    expect(baseMean).toHaveTextContent('704.84');

    const newMean = roles[3]?.childNodes[0];
    expect(newMean).toHaveTextContent('712.44');

    const directionOfChange = roles[5]?.childNodes[0];
    expect(directionOfChange).toHaveTextContent('Improvement');

    const cliffsDelta = roles[6]?.childNodes[0];
    expect(cliffsDelta).toHaveTextContent('.1');
  });

  it('should display N/A mean for missing baseAvgValue and newAvgValue in row headers for mann-whitney-u testVersion', async () => {
    const { testCompareMannWhitneyData: rowData } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={rowData[3]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );

    const roles = await screen.findAllByRole('cell');
    const baseAvgValueNA = roles[1]?.childNodes[0];
    expect(baseAvgValueNA).toHaveTextContent('N/A');
    const newAvgValueNA = roles[3]?.childNodes[0];
    expect(newAvgValueNA).toHaveTextContent('N/A');
  });

  it('should display mean for base or new in row headers for student-t testVersion', async () => {
    const { testCompareData: rowData } = getTestData();
    renderWithRoute(
      <RevisionRow
        result={rowData[0]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={false}
      />,
    );

    const roles = await screen.findAllByRole('cell');
    const baseMean = roles[1]?.childNodes[0];
    expect(baseMean).toHaveTextContent('704.84');
    expect(baseMean).toHaveTextContent('ms');

    const newMean = roles[3]?.childNodes[0];
    expect(newMean).toHaveTextContent('712.44');
    expect(newMean).toHaveTextContent('ms');
  });

  it('should copy run values when "Copy values" is clicked', async () => {
    const writeTextMock = jest
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { testCompareData } = getTestData();
    const baseRuns = testCompareData[0].base_runs.toString();

    renderWithRoute(
      <RevisionRow
        result={testCompareData[0]}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={false}
      />,
    );

    const expandRowButton = await screen.findByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton);

    const copyResultsButton = await screen.findAllByText('Copy results');
    await user.click(copyResultsButton[0]);

    expect(writeTextMock).toHaveBeenCalledWith(baseRuns);
  });

  describe('median diff column normality gating', () => {
    const normalRuns = [5.1, 5.2, 4.9, 5.0, 5.05];
    const tooFewRuns = [5.0];

    function makeResult(
      baseRuns: number[],
      newRuns: number[],
    ): MannWhitneyResultsItem {
      const { testCompareMannWhitneyData } = getTestData();
      return {
        ...testCompareMannWhitneyData[0],
        base_runs: baseRuns,
        new_runs: newRuns,
      };
    }

    it('shows value with warning icon when neither distribution is normal', async () => {
      const result = makeResult(tooFewRuns, tooFewRuns);
      expect(isDistributionNormal(result)).toBe(false);
      renderWithRoute(
        <RevisionRow
          result={result}
          view={compareView}
          gridTemplateColumns='none'
          replicates={false}
          testVersion='mann-whitney-u'
          expandAll={false}
        />,
      );
      const roles = await screen.findAllByRole('cell');
      // The median difference is rank-based, so it's shown even for non-normal
      // data; only a warning icon flags the shape.
      expect(roles[4]).toHaveTextContent('%');
      expect(roles[4].querySelector('svg[role="img"]')).toBeTruthy();
    });

    it('shows value with warning icon when only one distribution is normal', async () => {
      const result = makeResult(normalRuns, tooFewRuns);
      expect(isDistributionNormal(result)).toBe(true);
      renderWithRoute(
        <RevisionRow
          result={result}
          view={compareView}
          gridTemplateColumns='none'
          replicates={false}
          testVersion='mann-whitney-u'
          expandAll={false}
        />,
      );
      const roles = await screen.findAllByRole('cell');
      expect(roles[4]).toHaveTextContent('%');
      expect(roles[4].querySelector('svg[role="img"]')).toBeTruthy();
    });

    it('shows value without warning icon when both distributions are normal', async () => {
      const result = makeResult(normalRuns, normalRuns);
      expect(isDistributionNormal(result)).toBe(true);
      renderWithRoute(
        <RevisionRow
          result={result}
          view={compareView}
          gridTemplateColumns='none'
          replicates={false}
          testVersion='mann-whitney-u'
          expandAll={false}
        />,
      );
      const roles = await screen.findAllByRole('cell');
      expect(roles[4]).toHaveTextContent('%');
      expect(roles[4].querySelector('svg[role="img"]')).toBeFalsy();
    });
  });
});

describe('expandAll prop', () => {
  it('starts expanded when expandAll is true', async () => {
    const {
      testCompareData: [rowData],
    } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={rowData}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={true}
      />,
    );

    expect(await screen.findByTestId(/ExpandLessIcon/)).toBeInTheDocument();
  });

  it('starts collapsed when expandAll is false', async () => {
    const {
      testCompareData: [rowData],
    } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={rowData}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={false}
      />,
    );

    expect(await screen.findByTestId(/ExpandMoreIcon/)).toBeInTheDocument();
  });

  it('lets the user individually collapse a row that was force-expanded', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const {
      testCompareData: [rowData],
    } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={rowData}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={true}
      />,
    );

    const collapseButton = await screen.findByTestId(/ExpandLessIcon/);
    await user.click(collapseButton);

    expect(await screen.findByTestId(/ExpandMoreIcon/)).toBeInTheDocument();
  });
});

describe('Subtest link for the over time view', () => {
  it('forwards the number of data points to the subtests link', async () => {
    fetchMock
      .get('begin:https://treeherder.mozilla.org/api/perfcompare/results/', [])
      .get('begin:https://treeherder.mozilla.org/api/project/', {
        results: [],
      });
    const {
      testCompareData: [rowData],
    } = getTestData();

    renderWithRouter(
      <RevisionRow
        result={{ ...rowData, has_subtests: true }}
        view={compareOverTimeView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={false}
      />,
      {
        route: '/compare-over-time-results/',
        search:
          '?baseRepo=try&selectedTimeRange=86400&newRev=coconut&newRepo=try&framework=1&numberOfDataPoints=25',
        loader: overTimeLoader,
      },
    );

    const subtestsLink = await screen.findByTitle(
      Strings.components.revisionRow.title.subtestsLink,
    );
    const url = new URL(
      subtestsLink.getAttribute('href') as string,
      'http://localhost',
    );
    expect(url.pathname).toBe('/subtests-compare-over-time-results');
    expect(url.searchParams.get('numberOfDataPoints')).toBe('25');
  });
});

describe('Subtest alert pill', () => {
  function renderWithCounts(counts: {
    regressionCount?: number;
    improvementCount?: number;
    alertCount?: number;
    alertSummaryIds?: number[];
  }) {
    mockUseSubtestRegressionCount.mockReturnValue({
      counts: {
        regressionCount: 0,
        improvementCount: 0,
        alertSummaryIds: [],
        ...counts,
      },
      isLoading: false,
    });
    const {
      testCompareData: [rowData],
    } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={rowData}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='mann-whitney-u'
        expandAll={false}
      />,
    );
  }

  it.each([
    { count: 1, label: '1 subtest alert' },
    { count: 9, label: '9 subtest alerts' },
  ])('displays "$label" for alertCount $count', async ({ count, label }) => {
    renderWithCounts({ alertCount: count });

    expect(await screen.findByText(label)).toBeInTheDocument();
  });

  it('shows no alert pill when no subtest alerted', async () => {
    renderWithCounts({ alertCount: 0, regressionCount: 2 });

    expect(
      await screen.findByText('2 subtest regressions'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/subtest alert/)).not.toBeInTheDocument();
  });

  it('renders to the left of the regression and improvement pills', async () => {
    renderWithCounts({
      regressionCount: 2,
      improvementCount: 1,
      alertCount: 3,
    });

    const pills = await screen.findAllByRole('link', { name: /subtest/ });
    expect(pills.map((pill) => pill.textContent)).toEqual([
      '3 subtest alerts',
      '2 subtest regressions',
      '1 subtest improvement',
    ]);
  });

  it('links to the subtests narrowed to the one summary that alerted', async () => {
    renderWithCounts({ alertCount: 3, alertSummaryIds: [54797] });

    const pill = await screen.findByRole('link', { name: '3 subtest alerts' });
    const url = new URL(
      pill.getAttribute('href') as string,
      'http://localhost',
    );
    expect(url.pathname).toBe('/subtests-compare-results');
    expect(url.searchParams.get('alertSummaryId')).toBe('54797');
    // The other parameters still have to reach the subtests page.
    expect(url.searchParams.get('baseParentSignature')).not.toBeNull();
  });

  it('leaves the link unnarrowed when the subtests alerted under several summaries', async () => {
    renderWithCounts({ alertCount: 4, alertSummaryIds: [54797, 54785] });

    const pill = await screen.findByRole('link', { name: '4 subtest alerts' });
    const url = new URL(
      pill.getAttribute('href') as string,
      'http://localhost',
    );
    // One id can't stand for both, and naming one would hide the other's rows.
    expect(url.searchParams.has('alertSummaryId')).toBe(false);
  });

  it('uses the themed alert colour, not an unresolved token', async () => {
    renderWithCounts({ alertCount: 1 });

    const pill = await screen.findByText('1 subtest alert');
    // Colors.Background600. A mistyped theme path ('status.alerts') renders
    // rgba(0, 0, 0, 0) rather than throwing, so assert the exact value.
    expect(getComputedStyle(pill).backgroundColor).toBe('rgb(255, 244, 217)');
  });
});

describe('Alert summary id pill', () => {
  function renderWithAlerts(alerts: CompareResultsItem['alerts']) {
    const {
      testCompareData: [rowData],
    } = getTestData();

    renderWithRoute(
      <RevisionRow
        result={{ ...rowData, alerts }}
        view={compareView}
        gridTemplateColumns='none'
        replicates={false}
        testVersion='student-t'
        expandAll={false}
      />,
    );
  }

  // The expand cell carries the row's right-hand background, so it has to
  // span every row the grid has. While the subtests load, a row with its own
  // alert has three: the data row, the loading message and the badge strip.
  it('covers the badge strip while the subtests are still loading', async () => {
    mockUseSubtestRegressionCount.mockReturnValue({
      counts: null,
      isLoading: true,
    });
    renderWithAlerts([{ id: 227893, summary_id: 49145 }]);

    expect(await screen.findByText(/Fetching subtests/)).toBeInTheDocument();
    expect(screen.getByText('#49145')).toBeInTheDocument();
    const expandCell = screen.getByTestId('expand-revision-button')
      .parentElement as HTMLElement;
    // span 2 here left the strip's last column uncovered, showing the row
    // background through on the right.
    expect(getComputedStyle(expandCell).gridRow).toBe('span 3');
  });

  it('spans only the rows that exist once loading finishes', async () => {
    mockUseSubtestRegressionCount.mockReturnValue({
      counts: null,
      isLoading: false,
    });
    renderWithAlerts([{ id: 227893, summary_id: 49145 }]);

    await screen.findByText('#49145');
    const expandCell = screen.getByTestId('expand-revision-button')
      .parentElement as HTMLElement;
    expect(getComputedStyle(expandCell).gridRow).toBe('span 2');
  });

  it.each([
    ['absent', undefined],
    ['null', null],
    ['empty', []],
  ])('renders nothing when alerts are %s', async (_label, alerts) => {
    renderWithAlerts(alerts);

    expect(await screen.findByRole('row')).toBeInTheDocument();
    expect(screen.queryByTestId('alert-summary-badge')).not.toBeInTheDocument();
  });

  it('renders no stray "0" when a row has an empty alerts array', async () => {
    // `{alerts?.length && ...}` would render the 0 as text. Most rows come
    // back from Treeherder with alerts: [], so this hit nearly every row.
    mockUseSubtestRegressionCount.mockReturnValue({
      counts: null,
      isLoading: false,
    });
    renderWithAlerts([]);

    const row = await screen.findByRole('row');
    // A regex over textContent is no good here: the stray 0 lands next to the
    // run counts as "B:3N:30". Look for bare text children of the row instead.
    const strayText = [...row.childNodes].filter(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
    );
    expect(strayText).toEqual([]);
  });

  it('renders in the bottom strip, not inside a cell', async () => {
    renderWithAlerts([{ id: 227893, summary_id: 49145 }]);

    const badge = await screen.findByTestId('alert-summary-badge');
    expect(badge).toHaveTextContent('#49145');
    expect(badge.closest('[role="cell"]')).toBeNull();
    const strip = badge.closest('div')?.parentElement as HTMLElement;
    expect(getComputedStyle(strip).gridColumn).toBe('1 / -2');
    // Grey, like AgreementChip's neutral state — not the red/green pills.
    expect(getComputedStyle(badge).backgroundColor).toBe('rgba(0, 0, 0, 0.04)');
  });

  it('shares the strip with the subtest pills, sitting left of them', async () => {
    mockUseSubtestRegressionCount.mockReturnValue({
      counts: {
        regressionCount: 2,
        improvementCount: 0,
        alertCount: 0,
        alertSummaryIds: [],
      },
      isLoading: false,
    });
    renderWithAlerts([{ id: 227893, summary_id: 49145 }]);

    const badge = await screen.findByTestId('alert-summary-badge');
    const regression = await screen.findByText('2 subtest regressions');
    // Same strip.
    const strip = badge.closest('div')?.parentElement;
    expect(strip?.contains(regression)).toBe(true);
    // An auto end-margin keeps the ids left of the right-aligned pills.
    const group = badge.parentElement as HTMLElement;
    expect(getComputedStyle(group).marginInlineEnd).toBe('auto');
    // Indented to line up under the platform name.
    expect(getComputedStyle(group).marginInlineStart).toBe('27px');
  });

  it('spans the expand cell over both rows so the background does not leak', async () => {
    mockUseSubtestRegressionCount.mockReturnValue({
      counts: null,
      isLoading: false,
    });
    renderWithAlerts([{ id: 227893, summary_id: 49145 }]);

    // The last cell paints background.default; without the span, row 2's last
    // column is unpainted and the row background shows through.
    const expandCell = (
      await screen.findByTestId('expand-revision-button')
    ).closest('[role="cell"]') as HTMLElement;
    expect(getComputedStyle(expandCell).gridRow).toBe('span 2');
  });

  it('renders the strip for an alert-only row with no subtest counts', async () => {
    mockUseSubtestRegressionCount.mockReturnValue({
      counts: null,
      isLoading: false,
    });
    renderWithAlerts([{ id: 227893, summary_id: 49145 }]);

    expect(await screen.findByTestId('alert-summary-badge')).toHaveTextContent(
      '#49145',
    );
  });

  it('links to the alert summary on Perfherder', async () => {
    renderWithAlerts([{ id: 227893, summary_id: 49145 }]);

    const badge = await screen.findByTestId('alert-summary-badge');
    expect(badge).toHaveAttribute(
      'href',
      'https://treeherder.mozilla.org/perfherder/alerts?id=49145',
    );
    expect(badge).toHaveAttribute('target', '_blank');
    // noreferrer also implies noopener, so the new tab can't reach us.
    expect(badge).toHaveAttribute('rel', 'noreferrer');
  });

  it('deduplicates alerts sharing a summary', async () => {
    renderWithAlerts([
      { id: 278934, summary_id: 54799 },
      { id: 279308, summary_id: 54799 },
    ]);

    expect(await screen.findAllByTestId('alert-summary-badge')).toHaveLength(1);
  });

  it('renders one id per distinct summary', async () => {
    renderWithAlerts([
      { id: 1, summary_id: 49145 },
      { id: 2, summary_id: 54799 },
    ]);

    const badges = await screen.findAllByTestId('alert-summary-badge');
    expect(badges.map((badge) => badge.textContent)).toEqual([
      '#49145',
      '#54799',
    ]);
  });

  it('gives the id an accessible name', async () => {
    renderWithAlerts([{ id: 227893, summary_id: 49145 }]);

    expect(
      await screen.findByLabelText('Perfherder alert summary 49145'),
    ).toBeInTheDocument();
  });
});
