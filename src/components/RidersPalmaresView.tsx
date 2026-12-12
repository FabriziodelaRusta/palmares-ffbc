import { useMemo, useState } from 'react';
import { Download, Search, Trophy } from 'lucide-react';
import type { RiderStanding } from '../types/palmares';
import { formatInt, formatKm } from '../utils/format';
import { exportToCsv, exportToXlsx } from '../utils/spreadsheet';
import { useMultiSort } from '../utils/tableSort';
import type { ColumnDef, SortRule } from '../utils/tableSort';
import { MultiSortBar, SortHeaderButton } from './TableSortControls';

interface RidersPalmaresViewProps {
  standings: RiderStanding[];
  periodLabel: string;
  selectedClub?: string;
  onInspectRider: (rider: RiderStanding) => void;
}

const RIDER_COLUMNS: Record<string, ColumnDef<RiderStanding>> = {
  fullName: {
    key: 'fullName',
    label: 'Cycliste',
    defaultDir: 'asc',
    getValue: (r) => r.fullName,
  },
  club: {
    key: 'club',
    label: 'Club',
    defaultDir: 'asc',
    getValue: (r) => r.club,
  },
  participations: {
    key: 'participations',
    label: 'Randos',
    defaultDir: 'desc',
    getValue: (r) => r.participations,
  },
  totalKm: {
    key: 'totalKm',
    label: 'Km',
    defaultDir: 'desc',
    getValue: (r) => r.totalKm,
  },
  avgKm: {
    key: 'avgKm',
    label: 'Moy. km / rando',
    defaultDir: 'desc',
    getValue: (r) => r.avgKm,
  },
  totalElevation: {
    key: 'totalElevation',
    label: 'D+',
    defaultDir: 'desc',
    getValue: (r) => r.totalElevation,
  },
  elevationPer100Km: {
    key: 'elevationPer100Km',
    label: 'D+ / 100 km',
    defaultDir: 'desc',
    getValue: (r) => r.elevationPer100Km,
  },
};

const RIDER_LABELS: Record<string, string> = {
  fullName: 'Cycliste',
  club: 'Club',
  participations: 'Randos',
  totalKm: 'Km',
  avgKm: 'Moy. km / rando',
  totalElevation: 'D+',
  elevationPer100Km: 'D+ / 100 km',
};

const INITIAL_RIDER_SORTS: SortRule[] = [
  { key: 'totalKm', dir: 'desc' },
  { key: 'totalElevation', dir: 'desc' },
];

export function RidersPalmaresView({
  standings,
  periodLabel,
  selectedClub = '',
  onInspectRider,
}: RidersPalmaresViewProps) {
  const [search, setSearch] = useState('');
  const [onlyLaureats, setOnlyLaureats] = useState(false);

  const totalLaureats = useMemo(
    () => standings.filter((r) => r.isLaureat).length,
    [standings],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return standings.filter((r) => {
      if (onlyLaureats && !r.isLaureat) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.club.toLowerCase().includes(q) ||
        r.clubs.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [standings, search, onlyLaureats]);

  const {
    sorts,
    multiMode,
    setMultiMode,
    toggleSort,
    flipRule,
    removeRule,
    resetSorts,
    sortedRows,
  } = useMultiSort(filtered, RIDER_COLUMNS, INITIAL_RIDER_SORTS);

  const showClubTotals = Boolean(selectedClub) && sortedRows.length > 0;

  const clubSummary = useMemo(() => {
    if (!showClubTotals) return null;
    const count = sortedRows.length;
    const totalRandos = sortedRows.reduce((sum, r) => sum + r.participations, 0);
    const totalKm = Math.round(sortedRows.reduce((sum, r) => sum + r.totalKm, 0) * 10) / 10;
    const totalElevation = sortedRows.reduce((sum, r) => sum + r.totalElevation, 0);
    const avgElevationPer100Km = Math.round(
      sortedRows.reduce((sum, r) => sum + r.elevationPer100Km, 0) / count,
    );
    const avgKmPerRando = Math.round(
      sortedRows.reduce((sum, r) => sum + Math.round(r.avgKm), 0) / count,
    );
    return {
      count,
      totalRandos,
      totalKm,
      totalElevation,
      avgElevationPer100Km,
      avgKmPerRando,
    };
  }, [showClubTotals, sortedRows]);

  const buildExportData = () => {
    const headers = [
      'Rang',
      'Lauréat',
      'Nom',
      'Prénom',
      'Club',
      'Randos',
      'Km total',
      'D+ total (m)',
      'D+ / 100 km',
      'Moy. km / rando',
    ];
    const rows: Array<Array<string | number>> = sortedRows.map((r, i) => [
      i + 1,
      r.isLaureat ? 'Oui' : 'Non',
      r.lastName,
      r.firstName,
      r.club,
      r.participations,
      r.totalKm,
      r.totalElevation,
      r.elevationPer100Km,
      Math.round(r.avgKm),
    ]);
    if (clubSummary) {
      rows.push([
        '',
        '',
        'TOTAL / MOYENNE',
        `${clubSummary.count} cyclistes`,
        selectedClub,
        clubSummary.totalRandos,
        clubSummary.totalKm,
        clubSummary.totalElevation,
        clubSummary.avgElevationPer100Km,
        clubSummary.avgKmPerRando,
      ]);
    }
    return { headers, rows };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un cycliste ou un club..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyLaureats((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              onlyLaureats
                ? 'border-amber-400 bg-amber-50 text-amber-900'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 text-amber-600" />
            Lauréats ({formatInt(totalLaureats)})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <span className="mr-2 text-xs text-slate-500 tabular-nums">
            {formatInt(sortedRows.length)} cyclistes classés
          </span>
          <button
            type="button"
            onClick={() => {
              const { headers, rows } = buildExportData();
              exportToCsv(`palmares-cyclistes-ffbc.csv`, headers, rows);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={() => {
              const { headers, rows } = buildExportData();
              exportToXlsx(`palmares-cyclistes-ffbc.xlsx`, [
                { name: `Cyclistes ${periodLabel}`.slice(0, 31), headers, rows },
              ]);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Exporter Excel
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <MultiSortBar
          sorts={sorts}
          labels={RIDER_LABELS}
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
                <th className="w-14 px-4 py-3 text-right whitespace-nowrap">Rang</th>
                <th className="px-4 py-3 whitespace-nowrap">
                  <SortHeaderButton
                    colKey="fullName"
                    label="Cycliste (Col S / R)"
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 whitespace-nowrap">
                  <SortHeaderButton
                    colKey="club"
                    label="Club (Col U)"
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="participations"
                    label="Randos"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="totalKm"
                    label="Km (Col I)"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="totalElevation"
                    label="D+ m (Col J)"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="elevationPer100Km"
                    label="D+ / 100 km"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="avgKm"
                    label="Moy. km / rando"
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
                  <td colSpan={8} className="px-6 py-12 text-center text-sm text-slate-500">
                    Aucun cycliste ne correspond aux critères sélectionnés.
                  </td>
                </tr>
              ) : (
                sortedRows.map((r, index) => (
                  <tr
                    key={r.riderKey}
                    onClick={() => onInspectRider(r)}
                    className="cursor-pointer transition-colors hover:bg-blue-50/50"
                  >
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      <span className={index < 3 ? 'text-amber-700' : 'text-slate-400'}>
                        {index + 1}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {r.fullName}
                      {r.isLaureat && (
                        <sup className="ml-1 inline-flex align-super" title="Lauréat sur la période">
                          <Trophy className="h-3 w-3 text-amber-600" aria-label="Lauréat" />
                        </sup>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap max-w-[220px] truncate">
                      {r.club}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatInt(r.participations)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatKm(r.totalKm)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {formatInt(r.totalElevation)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatInt(r.elevationPer100Km)} m
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
                      {formatInt(r.avgKm)} km
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {clubSummary && (
              <tfoot className="border-t-2 border-slate-300 bg-slate-100/90 font-semibold text-slate-900">
                <tr>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-500 whitespace-nowrap">
                    —
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-900 whitespace-nowrap">
                    Total / Moyenne ({formatInt(clubSummary.count)} cyclistes)
                  </td>
                  <td
                    className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap max-w-[220px] truncate"
                    title={selectedClub}
                  >
                    {selectedClub}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 tabular-nums whitespace-nowrap">
                    {formatInt(clubSummary.totalRandos)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold text-blue-800 tabular-nums whitespace-nowrap">
                    {formatKm(clubSummary.totalKm)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 tabular-nums whitespace-nowrap">
                    {formatInt(clubSummary.totalElevation)}
                  </td>
                  <td
                    className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap"
                    title="Moyenne des valeurs affichées"
                  >
                    {formatInt(clubSummary.avgElevationPer100Km)} m
                  </td>
                  <td
                    className="px-4 py-3 text-right font-mono text-xs text-blue-800 tabular-nums whitespace-nowrap"
                    title="Moyenne des valeurs affichées"
                  >
                    {formatInt(clubSummary.avgKmPerRando)} km
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
