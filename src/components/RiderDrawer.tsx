import { useEffect, useMemo } from 'react';
import { Trophy, X } from 'lucide-react';
import type { BrevetRecord, RiderStanding } from '../types/palmares';
import { formatInt, formatKm } from '../utils/format';
import { useMultiSort } from '../utils/tableSort';
import type { ColumnDef, SortRule } from '../utils/tableSort';
import { MultiSortBar, SortHeaderButton } from './TableSortControls';

interface RiderDrawerProps {
  rider: RiderStanding | null;
  onClose: () => void;
}

const HISTORY_COLUMNS: Record<string, ColumnDef<BrevetRecord>> = {
  dateIso: {
    key: 'dateIso',
    label: 'Date',
    defaultDir: 'desc',
    getValue: (r) => r.dateIso || r.dateDisplay,
  },
  brevetType: {
    key: 'brevetType',
    label: 'Type de rando',
    defaultDir: 'asc',
    getValue: (r) => r.brevetType,
  },
  province: {
    key: 'province',
    label: 'Province',
    defaultDir: 'asc',
    getValue: (r) => r.province,
  },
  challenges: {
    key: 'challenges',
    label: 'Challenge(s)',
    defaultDir: 'asc',
    getValue: (r) => r.challenges.join(', '),
  },
  club: {
    key: 'club',
    label: 'Club',
    defaultDir: 'asc',
    getValue: (r) => r.club,
  },
  km: {
    key: 'km',
    label: 'Km',
    defaultDir: 'desc',
    getValue: (r) => r.km,
  },
  elevation: {
    key: 'elevation',
    label: 'D+',
    defaultDir: 'desc',
    getValue: (r) => r.elevation,
  },
};

const HISTORY_LABELS: Record<string, string> = {
  dateIso: 'Date',
  brevetType: 'Type de rando',
  province: 'Province',
  challenges: 'Challenge(s)',
  club: 'Club',
  km: 'Km',
  elevation: 'D+',
};

const INITIAL_HISTORY_SORT: SortRule[] = [{ key: 'dateIso', dir: 'desc' }];

export function RiderDrawer({ rider, onClose }: RiderDrawerProps) {
  useEffect(() => {
    if (!rider) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [rider, onClose]);

  const records = rider?.records ?? [];
  const {
    sorts,
    multiMode,
    setMultiMode,
    toggleSort,
    flipRule,
    removeRule,
    resetSorts,
    sortedRows,
  } = useMultiSort(records, HISTORY_COLUMNS, INITIAL_HISTORY_SORT);

  const brevetEntries = useMemo(
    () =>
      rider
        ? Object.entries(rider.byBrevetType).sort(
            (a, b) => b[1].km - a[1].km || b[1].count - a[1].count,
          )
        : [],
    [rider],
  );

  const provinceEntries = useMemo(
    () =>
      rider
        ? Object.entries(rider.byProvince).sort(
            (a, b) => b[1].km - a[1].km || b[1].count - a[1].count,
          )
        : [],
    [rider],
  );

  const challengeEntries = useMemo(
    () =>
      rider
        ? Object.entries(rider.byChallenge).sort(
            (a, b) => b[1].km - a[1].km || b[1].count - a[1].count,
          )
        : [],
    [rider],
  );

  if (!rider) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rider-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-200 bg-white px-6 py-5">
          <div>
            <h2 id="rider-modal-title" className="text-xl font-semibold text-slate-900">
              {rider.fullName}
              {rider.isLaureat && (
                <sup className="ml-1 inline-flex align-super" title="Lauréat sur la période">
                  <Trophy className="h-3.5 w-3.5 text-amber-600" aria-label="Lauréat" />
                </sup>
              )}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>{rider.clubs.join(', ')}</span>
              <span aria-hidden="true">·</span>
              <span>
                Sexe : {rider.gender === 'F' ? 'Femmes (F)' : rider.gender === 'H' ? 'Hommes (H)' : 'N/A'}
              </span>
              <span aria-hidden="true">·</span>
              <span className={rider.isAffiliated === true ? 'font-medium text-emerald-700' : ''}>
                {rider.isAffiliated === true
                  ? 'Affilié FFBC'
                  : rider.isAffiliated === false
                    ? 'Non affilié FFBC'
                    : 'Affiliation non précisée'}
              </span>
              {rider.isLaureat && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">Lauréat</span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Fermer la fiche"
          >
            <X className="h-4 w-4" />
            <span>Fermer</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Summary metrics */}
          <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50 sm:grid-cols-4 sm:divide-y-0">
            <div className="p-3.5">
              <div className="text-xs text-slate-500">Randos (dont FFBC)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {formatInt(rider.participations)}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({formatInt(rider.ffbcParticipations)} FFBC)
                </span>
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-xs text-slate-500">Distance</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {formatKm(rider.totalKm)} km
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-xs text-slate-500">Dénivelé D+</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {formatInt(rider.totalElevation)} m
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-xs text-slate-500">D+ / 100 km</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {formatInt(rider.elevationPer100Km)} m
              </div>
            </div>
          </div>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            <div>
              <h3 className="mb-2.5 text-xs font-semibold text-slate-600">
                Par type de rando (Col H)
              </h3>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {brevetEntries.map(([name, d]) => (
                  <div key={name} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="truncate font-medium text-slate-800">{name}</span>
                    <span className="shrink-0 font-mono text-slate-600 tabular-nums">
                      {d.count}× · {formatKm(d.km)} km
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2.5 text-xs font-semibold text-slate-600">
                Par province (Col F)
              </h3>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {provinceEntries.map(([name, d]) => (
                  <div key={name} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="truncate font-medium text-slate-800">{name}</span>
                    <span className="shrink-0 font-mono text-slate-600 tabular-nums">
                      {d.count}× · {formatKm(d.km)} km
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2.5 text-xs font-semibold text-slate-600">
                Par challenge (Col K)
              </h3>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {challengeEntries.map(([name, d]) => (
                  <div key={name} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="truncate font-medium text-slate-800" title={name}>{name}</span>
                    <span className="shrink-0 font-mono text-slate-600 tabular-nums">
                      {d.count}× · {formatKm(d.km)} km
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Individual rides */}
          <div>
            <h3 className="mb-2.5 text-xs font-semibold text-slate-600">
              Historique des participations ({rider.records.length})
            </h3>
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <MultiSortBar
                sorts={sorts}
                labels={HISTORY_LABELS}
                multiMode={multiMode}
                onToggleMultiMode={() => setMultiMode((m) => !m)}
                onFlipRule={flipRule}
                onRemoveRule={removeRule}
                onReset={resetSorts}
              />
              <div className="table-scroll">
                <table className="w-full min-w-max text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">
                        <SortHeaderButton
                          colKey="dateIso"
                          label="Date"
                          sorts={sorts}
                          onToggle={toggleSort}
                        />
                      </th>
                      <th className="px-3 py-2">
                        <SortHeaderButton
                          colKey="brevetType"
                          label="Type de rando"
                          sorts={sorts}
                          onToggle={toggleSort}
                        />
                      </th>
                      <th className="px-3 py-2">
                        <SortHeaderButton
                          colKey="province"
                          label="Province"
                          sorts={sorts}
                          onToggle={toggleSort}
                        />
                      </th>
                      <th className="px-3 py-2">
                        <SortHeaderButton
                          colKey="challenges"
                          label="Challenge(s)"
                          sorts={sorts}
                          onToggle={toggleSort}
                        />
                      </th>
                      <th className="px-3 py-2">
                        <SortHeaderButton
                          colKey="club"
                          label="Club"
                          sorts={sorts}
                          onToggle={toggleSort}
                        />
                      </th>
                      <th className="px-3 py-2 text-right">
                        <SortHeaderButton
                          colKey="km"
                          label="Km"
                          sorts={sorts}
                          align="right"
                          onToggle={toggleSort}
                        />
                      </th>
                      <th className="px-3 py-2 text-right">
                        <SortHeaderButton
                          colKey="elevation"
                          label="D+"
                          sorts={sorts}
                          align="right"
                          onToggle={toggleSort}
                        />
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedRows.map((rec, idx) => (
                      <tr key={`${rec.sourceFileName ?? 'src'}-${rec.rowIndex}-${idx}`} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                          {rec.dateDisplay}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">{rec.brevetType}</td>
                        <td className="px-3 py-2 text-slate-600">{rec.province}</td>
                        <td className="px-3 py-2 text-slate-600 max-w-[180px] truncate" title={rec.challengesRaw}>
                          {rec.challenges.join(', ')}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{rec.club}</td>
                        <td className="px-3 py-2 text-right font-mono text-slate-900 tabular-nums">
                          {formatKm(rec.km)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-700 tabular-nums">
                          {formatInt(rec.elevation)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
