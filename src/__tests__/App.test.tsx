import fetchMock from '@fetch-mock/jest';
import userEvent from '@testing-library/user-event';

import App, { router } from '../components/App';
import getTestData from './utils/fixtures';
import { act, render, screen, within } from './utils/test-utils';

describe('App', () => {
  beforeEach(() => {
    const { testData } = getTestData();
    fetchMock.get('begin:https://treeherder.mozilla.org/api/project/', {
      results: [testData[0]],
    });
  });

  async function waitForAllFetches() {
    await act(async () => await fetchMock.callHistory.flush());
  }

  test('Should render search view on default route', async () => {
    render(<App />);

    // Title appears
    const title = await screen.findByRole('heading', { level: 1 });
    expect(title).toHaveTextContent('PerfCompare');

    // The Tagline text appears
    const taglineText = await screen.findByText(
      /Analyze results of performance tests to detect regressions and identify opportunities for improvement./i,
    );
    expect(taglineText).toBeInTheDocument();
    await waitForAllFetches();
  });

  test('Should display a link to the Docs with the correct tooltip', async () => {
    render(<App />);

    const link = await screen.findByRole('link', {
      name: 'Docs',
    });
    expect(link).toHaveAttribute(
      'href',
      'https://firefox-source-docs.mozilla.org/testing/perfdocs/perfcompare.html',
    );
    expect(link).toHaveAttribute('title', 'View the documentation');
    await waitForAllFetches();
  });

  test('Should display a link to the GitHub repo with the correct tooltip', async () => {
    render(<App />);
    const link = await screen.findByRole('link', {
      name: 'Source',
    });
    expect(link).toHaveAttribute(
      'href',
      'https://github.com/mozilla/perfcompare',
    );
    expect(link).toHaveAttribute('title', 'View the source code on GitHub');
    await waitForAllFetches();
  });

  test('Should display PerfCompare Matrix channel link with the correct tooltip', async () => {
    render(<App />);
    const link = await screen.findByRole('link', {
      name: 'Matrix',
    });
    expect(link).toHaveAttribute(
      'href',
      'https://matrix.to/#/#perfcompare:mozilla.org',
    );
    expect(link).toHaveAttribute('title', 'Chat with us on Matrix');
    await waitForAllFetches();
  });

  test('Should display the correct link to file a new bug on Bugzilla with the correct tooltip', async () => {
    render(<App />);
    const link = await screen.findByRole('link', {
      name: 'Bugzilla',
    });
    expect(link).toHaveAttribute(
      'href',
      'https://bugzilla.mozilla.org/enter_bug.cgi?product=Testing&component=PerfCompare&status_whiteboard=[pcf]',
    );
    expect(link).toHaveAttribute('title', 'Report an issue on Bugzilla');
    await waitForAllFetches();
  });

  test('Should switch between dark mode and light mode on toggle', async () => {
    // set delay to null to prevent test time-out due to useFakeTimers
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

    render(<App />);

    const darkModeButton = screen.getByRole('switch', {
      name: /Dark mode switch/,
    });

    await user.click(darkModeButton);
    expect(screen.getByLabelText('Switch to Light mode')).toBeInTheDocument();

    await user.click(darkModeButton);
    expect(
      screen.queryByLabelText('Switch to Light mode'),
    ).not.toBeInTheDocument();
  });

  describe('CompareResults or CompareOverTime loader', () => {
    it('Should display a banner when the treeherder request fails with an error 500', async () => {
      // Silence console.error for a better console output. We'll check its result later.
      jest.spyOn(console, 'error').mockImplementation(() => {});
      fetchMock.get(
        'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
        500,
      );

      await router.navigate(
        '/compare-results/?baseRev=spam&baseRepo=mozilla-central&framework=2',
      );
      render(<App />);

      const banner = await screen.findByTestId('failed-frameworks-banner');
      expect(
        within(banner).getByText(/Unable to load the following frameworks:/),
      ).toBeInTheDocument();
      expect(within(banner).getByText('build_metrics')).toBeInTheDocument();
      expect(
        within(banner).getByText(/Please try again later./),
      ).toBeInTheDocument();
      expect(console.error).not.toHaveBeenCalledWith(
        new Error(
          'Error when requesting treeherder: (500) Internal Server Error',
        ),
      );
      expect(document.body).toMatchSnapshot();
    });

    it('Should display a banner when the treeherder request fails with an error 400', async () => {
      // Silence console.error for a better console output. We'll check its result later.
      jest.spyOn(console, 'error').mockImplementation(() => {});
      fetchMock.get(
        'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
        {
          status: 400,
          body: 'Treeherder request error',
        },
      );

      await router.navigate(
        '/compare-results/?baseRev=spam&baseRepo=mozilla-central&framework=2',
      );
      render(<App />);

      const banner = await screen.findByTestId('failed-frameworks-banner');
      expect(within(banner).getByText('build_metrics')).toBeInTheDocument();
      expect(console.error).not.toHaveBeenCalledWith(
        new Error('Error when requesting treeherder: Treeherder request error'),
      );
      expect(document.body).toMatchSnapshot();
    });

    it('Should display a banner for compare over time when the treeherder request fails with an error 400', async () => {
      // Silence console.error for a better console output. We'll check its result later.
      jest.spyOn(console, 'error').mockImplementation(() => {});
      fetchMock.get(
        'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
        {
          status: 400,
          body: 'Treeherder request error',
        },
      );

      await router.navigate(
        '/compare-over-time-results?baseRepo=try&selectedTimeRange=86400&newRev=try&newRepo=try&framework=1',
      );
      render(<App />);

      const banner = await screen.findByTestId('failed-frameworks-banner');
      expect(within(banner).getByText('talos')).toBeInTheDocument();
      expect(document.body).toMatchSnapshot();
    });

    it('Should only list the failed framework in the banner and keep the other results', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const { testCompareData } = getTestData();
      fetchMock.get(
        'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
        ({ url: urlAsString }) => {
          const framework = new URL(urlAsString).searchParams.get('framework');
          return framework === '1' ? testCompareData : 500;
        },
      );

      await router.navigate(
        '/compare-results/?baseRev=spam&baseRepo=mozilla-central&framework=1&framework=2',
      );
      render(<App />);

      const banner = await screen.findByTestId('failed-frameworks-banner');
      expect(within(banner).getByText('build_metrics')).toBeInTheDocument();
      expect(within(banner).queryByText('talos')).not.toBeInTheDocument();

      // The results of the framework that loaded are still displayed.
      expect(await screen.findByText('a11yr')).toBeInTheDocument();
      expect(document.body).toMatchSnapshot();
    });

    it('Should render an error page when the requested URL is invalid', async () => {
      // Silence console.error for a better console output. We'll check its result later.
      // If an expectation toHaveBeenCalledTimes fails, it might be easier to
      // remove the mockImplementation part to debug.
      jest.spyOn(console, 'error').mockImplementation(() => {});

      // Error 1: no baseRev
      await router.navigate('/compare-results/');
      render(<App />);
      expect(await screen.findByText(/baseRev/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error('The parameter baseRev is missing.'),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 2: no baseRepo
      await act(() => router.navigate('/compare-results/?baseRev=spam'));
      expect(await screen.findByText(/baseRepo/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error('The parameter baseRepo is missing.'),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 2b: no baseRepo compare over time
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?newRev=foo&newRepo=try&newRepo=mozilla-central',
        ),
      );
      expect(await screen.findByText(/baseRepo/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error('The parameter baseRepo is missing.'),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 3: not the same amount of newRevs and newRepos
      await act(() =>
        router.navigate(
          '/compare-results/?baseRev=spam&baseRepo=try&newRev=foo&newRepo=try&newRepo=mozilla-central',
        ),
      );
      expect(await screen.findByText(/"newRepo"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          'There should be as many "newRepo" parameters as there are "newRev" parameters.',
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      //Error 3b: compare over time
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?baseRepo=try&newRev=foo&newRepo=try&newRepo=mozilla-central',
        ),
      );
      expect(await screen.findByText(/"newRepo"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          'There should be as many "newRepo" parameters as there are "newRev" parameters.',
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 4: unknown baseRepo value
      await act(() =>
        router.navigate('/compare-results/?baseRev=spam&baseRepo=UNKNOWN'),
      );
      expect(await screen.findByText(/"UNKNOWN"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          'The parameter baseRepo "UNKNOWN" should be one of mozilla-central, try, mozilla-beta, mozilla-release, autoland, fenix, firefox-dev.',
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 5: unknown newRepo value
      await act(() =>
        router.navigate(
          '/compare-results/?baseRev=spam&baseRepo=try&newRev=foo&newRepo=UNKNOWN',
        ),
      );
      expect(await screen.findByText(/"UNKNOWN"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          'Every parameter newRepo "UNKNOWN" should be one of mozilla-central, try, mozilla-beta, mozilla-release, autoland, fenix, firefox-dev.',
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 5b: compare over time
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?baseRepo=try&newRev=foo&newRepo=UNKNOWN',
        ),
      );
      expect(await screen.findByText(/"UNKNOWN"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          'Every parameter newRepo "UNKNOWN" should be one of mozilla-central, try, mozilla-beta, mozilla-release, autoland, fenix, firefox-dev.',
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 6:  interval value is missing
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?baseRepo=try&newRev=spam&newRepo=try',
        ),
      );
      expect(await screen.findByText(/interval/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(`The parameter interval is missing.`),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 7: invalid framework value
      await act(() =>
        router.navigate(
          '/compare-results/?baseRev=spam&baseRepo=try&framework=FOO',
        ),
      );
      expect(await screen.findByText(/"FOO"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          'The parameter framework should be a number, but it is "FOO".',
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 7b: compare over time
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?baseRepo=try&selectedTimeRange=86400&newRev=spam&newRepo=try&framework=FOO',
        ),
      );
      expect(await screen.findByText(/"FOO"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          'The parameter framework should be a number, but it is "FOO".',
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 8: unknown framework value
      await act(() =>
        router.navigate(
          '/compare-results/?baseRev=spam&baseRepo=try&framework=25',
        ),
      );
      expect(await screen.findByText(/"25"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(`The parameter framework isn't a valid value: "25".`),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 8b: compare over time
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?baseRepo=try&newRev=spam&newRepo=try&framework=25&selectedTimeRange=86400',
        ),
      );
      expect(await screen.findByText(/"25"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(`The parameter framework isn't a valid value: "25".`),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 9: invalid interval value
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?baseRepo=try&newRev=spam&newRepo=try&selectedTimeRange=FOO',
        ),
      );
      expect(await screen.findByText(/"FOO"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          `The parameter interval should be a number, but it is "FOO".`,
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 10: unknown interval value
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?baseRepo=try&newRev=spam&newRepo=try&selectedTimeRange=1000',
        ),
      );
      expect(await screen.findByText(/"1000"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(`The parameter interval isn't a valid value: "1000".`),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 11: invalid number of data points value
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?baseRepo=try&newRev=spam&newRepo=try&selectedTimeRange=86400&numberOfDataPoints=FOO',
        ),
      );
      expect(await screen.findByText(/"FOO"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          `The parameter numberOfDataPoints isn't a valid value: "FOO".`,
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();

      // Error 12: unknown number of data points value
      await act(() =>
        router.navigate(
          '/compare-over-time-results/?baseRepo=try&newRev=spam&newRepo=try&selectedTimeRange=86400&numberOfDataPoints=1000',
        ),
      );
      expect(await screen.findByText(/"1000"/)).toMatchSnapshot();
      expect(console.error).toHaveBeenCalledWith(
        new Error(
          `The parameter numberOfDataPoints isn't a valid value: "1000".`,
        ),
      );
      expect(console.error).toHaveBeenCalledTimes(1);
      (console.error as jest.Mock).mockClear();
    });

    it('Should default testVersion to mann-whitney-u when not provided in URL', async () => {
      const { testCompareMannWhitneyData } = getTestData();
      fetchMock.get(
        'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
        testCompareMannWhitneyData,
      );

      // Navigate without test_version parameter
      await router.navigate(
        '/compare-results/?baseRev=spam&baseRepo=try&framework=1',
      );
      render(<App />);

      // Wait for the page to load
      await screen.findByText('a11yr');

      // Verify a Mann-Whitney-U specific column is rendered — "Δ Median" is
      // unique to the Mann-Whitney strategy (Student-T uses "Delta"), so its
      // presence in the table header indicates the testVersion defaulted to
      // mann-whitney-u. Scope to the header since the "How to read the results"
      // panel also names it.
      const tableHeader = screen.getByTestId('table-header');
      expect(within(tableHeader).getByText('Δ Median')).toBeInTheDocument();

      // Verify the Stats Test Version dropdown shows Mann-Whitney-U as selected
      const testVersionDropdown = screen.getByRole('combobox', {
        name: 'Stats Test Version',
      });
      expect(testVersionDropdown).toHaveTextContent('Mann-Whitney-U');

      await waitForAllFetches();
    });

    it('Should request each framework separately when several framework params are provided', async () => {
      const { testCompareMannWhitneyData } = getTestData();
      fetchMock.get(
        'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
        ({ url: urlAsString }) => {
          const framework = new URL(urlAsString).searchParams.get('framework');
          return framework === '1' ? testCompareMannWhitneyData : [];
        },
      );

      await router.navigate(
        '/compare-results/?baseRev=spam&baseRepo=try&framework=1&framework=4',
      );
      render(<App />);

      // Wait for the results of the framework that returned data
      await screen.findByText('a11yr');
      await waitForAllFetches();

      const resultsCalls = fetchMock.callHistory
        .calls()
        .filter((call) => call.url.includes('/api/perfcompare/results/'));
      const requestedFrameworks = resultsCalls
        .map((call) => new URL(call.url).searchParams.get('framework'))
        .sort();
      expect(requestedFrameworks).toEqual(['1', '4']);
    });

    it('Should forward the number of data points to treeherder for the over time view when provided', async () => {
      const { testCompareMannWhitneyData } = getTestData();
      fetchMock.get(
        'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
        testCompareMannWhitneyData,
      );

      await router.navigate(
        '/compare-over-time-results/?baseRepo=try&selectedTimeRange=86400&newRev=spam&newRepo=try&framework=1&numberOfDataPoints=25',
      );
      render(<App />);

      await screen.findByText('a11yr');
      await waitForAllFetches();

      const resultsCalls = fetchMock.callHistory
        .calls()
        .filter((call) => call.url.includes('/api/perfcompare/results/'));
      expect(resultsCalls).toHaveLength(1);
      expect(
        new URL(resultsCalls[0].url).searchParams.get('number_of_data_points'),
      ).toBe('25');
    });

    it('Should accept firefox-dev as a repository', async () => {
      const { testCompareMannWhitneyData } = getTestData();
      fetchMock.get(
        'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
        testCompareMannWhitneyData,
      );

      await router.navigate(
        '/compare-results/?baseRev=spam&baseRepo=firefox-dev&newRev=eggs&newRepo=firefox-dev&framework=1',
      );
      render(<App />);

      await screen.findByText('a11yr');
      await waitForAllFetches();

      const resultsCalls = fetchMock.callHistory
        .calls()
        .filter((call) => call.url.includes('/api/perfcompare/results/'));
      expect(resultsCalls).toHaveLength(1);
      const params = new URL(resultsCalls[0].url).searchParams;
      expect(params.get('base_repository')).toBe('firefox-dev');
      expect(params.get('new_repository')).toBe('firefox-dev');
    });

    it('Should not send the number of data points to treeherder when it is absent from the URL', async () => {
      const { testCompareMannWhitneyData } = getTestData();
      fetchMock.get(
        'begin:https://treeherder.mozilla.org/api/perfcompare/results/',
        testCompareMannWhitneyData,
      );

      await router.navigate(
        '/compare-over-time-results/?baseRepo=try&selectedTimeRange=86400&newRev=spam&newRepo=try&framework=1',
      );
      render(<App />);

      await screen.findByText('a11yr');
      await waitForAllFetches();

      const resultsCalls = fetchMock.callHistory
        .calls()
        .filter((call) => call.url.includes('/api/perfcompare/results/'));
      expect(resultsCalls).toHaveLength(1);
      expect(
        new URL(resultsCalls[0].url).searchParams.has('number_of_data_points'),
      ).toBe(false);
    });
  });
});
