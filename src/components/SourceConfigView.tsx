import { useMemo, useState } from 'react';
import { RotateCcw, Upload, CheckCircle2, Trophy, Plus, Trash2, FileSpreadsheet } from 'lucide-react';
import type { BrevetRecord, ColumnMapping, LaureatConfig, LoadedWorkbook } from '../types/palmares';
import { DEFAULT_COLUMN_MAPPING, DEFAULT_LAUREAT_CONFIG } from '../types/palmares';
import { colLetterToIndex } from '../utils/spreadsheet';
import { formatKm, formatInt } from '../utils/format';
import { useMultiSort } from '../utils/tableSort';
import type { ColumnDef, SortRule } from '../utils/tableSort';
import { MultiSortBar, SortHeaderButton } from './TableSortControls';

interface SourceConfigViewProps {
  sources: LoadedWorkbook[];
  mapping: ColumnMapping;
  laureatConfig: LaureatConfig;
  records: BrevetRecord[];
  filteredRecordsCount: number;
  laureatCount: number;
  onChangeMapping: (next: ColumnMapping) => void;
  onChangeLaureatConfig: (next: LaureatConfig) => void;
  onChangeSheet: (sourceId: string, sheetName: string) => void;
  onToggleHeaderRow: (sourceId: string, hasHeader: boolean) => void;
  onRemoveSource: (sourceId: string) => void;
  onOpenImport: (mode: 'replace' | 'append') => void;
}

interface AllColumnInfo {
  key?: keyof ColumnMapping;
  colLetterDefault: string;
  label: string;
  activeInStats: boolean;
}

const ALL_FFBC_COLUMNS: AllColumnInfo[] = [
  { key: 'date', colLetterDefault: 'A', label: 'Date de la rando', activeInStats: true },
  { key: 'randoName', colLetterDefault: 'B', label: 'Nom de la rando', activeInStats: true },
  { colLetterDefault: 'C', label: 'Lieu', activeInStats: false },
  { key: 'organizerClub', colLetterDefault: 'D', label: 'Club organisateur', activeInStats: true },
  { colLetterDefault: 'E', label: 'N° Rando / Contrôle', activeInStats: false },
  { key: 'province', colLetterDefault: 'F', label: 'Province', activeInStats: true },
  { colLetterDefault: 'G', label: 'Catégorie', activeInStats: false },
  { key: 'brevetType', colLetterDefault: 'H', label: 'Type de rando', activeInStats: true },
  { key: 'km', colLetterDefault: 'I', label: 'Distance (km)', activeInStats: true },
  { key: 'elevation', colLetterDefault: 'J', label: 'Dénivelé D+ (m)', activeInStats: true },
  { key: 'challenges', colLetterDefault: 'K', label: 'Challenge(s)', activeInStats: true },
  { colLetterDefault: 'L', label: 'Statut', activeInStats: false },
  { colLetterDefault: 'M', label: 'Remarque', activeInStats: false },
  { colLetterDefault: 'N', label: 'Licence', activeInStats: false },
  { colLetterDefault: 'O', label: 'Année Naiss.', activeInStats: false },
  { key: 'affiliated', colLetterDefault: 'P', label: 'Affilié FFBC', activeInStats: true },
  { key: 'gender', colLetterDefault: 'Q', label: 'Sexe', activeInStats: true },
  { key: 'firstName', colLetterDefault: 'R', label: 'Prénom', activeInStats: true },
  { key: 'lastName', colLetterDefault: 'S', label: 'Nom de l’affilié', activeInStats: true },
  { colLetterDefault: 'T', label: 'Code Club', activeInStats: false },
  { key: 'club', colLetterDefault: 'U', label: 'Club', activeInStats: true },
  { key: 'federationX', colLetterDefault: 'X', label: 'Fédération (Col X)', activeInStats: true },
];

const RAW_COLUMNS: Record<string, ColumnDef<BrevetRecord>> = {
  rowIndex: {
    key: 'rowIndex',
    label: '#',
    defaultDir: 'asc',
    getValue: (r) => r.rowIndex,
  },
  dateIso: {
    key: 'dateIso',
    label: 'Date',
    defaultDir: 'desc',
    getValue: (r) => r.dateIso || r.dateDisplay,
  },
  randoName: {
    key: 'randoName',
    label: 'Nom rando',
    defaultDir: 'asc',
    getValue: (r) => r.randoName,
  },
  organizerClub: {
    key: 'organizerClub',
    label: 'Club org.',
    defaultDir: 'asc',
    getValue: (r) => r.organizerClub,
  },
  fullName: {
    key: 'fullName',
    label: 'Cycliste',
    defaultDir: 'asc',
    getValue: (r) => r.fullName,
  },
  gender: {
    key: 'gender',
    label: 'Sexe',
    defaultDir: 'asc',
    getValue: (r) => (r.gender === 'F' ? 1 : r.gender === 'H' ? 2 : 3),
  },
  affiliated: {
    key: 'affiliated',
    label: 'FFBC',
    defaultDir: 'desc',
    getValue: (r) => (r.isAffiliated === true ? 2 : r.isAffiliated === false ? 1 : 0),
  },
  club: {
    key: 'club',
    label: 'Club',
    defaultDir: 'asc',
    getValue: (r) => r.club,
  },
  province: {
    key: 'province',
    label: 'Province',
    defaultDir: 'asc',
    getValue: (r) => r.province,
  },
  brevetType: {
    key: 'brevetType',
    label: 'Rando',
    defaultDir: 'asc',
    getValue: (r) => r.brevetType,
  },
  challenges: {
    key: 'challenges',
    label: 'Challenge(s)',
    defaultDir: 'asc',
    getValue: (r) => r.challenges.join(', '),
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

const INITIAL_RAW_SORTS: SortRule[] = [{ key: 'rowIndex', dir: 'asc' }];

export function SourceConfigView({
  sources,
  mapping,
  laureatConfig,
  records,
  filteredRecordsCount,
  laureatCount,
  onChangeMapping,
  onChangeLaureatConfig,
  onChangeSheet,
  onToggleHeaderRow,
  onRemoveSource,
  onOpenImport,
}: SourceConfigViewProps) {
  const [previewLimit, setPreviewLimit] = useState(50);
  const primaryWorkbook = sources[0];
  const currentMatrix = primaryWorkbook
    ? (primaryWorkbook.sheetsData[primaryWorkbook.selectedSheet] ?? [])
    : [];
  const firstRow = currentMatrix[0] ?? [];
  const sampleDataRow =
    primaryWorkbook?.hasHeaderRow ? (currentMatrix[1] ?? []) : (currentMatrix[0] ?? []);

  const invalidDateCount = records.filter((r) => r.date === null).length;

  const {
    sorts,
    multiMode,
    setMultiMode,
    toggleSort,
    flipRule,
    removeRule,
    resetSorts,
    sortedRows,
  } = useMultiSort(records, RAW_COLUMNS, INITIAL_RAW_SORTS);

  const rawLabels = useMemo(
    () => ({
      rowIndex: '#',
      dateIso: `Date (${mapping.date})`,
      randoName: `Nom rando (${mapping.randoName})`,
      organizerClub: `Club org. (${mapping.organizerClub})`,
      fullName: `Cycliste (${mapping.lastName}/${mapping.firstName})`,
      gender: `Sexe (${mapping.gender})`,
      affiliated: `FFBC (${mapping.affiliated})`,
      club: `Club (${mapping.club})`,
      province: `Province (${mapping.province})`,
      brevetType: `Rando (${mapping.brevetType})`,
      challenges: `Challenge(s) (${mapping.challenges})`,
      km: `Km (${mapping.km})`,
      elevation: `D+ (${mapping.elevation})`,
    }),
    [mapping],
  );

  const parseNonNegativeNumber = (value: string): number => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return parsed;
  };

  return (
    <div className="space-y-8">
      {/* Source summary */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {sources.length > 1 ? `Sources actives (${sources.length} fichiers)` : 'Source active'}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span className="tabular-nums font-medium text-slate-900">
                {formatInt(records.length)} participations extraites au total
              </span>
              {filteredRecordsCount !== records.length && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-blue-700 tabular-nums">
                    {formatInt(filteredRecordsCount)} dans la période filtrée
                  </span>
                </>
              )}
              {invalidDateCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 tabular-nums">
                    {formatInt(invalidDateCount)} sans date reconnue
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenImport('append')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Ajouter un fichier / URL
            </button>
            <button
              type="button"
              onClick={() => onOpenImport('replace')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              Tout remplacer
            </button>
          </div>
        </div>

        <div className="mt-5 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/50">
          {sources.map((src) => {
            const mat = src.sheetsData[src.selectedSheet] ?? [];
            const approxRows = Math.max(0, mat.length - (src.hasHeaderRow ? 1 : 0));
            return (
              <div
                key={src.id}
                className="flex flex-wrap items-center justify-between gap-4 px-4 py-3"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-slate-900">{src.fileName}</span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        (~{formatInt(approxRows)} lignes)
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 truncate max-w-xl">
                      {src.sourceUrl || src.sourceLabel}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {src.sheetNames.length > 1 && (
                    <div className="flex items-center gap-2">
                      <label htmlFor={`sheet-${src.id}`} className="text-xs text-slate-600">
                        Onglet
                      </label>
                      <select
                        id={`sheet-${src.id}`}
                        value={src.selectedSheet}
                        onChange={(e) => onChangeSheet(src.id, e.target.value)}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        {src.sheetNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={src.hasHeaderRow}
                      onChange={(e) => onToggleHeaderRow(src.id, e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <span>En-tête ligne 1</span>
                  </label>

                  {sources.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveSource(src.id)}
                      className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      title="Retirer ce fichier"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Retirer
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Column Mapping: All FFBC columns A to X */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Correspondance des colonnes du fichier (A à X)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Les colonnes avec un fond <span className="font-semibold text-blue-700">bleu</span> sont activement reprises dans les statistiques et le palmarès. Vous pouvez modifier leur lettre si votre fichier diffère.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeMapping(DEFAULT_COLUMN_MAPPING)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Réinitialiser par défaut
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {ALL_FFBC_COLUMNS.map((colInfo) => {
            const isMapped = colInfo.activeInStats && colInfo.key;
            const colLetter = isMapped ? mapping[colInfo.key!] : colInfo.colLetterDefault;
            const idx = colLetterToIndex(colLetter);
            const headerVal = primaryWorkbook?.hasHeaderRow && idx >= 0 ? String(firstRow[idx] ?? '') : '';
            const sampleVal = idx >= 0 ? String(sampleDataRow[idx] ?? '') : '';

            return (
              <div
                key={colInfo.colLetterDefault}
                className={`rounded-md border p-3 transition-colors ${
                  colInfo.activeInStats
                    ? 'border-blue-200 bg-blue-50/20'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-800 truncate" title={colInfo.label}>
                    {colInfo.label}
                  </span>
                  {isMapped ? (
                    <input
                      type="text"
                      maxLength={3}
                      value={colLetter}
                      onChange={(e) =>
                        onChangeMapping({
                          ...mapping,
                          [colInfo.key!]: e.target.value.toUpperCase().replace(/[^A-Z]/g, ''),
                        })
                      }
                      title="Colonne active dans les stats (cliquez pour modifier)"
                      className="w-10 rounded border border-blue-400 bg-blue-700 px-1 py-0.5 text-center font-mono text-xs font-bold text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />
                  ) : (
                    <span
                      title="Colonne informative non utilisée dans les calculs de statistiques"
                      className="inline-flex w-10 items-center justify-center rounded border border-slate-300 bg-slate-200 px-1 py-0.5 font-mono text-xs font-semibold text-slate-700"
                    >
                      {colInfo.colLetterDefault}
                    </span>
                  )}
                </div>
                <div className="mt-2 space-y-0.5 text-xs">
                  {headerVal && (
                    <div className="truncate text-slate-500" title={headerVal}>
                      En-tête : <span className="text-slate-700">{headerVal}</span>
                    </div>
                  )}
                  <div className="truncate font-mono text-slate-500" title={sampleVal}>
                    Ex : <span className="text-slate-800">{sampleVal || '—'}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Lauréat Parameters */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-2.5">
            <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Critères de Lauréat (période active)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Tout membre qui atteint ces deux seuils sur la période sélectionnée reçoit une coupe en exposant à côté de son nom.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChangeLaureatConfig(DEFAULT_LAUREAT_CONFIG)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Réinitialiser
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="laureat-min-ffbc" className="block text-xs font-medium text-slate-700">
              Nombre min. de randos FFBC
            </label>
            <input
              id="laureat-min-ffbc"
              type="number"
              min={0}
              step={1}
              value={laureatConfig.minRandosFfbc}
              onChange={(e) =>
                onChangeLaureatConfig({
                  ...laureatConfig,
                  minRandosFfbc: parseNonNegativeNumber(e.target.value),
                })
              }
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
            <p className="mt-1 text-xs text-slate-500">Nombre minimum de participations sur la période</p>
          </div>

          <div>
            <label htmlFor="laureat-min-km" className="block text-xs font-medium text-slate-700">
              Nombre min. de km
            </label>
            <input
              id="laureat-min-km"
              type="number"
              min={0}
              step={10}
              value={laureatConfig.minKm}
              onChange={(e) =>
                onChangeLaureatConfig({
                  ...laureatConfig,
                  minKm: parseNonNegativeNumber(e.target.value),
                })
              }
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
            <p className="mt-1 text-xs text-slate-500">Kilomètres cumulés sur la période (Col {mapping.km})</p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-600">
          <div>
            <span className="font-semibold text-amber-700">{formatInt(laureatCount)}</span> cycliste(s) lauréat(s) sur la période active
          </div>
        </div>
      </section>

      {/* Parsed Rows Preview */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Aperçu des lignes analysées
            </h2>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            Affichage des {Math.min(previewLimit, sortedRows.length)} premières lignes sur {formatInt(sortedRows.length)}
          </span>
        </div>

        <MultiSortBar
          sorts={sorts}
          labels={rawLabels}
          multiMode={multiMode}
          onToggleMultiMode={() => setMultiMode((m) => !m)}
          onFlipRule={flipRule}
          onRemoveRule={removeRule}
          onReset={resetSorts}
        />

        <div className="table-scroll">
          <table className="w-full min-w-max text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600 whitespace-nowrap">
              <tr>
                <th className="px-4 py-2.5">
                  <SortHeaderButton colKey="rowIndex" label="#" sorts={sorts} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="dateIso"
                    label={`Date (${mapping.date})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="randoName"
                    label={`Nom rando (${mapping.randoName})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="organizerClub"
                    label={`Club org. (${mapping.organizerClub})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="fullName"
                    label={`Cycliste (${mapping.lastName}/${mapping.firstName})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="gender"
                    label={`Sexe (${mapping.gender})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="affiliated"
                    label={`FFBC (${mapping.affiliated})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="club"
                    label={`Club (${mapping.club})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="province"
                    label={`Province (${mapping.province})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="brevetType"
                    label={`Rando (${mapping.brevetType})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5">
                  <SortHeaderButton
                    colKey="challenges"
                    label={`Challenge(s) (${mapping.challenges})`}
                    sorts={sorts}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5 text-right">
                  <SortHeaderButton
                    colKey="km"
                    label={`Km (${mapping.km})`}
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-2.5 text-right">
                  <SortHeaderButton
                    colKey="elevation"
                    label={`D+ (${mapping.elevation})`}
                    sorts={sorts}
                    align="right"
                    onToggle={toggleSort}
                  />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedRows.slice(0, previewLimit).map((r, idx) => (
                <tr key={`${r.sourceFileName ?? 'src'}-${r.rowIndex}-${idx}`} className="hover:bg-slate-50/80">
                  <td className="px-4 py-2 font-mono text-xs text-slate-400 tabular-nums">
                    {r.rowIndex}
                  </td>
                  <td className="px-4 py-2 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    {r.dateDisplay}
                  </td>
                  <td className="px-4 py-2 text-xs font-medium text-slate-800 whitespace-nowrap max-w-[180px] truncate" title={r.randoName}>
                    {r.randoName}
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-700 whitespace-nowrap max-w-[180px] truncate" title={r.organizerClub}>
                    {r.organizerClub}
                  </td>
                  <td className="px-4 py-2 font-medium text-slate-900 whitespace-nowrap">
                    {r.fullName}
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-700">
                    {r.gender === 'F' ? 'Femmes' : r.gender === 'H' ? 'Hommes' : 'N/A'}
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {r.isAffiliated === true ? (
                      <span className="font-medium text-emerald-700">Affilié</span>
                    ) : r.isAffiliated === false ? (
                      <span className="text-slate-600">Non affilié</span>
                    ) : (
                      <span className="text-slate-400">N.P.</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-700 whitespace-nowrap">{r.club}</td>
                  <td className="px-4 py-2 text-xs text-slate-700 whitespace-nowrap">{r.province}</td>
                  <td className="px-4 py-2 text-xs text-slate-800 whitespace-nowrap">{r.brevetType}</td>
                  <td className="px-4 py-2 text-xs text-slate-700 max-w-[200px] truncate" title={r.challengesRaw}>
                    {r.challenges.join(', ')}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-xs text-slate-900 tabular-nums">
                    {formatKm(r.km)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {formatInt(r.elevation)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {sortedRows.length > previewLimit && (
          <div className="border-t border-slate-200 px-6 py-3 text-center">
            <button
              type="button"
              onClick={() => setPreviewLimit((n) => n + 50)}
              className="text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Afficher 50 lignes supplémentaires
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
