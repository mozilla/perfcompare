import { MANN_WHITNEY_U } from '../common/constants';
import {
  confidenceFilter,
  magnitudeFilter,
  mannWhitneyStatusFilter,
  platformFilter,
  significanceFilter,
  studentTStatusFilter,
} from '../common/testVersions/columnFilters';
import type { CombinedResultsItemType } from '../types/state';
import type { TestVersion } from '../types/types';
import { parseAdvancedColumns } from '../utils/advancedColumnsUrl';

type Filter = {
  possibleValues: { key: string }[];
  matchesFunction(row: CombinedResultsItemType, key: string): boolean;
};

export function websiteFilters(
  params: URLSearchParams,
  test: TestVersion,
  table: 'results' | 'subtests' | 'crossPlatform',
) {
  const advanced = parseAdvancedColumns(params);
  const columns = new Map<string, Filter>();
  if (table === 'results') columns.set('platform', platformFilter);
  // The cross-platform table's columns are platforms, so its filters don't map.
  if (table !== 'crossPlatform') {
    if (test === MANN_WHITNEY_U) {
      columns.set('status', mannWhitneyStatusFilter);
      if (!advanced.cliffsDelta && !advanced.cles)
        columns.set('magnitude', magnitudeFilter);
      if (advanced.significance)
        columns.set('significance', significanceFilter);
    } else {
      columns.set('status', studentTStatusFilter);
      columns.set('confidence', confidenceFilter);
    }
  }
  const notes: string[] = [];
  const applied = new Map<string, string>();
  const predicates: ((row: CombinedResultsItemType) => boolean)[] = [];
  for (const name of new Set(params.keys())) {
    if (!name.startsWith('filter_')) continue;
    const raw = params.get(name);
    if (!raw) continue;
    const column = columns.get(name.slice('filter_'.length));
    if (!column) {
      notes.push(
        'Inactive or unsupported website filter "' + name + '" was ignored.',
      );
      continue;
    }
    const selected = new Set(raw.split(',').map((v) => v.trim()));
    const keys = column.possibleValues
      .map((v) => v.key)
      .filter((key) => selected.has(key));
    if (keys.length !== selected.size)
      notes.push('Unknown values in "' + name + '" were discarded.');
    if (keys.length === column.possibleValues.length) continue;
    applied.set(name, raw);
    predicates.push((row) =>
      keys.some((key) => column.matchesFunction(row, key)),
    );
  }
  return {
    notes,
    applied,
    matches: (row: CombinedResultsItemType) =>
      predicates.every((match) => match(row)),
  };
}
