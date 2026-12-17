import { act, renderHook, waitFor } from '@testing-library/react';

import { compareView } from '../../common/constants';
import { useRowsWithAlertingSubtests } from '../../hooks/useRowsWithAlertingSubtests';
import { memoizedFetchSubtestsCompareResults } from '../../logic/treeherder';
import type { CombinedResultsItemType } from '../../types/state';

jest.mock('../../logic/treeherder', () => ({
  memoizedFetchSubtestsCompareResults: jest.fn(),
  memoizedFetchSubtestsCompareOverTimeResults: jest.fn(),
}));

const mockedFetch = memoizedFetchSubtestsCompareResults as jest.Mock;

function parent(
  baseSignatureId: number,
  hasSubtests = true,
): CombinedResultsItemType {
  return {
    has_subtests: hasSubtests,
    base_rev: 'abc123',
    base_repository_name: 'autoland',
    new_rev: 'def456',
    new_repository_name: 'autoland',
    framework_id: 13,
    base_signature_id: baseSignatureId,
    new_signature_id: baseSignatureId,
    alerts: [],
  } as unknown as CombinedResultsItemType;
}

const subtest = (summaryIds: number[]) =>
  ({
    alerts: summaryIds.map((summary_id, index) => ({
      id: 1000 + index,
      summary_id,
    })),
  }) as unknown as CombinedResultsItemType;

function renderFilterHook(
  results: CombinedResultsItemType[],
  alertSummaryId: number | null,
  enabled = true,
) {
  return renderHook(() =>
    useRowsWithAlertingSubtests({
      results,
      view: compareView,
      replicates: true,
      testVersion: 'mann-whitney-u',
      alertSummaryId,
      enabled,
    }),
  );
}

describe('useRowsWithAlertingSubtests', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it('finds the parent whose subtests alerted under that summary', async () => {
    mockedFetch.mockImplementation(
      ({ baseParentSignature }: { baseParentSignature: string }) =>
        Promise.resolve(
          baseParentSignature === '5905441'
            ? [subtest([]), subtest([55471])]
            : [subtest([]), subtest([])],
        ),
    );

    const alerting = parent(5905441);
    const quiet = parent(999);
    const { result } = renderFilterHook([alerting, quiet], 55471);

    await waitFor(() => expect(result.current.rows.size).toBe(1));
    expect(result.current.rows.has(alerting)).toBe(true);
    expect(result.current.rows.has(quiet)).toBe(false);
  });

  it('reports loading while the lookup is in flight, then stops', async () => {
    let release: (value: CombinedResultsItemType[]) => void = () => {};
    mockedFetch.mockReturnValue(
      new Promise<CombinedResultsItemType[]>((resolve) => {
        release = resolve;
      }),
    );

    const { result } = renderFilterHook([parent(5905441)], 55471);

    await waitFor(() => expect(result.current.isLoading).toBe(true));

    await act(async () => {
      release([subtest([55471])]);
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.rows.size).toBe(1);
  });

  it('ignores subtests alerting under a different summary', async () => {
    // Resolved deliberately rather than immediately, so the assertion runs
    // after the lookup finished and not merely before anything arrived.
    let release: (value: CombinedResultsItemType[]) => void = () => {};
    mockedFetch.mockReturnValue(
      new Promise<CombinedResultsItemType[]>((resolve) => {
        release = resolve;
      }),
    );

    const { result } = renderFilterHook([parent(5905441)], 55471);
    await waitFor(() => expect(result.current.isLoading).toBe(true));

    await act(async () => {
      release([subtest([55365])]);
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.rows.size).toBe(0);
  });

  it('fetches nothing when the filter is off or no summary is named', async () => {
    mockedFetch.mockResolvedValue([subtest([55471])]);

    const { result: whenOff } = renderFilterHook(
      [parent(5905441)],
      55471,
      false,
    );
    await waitFor(() => expect(whenOff.current.rows.size).toBe(0));
    // Nothing to wait for, so it never claims to be looking either.
    expect(whenOff.current.isLoading).toBe(false);

    const { result: whenNoId } = renderFilterHook([parent(5905441)], null);
    await waitFor(() => expect(whenNoId.current.rows.size).toBe(0));

    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it('skips rows without subtests', async () => {
    mockedFetch.mockResolvedValue([subtest([55471])]);

    renderFilterHook([parent(5905441, /* hasSubtests */ false)], 55471);

    await waitFor(() => expect(mockedFetch).not.toHaveBeenCalled());
  });

  it('keeps the table usable when a subtests request fails', async () => {
    mockedFetch
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce([subtest([55471])]);

    const failed = parent(1);
    const answered = parent(2);
    const { result } = renderFilterHook([failed, answered], 55471);

    // The failed row is skipped; the one that answered is still found.
    await waitFor(() => expect(result.current.rows.size).toBe(1));
    expect(result.current.rows.has(answered)).toBe(true);
  });
});
