import fetchMock from '@fetch-mock/jest';
import userEvent from '@testing-library/user-event';

import { loader } from '../../components/CompareResults/subtestsLoader';
import { loader as subtestsOverTimeLoader } from '../../components/CompareResults/subtestsOverTimeLoader';
import SubtestsOverTimeResultsView from '../../components/CompareResults/SubtestsResults/SubtestsOverTimeResultsView';
import SubtestsResultsView from '../../components/CompareResults/SubtestsResults/SubtestsResultsView';
import { Strings } from '../../resources/Strings';
import type { CombinedResultsItemType } from '../../types/state';
import { TestVersion } from '../../types/types';
import { getLocationOrigin } from '../../utils/location';
import getTestData from '../utils/fixtures';
import {
  renderWithRouter,
  screen,
  enableAdvancedColumns,
  enableExpandedRowOptions,
} from '../utils/test-utils';

jest.mock('../../utils/location');
const mockedGetLocationOrigin = getLocationOrigin as jest.Mock;

// The Mann-Whitney-U expanded row hides its statistical components (stats
// table, warnings, effect size, modes) behind "Advanced options" by default.
// These tests assert on those components, so enable them everywhere here. This
// is a no-op for rows that aren't expanded and for the Student-T layout.
beforeEach(() => enableExpandedRowOptions());

const setup = ({
  element,
  route,
  search,
  subtestsResult,
}: {
  element: React.ReactElement;
  route: string;
  search: string;
  subtestsResult: CombinedResultsItemType[];
}): void => {
  // Mock fetch data
  fetchMock.get(
    'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
    subtestsResult,
  );

  // Check if the route indicates an "over time" comparison
  const isOverTimeComparison = route.includes(
    'subtests-compare-over-time-results',
  );

  // Render the component with routing
  renderWithRouter(element, {
    route,
    search,
    loader: isOverTimeComparison ? subtestsOverTimeLoader : loader,
  });
};

// This handy function parses the results page and returns an array of visible
// rows. It makes it easy to assert visible rows when filtering them in a
// user-friendly way without using snapshots.
function summarizeVisibleRows(testVersion?: TestVersion, advanced = false) {
  const rows = screen.getAllByRole('row');
  const result = [];
  for (const row of rows) {
    const subtestClass = '.subtests';
    const subtest = row.querySelector(subtestClass)?.textContent;
    if (!subtest) {
      continue;
    }
    const rowClasses =
      testVersion === 'mann-whitney-u'
        ? advanced
          ? ['.median-diff', '.delta', '.significance', '.effects']
          : ['.median-diff', '.status-hint', '.magnitude', '.significance']
        : ['.delta', '.confidence'];
    const rowString = rowClasses
      .map((selector) => {
        const cell = row.querySelector(selector);
        if (!cell) return undefined;
        // Strip icon <title> text (e.g. the median-diff normality warning).
        const clone = cell.cloneNode(true) as HTMLElement;
        clone.querySelectorAll('svg').forEach((svg) => svg.remove());
        return clone.textContent?.trim();
      })
      .join(', ');
    result.push(`${subtest}: ${rowString}`);
  }
  return result;
}

function expectParameterToHaveValue(parameter: string, expectedValue: string) {
  const searchParams = new URLSearchParams(window.location.search);
  const currentValue = searchParams.get(parameter);
  expect(currentValue).toEqual(expectedValue);
}

describe('SubtestsResultsView Component Tests', () => {
  it('should render the subtests results view and match snapshot', async () => {
    const { subtestsResult } = getTestData();
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487',
      subtestsResult,
    });

    await screen.findByText('dhtml.html');
    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(await screen.findByText('All results')).toBeInTheDocument();
    expect(document.body).toMatchSnapshot();
  });

  it('Should show the better-direction label once in the subtests header', async () => {
    const { subtestsResult } = getTestData();
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487',
      subtestsResult,
    });

    // The mock data is `lower_is_better: true`, and direction is a property of
    // the parent suite, so the label is shown once in the header rather than
    // repeated on every subtest row.
    const labels = await screen.findAllByText('Lower is better');
    expect(labels).toHaveLength(1);
  });

  it('should render the subtests results view with mann-whitney-u testVersions in url', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { subtestsMannWhitneyResult } = getTestData();
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u',
      subtestsResult: subtestsMannWhitneyResult,
    });

    const expandRowButton = await screen.findAllByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton[0]);
    expect(
      await screen.findByText(/Goodness of Fit Test/i),
    ).toBeInTheDocument();

    await user.click(expandRowButton[1]);
    const openedSubtests = await screen.findAllByText(/Normality Test/i);
    expect(openedSubtests).toHaveLength(2);
  });

  it('should request authorization code when "Retrigger" button is clicked', async () => {
    const { subtestsResult } = getTestData();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    const mockedWindowAlert = jest.spyOn(window, 'alert').mockImplementation();
    const mockedWindowOpen = jest.spyOn(window, 'open').mockImplementation();

    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487',
      subtestsResult,
    });

    const retriggerButton = await screen.findByRole('button', {
      name: 'Retrigger test',
    });

    // Test no clientId configured should alert
    mockedGetLocationOrigin.mockImplementation(() => 'http://test.com');
    await user.click(retriggerButton);
    expect(mockedWindowAlert).toHaveBeenCalledWith(
      'No clientId is configured for origin http://test.com, sorry!',
    );

    // Test requesting an authorization code from Taskcluster production URL
    mockedGetLocationOrigin.mockImplementation(() => 'http://localhost:3000');
    await user.click(retriggerButton);
    await user.click(await screen.findByRole('button', { name: /Sign in/ }));

    let windowOpenUrlString = mockedWindowOpen.mock.lastCall![0] as string;
    let windowOpenUrl = new URL(windowOpenUrlString);
    expect(sessionStorage.requestState).toBe(
      windowOpenUrl.searchParams.get('state'),
    );
    expect(sessionStorage.taskclusterUrl).toBe(windowOpenUrl.origin);

    // Test requesting an authorization code from Taskcluster staging URL
    window.location.hash = 'taskcluster-staging';
    await user.click(retriggerButton);
    windowOpenUrlString = mockedWindowOpen.mock.lastCall![0] as string;
    windowOpenUrl = new URL(windowOpenUrlString);
    expect(sessionStorage.requestState).toBe(
      windowOpenUrl.searchParams.get('state'),
    );
    expect(sessionStorage.taskclusterUrl).toBe(windowOpenUrl.origin);
  });

  it('should make blobUrl available when "Download JSON" button is clicked', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    const createObjectURLMock = jest.fn().mockReturnValue('blob:');
    global.URL.createObjectURL = createObjectURLMock;
    const revokeObjectURLMock = jest.fn();
    global.URL.revokeObjectURL = revokeObjectURLMock;

    // Render the component
    const { subtestsResult } = getTestData();
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487',
      subtestsResult,
    });

    const button = await screen.findByText('Download JSON');
    await user.click(button);

    expect(createObjectURLMock).toHaveBeenCalled();
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:');
  });

  it('Display message for not finding results', async () => {
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487',
      subtestsResult: [],
    });
    expect(await screen.findByText(/No results found/)).toBeInTheDocument();
  });

  describe('table sorting', () => {
    async function setupForSorting({
      extraParameters,
    }: Partial<{
      extraParameters: string;
    }> = {}) {
      let searchParameters =
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487&test_version=student-t';
      if (extraParameters) {
        searchParameters += '&' + extraParameters;
      }

      // Render the component
      const { subtestsResult } = getTestData();
      setup({
        element: (
          <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
        ),
        route: '/subtests-compare-results/',
        search: searchParameters,
        subtestsResult,
      });
      await screen.findByText('dhtml.html');
    }

    it('can sort the table and persist the information to the URL', async () => {
      await setupForSorting();
      // Initial view (alphabetical ordered, even if "sort by subtests" isn't specified
      expect(summarizeVisibleRows()).toEqual([
        'browser.html: -1.43 %, Low',
        'dhtml.html: +1.14 %, Low',
        'improvement.html: -1.44 %, Low',
        'regression.html: +1.04 %, High',
        'tablemutation.html: +0.98 %, Low',
      ]);

      // Sort by Delta
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const deltaButton = screen.getByRole('button', { name: /Delta/ });
      expect(deltaButton).toMatchSnapshot();
      expect(window.location.search).not.toContain('sort=');
      // Sort descending
      await user.click(deltaButton);
      expect(summarizeVisibleRows()).toEqual([
        'improvement.html: -1.44 %, Low',
        'browser.html: -1.43 %, Low',
        'dhtml.html: +1.14 %, Low',
        'regression.html: +1.04 %, High',
        'tablemutation.html: +0.98 %, Low',
      ]);
      // It should have the "descending" SVG.
      expect(deltaButton).toMatchSnapshot();
      // It should be persisted in the URL
      expectParameterToHaveValue('sort', 'delta|desc');

      // Sort ascending
      await user.click(deltaButton);
      expect(summarizeVisibleRows()).toEqual([
        'tablemutation.html: +0.98 %, Low',
        'regression.html: +1.04 %, High',
        'dhtml.html: +1.14 %, Low',
        'browser.html: -1.43 %, Low',
        'improvement.html: -1.44 %, Low',
      ]);
      // It should have the "ascending" SVG.
      expect(deltaButton).toMatchSnapshot();
      // It should be persisted in the URL
      expectParameterToHaveValue('sort', 'delta|asc');

      // Sort by Confidence descending
      const confidenceButton = screen.getByRole('button', {
        name: /Confidence.*sort/,
      });
      await user.click(confidenceButton);
      expect(summarizeVisibleRows()).toEqual([
        'regression.html: +1.04 %, High',
        'improvement.html: -1.44 %, Low',
        'browser.html: -1.43 %, Low',
        'dhtml.html: +1.14 %, Low',
        'tablemutation.html: +0.98 %, Low',
      ]);
      // It should have the "no sort" SVG.
      expect(deltaButton).toMatchSnapshot();
      // It should have the "descending" SVG.
      expect(confidenceButton).toMatchSnapshot();
      // It should be persisted in the URL
      expectParameterToHaveValue('sort', 'confidence|desc');

      // Sort by subtest name descending
      const subtestsButton = screen.getByRole('button', { name: /Subtests/ });
      await user.click(subtestsButton);
      expect(summarizeVisibleRows()).toEqual([
        'tablemutation.html: +0.98 %, Low',
        'regression.html: +1.04 %, High',
        'improvement.html: -1.44 %, Low',
        'dhtml.html: +1.14 %, Low',
        'browser.html: -1.43 %, Low',
      ]);
      // It should have the "no sort" SVG.
      expect(confidenceButton).toMatchSnapshot();
      // It should have the "descending" SVG.
      expect(subtestsButton).toMatchSnapshot();
      // It should be persisted in the URL
      expectParameterToHaveValue('sort', 'subtests|desc');

      // Clicking twice more should reset the URL.
      await user.click(subtestsButton);
      await user.click(subtestsButton);
      expect(window.location.search).not.toContain('sort=');
    });

    it('initializes the sort from the URL at load time for an ascending sort', async () => {
      await setupForSorting({ extraParameters: 'sort=delta|asc' });
      await screen.findByText('dhtml.html');
      expect(summarizeVisibleRows()).toEqual([
        'tablemutation.html: +0.98 %, Low',
        'regression.html: +1.04 %, High',
        'dhtml.html: +1.14 %, Low',
        'browser.html: -1.43 %, Low',
        'improvement.html: -1.44 %, Low',
      ]);
      // It should have the "ascending" SVG.
      expect(screen.getByRole('button', { name: /Delta/ })).toMatchSnapshot();
    });

    it('initializes the sort from the URL at load time for an implicit descending sort', async () => {
      await setupForSorting({ extraParameters: 'sort=delta' });
      await screen.findByText('dhtml.html');
      expect(summarizeVisibleRows()).toEqual([
        'improvement.html: -1.44 %, Low',
        'browser.html: -1.43 %, Low',
        'dhtml.html: +1.14 %, Low',
        'regression.html: +1.04 %, High',
        'tablemutation.html: +0.98 %, Low',
      ]);
      // It should have the "descending" SVG.
      expect(screen.getByRole('button', { name: /Delta/ })).toMatchSnapshot();
    });

    it('initializes the sort from the URL at load time for a descending sort', async () => {
      await setupForSorting({ extraParameters: 'sort=delta|desc' });
      expect(summarizeVisibleRows()).toEqual([
        'improvement.html: -1.44 %, Low',
        'browser.html: -1.43 %, Low',
        'dhtml.html: +1.14 %, Low',
        'regression.html: +1.04 %, High',
        'tablemutation.html: +0.98 %, Low',
      ]);
      // It should have the "descending" SVG.
      expect(screen.getByRole('button', { name: /Delta/ })).toMatchSnapshot();
    });
  });
});

describe('SubtestsViewCompareOverTime Component Tests', () => {
  it('should render the subtests over time results view and match snapshot', async () => {
    const { subtestsResult } = getTestData();
    setup({
      element: (
        <SubtestsOverTimeResultsView
          title={Strings.metaData.pageTitle.subtests}
        />
      ),
      route: '/subtests-compare-over-time-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&selectedTimeRange=86400&baseParentSignature=4774487&newParentSignature=4774487',
      subtestsResult,
    });

    await screen.findByText('dhtml.html');
    expect(document.body).toMatchSnapshot();
  });

  it('renders correctly when backend returns MannWhitneyResultsItem[] for mann-whitney-u test_version', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { subtestsMannWhitneyResult } = getTestData();

    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u',
      subtestsResult: subtestsMannWhitneyResult,
    });

    // Expand first row to expose mann-whitney details
    const expandRowButton = await screen.findAllByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton[0]);

    expect(
      await screen.findByText(/Goodness of Fit Test/i),
    ).toBeInTheDocument();
  });

  it('renders over-time view when backend returns MannWhitneyResultsItem[]', async () => {
    const { subtestsMannWhitneyResult } = getTestData();

    setup({
      element: (
        <SubtestsOverTimeResultsView
          title={Strings.metaData.pageTitle.subtests}
        />
      ),
      route: '/subtests-compare-over-time-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&selectedTimeRange=86400&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u',
      subtestsResult: subtestsMannWhitneyResult,
    });

    await screen.findByText('dhtml.html');
    expect(document.body).toMatchSnapshot();
  });
});

describe('SubtestsResultsView Component Tests for mann-whitney-u testVersion', () => {
  it('should render the subtests results view with mann-whitney-u testVersions in url', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { subtestsMannWhitneyResult } = getTestData();
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u',
      subtestsResult: subtestsMannWhitneyResult,
    });

    const expandRowButton = await screen.findAllByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton[0]);
    expect(
      await screen.findByText(/Goodness of Fit Test/i),
    ).toBeInTheDocument();

    await user.click(expandRowButton[1]);
    const openedSubtests = await screen.findAllByText(/Normality Test/i);
    expect(openedSubtests).toHaveLength(2);
  });

  it('should make blobUrl available when "Download JSON" button is clicked', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    const createObjectURLMock = jest.fn().mockReturnValue('blob:');
    global.URL.createObjectURL = createObjectURLMock;
    const revokeObjectURLMock = jest.fn();
    global.URL.revokeObjectURL = revokeObjectURLMock;

    // Render the component
    const { subtestsMannWhitneyResult } = getTestData();
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u',
      subtestsResult: subtestsMannWhitneyResult,
    });

    const button = await screen.findByText('Download JSON');
    await user.click(button);

    expect(createObjectURLMock).toHaveBeenCalled();
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:');
  });

  describe('table sorting', () => {
    // These sort by CD and Significance, which are advanced-only columns.
    beforeEach(() => {
      enableAdvancedColumns();
    });

    async function setupForSorting({
      extraParameters,
    }: Partial<{
      extraParameters: string;
    }> = {}) {
      let searchParameters =
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u';
      if (extraParameters) {
        searchParameters += '&' + extraParameters;
      }

      // Render the component
      const { subtestsMannWhitneyResult } = getTestData();
      setup({
        element: (
          <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
        ),
        route: '/subtests-compare-results/',
        search: searchParameters,
        subtestsResult: subtestsMannWhitneyResult,
      });
      await screen.findByText('dhtml.html');
    }

    it('can sort the table and persist the information to the URL of mann-whitney-u values', async () => {
      await setupForSorting();
      // Initial view (alphabetical ordered, even if "sort by subtests" isn't specified
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
        'regression.html: +1.14%, 0.12, Real, 25.00%',
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
      ]);

      // Sort by Delta
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const deltaButton = screen.getByRole('button', { name: /CD/ });
      expect(deltaButton).toMatchSnapshot();
      expect(window.location.search).not.toContain('sort=');
      // Sort descending
      await user.click(deltaButton);
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'regression.html: +1.14%, 0.12, Real, 25.00%',
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
      ]);

      // It should have the "descending" SVG.
      expect(deltaButton).toMatchSnapshot();
      // It should be persisted in the URL
      expectParameterToHaveValue('sort', 'delta|desc');

      // Sort ascending
      await user.click(deltaButton);
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
        'regression.html: +1.14%, 0.12, Real, 25.00%',
      ]);
      // It should have the "ascending" SVG.
      expect(deltaButton).toMatchSnapshot();
      // It should be persisted in the URL
      expectParameterToHaveValue('sort', 'delta|asc');

      // Sort by Significance descending
      const significanceButton = screen.getByRole('button', {
        name: /Sig.*sort/,
      });
      await user.click(significanceButton);
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'regression.html: +1.14%, 0.12, Real, 25.00%',
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
      ]);
      // It should have the "no sort" SVG.
      expect(deltaButton).toMatchSnapshot();
      // It should have the "descending" SVG.
      expect(significanceButton).toMatchSnapshot();
      // It should be persisted in the URL
      expectParameterToHaveValue('sort', 'significance|desc');

      // Sort by Significance ascending
      await user.click(significanceButton);
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
        'regression.html: +1.14%, 0.12, Real, 25.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
      ]);
      expectParameterToHaveValue('sort', 'significance|asc');

      // Sort by Effect Size descending
      const effectButton = screen.getByRole('button', {
        name: /CLES.*sort/,
      });
      await user.click(effectButton);
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
        'regression.html: +1.14%, 0.12, Real, 25.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
      ]);

      // It should have the "descending" SVG.
      expect(effectButton).toMatchSnapshot();
      // It should be persisted in the URL
      expectParameterToHaveValue('sort', 'effects|desc');

      // Sort by Effect Size ascending
      await user.click(effectButton);
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'regression.html: +1.14%, 0.12, Real, 25.00%',
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
      ]);
      expectParameterToHaveValue('sort', 'effects|asc');
    });

    it('initializes the sort from the URL at load time for an ascending sort', async () => {
      await setupForSorting({ extraParameters: 'sort=delta|asc' });
      await screen.findByText('dhtml.html');
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
        'regression.html: +1.14%, 0.12, Real, 25.00%',
      ]);
      // It should have the "ascending" SVG.
      expect(screen.getByRole('button', { name: /CD/ })).toMatchSnapshot();
    });

    it('initializes the sort from the URL at load time for an implicit descending sort', async () => {
      await setupForSorting({ extraParameters: 'sort=delta' });
      await screen.findByText('dhtml.html');
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'regression.html: +1.14%, 0.12, Real, 25.00%',
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
      ]);
      // It should have the "descending" SVG.
      expect(screen.getByRole('button', { name: /CD/ })).toMatchSnapshot();
    });

    it('initializes the sort from the URL at load time for a descending sort', async () => {
      await setupForSorting({ extraParameters: 'sort=delta|desc' });
      expect(summarizeVisibleRows('mann-whitney-u', true)).toEqual([
        'regression.html: +1.14%, 0.12, Real, 25.00%',
        'improvement.html: +1.14%, -0.05, Real, 50.00%',
        'browser.html: +1.14%, -0.04, Noise, 15.00%',
        'dhtml.html: +1.14%, 0.02, Real, 60.00%',
        'tablemutation.html: +0.98%, 0.01, -, 45.00%',
      ]);
      // It should have the "descending" SVG.
      expect(screen.getByRole('button', { name: /CD/ })).toMatchSnapshot();
    });
  });
});

describe('SubtestsViewCompareOverTime Component Tests in mann-whitney-u testVersion', () => {
  it('should render the subtests over time results view and match snapshot', async () => {
    const { subtestsMannWhitneyResult } = getTestData();
    setup({
      element: (
        <SubtestsOverTimeResultsView
          title={Strings.metaData.pageTitle.subtests}
        />
      ),
      route: '/subtests-compare-over-time-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&selectedTimeRange=86400&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u',
      subtestsResult: subtestsMannWhitneyResult,
    });

    await screen.findByText('dhtml.html');
    expect(document.body).toMatchSnapshot();
  });

  it('renders correctly when backend returns MannWhitneyResultsItem[] for mann-whitney-u test_version', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { subtestsMannWhitneyResult } = getTestData();

    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u',
      subtestsResult: subtestsMannWhitneyResult,
    });

    // Expand first row to expose mann-whitney details
    const expandRowButton = await screen.findAllByTestId(/ExpandMoreIcon/);
    await user.click(expandRowButton[0]);

    expect(
      await screen.findByText(/Goodness of Fit Test/i),
    ).toBeInTheDocument();
  });

  it('renders over-time view when backend returns MannWhitneyResultsItem[]', async () => {
    const { subtestsMannWhitneyResult } = getTestData();

    setup({
      element: (
        <SubtestsOverTimeResultsView
          title={Strings.metaData.pageTitle.subtests}
        />
      ),
      route: '/subtests-compare-over-time-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&selectedTimeRange=86400&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u',
      subtestsResult: subtestsMannWhitneyResult,
    });

    await screen.findByText('dhtml.html');
    expect(document.body).toMatchSnapshot();
  });
});

describe('Advanced options carry-over between results and subtests', () => {
  const mannWhitneySearch =
    '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487&test_version=mann-whitney-u';

  // Start from the simplified view rather than the file-wide "all expanded-row
  // options on" default, so only what each test selects is in play.
  beforeEach(() => enableExpandedRowOptions({}));

  it('opens with the selection from the results page link', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { subtestsMannWhitneyResult } = getTestData();
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search: `${mannWhitneySearch}&advanced_columns=significance&advanced_expanded=stats_table`,
      subtestsResult: subtestsMannWhitneyResult,
    });
    await screen.findByText('dhtml.html');

    expect(
      screen.getByTestId('table-header').querySelector('.significance-header'),
    ).toBeTruthy();

    await user.click(
      screen.getByRole('combobox', { name: 'Advanced options' }),
    );
    expect(
      screen.getByRole('option', { name: 'Significance' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('option', { name: 'Statistics table' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: 'CLES' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });

  it.each([
    { extra: '&advanced_columns=', expectCles: false },
    { extra: '', expectCles: true },
  ])(
    'resolves the cookie against the URL (extra params: "$extra")',
    async ({ extra, expectCles }) => {
      document.cookie = 'perfcompare_advanced_columns=cles; path=/';
      const { subtestsMannWhitneyResult } = getTestData();
      setup({
        element: (
          <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
        ),
        route: '/subtests-compare-results/',
        search: `${mannWhitneySearch}${extra}`,
        subtestsResult: subtestsMannWhitneyResult,
      });
      await screen.findByText('dhtml.html');

      expect(
        Boolean(
          screen.getByTestId('table-header').querySelector('.effects-header'),
        ),
      ).toBe(expectCles);
    },
  );

  it('applies the remembered sort of a cookie-restored column', async () => {
    document.cookie = 'perfcompare_advanced_columns=significance; path=/';
    document.cookie = 'perfcompare_sort=significance|asc; path=/';
    const { subtestsMannWhitneyResult } = getTestData();
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search: mannWhitneySearch,
      subtestsResult: subtestsMannWhitneyResult,
    });
    await screen.findByText('dhtml.html');

    expect(
      screen.getByRole('button', {
        name: /Significance.*Currently sorted by this column/,
      }),
    ).toBeInTheDocument();
    expectParameterToHaveValue('sort', 'significance|asc');
  });

  it.each([
    {
      name: 'compare with base',
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search: mannWhitneySearch,
      resultsPath: '/compare-results',
      dataPoints: null,
    },
    {
      name: 'compare over time',
      element: (
        <SubtestsOverTimeResultsView
          title={Strings.metaData.pageTitle.subtests}
        />
      ),
      route: '/subtests-compare-over-time-results/',
      search: `${mannWhitneySearch}&selectedTimeRange=86400&numberOfDataPoints=25`,
      resultsPath: '/compare-over-time-results',
      dataPoints: '25',
    },
  ])(
    'carries the selection back in the "All results" link ($name)',
    async ({ element, route, search, resultsPath, dataPoints }) => {
      const user = userEvent.setup({
        advanceTimers: jest.advanceTimersByTime,
      });
      const { subtestsMannWhitneyResult } = getTestData();
      setup({
        element,
        route,
        search,
        subtestsResult: subtestsMannWhitneyResult,
      });
      await screen.findByText('dhtml.html');

      const allResultsLink = () =>
        new URL(
          screen
            .getByRole('link', { name: 'All results' })
            .getAttribute('href') as string,
          'http://localhost',
        );
      expect(allResultsLink().pathname).toBe(resultsPath);
      expect(allResultsLink().searchParams.get('advanced_columns')).toBe('');
      expect(allResultsLink().searchParams.get('advanced_expanded')).toBe('');
      // The number of data points is only forwarded for the over time view.
      expect(allResultsLink().searchParams.get('numberOfDataPoints')).toBe(
        dataPoints,
      );

      await user.click(
        screen.getByRole('combobox', { name: 'Advanced options' }),
      );
      await user.click(screen.getByRole('option', { name: 'CLES' }));
      await user.click(screen.getByRole('option', { name: 'Data warnings' }));
      await user.keyboard('{Escape}');

      expect(allResultsLink().searchParams.get('advanced_columns')).toBe(
        'cles',
      );
      expect(allResultsLink().searchParams.get('advanced_expanded')).toBe(
        'warnings',
      );
    },
  );
});

describe('cookie persistence vs. shareable URLs (subtests)', () => {
  it('keeps the initialized marker and seeded filters after a search-term change', async () => {
    // Regression test: the subtests search handler must build its URL write
    // from the live URL, otherwise the cookie-seeded filter/sort and the
    // `initialized` marker (written out-of-band on mount) get clobbered.
    document.cookie = 'perfcompare_filter_status=regression; path=/';
    const { subtestsResult } = getTestData();
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search:
        '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487&test_version=student-t',
      subtestsResult,
    });

    // Wait on filter-independent page chrome (the regression filter may hide
    // every row, so don't key on a specific subtest).
    await screen.findByText('All results');

    // Seeded from the cookie and marked initialized on mount.
    const seeded = new URLSearchParams(window.location.search);
    expect(seeded.get('filter_status')).toBe('regression');
    expect(seeded.get('initialized')).toBe('1');

    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    // Submit with Enter so the write happens immediately (bypasses the input's
    // debounce, which fake timers don't flush after typing).
    await user.type(
      screen.getByPlaceholderText('Filter results'),
      'dhtml{Enter}',
    );

    // The search term is written, and the out-of-band params survive.
    const params = new URLSearchParams(window.location.search);
    expect(params.get('search')).toBe('dhtml');
    expect(params.get('initialized')).toBe('1');
    expect(params.get('filter_status')).toBe('regression');
  });
});

describe('Show Alerting Tests in the subtests view', () => {
  const SEARCH =
    '?baseRev=f49863193c13c1def4db2dd3ea9c5d6bd9d517a7&baseRepo=mozilla-central&newRev=2cb6128d7dca8c9a9266b3505d64d55ac1bcc8a8&newRepo=mozilla-central&framework=1&baseParentSignature=4774487&newParentSignature=4774487';

  // Only the first subtest alerts, and on summary 49145.
  function dataWithOneAlertingSubtest() {
    const { subtestsResult } = getTestData();
    const [first, ...rest] = subtestsResult;
    return [
      { ...first, alerts: [{ id: 227893, summary_id: 49145 }] },
      ...rest.map((row) => ({ ...row, alerts: [] })),
    ];
  }

  function render(search = SEARCH) {
    setup({
      element: (
        <SubtestsResultsView title={Strings.metaData.pageTitle.subtests} />
      ),
      route: '/subtests-compare-results/',
      search,
      subtestsResult: dataWithOneAlertingSubtest(),
    });
  }

  // The filter itself is covered on the results page and in alertFilter.test.ts;
  // these two only check this page's own wiring of the shared hook.
  it('is not offered without a usable id in the URL', async () => {
    render();
    await screen.findByText('dhtml.html');

    expect(
      screen.queryByRole('checkbox', { name: 'Show Alerting Tests' }),
    ).not.toBeInTheDocument();
    expect(summarizeVisibleRows().length).toBeGreaterThan(1);
  });

  it('starts checked and narrowed when the URL names a summary', async () => {
    render(`${SEARCH}&alertSummaryId=49145`);
    await screen.findByText('dhtml.html');

    expect(
      screen.getByRole('checkbox', { name: 'Show Alerting Tests' }),
    ).toBeChecked();
    expect(summarizeVisibleRows()).toHaveLength(1);
  });
});
