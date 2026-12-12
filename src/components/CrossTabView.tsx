import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type { BrevetRecord, CrossTabAxis, CrossTabMetric, PeriodMode } from '../types/palmares';
import { computeCrossTab } from '../utils/analytics';
import { formatInt, formatKm } from '../utils/format';
import { exportToCsv, exportToXlsx } from '../utils/spreadsheet';
import { useMultiSort } from '../utils/tableSort';
import type { ColumnDef, SortRule } from '../utils/tableSort';
import { MultiSortBar, SortHeaderButton } from './TableSortControls';

interface CrossTabViewProps {
  records: BrevetRecord[];
  periodMode: PeriodMode;
}

const AXIS_OPTIONS: Array<{ id: CrossTabAxis; label: string }> = [
  { id: 'brevetType', label: 'Type de rando (Col H)' },
  { id: 'province', label: 'Province (Col F)' },
  { id: 'challenge', label: 'Challenge (Col K)' },
  { id: 'club', label: 'Club (Col U)' },
  { id: 'gender', label: 'Sexe (Col Q)' },
  { id: 'affiliated', label: 'Affiliation FFBC (Col P)' },
  { id: 'federationX', label: 'Fédération (Col X)' },
  { id: 'month', label: 'Mois (Col A)' },
];

const METRIC_OPTIONS: Array<{ id: CrossTabMetric; label: string; unit: string }> = [
  { id: 'count', label: 'Nombre de participations', unit: '' },
  { id: 'km', label: 'Kilomètres (Col I)', unit: 'km' },
  { id: 'elevation', label: 'Dénivelé D+ (Col J)', unit: 'm' },
  { id: 'uniqueRiders', label: 'Cyclistes distincts', unit: '' },
];

const PRESETS: Array<{
  label: string;
  rowAxis: CrossTabAxis;
  colAxis: CrossTabAxis;
  metric: CrossTabMetric;
}> = [
  { label: 'Rando (H) × Province (F)', rowAxis: 'brevetType', colAxis: 'province', metric: 'count' },
  { label: 'Challenge (K) × Province (F)', rowAxis: 'challenge', colAxis: 'province', metric: 'count' },
  { label: 'Km · Challenge (K) × Rando (H)', rowAxis: 'challenge', colAxis: 'brevetType', metric: 'km' },
  { label: 'Province (F) × Affiliation (P)', rowAxis: 'province', colAxis: 'affiliated', metric: 'count' },
  { label: 'Rando (H) × Sexe (Q)', rowAxis: 'brevetType', colAxis: 'gender', metric: 'count' },
  { label: 'Club (U) × Challenge (K)', rowAxis: 'club', colAxis: 'challenge', metric: 'count' },
];

interface CrossTabRowItem {
  label: string;
  cells: Record<string, number>;
  total: number;
}

const INITIAL_CROSSTAB_SORTS: SortRule[] = [{ key: '__total__', dir: 'desc' }];

export function CrossTabView({ records, periodMode }: CrossTabViewProps) {
  const [rowAxis, setRowAxis] = useState<CrossTabAxis>('brevetType');
  const [colAxis, setColAxis] = useState<CrossTabAxis>('province');
  const [metric, setMetric] = useState<CrossTabMetric>('count');

  const crossTab = useMemo(
    () => computeCrossTab(records, rowAxis, colAxis, metric, periodMode),
    [records, rowAxis, colAxis, metric, periodMode],
  );

  const rowItems = useMemo<CrossTabRowItem[]>(
    () =>
      crossTab.rowLabels.map((label) => ({
        label,
        cells: crossTab.cells[label] ?? {},
        total: crossTab.rowTotals[label] ?? 0,
      })),
    [crossTab],
  );

  const rowAxisLabel = AXIS_OPTIONS.find((a) => a.id === rowAxis)?.label ?? 'Lignes';

  const columns = useMemo(() => {
    const defs: Record<string, ColumnDef<CrossTabRowItem>> = {
      __label__: {
        key: '__label__',
        label: rowAxisLabel,
        defaultDir: 'asc',
        getValue: (r) => r.label,
      },
      __total__: {
        key: '__total__',
        label: 'Total',
        defaultDir: 'desc',
        getValue: (r) => r.total,
      },
    };
    for (const c of crossTab.colLabels) {
      defs[`col:${c}`] = {
        key: `col:${c}`,
        label: c,
        defaultDir: 'desc',
        getValue: (r) => r.cells[c] ?? 0,
      };
    }
    return defs;
  }, [crossTab.colLabels, rowAxisLabel]);

  const sortLabels = useMemo(() => {
    const map: Record<string, string> = {
      __label__: rowAxisLabel,
      __total__: 'Total',
    };
    for (const c of crossTab.colLabels) {
      map[`col:${c}`] = c;
    }
    return map;
  }, [crossTab.colLabels, rowAxisLabel]);

  const {
    sorts,
    multiMode,
    setMultiMode,
    toggleSort,
    flipRule,
    removeRule,
    resetSorts,
    sortedRows,
  } = useMultiSort(rowItems, columns, INITIAL_CROSSTAB_SORTS);

  const maxCell = useMemo(() => {
    let m = 0;
    for (const r of crossTab.rowLabels) {
      for (const c of crossTab.colLabels) {
        const v = crossTab.cells[r]?.[c] ?? 0;
        if (v > m) m = v;
      }
    }
    return m || 1;
  }, [crossTab]);

  const formatMetricVal = (v: number): string => {
    if (v === 0) return '—';
    return metric === 'km' ? formatKm(v) : formatInt(v);
  };

  const buildExport = () => {
    const headers = [rowAxisLabel, ...crossTab.colLabels, 'Total'];
    const rows = sortedRows.map((r) => [
      r.label,
      ...crossTab.colLabels.map((c) => r.cells[c] ?? 0),
      r.total,
    ]);
    rows.push([
      'Total général',
      ...crossTab.colLabels.map((c) => crossTab.colTotals[c] ?? 0),
      crossTab.grandTotal,
    ]);
    return { headers, rows };
  };

  return (
    <div className="space-y-5">
      {/* Presets + Axis controls */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Tableau croisé dynamique (Recoupements)
            </h2>
            <p className="text-xs text-slate-500">
              Croisez librement types de rando (Col H), provinces (Col F), challenges (Col K), clubs (Col U), sexe (Col Q) et affiliation (Col P).
            </p>
          </div>
          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => {
                const { headers, rows } = buildExport();
                exportToCsv('recoupement-ffbc.csv', headers, rows);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => {
                const { headers, rows } = buildExport();
                exportToXlsx('recoupement-ffbc.xlsx', [
                  { name: 'Recoupement', headers, rows },
                ]);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-3">
          <span className="mr-1 text-xs font-medium text-slate-500">Recoupements rapides :</span>
          {PRESETS.map((p) => {
            const active = rowAxis === p.rowAxis && colAxis === p.colAxis && metric === p.metric;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setRowAxis(p.rowAxis);
                  setColAxis(p.colAxis);
                  setMetric(p.metric);
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Custom selectors */}
        <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-3">
          <div>
            <label htmlFor="crosstab-row" className="block text-xs font-medium text-slate-600">
              Lignes
            </label>
            <select
              id="crosstab-row"
              value={rowAxis}
              onChange={(e) => setRowAxis(e.target.value as CrossTabAxis)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {AXIS_OPTIONS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="crosstab-col" className="block text-xs font-medium text-slate-600">
              Colonnes
            </label>
            <select
              id="crosstab-col"
              value={colAxis}
              onChange={(e) => setColAxis(e.target.value as CrossTabAxis)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {AXIS_OPTIONS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="crosstab-metric" className="block text-xs font-medium text-slate-600">
              Valeur calculée
            </label>
            <select
              id="crosstab-metric"
              value={metric}
              onChange={(e) => setMetric(e.target.value as CrossTabMetric)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {METRIC_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Matrix Table */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <MultiSortBar
          sorts={sorts}
          labels={sortLabels}
          multiMode={multiMode}
          onToggleMultiMode={() => setMultiMode((m) => !m)}
          onFlipRule={flipRule}
          onRemoveRule={removeRule}
          onReset={resetSorts}
        />

        <div className="table-scroll">
          <table className="w-full min-w-max text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <tr>
                <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 font-semibold text-slate-800 border-r border-slate-200">
                  <SortHeaderButton
                    colKey="__label__"
                    label={rowAxisLabel}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                {crossTab.colLabels.map((c) => (
                  <th key={c} className="px-4 py-3 text-right whitespace-nowrap">
                    <SortHeaderButton
                      colKey={`col:${c}`}
                      label={c}
                      sorts={sorts}
                      align="right"
                      onToggle={toggleSort}
                    />
                  </th>
                ))}
                <th className="bg-slate-100/80 px-4 py-3 text-right font-semibold text-slate-900 border-l border-slate-200 whitespace-nowrap">
                  <SortHeaderButton
                    colKey="__total__"
                    label="Total"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={crossTab.colLabels.length + 2}
                    className="px-6 py-12 text-center text-sm text-slate-500"
                  >
                    Aucune donnée disponible pour ce recoupement.
                  </td>
                </tr>
              ) : (
                sortedRows.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/70">
                    <td className="sticky left-0 z-10 bg-white px-4 py-2.5 font-medium text-slate-900 border-r border-slate-200 whitespace-nowrap">
                      {row.label}
                    </td>
                    {crossTab.colLabels.map((c) => {
                      const val = row.cells[c] ?? 0;
                      const intensity = val > 0 ? Math.min(0.22, 0.04 + (val / maxCell) * 0.18) : 0;
                      return (
                        <td
                          key={c}
                          style={
                            intensity > 0
                              ? { backgroundColor: `rgba(29, 78, 216, ${intensity})` }
                              : undefined
                          }
                          className={`px-4 py-2.5 text-right font-mono text-xs tabular-nums ${
                            val > 0 ? 'text-slate-900 font-medium' : 'text-slate-300'
                          }`}
                        >
                          {formatMetricVal(val)}
                        </td>
                      );
                    })}
                    <td className="bg-slate-50/90 px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 border-l border-slate-200 tabular-nums">
                      {formatMetricVal(row.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {sortedRows.length > 0 && (
              <tfoot className="border-t border-slate-300 bg-slate-100/80 font-semibold text-slate-900">
                <tr>
                  <td className="sticky left-0 z-10 bg-slate-100 px-4 py-3 text-xs border-r border-slate-200">
                    Total général
                  </td>
                  {crossTab.colLabels.map((c) => (
                    <td
                      key={c}
                      className="px-4 py-3 text-right font-mono text-xs tabular-nums"
                    >
                      {formatMetricVal(crossTab.colTotals[c] ?? 0)}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold text-blue-800 border-l border-slate-200 tabular-nums">
                    {formatMetricVal(crossTab.grandTotal)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
}
