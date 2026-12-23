import { useState, useEffect } from 'react';

import { compareView } from '../common/constants';
import type { compareOverTimeView } from '../common/constants';
import {
  memoizedFetchSubtestsCompareResults,
  memoizedFetchSubtestsCompareOverTimeResults,
} from '../logic/treeherder';
import type { CombinedResultsItemType } from '../types/state';
import type { TestVersion, TimeRange } from '../types/types';
import { rowHasAlert } from '../utils/alertFilter';

// An alert attaches to the exact signature that fired and parents do not
// inherit, so a row whose subtests alerted comes back with `alerts: []`. The
// alert filter reads the row alone and would drop it, hiding the only pointer
// to the alert. This finds those rows by looking one level down.
//
// It follows the shape of useSubtestRegressionCount, the sanctioned
// component-initiated fetch, and shares its memoized client: identical params
// mean a row already fetched by a mounted RevisionRow costs nothing here.
//
// The traffic is real nonetheless. RevisionRow only fetches for rows Virtuoso
// has mounted, whereas this must ask about every row with subtests to know
// which ones to keep — so with the filter on, most of these are new requests
// rather than shared promises, one per has_subtests row (tens, in practice).
// That is why it runs only while the table is narrowed to one summary, and why
// the view says it is still checking until the answers land.
export function useRowsWithAlertingSubtests({
  results,
  view,
  replicates,
  testVersion,
  alertSummaryId,
  enabled,
}: {
  results: CombinedResultsItemType[];
  view: typeof compareView | typeof compareOverTimeView;
  replicates: boolean;
  testVersion: TestVersion;
  alertSummaryId: number | null;
  enabled: boolean;
}): { rows: Set<CombinedResultsItemType>; isLoading: boolean } {
  // One piece of state, not two: the rows and the flag always change
  // together, so this keeps them consistent and costs a single render.
  // Keyed by row identity rather than by signature: the caller filters the
  // very objects passed in here, and signature ids are not unique per row.
  const [state, setState] = useState<{
    rows: Set<CombinedResultsItemType>;
    // Rows arrive in bursts as the requests land, so the view can say so
    // rather than looking finished while more are still coming.
    isLoading: boolean;
  }>(() => ({ rows: new Set(), isLoading: false }));

  useEffect(() => {
    const parents = results.filter((result) => result.has_subtests);
    if (!enabled || alertSummaryId === null || parents.length === 0) {
      // Avoid a pointless re-render when it is already idle and empty.
      setState((previous) =>
        previous.rows.size === 0 && !previous.isLoading
          ? previous
          : { rows: new Set(), isLoading: false },
      );
      return;
    }

    setState((previous) => ({ ...previous, isLoading: true }));

    const searchParams = new URLSearchParams(location.search);
    let interval: TimeRange['value'] | null = null;
    if (view !== compareView) {
      const intervalStr = searchParams.get('selectedTimeRange');
      if (intervalStr !== null) {
        interval = Number(intervalStr) as TimeRange['value'];
      }
    }

    let cancelled = false;
    const fetchFor = (parent: CombinedResultsItemType) =>
      view === compareView
        ? memoizedFetchSubtestsCompareResults({
            baseRev: parent.base_rev,
            baseRepo: parent.base_repository_name,
            newRev: parent.new_rev,
            newRepo: parent.new_repository_name,
            framework: parent.framework_id,
            baseParentSignature: String(parent.base_signature_id),
            newParentSignature: String(parent.new_signature_id),
            replicates,
            testVersion,
          })
        : memoizedFetchSubtestsCompareOverTimeResults({
            baseRepo: parent.base_repository_name,
            newRepo: parent.new_repository_name,
            newRev: parent.new_rev,
            framework: parent.framework_id,
            interval: interval as TimeRange['value'],
            baseParentSignature: String(parent.base_signature_id),
            newParentSignature: String(parent.new_signature_id),
            replicates,
            testVersion,
          });

    void Promise.all(
      parents.map(async (parent) => {
        try {
          const subtests = await fetchFor(parent);
          return subtests.some((subtest) =>
            rowHasAlert(subtest, alertSummaryId),
          )
            ? parent
            : null;
        } catch {
          // Silently skip: a row we can't check stays filtered out rather
          // than breaking the table.
          return null;
        }
      }),
    ).then((found) => {
      if (cancelled) return;
      const next = new Set(
        found.filter((row): row is CombinedResultsItemType => row !== null),
      );
      // Keep the previous Set when the answer hasn't changed, so the table
      // isn't re-rendered for an identical result. isLoading always has to
      // move here — the effect set it true on the way in — so it is cleared
      // either way rather than being part of the comparison.
      setState((previous) => ({
        rows:
          previous.rows.size === next.size &&
          [...next].every((row) => previous.rows.has(row))
            ? previous.rows
            : next,
        isLoading: false,
      }));
    });

    return () => {
      cancelled = true;
    };
  }, [results, view, replicates, testVersion, alertSummaryId, enabled]);

  return state;
}
