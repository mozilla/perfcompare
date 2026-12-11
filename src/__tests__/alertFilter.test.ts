import type { CombinedResultsItemType, ResultAlert } from '../types/state';
import { parseAlertSummaryId, rowHasAlert } from '../utils/alertFilter';

function row(alerts?: ResultAlert[] | null) {
  return { alerts } as unknown as CombinedResultsItemType;
}

describe('parseAlertSummaryId', () => {
  it.each([
    ['49145', 49145],
    ['1', 1],
    // Absent, empty or malformed: no usable id, so the feature stays off.
    [null, null],
    ['', null],
    ['abc', null],
    ['0', null],
    ['-1', null],
    ['49145abc', null],
    ['49.1', null],
    [' 49145', null],
  ])('parses %p as %p', (value, expected) => {
    expect(parseAlertSummaryId(value)).toBe(expected);
  });
});

describe('rowHasAlert', () => {
  it.each([
    ['absent', undefined],
    ['null', null],
    ['empty', []],
  ])('is false when alerts are %s', (_label, alerts) => {
    expect(rowHasAlert(row(alerts), 49145)).toBe(false);
  });

  it('matches on summary_id, not on the alert id', () => {
    const result = row([{ id: 227893, summary_id: 49145 }]);
    expect(rowHasAlert(result, 49145)).toBe(true);
    expect(rowHasAlert(result, 227893)).toBe(false);
  });

  it('matches when any of several alerts belongs to the summary', () => {
    const result = row([
      { id: 1, summary_id: 54799 },
      { id: 2, summary_id: 49145 },
    ]);
    expect(rowHasAlert(result, 49145)).toBe(true);
    expect(rowHasAlert(result, 11111)).toBe(false);
  });

  it('keeps any alerting row when no summary is named', () => {
    expect(rowHasAlert(row([{ id: 1, summary_id: 54799 }]), null)).toBe(true);
    expect(rowHasAlert(row([]), null)).toBe(false);
  });
});
