import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Building2,
  Calendar,
  Download,
  FileSpreadsheet,
  Flag,
  Globe,
  Menu,
  Plus,
  Printer,
  RotateCcw,
  Settings2,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BrevetRecord,
  ColumnMapping,
  FilterCriteria,
  LaureatConfig,
  LoadedWorkbook,
  PeriodMode,
  RiderStanding,
} from './types/palmares';
import { DEFAULT_COLUMN_MAPPING, DEFAULT_LAUREAT_CONFIG } from './types/palmares';
import {
  detectHeaderRow,
  exportToXlsx,
  extractBrevetRecords,
  formatSeasonLong,
  formatSeasonShort,
  parseSpreadsheetBuffer,
} from './utils/spreadsheet';
import {
  computeClubStandings,
  computeOverviewStats,
  computeRiderStandings,
  extractAvailablePeriods,
  filterRecords,
} from './utils/analytics';
import { buildSampleFfbcWorkbook } from './utils/sampleDataset';
import { formatInt, formatKm } from './utils/format';
import { fetchRemoteSpreadsheet } from './utils/remoteFetch';
import { SourceModal } from './components/SourceModal';
import type { BufferedFileItem } from './components/SourceModal';
import { SourceConfigView } from './components/SourceConfigView';
import { OverviewView } from './components/OverviewView';
import { RidersPalmaresView } from './components/RidersPalmaresView';
import { ClubsPalmaresView } from './components/ClubsPalmaresView';
import { ClubRandosView } from './components/ClubRandosView';
import { CrossTabView } from './components/CrossTabView';
import { RiderDrawer } from './components/RiderDrawer';

type ActiveTab = 'overview' | 'riders' | 'clubs' | 'club_randos' | 'crosstab' | 'source';

const STORAGE_MAPPING_KEY = 'ffbc_palmares_mapping_v1';
const STORAGE_LAUREAT_KEY = 'ffbc_palmares_laureat_v2';
const STORAGE_URLS_KEY = 'ffbc_palmares_recent_urls_v1';

const TAB_LABELS: Record<ActiveTab, string> = {
  overview: 'Vue d’ensemble',
  riders: 'Palmarès Cyclistes',
  clubs: 'Palmarès Clubs',
  club_randos: 'Randos Club',
  crosstab: 'Recoupements',
  source: 'Données & Colonnes',
};

export default function App() {
  const [sources, setSources] = useState<LoadedWorkbook[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspectedRider, setInspectedRider] = useState<RiderStanding | null>(null);
  const [inlineUrl, setInlineUrl] = useState('');
  const [inlineLoading, setInlineLoading] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [landingDragging, setLandingDragging] = useState(false);

  const [mapping, setMapping] = useState<ColumnMapping>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_MAPPING_KEY);
      if (saved) return { ...DEFAULT_COLUMN_MAPPING, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_COLUMN_MAPPING;
  });

  const [laureatConfig, setLaureatConfig] = useState<LaureatConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LAUREAT_KEY);
      if (saved) return { ...DEFAULT_LAUREAT_CONFIG, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_LAUREAT_CONFIG;
  });

  const [recentUrls, setRecentUrls] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_URLS_KEY);
      if (saved) return JSON.parse(saved) as string[];
    } catch {
      // ignore
    }
    return [];
  });

  const [criteria, setCriteria] = useState<FilterCriteria>({
    periodMode: 'season',
    selectedSeason: null,
    selectedYear: null,
    customStart: '',
    customEnd: '',
    affiliation: 'all',
    gender: 'all',
    brevetType: '',
    province: '',
    challenge: '',
    club: '',
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MAPPING_KEY, JSON.stringify(mapping));
    } catch {
      // ignore
    }
  }, [mapping]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LAUREAT_KEY, JSON.stringify(laureatConfig));
    } catch {
      // ignore
    }
  }, [laureatConfig]);

  const rememberUrl = (url: string) => {
    setRecentUrls((prev) => {
      const next = [url, ...prev.filter((u) => u !== url)].slice(0, 5);
      try {
        localStorage.setItem(STORAGE_URLS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const extractRecordsForSources = (srcList: LoadedWorkbook[]): BrevetRecord[] => {
    const merged: BrevetRecord[] = [];
    let globalIdx = 1;
    for (const src of srcList) {
      const matrix = src.sheetsData[src.selectedSheet] ?? [];
      const recs = extractBrevetRecords(matrix, mapping, src.hasHeaderRow, laureatConfig);
      for (const r of recs) {
        merged.push({
          ...r,
          rowIndex: globalIdx++,
          sourceFileName: src.fileName,
        });
      }
    }
    return merged;
  };

  const applySources = (nextSources: LoadedWorkbook[], mode: 'replace' | 'append') => {
    setSources(nextSources);
    const recs = extractRecordsForSources(nextSources);
    const avail = extractAvailablePeriods(recs);

    if (mode === 'replace') {
      setCriteria({
        periodMode:
          avail.seasons.length > 0
            ? 'season'
            : avail.years.length > 0
              ? 'year'
              : 'all',
        selectedSeason: avail.seasons[0] ?? null,
        selectedYear: avail.years[0] ?? null,
        customStart: '',
        customEnd: '',
        affiliation: 'all',
        gender: 'all',
        brevetType: '',
        province: '',
        challenge: '',
        club: '',
      });
      setActiveTab('overview');
    } else {
      setCriteria((prev) => ({
        ...prev,
        selectedSeason: prev.selectedSeason ?? avail.seasons[0] ?? null,
        selectedYear: prev.selectedYear ?? avail.years[0] ?? null,
      }));
    }
  };

  const handleLoadBuffers = (items: BufferedFileItem[], mode: 'replace' | 'append') => {
    const newSources: LoadedWorkbook[] = items.map((item, idx) => {
      const parsed = parseSpreadsheetBuffer(item.buffer, item.fileName);
      const firstSheet = parsed.sheetNames[0] ?? 'Données';
      const matrix = parsed.sheetsData[firstSheet] ?? [];
      const hasHeader = detectHeaderRow(matrix, mapping);

      if (item.sourceUrl) rememberUrl(item.sourceUrl);

      return {
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
        fileName: item.fileName,
        sourceLabel: item.sourceLabel,
        sourceUrl: item.sourceUrl,
        sheetNames: parsed.sheetNames,
        selectedSheet: firstSheet,
        sheetsData: parsed.sheetsData,
        hasHeaderRow: hasHeader,
        loadedAt: new Date().toISOString(),
      };
    });

    const combined = mode === 'append' ? [...sources, ...newSources] : newSources;
    applySources(combined, mode);
  };

  const handleLoadSample = () => {
    applySources([buildSampleFfbcWorkbook()], 'replace');
  };

  const handleDownloadTemplate = () => {
    const sample = buildSampleFfbcWorkbook();
    const matrix = sample.sheetsData[sample.selectedSheet] ?? [];
    const headers = (matrix[0] ?? []).map(String);
    const rows = matrix.slice(1, 26).map((r) => r.map((c) => (typeof c === 'number' ? c : String(c ?? ''))));
    exportToXlsx('modele-ffbc-palmares.xlsx', [{ name: 'Palmarès', headers, rows }]);
  };

  const handleInlineUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUrl = inlineUrl.trim();
    if (!targetUrl) return;
    setInlineError(null);
    setInlineLoading(true);
    try {
      const { buffer, fileName } = await fetchRemoteSpreadsheet(targetUrl);
      handleLoadBuffers(
        [{ buffer, fileName, sourceLabel: `URL distante · ${fileName}`, sourceUrl: targetUrl }],
        'replace',
      );
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : 'Erreur lors du chargement de l’URL.');
    } finally {
      setInlineLoading(false);
    }
  };

  const allRecords = useMemo(() => {
    if (sources.length === 0) return [];
    return extractRecordsForSources(sources);
  }, [sources, mapping, laureatConfig]);

  const available = useMemo(() => extractAvailablePeriods(allRecords), [allRecords]);

  const filteredRecords = useMemo(
    () => filterRecords(allRecords, criteria),
    [allRecords, criteria],
  );

  const secondaryFilteredRecords = useMemo(
    () =>
      filterRecords(allRecords, {
        ...criteria,
        periodMode: criteria.periodMode === 'custom' ? 'custom' : 'all',
      }),
    [allRecords, criteria],
  );

  const overviewStats = useMemo(
    () => computeOverviewStats(filteredRecords, criteria.periodMode),
    [filteredRecords, criteria.periodMode],
  );

  const riderStandings = useMemo(
    () => computeRiderStandings(filteredRecords, laureatConfig),
    [filteredRecords, laureatConfig],
  );
  const secondaryRiderMap = useMemo(() => {
    const list = computeRiderStandings(secondaryFilteredRecords, laureatConfig);
    return new Map(list.map((r) => [r.riderKey, r]));
  }, [secondaryFilteredRecords, laureatConfig]);
  const clubStandings = useMemo(() => computeClubStandings(filteredRecords), [filteredRecords]);
  const laureatCount = useMemo(
    () => riderStandings.filter((r) => r.isLaureat).length,
    [riderStandings],
  );

  const periodLabel = useMemo(() => {
    if (criteria.periodMode === 'season' && criteria.selectedSeason !== null) {
      return formatSeasonLong(criteria.selectedSeason);
    }
    if (criteria.periodMode === 'year' && criteria.selectedYear !== null) {
      return `Année civile ${criteria.selectedYear} (1 jan – 31 déc)`;
    }
    if (criteria.periodMode === 'custom') {
      const s = criteria.customStart || '…';
      const e = criteria.customEnd || '…';
      return `Période personnalisée (${s} au ${e})`;
    }
    return 'Toutes les périodes du fichier';
  }, [criteria]);

  const periodShortLabel = useMemo(() => {
    if (criteria.periodMode === 'season' && criteria.selectedSeason !== null) {
      return formatSeasonShort(criteria.selectedSeason);
    }
    if (criteria.periodMode === 'year' && criteria.selectedYear !== null) {
      return String(criteria.selectedYear);
    }
    return 'Complet';
  }, [criteria]);

  const hasActiveSecondaryFilters =
    criteria.affiliation !== 'all' ||
    criteria.gender !== 'all' ||
    criteria.brevetType !== '' ||
    criteria.province !== '' ||
    criteria.challenge !== '' ||
    criteria.club !== '';

  const resetSecondaryFilters = () => {
    setCriteria((prev) => ({
      ...prev,
      affiliation: 'all',
      gender: 'all',
      brevetType: '',
      province: '',
      challenge: '',
      club: '',
    }));
  };

  const handleExportFullWorkbook = () => {
    const riderHeaders = [
      'Rang',
      'Lauréat',
      'Nom',
      'Prénom',
      'Club',
      'Randos',
      'Km',
      'D+ (m)',
      'D+ / 100 km',
      'Moy. km / rando',
    ];
    const riderRows = riderStandings.map((r, i) => [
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

    const clubHeaders = [
      'Rang',
      'Club',
      'Cyclistes',
      'Affiliés FFBC',
      'Participations',
      'Km',
      'D+ (m)',
      'Moy. km/cycliste',
      'Moy. km/rando',
    ];
    const clubRows = clubStandings.map((c, i) => [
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

    const typeHeaders = ['Type de rando (Col H)', 'Randos', 'Participations', 'Km', 'D+ (m)', 'Cyclistes'];
    const typeRows = overviewStats.byBrevetType.map((b) => [
      b.label,
      b.uniqueRandos,
      b.count,
      b.km,
      b.elevation,
      b.uniqueRiders,
    ]);

    const provHeaders = ['Province (Col F)', 'Randos', 'Participations', 'Km', 'D+ (m)', 'Cyclistes', 'Clubs'];
    const provRows = overviewStats.byProvince.map((p) => [
      p.label,
      p.uniqueRandos,
      p.count,
      p.km,
      p.elevation,
      p.uniqueRiders,
      p.uniqueClubs,
    ]);

    const chalHeaders = ['Challenge (Col K)', 'Randos', 'Participations', 'Km', 'D+ (m)', 'Cyclistes', 'Clubs'];
    const chalRows = overviewStats.byChallenge.map((c) => [
      c.label,
      c.uniqueRandos,
      c.count,
      c.km,
      c.elevation,
      c.uniqueRiders,
      c.uniqueClubs,
    ]);

    exportToXlsx(`ffbc-palmares-${periodShortLabel}.xlsx`, [
      { name: 'Palmarès Cyclistes', headers: riderHeaders, rows: riderRows },
      { name: 'Palmarès Clubs', headers: clubHeaders, rows: clubRows },
      { name: 'Types de rando', headers: typeHeaders, rows: typeRows },
      { name: 'Provinces', headers: provHeaders, rows: provRows },
      { name: 'Challenges', headers: chalHeaders, rows: chalRows },
    ]);
  };

  const sourcesSummaryLabel =
    sources.length === 1
      ? sources[0].fileName
      : `${sources.length} fichiers (${sources.map((s) => s.fileName).join(', ')})`;

  // Empty / Landing Workspace before a file is loaded
  if (sources.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              FFBC Palmarès
            </span>
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <a href="#import-zone" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Source de données
              </a>
              <a href="#colonnes-ffbc" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Colonnes A–X
              </a>
              <a href="#periodes-rpa" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Périodes RPA
              </a>
            </nav>
            <div className="shrink-0">
              <button
                type="button"
                onClick={handleLoadSample}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                Tester avec un exemple
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-6 py-12 space-y-10">
          <section className="max-w-3xl">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              Palmarès et statistiques des randos FFBC
            </h1>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              Chargez un ou plusieurs fichiers de participations (locaux ou via URL) pour établir automatiquement les classements individuels et par club sur la saison sportive du{' '}
              <span className="font-medium text-slate-900">1er novembre au 31 octobre</span> ou sur l’année civile, et comparez plusieurs années côte à côte.
            </p>
          </section>

          <section id="import-zone" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Local File Card */}
            <div className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-slate-900">
                  <Upload className="h-5 w-5 text-blue-700" />
                  <h2 className="text-base font-semibold">Depuis un ou plusieurs fichiers locaux</h2>
                </div>
                <p className="mt-1.5 text-sm text-slate-600">
                  Sélectionnez ou déposez un ou plusieurs classeurs Excel (.xlsx, .xls, .ods) ou CSV / TSV (ex. plusieurs années).
                </p>
              </div>

              <div className="mt-5">
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setLandingDragging(true);
                  }}
                  onDragLeave={() => setLandingDragging(false)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setLandingDragging(false);
                    const files = Array.from(e.dataTransfer.files ?? []);
                    if (files.length === 0) return;
                    try {
                      const items = await Promise.all(
                        files.map(async (file) => ({
                          buffer: await file.arrayBuffer(),
                          fileName: file.name,
                          sourceLabel: `Fichier local · ${file.name}`,
                        })),
                      );
                      handleLoadBuffers(items, 'replace');
                    } catch (err) {
                      setInlineError(
                        err instanceof Error ? err.message : 'Erreur de lecture du fichier.',
                      );
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors ${
                    landingDragging
                      ? 'border-blue-600 bg-blue-50/50'
                      : 'border-slate-300 bg-slate-50 hover:border-blue-600 hover:bg-blue-50/40'
                  }`}
                >
                  <FileSpreadsheet className="mb-2.5 h-7 w-7 text-slate-500" />
                  <span className="text-sm font-medium text-slate-900">
                    Choisir un ou plusieurs fichiers
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    Sélection multiple possible · traitement dans votre navigateur
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".xlsx,.xls,.ods,.csv,.tsv,.txt"
                    className="hidden"
                    onChange={async (e) => {
                      const files = Array.from(e.target.files ?? []);
                      if (files.length === 0) return;
                      try {
                        const items = await Promise.all(
                          files.map(async (file) => ({
                            buffer: await file.arrayBuffer(),
                            fileName: file.name,
                            sourceLabel: `Fichier local · ${file.name}`,
                          })),
                        );
                        handleLoadBuffers(items, 'replace');
                      } catch (err) {
                        setInlineError(
                          err instanceof Error ? err.message : 'Erreur de lecture du fichier.',
                        );
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Remote URL Card */}
            <div className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-slate-900">
                  <Globe className="h-5 w-5 text-blue-700" />
                  <h2 className="text-base font-semibold">Depuis une URL distante</h2>
                </div>
                <p className="mt-1.5 text-sm text-slate-600">
                  Indiquez l’adresse web d’un fichier CSV/Excel, d’un dépôt GitHub ou d’une feuille Google Sheets partagée.
                </p>
              </div>

              <form onSubmit={handleInlineUrlSubmit} className="mt-5 space-y-3">
                <div>
                  <label htmlFor="landing-url" className="sr-only">
                    URL du fichier
                  </label>
                  <input
                    id="landing-url"
                    type="url"
                    required
                    value={inlineUrl}
                    onChange={(e) => setInlineUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/... ou .../palmares.xlsx"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                {inlineError && <p className="text-xs text-red-700">{inlineError}</p>}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Modèle Excel (.xlsx)
                  </button>
                  <button
                    type="submit"
                    disabled={inlineLoading}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    {inlineLoading ? 'Chargement...' : 'Charger l’URL'}
                  </button>
                </div>
              </form>
            </div>
          </section>

          {/* Column mapping & RPA period summary */}
          <section
            id="colonnes-ffbc"
            className="grid grid-cols-1 gap-6 rounded-lg border border-slate-200 bg-white p-6 md:grid-cols-2"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Structure des colonnes reconnues par défaut
              </h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col A</dt>
                  <dd className="font-medium text-slate-900">Date</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col P</dt>
                  <dd className="font-medium text-slate-900">Affilié FFBC</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col B</dt>
                  <dd className="font-medium text-slate-900">Nom de la rando</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col Q</dt>
                  <dd className="font-medium text-slate-900">Sexe</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col D</dt>
                  <dd className="font-medium text-slate-900">Club organisateur</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col R</dt>
                  <dd className="font-medium text-slate-900">Prénom</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col F</dt>
                  <dd className="font-medium text-slate-900">Province</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col S</dt>
                  <dd className="font-medium text-slate-900">Nom de l’affilié</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col H</dt>
                  <dd className="font-medium text-slate-900">Type de rando</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col U</dt>
                  <dd className="font-medium text-slate-900">Club participant</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col I / J / K</dt>
                  <dd className="font-medium text-slate-900">Km · D+ · Challenge</dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 py-1">
                  <dt className="text-slate-500">Col X</dt>
                  <dd className="font-medium text-slate-900">Fédération</dd>
                </div>
              </dl>
            </div>

            <div id="periodes-rpa" className="flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Périodes sportives (calcul RPA / FFBC) & recoupements
                </h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  L’outil détecte automatiquement les saisons sportives FFBC (du{' '}
                  <span className="font-medium text-slate-900">1er novembre au 31 octobre</span>), les années civiles et permet des sélections de dates personnalisées. Toutes les lettres de colonnes restent modifiables après chargement.
                </p>
              </div>
              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="text-xs text-slate-600">
                  Découvrir l’interface avec 360 participations simulées
                </span>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
                >
                  Charger l’exemple
                </button>
              </div>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof BarChart3 }> = [
    { id: 'overview', label: 'Vue d’ensemble', icon: BarChart3 },
    { id: 'riders', label: 'Palmarès Cyclistes', icon: Award },
    { id: 'clubs', label: 'Palmarès Clubs', icon: Building2 },
    { id: 'club_randos', label: 'Randos Club', icon: Flag },
    { id: 'crosstab', label: 'Recoupements', icon: Table2 },
    { id: 'source', label: 'Données & Colonnes', icon: Settings2 },
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          FFBC Palmarès
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden"
          aria-label="Fermer le menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="space-y-1 p-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Period & Filters Panel */}
      <div className="flex-1 overflow-y-auto border-t border-slate-200 p-4 space-y-5">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Calendar className="h-3.5 w-3.5 text-blue-700" />
            <span>Période d’analyse</span>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'season', label: '1 nov – 31 oct' },
                { id: 'year', label: 'Année civile' },
                { id: 'all', label: 'Tout' },
                { id: 'custom', label: 'Dates' },
              ] as Array<{ id: PeriodMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() =>
                  setCriteria((prev) => ({
                    ...prev,
                    periodMode: m.id,
                    selectedSeason: prev.selectedSeason ?? available.seasons[0] ?? null,
                    selectedYear: prev.selectedYear ?? available.years[0] ?? null,
                  }))
                }
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  criteria.periodMode === m.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {criteria.periodMode === 'season' && (
            <div className="mt-2.5">
              <label htmlFor="season-select" className="block text-xs text-slate-500">
                Saison sportive FFBC
              </label>
              <select
                id="season-select"
                value={criteria.selectedSeason ?? ''}
                onChange={(e) =>
                  setCriteria((prev) => ({
                    ...prev,
                    selectedSeason: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {available.seasons.length === 0 ? (
                  <option value="">Aucune date détectée</option>
                ) : (
                  available.seasons.map((sy) => (
                    <option key={sy} value={sy}>
                      Saison {sy - 1}–{sy} (1 nov – 31 oct)
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {criteria.periodMode === 'year' && (
            <div className="mt-2.5">
              <label htmlFor="year-select" className="block text-xs text-slate-500">
                Année civile
              </label>
              <select
                id="year-select"
                value={criteria.selectedYear ?? ''}
                onChange={(e) =>
                  setCriteria((prev) => ({
                    ...prev,
                    selectedYear: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {available.years.length === 0 ? (
                  <option value="">Aucune année détectée</option>
                ) : (
                  available.years.map((y) => (
                    <option key={y} value={y}>
                      Année {y}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {criteria.periodMode === 'custom' && (
            <div className="mt-2.5 grid grid-cols-1 gap-2">
              <div>
                <label htmlFor="custom-start" className="block text-xs text-slate-500">
                  Du
                </label>
                <input
                  id="custom-start"
                  type="date"
                  value={criteria.customStart}
                  onChange={(e) =>
                    setCriteria((prev) => ({ ...prev, customStart: e.target.value }))
                  }
                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="custom-end" className="block text-xs text-slate-500">
                  Au
                </label>
                <input
                  id="custom-end"
                  type="date"
                  value={criteria.customEnd}
                  onChange={(e) =>
                    setCriteria((prev) => ({ ...prev, customEnd: e.target.value }))
                  }
                  className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                />
              </div>
            </div>
          )}
        </div>

        {/* Criteria Filters */}
        <div className="border-t border-slate-200 pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">Filtres de sélection</span>
            {hasActiveSecondaryFilters && (
              <button
                type="button"
                onClick={resetSecondaryFilters}
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600 hover:text-red-700"
              >
                <RotateCcw className="h-3 w-3" />
                Effacer
              </button>
            )}
          </div>

          <div>
            <label htmlFor="filter-aff" className="block text-xs text-slate-500">
              Statut FFBC (Col {mapping.affiliated})
            </label>
            <select
              id="filter-aff"
              value={criteria.affiliation}
              onChange={(e) =>
                setCriteria((prev) => ({
                  ...prev,
                  affiliation: e.target.value,
                }))
              }
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="all">Tous</option>
              <option value="ffbc_all">FFBC (tout)</option>
              <option value="ffbc_club">FFBC - club</option>
              <option value="ffbc_individuel">FFBC - Individuel</option>
              <option value="autre_fede">Autre Fédé</option>
              <option value="non_affilies">Non Affiliés</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-gender" className="block text-xs text-slate-500">
              Sexe (Col {mapping.gender})
            </label>
            <select
              id="filter-gender"
              value={criteria.gender}
              onChange={(e) =>
                setCriteria((prev) => ({
                  ...prev,
                  gender: e.target.value as FilterCriteria['gender'],
                }))
              }
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="all">Tous</option>
              <option value="F">Femmes (F)</option>
              <option value="H">Hommes (H)</option>
              <option value="Autre">N/A</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-brevet" className="block text-xs text-slate-500">
              Type de rando (Col {mapping.brevetType})
            </label>
            <select
              id="filter-brevet"
              value={criteria.brevetType}
              onChange={(e) => setCriteria((prev) => ({ ...prev, brevetType: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="">Tous les types ({available.brevetTypes.length})</option>
              {available.brevetTypes.map((bt) => (
                <option key={bt} value={bt}>
                  {bt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-province" className="block text-xs text-slate-500">
              Province (Col {mapping.province})
            </label>
            <select
              id="filter-province"
              value={criteria.province}
              onChange={(e) => setCriteria((prev) => ({ ...prev, province: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="">Toutes les provinces ({available.provinces.length})</option>
              {available.provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-challenge" className="block text-xs text-slate-500">
              Challenge (Col {mapping.challenges})
            </label>
            <select
              id="filter-challenge"
              value={criteria.challenge}
              onChange={(e) => setCriteria((prev) => ({ ...prev, challenge: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="">Tous les challenges ({available.challenges.length})</option>
              {available.challenges.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-club" className="block text-xs text-slate-500">
              Club (Col {mapping.club})
            </label>
            <select
              id="filter-club"
              value={criteria.club}
              onChange={(e) => setCriteria((prev) => ({ ...prev, club: e.target.value }))}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="">Tous les clubs ({available.clubs.length})</option>
              {available.clubs.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white shadow-xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-6 border-b border-slate-200 bg-white px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="font-medium text-slate-500 whitespace-nowrap">FFBC Palmarès</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-slate-900">
                {TAB_LABELS[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimer
            </button>
            <button
              type="button"
              onClick={handleExportFullWorkbook}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Exporter (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => {
                setImportMode('append');
                setIsImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter fichier
            </button>
            <button
              type="button"
              onClick={() => {
                setImportMode('replace');
                setIsImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              Charger / URL
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-6 py-6 space-y-6">
          {/* Unboxed Clean Metadata Context Line */}
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">{TAB_LABELS[activeTab]}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-medium text-slate-800">{periodLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="max-w-md truncate" title={sourcesSummaryLabel}>
                  {sourcesSummaryLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {formatInt(filteredRecords.length)} / {formatInt(allRecords.length)} participations
                </span>
                {criteria.periodMode !== 'all' && filteredRecords.length < allRecords.length && !hasActiveSecondaryFilters && (
                  <button
                    type="button"
                    onClick={() => setCriteria((prev) => ({ ...prev, periodMode: 'all' }))}
                    className="font-medium text-blue-700 hover:underline no-print"
                  >
                    (afficher tout le fichier)
                  </button>
                )}
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatKm(overviewStats.totalKm)} km</span>
                {criteria.affiliation !== 'all' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-blue-700">
                      Statut Col {mapping.affiliated} :{' '}
                      {criteria.affiliation === 'ffbc_all'
                        ? 'FFBC (tout)'
                        : criteria.affiliation === 'ffbc_club'
                          ? 'FFBC - club'
                          : criteria.affiliation === 'ffbc_individuel'
                            ? 'FFBC - Individuel'
                            : criteria.affiliation === 'autre_fede'
                              ? 'Autre Fédé'
                              : criteria.affiliation === 'non_affilies'
                                ? 'Non Affiliés'
                                : criteria.affiliation}
                    </span>
                  </>
                )}
                {criteria.gender !== 'all' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-blue-700">
                      Sexe Col {mapping.gender} :{' '}
                      {criteria.gender === 'F'
                        ? 'Femmes (F)'
                        : criteria.gender === 'H'
                          ? 'Hommes (H)'
                          : 'N/A'}
                    </span>
                  </>
                )}
                {criteria.brevetType && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-blue-700">Rando : {criteria.brevetType}</span>
                  </>
                )}
                {criteria.province && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-blue-700">Province : {criteria.province}</span>
                  </>
                )}
                {criteria.club && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-blue-700">Club : {criteria.club}</span>
                  </>
                )}
                {criteria.challenge && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-emerald-700">Challenge : {criteria.challenge}</span>
                  </>
                )}
              </div>
            </div>

            {hasActiveSecondaryFilters && (
              <button
                type="button"
                onClick={resetSecondaryFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:text-red-700 no-print whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Réinitialiser les filtres
              </button>
            )}
          </div>

          {activeTab === 'overview' && (
            <OverviewView
              stats={overviewStats}
              topRiders={riderStandings}
              topClubs={clubStandings}
              periodMode={criteria.periodMode}
              onSelectBrevetType={(bt) =>
                setCriteria((prev) => ({
                  ...prev,
                  brevetType: prev.brevetType === bt ? '' : bt,
                }))
              }
              onSelectProvince={(prov) =>
                setCriteria((prev) => ({
                  ...prev,
                  province: prev.province === prov ? '' : prov,
                }))
              }
              onSelectChallenge={(ch) =>
                setCriteria((prev) => ({
                  ...prev,
                  challenge: prev.challenge === ch ? '' : ch,
                }))
              }
              onNavigate={(t) => setActiveTab(t)}
              onInspectRider={(r) => setInspectedRider(r)}
              allRecords={allRecords}
              availableSeasons={available.seasons}
              availableYears={available.years}
            />
          )}

          {activeTab === 'riders' && (
            <RidersPalmaresView
              standings={riderStandings}
              periodLabel={periodShortLabel}
              selectedClub={criteria.club}
              onInspectRider={(r) => setInspectedRider(r)}
            />
          )}

          {activeTab === 'clubs' && (
            <ClubsPalmaresView
              clubs={clubStandings}
              periodLabel={periodShortLabel}
              onFilterByClub={(clubName) => {
                setCriteria((prev) => ({ ...prev, club: clubName }));
                setActiveTab('riders');
              }}
            />
          )}

          {activeTab === 'club_randos' && (
            <ClubRandosView
              records={secondaryFilteredRecords}
              allRecords={allRecords}
              periodMode={criteria.periodMode}
              selectedSeason={criteria.selectedSeason}
              selectedYear={criteria.selectedYear}
              riderMap={secondaryRiderMap}
              hasActiveFilters={hasActiveSecondaryFilters}
              onResetFilters={resetSecondaryFilters}
              onInspectRider={(r) => setInspectedRider(r)}
            />
          )}

          {activeTab === 'crosstab' && (
            <CrossTabView records={filteredRecords} periodMode={criteria.periodMode} />
          )}

          {activeTab === 'source' && (
            <SourceConfigView
              sources={sources}
              mapping={mapping}
              laureatConfig={laureatConfig}
              records={allRecords}
              filteredRecordsCount={filteredRecords.length}
              laureatCount={laureatCount}
              onChangeMapping={setMapping}
              onChangeLaureatConfig={setLaureatConfig}
              onChangeSheet={(sourceId, sheetName) =>
                setSources((prev) =>
                  prev.map((s) => (s.id === sourceId ? { ...s, selectedSheet: sheetName } : s)),
                )
              }
              onToggleHeaderRow={(sourceId, hasHeader) =>
                setSources((prev) =>
                  prev.map((s) => (s.id === sourceId ? { ...s, hasHeaderRow: hasHeader } : s)),
                )
              }
              onRemoveSource={(sourceId) =>
                setSources((prev) => prev.filter((s) => s.id !== sourceId))
              }
              onOpenImport={(mode) => {
                setImportMode(mode);
                setIsImportOpen(true);
              }}
            />
          )}
        </main>
      </div>

      <SourceModal
        isOpen={isImportOpen}
        hasExistingSources={sources.length > 0}
        initialMode={importMode}
        onClose={() => setIsImportOpen(false)}
        onLoadBuffers={handleLoadBuffers}
        onLoadSample={handleLoadSample}
        onDownloadTemplate={handleDownloadTemplate}
        recentUrls={recentUrls}
      />

      <RiderDrawer rider={inspectedRider} onClose={() => setInspectedRider(null)} />
    </div>
  );
}
