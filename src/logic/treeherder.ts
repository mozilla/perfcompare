import moize from 'moize';

import { STUDENT_T } from '../common/constants';
import { JobInformation } from '../types/api';
import {
  CompareResultsItem,
  Repository,
  Changeset,
  HashToCommit,
} from '../types/state';
import {
  DataPointsCount,
  Framework,
  TestVersion,
  TimeRange,
} from '../types/types';

// This file contains functions to request the Treeherder API

export const treeherderBaseURL = 'https://treeherder.mozilla.org';

type FetchProps = {
  baseRepo: Repository['name'];
  baseRev: string;
  newRepo: Repository['name'];
  newRev: string;
  framework: Framework['id'];
  replicates: boolean;
  testVersion?: TestVersion;
  signal?: AbortSignal;
};

type FetchOverTimeProps = {
  baseRepo: Repository['name'];
  newRepo: Repository['name'];
  newRev: string;
  framework: Framework['id'];
  interval: TimeRange['value'];
  numberOfDataPoints?: DataPointsCount;
  replicates: boolean;
  testVersion?: TestVersion;
};

type FetchSubtestsProps = {
  baseRepo: Repository['name'];
  baseRev: string;
  newRepo: Repository['name'];
  newRev: string;
  framework: Framework['id'];
  baseParentSignature: string;
  newParentSignature: string;
  replicates: boolean;
  testVersion?: TestVersion;
  signal?: AbortSignal;
};

type FetchSubtestsOverTimeProps = {
  baseRepo: Repository['name'];
  newRepo: Repository['name'];
  newRev: string;
  framework: Framework['id'];
  interval: TimeRange['value'];
  numberOfDataPoints?: DataPointsCount;
  baseParentSignature: string;
  newParentSignature: string;
  replicates: boolean;
  testVersion?: TestVersion;
};

export async function fetchRevisionFromHash(
  basehash: string,
  basehashdate: string,
  newhash: string,
  newhashdate: string,
  repo: string,
  testVersion?: TestVersion,
) {
  const searchParams = new URLSearchParams({
    basehash: basehash,
    newhash: newhash,
    basehashdate: basehashdate,
    newhashdate: newhashdate,
    testVersion: testVersion ?? STUDENT_T,
  });
  const url = `${treeherderBaseURL}/api/project/${repo}/hash/tocommit/?${searchParams.toString()}`;
  const response = await fetchFromTreeherder(url);
  return response.json() as Promise<HashToCommit>;
}

// When the URL contains `?fakedata`, every Treeherder request is answered by
// a fake, in-browser backend that generates realistic data (see
// ./fakeTreeherder.ts). This is kept in a module-level variable because
// requests are also issued from components (eg subtests in expanded rows),
// not only from loaders. It's synced from the URL by every route loader, see
// withTreeherderBackend below.
export const FAKE_DATA_PARAM = 'fakedata';
let useFakeTreeherder = false;

export function isFakeTreeherderEnabled() {
  return useFakeTreeherder;
}

export function syncTreeherderBackendWithUrl(url: URL) {
  const shouldUseFake = url.searchParams.has(FAKE_DATA_PARAM);
  if (shouldUseFake !== useFakeTreeherder) {
    // Never serve cached fake data for real requests, or the opposite.
    clearTreeherderCaches();
    useFakeTreeherder = shouldUseFake;
  }
}

// Wraps a route loader so that the Treeherder backend (real or fake) is
// selected from the requested URL before the loader runs.
export function withTreeherderBackend<Args extends { request: Request }, R>(
  loader: (args: Args) => R,
) {
  return (args: Args): R => {
    syncTreeherderBackendWithUrl(new URL(args.request.url));
    return loader(args);
  };
}

// Adds the fakedata parameter to URL parameters of internal links, so that
// navigating within the app keeps using the fake backend.
export function preserveFakeDataParam(params: URLSearchParams) {
  if (useFakeTreeherder && !params.has(FAKE_DATA_PARAM)) {
    params.set(FAKE_DATA_PARAM, '');
  }
  return params;
}

async function fetchFromTreeherder(url: string, signal?: AbortSignal) {
  let response: Response;
  if (useFakeTreeherder) {
    // Loaded lazily so that it's not part of the main bundle.
    const { fakeTreeherderFetch } = await import('./fakeTreeherder');
    response = await fakeTreeherderFetch(url);
  } else {
    response = signal ? await fetch(url, { signal }) : await fetch(url);
  }
  if (!response.ok) {
    if (response.status === 400) {
      throw new Error(
        `Error when requesting treeherder: ${await response.text()}`,
      );
    } else {
      throw new Error(
        `Error when requesting treeherder: (${response.status}) ${response.statusText}`,
      );
    }
  }
  return response;
}
// This fetches the based on the hash inside the commit message of ./mach try perf pushed jobs

// This fetches data from the Treeherder API /api/perfcompare/results.
// This API returns the results of a comparison between 2 revisions.
export async function fetchCompareResults({
  baseRev,
  baseRepo,
  newRev,
  newRepo,
  framework,
  replicates,
  testVersion,
  signal,
}: FetchProps) {
  const searchParams = new URLSearchParams({
    base_repository: baseRepo,
    base_revision: baseRev,
    new_repository: newRepo,
    new_revision: newRev,
    framework: String(framework),
    no_subtests: 'true',
    replicates: String(replicates),
    test_version: testVersion ?? STUDENT_T,
  });
  const url = `${treeherderBaseURL}/api/perfcompare/results/?${searchParams.toString()}`;
  const response = await fetchFromTreeherder(url, signal);

  return response.json() as Promise<CompareResultsItem[]>;
}

// This API returns the results of compare over time between new revisions.
export async function fetchCompareOverTimeResults({
  baseRepo,
  newRev,
  newRepo,
  framework,
  interval,
  numberOfDataPoints,
  replicates,
  testVersion,
}: FetchOverTimeProps) {
  const searchParams = new URLSearchParams({
    base_repository: baseRepo,
    new_repository: newRepo,
    new_revision: newRev,
    framework: String(framework),
    interval: String(interval),
    no_subtests: 'true',
    replicates: String(replicates),
    test_version: testVersion ?? STUDENT_T,
  });
  // When the number of data points isn't specified, the parameter isn't sent
  // and the server returns every data point available.
  if (numberOfDataPoints !== undefined) {
    searchParams.set('number_of_data_points', String(numberOfDataPoints));
  }
  const url = `${treeherderBaseURL}/api/perfcompare/results/?${searchParams.toString()}`;
  const response = await fetchFromTreeherder(url);

  return response.json() as Promise<CompareResultsItem[]>;
}

// This API returns the subtests results of a particular comparison result between 2 revisions.
export async function fetchSubtestsCompareResults({
  baseRev,
  baseRepo,
  newRev,
  newRepo,
  framework,
  baseParentSignature,
  newParentSignature,
  replicates,
  testVersion,
  signal,
}: FetchSubtestsProps) {
  const searchParams = new URLSearchParams({
    base_repository: baseRepo,
    base_revision: baseRev,
    new_repository: newRepo,
    new_revision: newRev,
    framework: String(framework),
    base_parent_signature: baseParentSignature,
    new_parent_signature: newParentSignature,
    replicates: String(replicates),
    test_version: testVersion ?? STUDENT_T,
  });

  const url = `${treeherderBaseURL}/api/perfcompare/results/?${searchParams.toString()}`;
  const response = await fetchFromTreeherder(url, signal);

  return response.json() as Promise<CompareResultsItem[]>;
}

// This API returns the subtests results of a particular comparison result between 2 revisions.
export async function fetchSubtestsCompareOverTimeResults({
  baseRepo,
  newRev,
  newRepo,
  framework,
  interval,
  numberOfDataPoints,
  baseParentSignature,
  newParentSignature,
  replicates,
  testVersion,
}: FetchSubtestsOverTimeProps) {
  const searchParams = new URLSearchParams({
    base_repository: baseRepo,
    new_repository: newRepo,
    new_revision: newRev,
    framework: String(framework),
    interval: String(interval),
    base_parent_signature: baseParentSignature,
    new_parent_signature: newParentSignature,
    replicates: String(replicates),
    test_version: testVersion ?? STUDENT_T,
  });
  // When the number of data points isn't specified, the parameter isn't sent
  // and the server returns every data point available.
  if (numberOfDataPoints !== undefined) {
    searchParams.set('number_of_data_points', String(numberOfDataPoints));
  }

  const url = `${treeherderBaseURL}/api/perfcompare/results/?${searchParams.toString()}`;
  const response = await fetchFromTreeherder(url);

  return response.json() as Promise<CompareResultsItem[]>;
}

export type RecentRevisionsParams = {
  repository: string;
  hash?: string | undefined;
  search?: string | undefined;
  author?: string | undefined;
};

// This computes the URL to the Treeherder API /api/project depending on whether
// we want to optionally filter by author or revision.
function computeUrlFromSearchTermAndRepository({
  repository,
  hash,
  search,
  author,
}: RecentRevisionsParams) {
  const baseUrl = `${treeherderBaseURL}/api/project/${repository}/push/`;

  if (author) {
    return baseUrl + '?author_contains=' + encodeURIComponent(author);
  }

  if (hash) {
    return baseUrl + '?revision=' + hash;
  }

  if (search) {
    return baseUrl + '?search=' + encodeURIComponent(search);
  }

  return baseUrl + '?hide_reviewbot_pushes=true&count=30';
}

// This fetches the recent revisions on a specific repository, optionally
// filtering by hash or author, using the Treeherder API /api/project.
export async function fetchRecentRevisions(
  params: RecentRevisionsParams,
  signal?: AbortSignal,
) {
  const url = computeUrlFromSearchTermAndRepository(params);
  const response = await fetchFromTreeherder(url, signal);

  const json = (await response.json()) as { results: Changeset[] };
  return json.results;
}

// This is a specialised version of fetchRecentRevisions dedicated to fetching
// information about one specific revision.
export async function fetchRevisionForRepository(opts: {
  repository: string;
  hash: string;
}) {
  // We get a list of 1 item because we request one specific hash.
  const listOfOneRevision = await fetchRecentRevisions(opts);
  return listOfOneRevision[0];
}

// The memoized version of fetchRecentRevisions.
// We picked an arbitrary number of 5: we need 4 for base + 3 revs, and added an
// extra one to allow moving back and worth with some options. It could be
// increased some more later if needed.
const moizedFetchRevisionForRepository = moize(fetchRevisionForRepository, {
  isPromise: true,
  isShallowEqual: true,
  maxSize: 5,
});
export const memoizedFetchRevisionForRepository =
  moizedFetchRevisionForRepository as typeof fetchRevisionForRepository;

// Memoized versions of the compare results fetch functions.
// Going back and forth between the t-test and MWU views re-runs the route
// loader, which would refetch the results from Treeherder every time.
// We cache the value in memory which is keyed on the request parameters.
// We intentionally do not cap the cache size: in a single session,
// the number of distinct revision combinations is small.
const compareResultsCache = new Map<string, Promise<CompareResultsItem[]>>();
export function memoizedFetchCompareResults(
  params: FetchProps,
): Promise<CompareResultsItem[]> {
  const normalizedParams = {
    ...params,
    testVersion: params.testVersion ?? STUDENT_T,
  };
  const key = JSON.stringify(normalizedParams);
  const cached = compareResultsCache.get(key);
  if (cached) return cached;
  const promise = fetchCompareResults(normalizedParams).catch((error) => {
    compareResultsCache.delete(key);
    throw error;
  });
  compareResultsCache.set(key, promise);
  return promise;
}

const compareOverTimeResultsCache = new Map<
  string,
  Promise<CompareResultsItem[]>
>();
export function memoizedFetchCompareOverTimeResults(
  params: FetchOverTimeProps,
): Promise<CompareResultsItem[]> {
  const normalizedParams = {
    ...params,
    testVersion: params.testVersion ?? STUDENT_T,
  };
  const key = JSON.stringify(normalizedParams);
  const cached = compareOverTimeResultsCache.get(key);
  if (cached) return cached;
  const promise = fetchCompareOverTimeResults(normalizedParams).catch(
    (error) => {
      compareOverTimeResultsCache.delete(key);
      throw error;
    },
  );
  compareOverTimeResultsCache.set(key, promise);
  return promise;
}

// Memoized versions of the subtest fetch functions.
// Each RevisionRow with has_subtests fires its own fetch, so memoization
// prevents duplicate network calls when rows share the same signature IDs,
// and avoids re-fetching when Virtuoso unmounts and remounts a row after
// scrolling. We use explicit Maps rather than moize to keep the return types
// fully resolved (moize's generics lose type information through the cast).
const subtestCompareResultsCache = new Map<
  string,
  Promise<CompareResultsItem[]>
>();
export function memoizedFetchSubtestsCompareResults(
  params: FetchSubtestsProps,
): Promise<CompareResultsItem[]> {
  const key = JSON.stringify(params);
  const cached = subtestCompareResultsCache.get(key);
  if (cached) return cached;
  const promise = fetchSubtestsCompareResults(params).catch((error) => {
    subtestCompareResultsCache.delete(key);
    throw error;
  });
  subtestCompareResultsCache.set(key, promise);
  return promise;
}

const subtestCompareOverTimeResultsCache = new Map<
  string,
  Promise<CompareResultsItem[]>
>();
export function memoizedFetchSubtestsCompareOverTimeResults(
  params: FetchSubtestsOverTimeProps,
): Promise<CompareResultsItem[]> {
  const key = JSON.stringify(params);
  const cached = subtestCompareOverTimeResultsCache.get(key);
  if (cached) return cached;
  const promise = fetchSubtestsCompareOverTimeResults(params).catch((error) => {
    subtestCompareOverTimeResultsCache.delete(key);
    throw error;
  });
  subtestCompareOverTimeResultsCache.set(key, promise);
  return promise;
}

// Clears all the memoization caches in this file. This is used when switching
// between the real and the fake backends, and by tests to isolate the
// module-level caches between test cases.
export function clearTreeherderCaches() {
  moizedFetchRevisionForRepository.clear();
  compareResultsCache.clear();
  compareOverTimeResultsCache.clear();
  subtestCompareResultsCache.clear();
  subtestCompareOverTimeResultsCache.clear();
}

export async function fetchJobInformationFromJobId(
  repo: string,
  jobId: number,
) {
  const url = `${treeherderBaseURL}/api/project/${repo}/jobs/${jobId}/`;
  const response = await fetchFromTreeherder(url);

  return (await response.json()) as JobInformation;
}

export async function fetchDecisionTaskIdFromPushId(
  repo: string,
  pushId: number,
) {
  const url = `${treeherderBaseURL}/api/project/${repo}/push/decisiontask/?push_ids=${pushId}`;
  const response = await fetchFromTreeherder(url);

  const json = (await response.json()) as Record<string, { id: string }>;
  const decisionTaskId = json[pushId]?.id;

  if (!decisionTaskId) {
    throw new Error(
      `Failing fetching decision Task id: ${JSON.stringify(json)}`,
    );
  }

  return decisionTaskId;
}
