import type { CompareCommand } from './args';
import type { CombinedResultsItemType } from '../types/state';
import {
  buildSubtestMatrix,
  type PlatformSubtestResults,
} from '../utils/subtestMatrix';

// Keep all platforms for a selected test, even when only one platform
// changed. The first matching cell in the requested sort sets its rank.
export function matrixView(
  platforms: PlatformSubtestResults[],
  ranked: CombinedResultsItemType[],
  command: CompareCommand,
) {
  const { columns, rows, hiddenPlatforms } = buildSubtestMatrix(
    platforms,
    command.test,
  );
  const rank = new Map<string, number>();
  for (const row of ranked) {
    if (row.base_runs.length && row.new_runs.length && !rank.has(row.test))
      rank.set(row.test, rank.size);
  }
  const selected = rows.filter(
    (row) => !command.changesOnly || row.improvements + row.regressions > 0,
  );
  selected.sort(
    (a, b) => (rank.get(a.test) ?? Infinity) - (rank.get(b.test) ?? Infinity),
  );
  return {
    suite: ranked[0]?.suite,
    columns,
    hiddenPlatforms,
    totalTests: rows.length,
    omittedByLimit: Math.max(
      0,
      selected.length - (command.limit ?? selected.length),
    ),
    tests: selected.slice(0, command.limit).map((row) => ({
      test: row.test,
      agreement: row.agreement,
      cells: columns.map((column) => {
        const cell = row.cells.get(column.key);
        if (!cell) return null;
        return {
          status: cell.status,
          deltaPct: cell.deltaPct,
          lowerIsBetter: cell.result.lower_is_better,
          baseSignature: cell.result.base_signature_id,
          headSignature: cell.result.new_signature_id,
        };
      }),
    })),
  };
}
