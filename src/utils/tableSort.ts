import { useCallback, useMemo, useState } from 'react';

export type SortDirection = 'asc' | 'desc';

export interface SortRule {
  key: string;
  dir: SortDirection;
}

export interface ColumnDef<T> {
  key: string;
  label: string;
  defaultDir?: SortDirection;
  getValue: (row: T) => string | number | boolean | null | undefined;
}

function compareValues(
  a: string | number | boolean | null | undefined,
  b: string | number | boolean | null | undefined,
): number {
  const aEmpty = a === null || a === undefined || a === '';
  const bEmpty = b === null || b === undefined || b === '';
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return (a ? 1 : 0) - (b ? 1 : 0);
  }
  return String(a).localeCompare(String(b), 'fr', { numeric: true, sensitivity: 'base' });
}

export function useMultiSort<T>(
  rows: T[],
  columns: Record<string, ColumnDef<T>>,
  initialSorts: SortRule[],
) {
  const [sorts, setSorts] = useState<SortRule[]>(initialSorts);
  const [multiMode, setMultiMode] = useState(false);

  const toggleSort = useCallback(
    (key: string, shiftKey = false) => {
      const col = columns[key];
      const defaultDir: SortDirection = col?.defaultDir ?? 'asc';
      const oppositeDir: SortDirection = defaultDir === 'asc' ? 'desc' : 'asc';

      setSorts((prev) => {
        const useMulti = multiMode || shiftKey;
        const existingIdx = prev.findIndex((s) => s.key === key);

        if (!useMulti) {
          if (prev.length === 1 && prev[0].key === key) {
            return [{ key, dir: prev[0].dir === 'asc' ? 'desc' : 'asc' }];
          }
          return [{ key, dir: defaultDir }];
        }

        if (existingIdx === -1) {
          return [...prev, { key, dir: defaultDir }];
        }

        const existing = prev[existingIdx];
        if (existing.dir === defaultDir) {
          return prev.map((s, idx) => (idx === existingIdx ? { ...s, dir: oppositeDir } : s));
        }

        // On third click in multi-sort, remove if other criteria remain, else flip back
        if (prev.length > 1) {
          return prev.filter((_, idx) => idx !== existingIdx);
        }
        return [{ key, dir: defaultDir }];
      });
    },
    [columns, multiMode],
  );

  const flipRule = useCallback((key: string) => {
    setSorts((prev) =>
      prev.map((s) => (s.key === key ? { ...s, dir: s.dir === 'asc' ? 'desc' : 'asc' } : s)),
    );
  }, []);

  const removeRule = useCallback((key: string) => {
    setSorts((prev) => prev.filter((s) => s.key !== key));
  }, []);

  const resetSorts = useCallback(() => {
    setSorts(initialSorts);
  }, [initialSorts]);

  const sortedRows = useMemo(() => {
    if (sorts.length === 0) return rows;
    return [...rows].sort((a, b) => {
      for (const rule of sorts) {
        const col = columns[rule.key];
        if (!col) continue;
        const cmp = compareValues(col.getValue(a), col.getValue(b));
        if (cmp !== 0) {
          return rule.dir === 'asc' ? cmp : -cmp;
        }
      }
      return 0;
    });
  }, [rows, columns, sorts]);

  return {
    sorts,
    multiMode,
    setMultiMode,
    toggleSort,
    flipRule,
    removeRule,
    resetSorts,
    sortedRows,
  };
}
