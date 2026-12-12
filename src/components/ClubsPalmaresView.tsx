import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { ClubStanding } from '../types/palmares';
import { formatInt, formatKm } from '../utils/format';
import { exportToCsv, exportToXlsx } from '../utils/spreadsheet';
import { useMultiSort } from '../utils/tableSort';
import type { ColumnDef, SortRule } from '../utils/tableSort';
import { MultiSortBar, SortHeaderButton } from './TableSortControls';

interface ClubsPalmaresViewProps {
  clubs: ClubStanding[];
  periodLabel: string;
  onFilterByClub: (club: string) => void;
}

const CLUB_COLUMNS: Record<string, ColumnDef<ClubStanding>> = {
  club: {
    key: 'club',
    label: 'Club',
    defaultDir: 'asc',
    getValue: (c) => c.club,
  },
  memberCount: {
    key: 'memberCount',
    label: 'Cyclistes',
    defaultDir: 'desc',
    getValue: (c) => c.memberCount,
  },
  participations: {
    key: 'participations',
    label: 'Participations',
    defaultDir: 'desc',
    getValue: (c) => c.participations,
  },
  totalKm: {
    key: 'totalKm',
    label: 'Km totaux',
    defaultDir: 'desc',
    getValue: (c) => c.totalKm,
  },
  totalElevation: {
    key: 'totalElevation',
    label: 'D+ m',
    defaultDir: 'desc',
    getValue: (c) => c.totalElevation,
  },
  avgKmPerMember: {
    key: 'avgKmPerMember',
    label: 'Moy. km / cycliste',
    defaultDir: 'desc',
    getValue: (c) => c.avgKmPerMember,
  },
  avgKmPerParticipation: {
    key: 'avgKmPerParticipation',
    label: 'Moy. km / rando',
    defaultDir: 'desc',
    getValue: (c) => c.avgKmPerParticipation,
  },
};

const CLUB_LABELS: Record<string, string> = {
  club: 'Club',
  memberCount: 'Cyclistes',
  participations: 'Participations',
  totalKm: 'Km totaux',
  totalElevation: 'D+ m',
  avgKmPerMember: 'Moy. km / cycliste',
  avgKmPerParticipation: 'Moy. km / rando',
};

const INITIAL_CLUB_SORTS: SortRule[] = [
  { key: 'totalKm', dir: 'desc' },
  { key: 'participations', dir: 'desc' },
];

export function ClubsPalmaresView({
  clubs,
  periodLabel,
  onFilterByClub,
}: ClubsPalmaresViewProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? clubs.filter((c) => c.club.toLowerCase().includes(q)) : clubs;
  }, [clubs, search]);

  const {
    sorts,
    multiMode,
    setMultiMode,
    toggleSort,
    flipRule,
    removeRule,
    resetSorts,
    sortedRows,
  } = useMultiSort(filtered, CLUB_COLUMNS, INITIAL_CLUB_SORTS);

  const buildExportData = () => {
    const headers = [
      'Rang',
      'Club (Col U)',
      'Cyclistes actifs',
      'Dont affiliés FFBC',
      'Participations',
      'Km total',
      'D+ total (m)',
      'Moy. km / cycliste',
      'Moy. km / rando',
    ];
    const rows = sortedRows.map((c, i) => [
      i + 1,
      c.club,
      c.memberCount,
      c.affiliatedMembers,
      c.participations,
      c.totalKm,
      c.totalElevation,
      c.avgKmPerMember,
      c.avgKmPerParticipation,
    ]);
    return { headers, rows };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-4">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un club (Col U)..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <span className="mr-2 text-xs text-slate-500 tabular-nums">
            {formatInt(sortedRows.length)} clubs comptabilisés
          </span>
          <button
            type="button"
            onClick={() => {
              const { headers, rows } = buildExportData();
              exportToCsv('palmares-clubs-ffbc.csv', headers, rows);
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
              exportToXlsx('palmares-clubs-ffbc.xlsx', [
                { name: `Clubs ${periodLabel}`.slice(0, 31), headers, rows },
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
          labels={CLUB_LABELS}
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
                    colKey="club"
                    label="Club (Col U)"
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="memberCount"
                    label="Cyclistes"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="participations"
                    label="Participations"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="totalKm"
                    label="Km totaux"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="totalElevation"
                    label="D+ m"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="avgKmPerMember"
                    label="Moy. km / cycliste"
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  <SortHeaderButton
                    colKey="avgKmPerParticipation"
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
                    Aucun club ne correspond aux critères sélectionnés.
                  </td>
                </tr>
              ) : (
                sortedRows.map((c, index) => (
                  <tr
                    key={c.club}
                    onClick={() => onFilterByClub(c.club)}
                    className="cursor-pointer transition-colors hover:bg-blue-50/50"
                    title="Cliquer pour filtrer le palmarès sur ce club"
                  >
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      <span className={index < 3 ? 'text-amber-700' : 'text-slate-400'}>
                        {index + 1}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {c.club}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatInt(c.memberCount)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatInt(c.participations)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatKm(c.totalKm)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {formatInt(c.totalElevation)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatInt(c.avgKmPerMember)} km
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
                      {formatInt(c.avgKmPerParticipation)} km
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
