import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Building2, Calendar, Download, Flag, RotateCcw, Search, TrendingUp, Users, X } from 'lucide-react';
import type { BrevetRecord, PeriodMode, RiderStanding } from '../types/palmares';
import { formatInt, formatKm } from '../utils/format';
import { exportToCsv, exportToXlsx, formatSeasonShort } from '../utils/spreadsheet';
import { useMultiSort } from '../utils/tableSort';
import type { ColumnDef, SortRule } from '../utils/tableSort';
import { MultiSortBar, SortHeaderButton } from './TableSortControls';

interface ClubRandosViewProps {
  records: BrevetRecord[];
  allRecords: BrevetRecord[];
  periodMode: PeriodMode;
  selectedSeason: number | null;
  selectedYear: number | null;
  riderMap: Map<string, RiderStanding>;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  onInspectRider: (rider: RiderStanding) => void;
}

interface YearlyRandoSummary {
  periodValue: number;
  label: string;
  shortLabel: string;
  dates: string;
  participants: number;
  uniqueRiders: number;
  participatingClubs: number;
  totalKm: number;
  avgKm: number;
  avgElevation: number;
  deltaParticipantsPct: number | null;
  deltaClubsPct: number | null;
}

interface ParticipatingClubStat {
  club: string;
  participations: number;
  uniqueRiders: number;
  affiliatedRiders: number;
  totalKm: number;
  totalElevation: number;
  avgKm: number;
  avgElevation: number;
}

const ALL_RANDOS_KEY = '__ALL_RANDOS__';

const PERIOD_COLORS = [
  {
    bg: 'bg-blue-600',
    hoverBg: 'bg-blue-700',
    softBg: 'bg-blue-100 border-2 border-blue-600',
    stroke: '#2563eb',
    text: 'text-blue-800',
    labelBg: 'bg-blue-50 border-blue-200 text-blue-900',
  },
  {
    bg: 'bg-emerald-600',
    hoverBg: 'bg-emerald-700',
    softBg: 'bg-emerald-100 border-2 border-emerald-600',
    stroke: '#059669',
    text: 'text-emerald-800',
    labelBg: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  },
  {
    bg: 'bg-amber-600',
    hoverBg: 'bg-amber-700',
    softBg: 'bg-amber-100 border-2 border-amber-600',
    stroke: '#d97706',
    text: 'text-amber-800',
    labelBg: 'bg-amber-50 border-amber-200 text-amber-900',
  },
  {
    bg: 'bg-violet-600',
    hoverBg: 'bg-violet-700',
    softBg: 'bg-violet-100 border-2 border-violet-600',
    stroke: '#7c3aed',
    text: 'text-violet-800',
    labelBg: 'bg-violet-50 border-violet-200 text-violet-900',
  },
  {
    bg: 'bg-rose-600',
    hoverBg: 'bg-rose-700',
    softBg: 'bg-rose-100 border-2 border-rose-600',
    stroke: '#e11d48',
    text: 'text-rose-800',
    labelBg: 'bg-rose-50 border-rose-200 text-rose-900',
  },
];

const CLUB_STAT_COLUMNS: Record<string, ColumnDef<ParticipatingClubStat>> = {
  club: {
    key: 'club',
    label: 'Club participant',
    defaultDir: 'asc',
    getValue: (c) => c.club,
  },
  participations: {
    key: 'participations',
    label: 'Participations',
    defaultDir: 'desc',
    getValue: (c) => c.participations,
  },
  uniqueRiders: {
    key: 'uniqueRiders',
    label: 'Cyclistes',
    defaultDir: 'desc',
    getValue: (c) => c.uniqueRiders,
  },
  affiliatedRiders: {
    key: 'affiliatedRiders',
    label: 'Affiliés FFBC',
    defaultDir: 'desc',
    getValue: (c) => c.affiliatedRiders,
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
  avgKm: {
    key: 'avgKm',
    label: 'Moy. km',
    defaultDir: 'desc',
    getValue: (c) => c.avgKm,
  },
  avgElevation: {
    key: 'avgElevation',
    label: 'Moy. D+',
    defaultDir: 'desc',
    getValue: (c) => c.avgElevation,
  },
};

const CLUB_STAT_LABELS: Record<string, string> = {
  club: 'Club participant',
  participations: 'Participations',
  uniqueRiders: 'Cyclistes',
  affiliatedRiders: 'Affiliés FFBC',
  totalKm: 'Km totaux',
  totalElevation: 'D+ m',
  avgKm: 'Moy. km',
  avgElevation: 'Moy. D+',
};

const INITIAL_CLUB_STAT_SORTS: SortRule[] = [
  { key: 'participations', dir: 'desc' },
  { key: 'totalKm', dir: 'desc' },
];

const PARTICIPANT_COLUMNS: Record<string, ColumnDef<BrevetRecord>> = {
  period: {
    key: 'period',
    label: 'Période',
    defaultDir: 'desc',
    getValue: (r) => r.seasonYear ?? r.calendarYear ?? 0,
  },
  dateIso: {
    key: 'dateIso',
    label: 'Date',
    defaultDir: 'desc',
    getValue: (r) => r.dateIso || r.dateDisplay,
  },
  fullName: {
    key: 'fullName',
    label: 'Cycliste',
    defaultDir: 'asc',
    getValue: (r) => r.fullName,
  },
  club: {
    key: 'club',
    label: 'Club participant',
    defaultDir: 'asc',
    getValue: (r) => r.club,
  },
  affiliated: {
    key: 'affiliated',
    label: 'Statut FFBC',
    defaultDir: 'desc',
    getValue: (r) => (r.isAffiliated === true ? 2 : r.isAffiliated === false ? 1 : 0),
  },
  brevetType: {
    key: 'brevetType',
    label: 'Type de rando',
    defaultDir: 'asc',
    getValue: (r) => r.brevetType,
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

const PARTICIPANT_LABELS: Record<string, string> = {
  period: 'Période',
  dateIso: 'Date',
  fullName: 'Cycliste',
  club: 'Club participant',
  affiliated: 'Statut FFBC',
  brevetType: 'Type de rando',
  km: 'Km',
  elevation: 'D+',
};

const INITIAL_PARTICIPANT_SORTS: SortRule[] = [
  { key: 'dateIso', dir: 'desc' },
  { key: 'fullName', dir: 'asc' },
];

export function ClubRandosView({
  records,
  allRecords,
  periodMode,
  selectedSeason,
  selectedYear,
  riderMap,
  hasActiveFilters = false,
  onResetFilters,
  onInspectRider,
}: ClubRandosViewProps) {
  const [groupBy, setGroupBy] = useState<'season' | 'year'>(
    periodMode === 'year' ? 'year' : 'season',
  );
  const [selectedOrganizerClub, setSelectedOrganizerClub] = useState('');
  const [selectedRando, setSelectedRando] = useState('');
  const [selectedPeriods, setSelectedPeriods] = useState<number[]>([]);
  const [metricMode, setMetricMode] = useState<'both' | 'participants' | 'clubs'>('both');
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const [hoveredPeriod, setHoveredPeriod] = useState<number | null>(null);

  // Participating clubs & participants drilldown state
  const [clubTableSearch, setClubTableSearch] = useState('');
  const [selectedParticipantClub, setSelectedParticipantClub] = useState<string | null>(null);
  const [showAllParticipants, setShowAllParticipants] = useState(false);
  const [participantSearch, setParticipantSearch] = useState('');
  const [filterPeriod, setFilterPeriod] = useState<string>('all');

  const prevSeasonRef = useRef<number | null>(selectedSeason);
  const prevYearRef = useRef<number | null>(selectedYear);

  useEffect(() => {
    if (periodMode === 'year') {
      setGroupBy('year');
      setFilterPeriod('all');
    } else if (periodMode === 'season') {
      setGroupBy('season');
      setFilterPeriod('all');
    } else {
      setFilterPeriod('all');
    }
  }, [periodMode]);

  // List all organizing clubs from allRecords (Col D: organizerClub), with filtered counts from records
  const organizerClubOptions = useMemo(() => {
    const filteredCounts = new Map<string, number>();
    for (const r of records) {
      const name = r.organizerClub || 'Non précisé';
      filteredCounts.set(name, (filteredCounts.get(name) ?? 0) + 1);
    }

    const map = new Map<
      string,
      { name: string; count: number; totalCount: number; periods: Set<number>; randos: Set<string> }
    >();
    for (const r of allRecords) {
      const name = r.organizerClub || 'Non précisé';
      let entry = map.get(name);
      if (!entry) {
        entry = {
          name,
          count: filteredCounts.get(name) ?? 0,
          totalCount: 0,
          periods: new Set(),
          randos: new Set(),
        };
        map.set(name, entry);
      }
      entry.totalCount += 1;
      const p = groupBy === 'season' ? r.seasonYear : r.calendarYear;
      if (p !== null) entry.periods.add(p);
      entry.randos.add(r.randoName);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [allRecords, records, groupBy]);

  useEffect(() => {
    if (organizerClubOptions.length === 0) {
      setSelectedOrganizerClub('');
      return;
    }
    const exists = organizerClubOptions.some((c) => c.name === selectedOrganizerClub);
    if (!selectedOrganizerClub || !exists) {
      const preferred =
        organizerClubOptions.find((c) => c.name !== 'Non précisé' && c.periods.size > 1) ??
        organizerClubOptions.find((c) => c.name !== 'Non précisé') ??
        organizerClubOptions[0];
      if (preferred) setSelectedOrganizerClub(preferred.name);
    }
  }, [organizerClubOptions, selectedOrganizerClub]);

  const allOrganizerRecords = useMemo(
    () => allRecords.filter((r) => (r.organizerClub || 'Non précisé') === selectedOrganizerClub),
    [allRecords, selectedOrganizerClub],
  );

  const organizerRecords = useMemo(
    () => records.filter((r) => (r.organizerClub || 'Non précisé') === selectedOrganizerClub),
    [records, selectedOrganizerClub],
  );

  // Distinct randos for selected club from allRecords (Col B: randoName), with filtered counts from records
  const randoOptions = useMemo(() => {
    const filteredCounts = new Map<string, number>();
    for (const r of organizerRecords) {
      const label = r.randoName || 'Rando';
      filteredCounts.set(label, (filteredCounts.get(label) ?? 0) + 1);
    }

    const map = new Map<string, { label: string; count: number; totalCount: number; periods: Set<number> }>();
    for (const r of allOrganizerRecords) {
      const label = r.randoName || 'Rando';
      let entry = map.get(label);
      if (!entry) {
        entry = {
          label,
          count: filteredCounts.get(label) ?? 0,
          totalCount: 0,
          periods: new Set(),
        };
        map.set(label, entry);
      }
      entry.totalCount += 1;
      const p = groupBy === 'season' ? r.seasonYear : r.calendarYear;
      if (p !== null) entry.periods.add(p);
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }, [allOrganizerRecords, organizerRecords, groupBy]);

  useEffect(() => {
    if (randoOptions.length === 0) {
      setSelectedRando('');
      return;
    }
    if (selectedRando === ALL_RANDOS_KEY && randoOptions.length > 1) return;
    const exists = randoOptions.some((o) => o.label === selectedRando);
    if (!exists) {
      const multiYear = randoOptions.find((o) => o.periods.size > 1);
      setSelectedRando((multiYear ?? randoOptions[0]).label);
    }
  }, [randoOptions, selectedRando]);

  useEffect(() => {
    setSelectedParticipantClub(null);
    setShowAllParticipants(false);
    setFilterPeriod('all');
  }, [selectedOrganizerClub, selectedRando]);

  const allRandoRecords = useMemo(() => {
    if (!selectedRando) return [];
    if (selectedRando === ALL_RANDOS_KEY) return allOrganizerRecords;
    return allOrganizerRecords.filter((r) => (r.randoName || 'Rando') === selectedRando);
  }, [allOrganizerRecords, selectedRando]);

  const randoRecords = useMemo(() => {
    if (!selectedRando) return [];
    if (selectedRando === ALL_RANDOS_KEY) return organizerRecords;
    return organizerRecords.filter((r) => (r.randoName || 'Rando') === selectedRando);
  }, [organizerRecords, selectedRando]);

  // All available periods for this rando (preserved from allRandoRecords), sorted oldest (left) -> newest (right)
  const availablePeriods = useMemo(() => {
    const set = new Set<number>();
    for (const r of allRandoRecords) {
      const p = groupBy === 'season' ? r.seasonYear : r.calendarYear;
      if (p !== null) set.add(p);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [allRandoRecords, groupBy]);

  // Default to up to 5 most recent periods (sorted oldest -> newest) when rando/groupBy changes
  useEffect(() => {
    if (availablePeriods.length === 0) {
      setSelectedPeriods([]);
      return;
    }
    setSelectedPeriods(availablePeriods.slice(-5));
  }, [availablePeriods]);

  // Sync left-sidebar Season / Year dropdown changes while on Randos Club
  useEffect(() => {
    if (selectedSeason !== prevSeasonRef.current) {
      prevSeasonRef.current = selectedSeason;
      if (periodMode === 'season' && selectedSeason !== null && availablePeriods.includes(selectedSeason)) {
        setGroupBy('season');
        setSelectedPeriods((prev) => {
          if (prev.includes(selectedSeason)) return prev;
          return [...prev.slice(-4), selectedSeason].sort((a, b) => a - b);
        });
        setFilterPeriod(String(selectedSeason));
      }
    }
  }, [selectedSeason, periodMode, availablePeriods]);

  useEffect(() => {
    if (selectedYear !== prevYearRef.current) {
      prevYearRef.current = selectedYear;
      if (periodMode === 'year' && selectedYear !== null && availablePeriods.includes(selectedYear)) {
        setGroupBy('year');
        setSelectedPeriods((prev) => {
          if (prev.includes(selectedYear)) return prev;
          return [...prev.slice(-4), selectedYear].sort((a, b) => a - b);
        });
        setFilterPeriod(String(selectedYear));
      }
    }
  }, [selectedYear, periodMode, availablePeriods]);

  const activePeriods = useMemo(
    () =>
      selectedPeriods
        .filter((p) => availablePeriods.includes(p))
        .slice(0, 5)
        .sort((a, b) => a - b),
    [selectedPeriods, availablePeriods],
  );

  useEffect(() => {
    if (filterPeriod !== 'all' && !activePeriods.includes(Number(filterPeriod))) {
      setFilterPeriod('all');
    }
  }, [activePeriods, filterPeriod]);

  // Compute year-over-year summaries for all checked activePeriods (including 0-count periods under filters)
  const allYearlyStats = useMemo<YearlyRandoSummary[]>(() => {
    const map = new Map<
      number,
      {
        records: BrevetRecord[];
        riders: Set<string>;
        clubs: Set<string>;
        dates: Set<string>;
        totalKm: number;
        totalElevation: number;
        elevPositiveCount: number;
      }
    >();

    for (const p of activePeriods) {
      map.set(p, {
        records: [],
        riders: new Set(),
        clubs: new Set(),
        dates: new Set(),
        totalKm: 0,
        totalElevation: 0,
        elevPositiveCount: 0,
      });
    }

    for (const r of randoRecords) {
      const p = groupBy === 'season' ? r.seasonYear : r.calendarYear;
      if (p === null) continue;
      const entry = map.get(p);
      if (!entry) continue;
      entry.records.push(r);
      entry.riders.add(r.riderKey);
      if (r.club && r.club !== 'Indépendant / Sans club') {
        entry.clubs.add(r.club);
      }
      if (r.dateDisplay && r.dateDisplay !== '—') {
        entry.dates.add(r.dateDisplay);
      }
      entry.totalKm += r.km;
      entry.totalElevation += r.elevation;
      if (r.elevation > 0) entry.elevPositiveCount += 1;
    }

    const sortedPeriods = activePeriods;

    return sortedPeriods.map((p, idx) => {
      const d = map.get(p)!;
      const participants = d.records.length;
      const participatingClubs = d.clubs.size;
      const prevPeriod = idx > 0 ? map.get(sortedPeriods[idx - 1])! : null;
      const prevParticipants = prevPeriod ? prevPeriod.records.length : 0;
      const prevClubs = prevPeriod ? prevPeriod.clubs.size : 0;

      const sortedDates = Array.from(d.dates).sort();
      const dateStr =
        sortedDates.length <= 2
          ? sortedDates.join(', ')
          : `${sortedDates[0]} … (${sortedDates.length} dates)`;

      return {
        periodValue: p,
        label: groupBy === 'season' ? `Saison ${formatSeasonShort(p)}` : `Année ${p}`,
        shortLabel: groupBy === 'season' ? formatSeasonShort(p) : String(p),
        dates: dateStr || '—',
        participants,
        uniqueRiders: d.riders.size,
        participatingClubs,
        totalKm: Math.round(d.totalKm * 10) / 10,
        avgKm: participants > 0 ? Math.round(d.totalKm / participants) : 0,
        avgElevation:
          d.elevPositiveCount > 0 ? Math.round(d.totalElevation / d.elevPositiveCount) : 0,
        deltaParticipantsPct:
          prevPeriod && prevParticipants > 0
            ? Math.round(((participants - prevParticipants) / prevParticipants) * 100)
            : null,
        deltaClubsPct:
          prevPeriod && prevClubs > 0
            ? Math.round(((participatingClubs - prevClubs) / prevClubs) * 100)
            : null,
      };
    });
  }, [randoRecords, groupBy, activePeriods]);

  // Records scoped to checked seasons/periods (and optional clicked period filter)
  const periodScopedRecords = useMemo(() => {
    if (activePeriods.length === 0) return randoRecords;
    return randoRecords.filter((r) => {
      const p = groupBy === 'season' ? r.seasonYear : r.calendarYear;
      if (p === null) return false;
      if (!activePeriods.includes(p)) return false;
      if (filterPeriod !== 'all' && String(p) !== filterPeriod) return false;
      return true;
    });
  }, [randoRecords, activePeriods, groupBy, filterPeriod]);

  // Aggregate KPIs across checked periods
  const overallKpis = useMemo(() => {
    const riders = new Set<string>();
    const clubs = new Set<string>();
    const provinces = new Set<string>();
    let totalKm = 0;
    let totalElevation = 0;
    let elevPositiveCount = 0;

    for (const r of periodScopedRecords) {
      riders.add(r.riderKey);
      if (r.club && r.club !== 'Indépendant / Sans club') clubs.add(r.club);
      if (r.province && r.province !== 'Non précisée') provinces.add(r.province);
      totalKm += r.km;
      totalElevation += r.elevation;
      if (r.elevation > 0) elevPositiveCount += 1;
    }

    const scopedStats =
      filterPeriod === 'all'
        ? allYearlyStats
        : allYearlyStats.filter((y) => String(y.periodValue) === filterPeriod);
    const editions = scopedStats.length;
    const avgClubsPerEdition =
      editions > 0
        ? Math.round(
            scopedStats.reduce((sum, y) => sum + y.participatingClubs, 0) / editions,
          )
        : 0;

    return {
      editions,
      totalParticipations: periodScopedRecords.length,
      uniqueRiders: riders.size,
      totalDistinctClubs: clubs.size,
      avgClubsPerEdition,
      avgKm:
        periodScopedRecords.length > 0
          ? Math.round(totalKm / periodScopedRecords.length)
          : 0,
      avgElevation:
        elevPositiveCount > 0 ? Math.round(totalElevation / elevPositiveCount) : 0,
      provinces: Array.from(provinces).join(', ') || 'Non précisée',
    };
  }, [periodScopedRecords, allYearlyStats, filterPeriod]);

  // Compute participating clubs stats table (for the list below chart)
  const participatingClubStats = useMemo<ParticipatingClubStat[]>(() => {
    const map = new Map<
      string,
      {
        participations: number;
        riders: Map<string, boolean | null>;
        totalKm: number;
        totalElevation: number;
        elevPositiveCount: number;
      }
    >();

    for (const r of periodScopedRecords) {
      const clubName = r.club || 'Indépendant / Sans club';
      let entry = map.get(clubName);
      if (!entry) {
        entry = {
          participations: 0,
          riders: new Map(),
          totalKm: 0,
          totalElevation: 0,
          elevPositiveCount: 0,
        };
        map.set(clubName, entry);
      }
      entry.participations += 1;
      entry.totalKm += r.km;
      entry.totalElevation += r.elevation;
      if (r.elevation > 0) entry.elevPositiveCount += 1;
      const prev = entry.riders.get(r.riderKey);
      if (prev === undefined || r.isAffiliated === true || (prev === null && r.isAffiliated === false)) {
        entry.riders.set(r.riderKey, r.isAffiliated);
      }
    }

    return Array.from(map.entries()).map(([club, d]) => {
      let affiliatedRiders = 0;
      for (const aff of d.riders.values()) {
        if (aff === true) affiliatedRiders++;
      }
      return {
        club,
        participations: d.participations,
        uniqueRiders: d.riders.size,
        affiliatedRiders,
        totalKm: Math.round(d.totalKm * 10) / 10,
        totalElevation: Math.round(d.totalElevation),
        avgKm: d.participations > 0 ? Math.round(d.totalKm / d.participations) : 0,
        avgElevation:
          d.elevPositiveCount > 0 ? Math.round(d.totalElevation / d.elevPositiveCount) : 0,
      };
    });
  }, [periodScopedRecords]);

  const filteredParticipatingClubs = useMemo(() => {
    const q = clubTableSearch.trim().toLowerCase();
    if (!q) return participatingClubStats;
    return participatingClubStats.filter((c) => c.club.toLowerCase().includes(q));
  }, [participatingClubStats, clubTableSearch]);

  const {
    sorts: clubSorts,
    multiMode: clubMultiMode,
    setMultiMode: setClubMultiMode,
    toggleSort: toggleClubSort,
    flipRule: flipClubRule,
    removeRule: removeClubRule,
    resetSorts: resetClubSorts,
    sortedRows: sortedClubStats,
  } = useMultiSort(filteredParticipatingClubs, CLUB_STAT_COLUMNS, INITIAL_CLUB_STAT_SORTS);

  // Filtered participants for clicked participating club (or all participants if toggled)
  const filteredParticipants = useMemo(() => {
    if (!selectedParticipantClub && !showAllParticipants) return [];
    const q = participantSearch.trim().toLowerCase();
    return periodScopedRecords.filter((r) => {
      const recClub = r.club || 'Indépendant / Sans club';
      if (selectedParticipantClub && recClub !== selectedParticipantClub) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        recClub.toLowerCase().includes(q) ||
        r.brevetType.toLowerCase().includes(q)
      );
    });
  }, [periodScopedRecords, selectedParticipantClub, showAllParticipants, participantSearch]);

  const selectedClubSummary = useMemo(
    () =>
      selectedParticipantClub
        ? participatingClubStats.find((c) => c.club === selectedParticipantClub) ?? null
        : null,
    [participatingClubStats, selectedParticipantClub],
  );

  const {
    sorts,
    multiMode,
    setMultiMode,
    toggleSort,
    flipRule,
    removeRule,
    resetSorts,
    sortedRows,
  } = useMultiSort(filteredParticipants, PARTICIPANT_COLUMNS, INITIAL_PARTICIPANT_SORTS);

  const maxParticipants = useMemo(
    () => Math.max(1, ...allYearlyStats.map((y) => y.participants)),
    [allYearlyStats],
  );
  const maxClubs = useMemo(
    () => Math.max(1, ...allYearlyStats.map((y) => y.participatingClubs)),
    [allYearlyStats],
  );

  const hoveredSummary =
    hoveredPeriod !== null
      ? allYearlyStats.find((y) => y.periodValue === hoveredPeriod) ?? null
      : null;

  const selectedRandoDisplay =
    selectedRando === ALL_RANDOS_KEY
      ? `Toutes les randos de ${selectedOrganizerClub}`
      : `${selectedOrganizerClub} — ${selectedRando}`;

  // SVG Line Chart geometry
  const svgW = 720;
  const svgH = 220;
  const padL = 48;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const xForIdx = (idx: number, total: number) =>
    total <= 1 ? padL + plotW / 2 : padL + (idx / (total - 1)) * plotW;

  const buildClubsExportData = () => {
    const headers = [
      'Rang',
      'Club participant (Col U)',
      'Participations',
      'Cyclistes distincts',
      'Affiliés FFBC',
      'Km totaux',
      'D+ total (m)',
      'Moy. km',
      'Moy. D+ (hors 0)',
    ];
    const rows = sortedClubStats.map((c, idx) => [
      idx + 1,
      c.club,
      c.participations,
      c.uniqueRiders,
      c.affiliatedRiders,
      c.totalKm,
      c.totalElevation,
      c.avgKm,
      c.avgElevation,
    ]);
    return { headers, rows };
  };

  const buildParticipantsExportData = () => {
    const headers = [
      groupBy === 'season' ? 'Saison' : 'Année',
      'Date (Col A)',
      'Nom de la rando (Col B)',
      'Club organisateur (Col D)',
      'Cycliste (Col S/R)',
      'Club participant (Col U)',
      'Statut FFBC (Col P)',
      'Type de rando (Col H)',
      'Km',
      'D+ (m)',
    ];
    const rows = sortedRows.map((r) => {
      const p = groupBy === 'season' ? r.seasonYear : r.calendarYear;
      const pLabel =
        p === null ? '—' : groupBy === 'season' ? formatSeasonShort(p) : String(p);
      return [
        pLabel,
        r.dateDisplay,
        r.randoName,
        r.organizerClub,
        r.fullName,
        r.club,
        r.isAffiliated === true
          ? 'Affilié FFBC'
          : r.isAffiliated === false
            ? 'Non affilié'
            : 'Non précisé',
        r.brevetType,
        r.km,
        r.elevation,
      ];
    });
    return { headers, rows };
  };

  if (allRecords.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Aucune donnée chargée pour analyser les randos par club.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Club & Rando Selection Card (always visible; Col D = Club organisateur, Col B = Nom de la rando) */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Sélection du club organisateur et de la randonnée
            </h2>
            <p className="text-xs text-slate-500">
              Club organisateur (Col D) et nom de la rando (Col B) · comparaison jusqu’à 5 périodes
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setGroupBy('season');
                setFilterPeriod('all');
              }}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                groupBy === 'season'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Par saison (1 nov – 31 oct)
            </button>
            <button
              type="button"
              onClick={() => {
                setGroupBy('year');
                setFilterPeriod('all');
              }}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                groupBy === 'year'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Par année civile
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="rando-club-select" className="block text-xs font-medium text-slate-600">
              Club organisateur (Col D · {organizerClubOptions.length})
            </label>
            <select
              id="rando-club-select"
              value={selectedOrganizerClub}
              onChange={(e) => setSelectedOrganizerClub(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            >
              {organizerClubOptions.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({formatInt(c.count)} part. · {c.randos.size}{' '}
                  {c.randos.size > 1 ? 'randos' : 'rando'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rando-event-select" className="block text-xs font-medium text-slate-600">
              Nom de la rando (Col B · {randoOptions.length})
            </label>
            <select
              id="rando-event-select"
              value={selectedRando}
              onChange={(e) => setSelectedRando(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            >
              {randoOptions.length > 1 && (
                <option value={ALL_RANDOS_KEY}>
                  Toutes les randos de ce club ({randoOptions.length})
                </option>
              )}
              {randoOptions.map((r) => (
                <option key={r.label} value={r.label}>
                  {r.label} ({formatInt(r.count)} part.)
                </option>
              ))}
            </select>
          </div>
        </div>

        {randoRecords.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <span>
              Aucune participation ne correspond aux filtres actifs pour{' '}
              <span className="font-semibold">{selectedRandoDisplay}</span>.
            </span>
            {hasActiveFilters && onResetFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:text-red-700"
              >
                <RotateCcw className="h-3 w-3" />
                Réinitialiser les filtres
              </button>
            )}
          </div>
        )}
      </section>

      {/* 4-Column KPI Strip for Selected Rando */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-blue-700" />
            <span>Éditions comparées</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInt(overallKpis.editions)}{' '}
            <span className="text-sm font-normal text-slate-500">
              {groupBy === 'season'
                ? overallKpis.editions > 1
                  ? 'saisons'
                  : 'saison'
                : overallKpis.editions > 1
                  ? 'années'
                  : 'année'}
            </span>
          </div>
          <div className="mt-1.5 truncate text-xs text-slate-500" title={overallKpis.provinces}>
            Province : {overallKpis.provinces}
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Users className="h-3.5 w-3.5 text-blue-700" />
            <span>Participations cumulées</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInt(overallKpis.totalParticipations)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatInt(overallKpis.uniqueRiders)} cyclistes distincts
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Building2 className="h-3.5 w-3.5 text-emerald-700" />
            <span>Clubs participants (Col U)</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInt(overallKpis.totalDistinctClubs)}{' '}
            <span className="text-sm font-normal text-slate-500">distincts</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Moy. {formatInt(overallKpis.avgClubsPerEdition)} clubs / édition
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Flag className="h-3.5 w-3.5 text-slate-600" />
            <span>Distance & D+ moyens</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInt(overallKpis.avgKm)} <span className="text-sm font-normal text-slate-500">km</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Moy. {formatInt(overallKpis.avgElevation)} m D+ (hors D+ = 0)
          </div>
        </div>
      </section>

      {/* Year-over-Year Chart + Checkboxes below chart */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Évolution d’une année sur l’autre · {selectedRandoDisplay}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {hoveredSummary
                ? `${hoveredSummary.label} (${hoveredSummary.dates}) : ${formatInt(hoveredSummary.participants)} participants · ${formatInt(hoveredSummary.participatingClubs)} clubs participants · ${formatInt(hoveredSummary.uniqueRiders)} cyclistes distincts · Moy. ${formatInt(hoveredSummary.avgKm)} km`
                : 'Survolez une période pour le détail ou cliquez dessus pour filtrer les clubs ci-dessous'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Bar / Line Toggle */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  chartType === 'bar'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Barres
              </button>
              <button
                type="button"
                onClick={() => setChartType('line')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  chartType === 'line'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                Lignes
              </button>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'both', label: 'Participants & Clubs' },
                  { id: 'participants', label: 'Participants' },
                  { id: 'clubs', label: 'Clubs' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMetricMode(opt.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    metricMode === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {chartType === 'bar' ? (
              <>
                {(metricMode === 'both' || metricMode === 'participants') && (
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <span className="h-3 w-3 rounded-sm bg-slate-700" />
                    Barre pleine : Participants (couleur selon la saison)
                  </span>
                )}
                {(metricMode === 'both' || metricMode === 'clubs') && (
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <span className="h-3 w-3 rounded-sm border-2 border-slate-700 bg-slate-100" />
                    {metricMode === 'both'
                      ? 'Barre encadrée : Clubs participants (Col U)'
                      : 'Clubs participants (Col U)'}
                  </span>
                )}
              </>
            ) : (
              <>
                {(metricMode === 'both' || metricMode === 'participants') && (
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <span className="h-0.5 w-4 bg-blue-600" />
                    Participants
                  </span>
                )}
                {(metricMode === 'both' || metricMode === 'clubs') && (
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <span className="h-0.5 w-4 bg-emerald-600" />
                    Clubs participants (Col U)
                  </span>
                )}
              </>
            )}
          </div>
          {metricMode === 'both' && (
            <span className="text-[11px] text-slate-400">
              Échelle propre à chaque série avec valeurs exactes affichées
            </span>
          )}
        </div>

        {/* Chart Render (oldest left -> newest right) */}
        {allYearlyStats.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Cochez au moins une saison/année ci-dessous pour afficher le graphique.
          </div>
        ) : chartType === 'line' ? (
          <div className="pt-2">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-56 overflow-visible">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH - t * plotH;
                const refMax = metricMode === 'clubs' ? maxClubs : maxParticipants;
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={t === 0 ? undefined : '4 4'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      {formatInt(Math.round(refMax * t))}
                    </text>
                  </g>
                );
              })}

              {(metricMode === 'both' || metricMode === 'participants') &&
                allYearlyStats.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={allYearlyStats
                      .map((item, idx) => {
                        const x = xForIdx(idx, allYearlyStats.length);
                        const y = padT + plotH - (item.participants / maxParticipants) * plotH;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                )}

              {(metricMode === 'both' || metricMode === 'clubs') &&
                allYearlyStats.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#059669"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={allYearlyStats
                      .map((item, idx) => {
                        const x = xForIdx(idx, allYearlyStats.length);
                        const y = padT + plotH - (item.participatingClubs / maxClubs) * plotH;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                )}

              {allYearlyStats.map((item, idx) => {
                const x = xForIdx(idx, allYearlyStats.length);
                const yP = padT + plotH - (item.participants / maxParticipants) * plotH;
                const yC = padT + plotH - (item.participatingClubs / maxClubs) * plotH;
                const pColor = PERIOD_COLORS[idx % PERIOD_COLORS.length];
                const isSelected = filterPeriod === String(item.periodValue);
                const isHovered = hoveredPeriod === item.periodValue;

                return (
                  <g
                    key={item.periodValue}
                    onMouseEnter={() => setHoveredPeriod(item.periodValue)}
                    onMouseLeave={() => setHoveredPeriod(null)}
                    onClick={() =>
                      setFilterPeriod((prev) =>
                        prev === String(item.periodValue) ? 'all' : String(item.periodValue),
                      )
                    }
                    className="cursor-pointer"
                  >
                    {(metricMode === 'both' || metricMode === 'participants') && (
                      <>
                        <circle
                          cx={x}
                          cy={yP}
                          r={isHovered || isSelected ? 6 : 4.5}
                          fill={pColor.stroke}
                          stroke="#ffffff"
                          strokeWidth={2}
                        />
                        <text
                          x={x}
                          y={Math.max(12, yP - 10)}
                          textAnchor="middle"
                          className="fill-blue-800 font-mono text-[10px] font-semibold"
                        >
                          {formatInt(item.participants)}
                        </text>
                      </>
                    )}
                    {(metricMode === 'both' || metricMode === 'clubs') && (
                      <>
                        <circle
                          cx={x}
                          cy={yC}
                          r={isHovered || isSelected ? 5.5 : 4}
                          fill="#059669"
                          stroke="#ffffff"
                          strokeWidth={2}
                        />
                        <text
                          x={x}
                          y={Math.min(padT + plotH - 4, yC + 14)}
                          textAnchor="middle"
                          className="fill-emerald-800 font-mono text-[10px] font-semibold"
                        >
                          {formatInt(item.participatingClubs)} cl.
                        </text>
                      </>
                    )}
                    <text
                      x={x}
                      y={svgH - 10}
                      textAnchor="middle"
                      className={`text-[11px] font-semibold ${
                        isSelected ? 'fill-blue-800' : 'fill-slate-700'
                      }`}
                    >
                      {item.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <div className="table-scroll">
            <div className="flex min-w-max items-end justify-around gap-4 border-b border-slate-200 px-2 pt-6 pb-2 h-64">
              {allYearlyStats.map((item, idx) => {
                const pPct =
                  item.participants > 0
                    ? Math.max(8, Math.round((item.participants / maxParticipants) * 100))
                    : 0;
                const cPct =
                  item.participatingClubs > 0
                    ? Math.max(8, Math.round((item.participatingClubs / maxClubs) * 100))
                    : 0;
                const color = PERIOD_COLORS[idx % PERIOD_COLORS.length];
                const isSelected = filterPeriod === String(item.periodValue);
                const isHovered = hoveredPeriod === item.periodValue;

                return (
                  <button
                    key={item.periodValue}
                    type="button"
                    onMouseEnter={() => setHoveredPeriod(item.periodValue)}
                    onMouseLeave={() => setHoveredPeriod(null)}
                    onClick={() =>
                      setFilterPeriod((prev) =>
                        prev === String(item.periodValue) ? 'all' : String(item.periodValue),
                      )
                    }
                    className={`group flex h-full min-w-[96px] flex-1 max-w-[165px] flex-col items-center justify-end rounded-lg px-2 pt-1 transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 ring-1 ring-blue-300'
                        : isHovered
                          ? 'bg-slate-50'
                          : ''
                    }`}
                  >
                    <div className="flex w-full flex-1 items-end justify-center gap-2">
                      {(metricMode === 'both' || metricMode === 'participants') && (
                        <div className="flex h-full flex-1 max-w-[46px] flex-col items-center justify-end">
                          <span className={`mb-1 font-mono text-xs font-semibold tabular-nums ${color.text}`}>
                            {formatInt(item.participants)}
                          </span>
                          <div className="flex w-full flex-1 items-end">
                            <div
                              style={{ height: `${pPct}%` }}
                              className={`w-full rounded-t transition-all duration-150 ${
                                item.participants === 0
                                  ? 'h-1 bg-slate-200'
                                  : isHovered || isSelected
                                    ? color.hoverBg
                                    : color.bg
                              }`}
                            />
                          </div>
                        </div>
                      )}

                      {(metricMode === 'both' || metricMode === 'clubs') && (
                        <div className="flex h-full flex-1 max-w-[46px] flex-col items-center justify-end">
                          <span className={`mb-1 font-mono text-xs font-semibold tabular-nums ${color.text}`}>
                            {formatInt(item.participatingClubs)}
                          </span>
                          <div className="flex w-full flex-1 items-end">
                            <div
                              style={{ height: `${cPct}%` }}
                              className={`w-full rounded-t transition-all duration-150 ${
                                item.participatingClubs === 0
                                  ? 'h-1 bg-slate-200'
                                  : metricMode === 'both'
                                    ? color.softBg
                                    : color.bg
                              }`}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-2 text-center">
                      <div className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {item.shortLabel}
                      </div>
                      {metricMode === 'both' && (
                        <div className="text-[10px] text-slate-500 whitespace-nowrap">
                          Part. / Clubs
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Season / Year Checkboxes below the chart (oldest left -> newest right, up to 5) */}
        <div className="border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              {groupBy === 'season'
                ? 'Saisons affichées (jusqu’à 5, de la plus ancienne à la plus récente) :'
                : 'Années affichées (jusqu’à 5, de la plus ancienne à la plus récente) :'}
            </span>
            {filterPeriod !== 'all' && (
              <button
                type="button"
                onClick={() => setFilterPeriod('all')}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Afficher toutes les périodes cochées
              </button>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            {availablePeriods.map((p) => {
              const checked = activePeriods.includes(p);
              const activeIdx = activePeriods.indexOf(p);
              const colorInfo =
                activeIdx >= 0 ? PERIOD_COLORS[activeIdx % PERIOD_COLORS.length] : null;
              const disabled = !checked && activePeriods.length >= 5;
              const label =
                groupBy === 'season' ? `Saison ${formatSeasonShort(p)}` : `Année ${p}`;

              return (
                <label
                  key={p}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    checked && colorInfo
                      ? `${colorInfo.labelBg} font-semibold cursor-pointer`
                      : disabled
                        ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={(e) => {
                      if (e.target.checked) {
                        if (activePeriods.length >= 5) return;
                        setSelectedPeriods([...activePeriods, p].sort((a, b) => a - b));
                      } else {
                        setSelectedPeriods(activePeriods.filter((x) => x !== p));
                        if (filterPeriod === String(p)) setFilterPeriod('all');
                      }
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>{label}</span>
                  {checked && colorInfo && (
                    <span className={`inline-block h-2.5 w-2.5 rounded-full ${colorInfo.bg}`} />
                  )}
                </label>
              );
            })}
          </div>
        </div>

        {/* Yearly Summary Comparison Table */}
        {allYearlyStats.length > 0 && (
          <div className="table-scroll rounded-lg border border-slate-200">
            <table className="w-full min-w-max text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">
                    {groupBy === 'season' ? 'Saison' : 'Année'}
                  </th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Date(s)</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Participants</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Évol. part.</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Clubs participants</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Évol. clubs</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Cyclistes distincts</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Km total</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Moy. km</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Moy. D+ (hors 0)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allYearlyStats.map((row, idx) => {
                  const isSelected = filterPeriod === String(row.periodValue);
                  const color = PERIOD_COLORS[idx % PERIOD_COLORS.length];
                  return (
                    <tr
                      key={row.periodValue}
                      onClick={() =>
                        setFilterPeriod((prev) =>
                          prev === String(row.periodValue) ? 'all' : String(row.periodValue),
                        )
                      }
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span className={`h-2.5 w-2.5 rounded-full ${color.bg}`} />
                          {row.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {row.dates}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-blue-800 tabular-nums whitespace-nowrap">
                        {formatInt(row.participants)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.deltaParticipantsPct === null ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span
                            className={
                              row.deltaParticipantsPct >= 0
                                ? 'text-emerald-700 font-medium'
                                : 'text-red-600 font-medium'
                            }
                          >
                            {row.deltaParticipantsPct >= 0 ? '+' : ''}
                            {row.deltaParticipantsPct} %
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-800 tabular-nums whitespace-nowrap">
                        {formatInt(row.participatingClubs)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.deltaClubsPct === null ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span
                            className={
                              row.deltaClubsPct >= 0
                                ? 'text-emerald-700 font-medium'
                                : 'text-red-600 font-medium'
                            }
                          >
                            {row.deltaClubsPct >= 0 ? '+' : ''}
                            {row.deltaClubsPct} %
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {formatInt(row.uniqueRiders)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        {formatKm(row.totalKm)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {formatInt(row.avgKm)} km
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatInt(row.avgElevation)} m
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Participating Clubs List (Col U) with full stats — clicking a club reveals its participants */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-4">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Clubs participants à cette rando (Col U)
              </h3>
              <p className="text-xs text-slate-500">
                Cliquez sur un club dans la liste pour afficher le détail de ses participants
              </p>
            </div>
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={clubTableSearch}
                onChange={(e) => setClubTableSearch(e.target.value)}
                placeholder="Rechercher un club participant..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <span className="mr-2 text-xs text-slate-500 tabular-nums">
              {formatInt(sortedClubStats.length)} clubs
            </span>
            <button
              type="button"
              onClick={() => {
                const { headers, rows } = buildClubsExportData();
                exportToCsv('clubs-participants-rando-ffbc.csv', headers, rows);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Exporter CSV
            </button>
            <button
              type="button"
              onClick={() => {
                const { headers, rows } = buildClubsExportData();
                exportToXlsx('clubs-participants-rando-ffbc.xlsx', [
                  { name: 'Clubs participants', headers, rows },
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
            sorts={clubSorts}
            labels={CLUB_STAT_LABELS}
            multiMode={clubMultiMode}
            onToggleMultiMode={() => setClubMultiMode((m) => !m)}
            onFlipRule={flipClubRule}
            onRemoveRule={removeClubRule}
            onReset={resetClubSorts}
          />

          <div className="table-scroll">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="w-14 px-4 py-3 text-right whitespace-nowrap">Rang</th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    <SortHeaderButton
                      colKey="club"
                      label="Club participant (Col U)"
                      sorts={clubSorts}
                      onToggle={toggleClubSort}
                    />
                  </th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    <SortHeaderButton
                      colKey="participations"
                      label="Participations"
                      sorts={clubSorts}
                      align="right"
                      onToggle={toggleClubSort}
                    />
                  </th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    <SortHeaderButton
                      colKey="uniqueRiders"
                      label="Cyclistes"
                      sorts={clubSorts}
                      align="right"
                      onToggle={toggleClubSort}
                    />
                  </th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    <SortHeaderButton
                      colKey="affiliatedRiders"
                      label="Affiliés FFBC"
                      sorts={clubSorts}
                      align="right"
                      onToggle={toggleClubSort}
                    />
                  </th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    <SortHeaderButton
                      colKey="totalKm"
                      label="Km totaux"
                      sorts={clubSorts}
                      align="right"
                      onToggle={toggleClubSort}
                    />
                  </th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    <SortHeaderButton
                      colKey="totalElevation"
                      label="D+ m"
                      sorts={clubSorts}
                      align="right"
                      onToggle={toggleClubSort}
                    />
                  </th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    <SortHeaderButton
                      colKey="avgKm"
                      label="Moy. km"
                      sorts={clubSorts}
                      align="right"
                      onToggle={toggleClubSort}
                    />
                  </th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">
                    <SortHeaderButton
                      colKey="avgElevation"
                      label="Moy. D+ (hors 0)"
                      sorts={clubSorts}
                      align="right"
                      onToggle={toggleClubSort}
                    />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedClubStats.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-10 text-center text-sm text-slate-500">
                      Aucun club participant trouvé pour cette sélection.
                    </td>
                  </tr>
                ) : (
                  sortedClubStats.map((c, idx) => {
                    const isActive = selectedParticipantClub === c.club;
                    return (
                      <tr
                        key={c.club}
                        onClick={() => {
                          setSelectedParticipantClub(c.club);
                          setShowAllParticipants(false);
                          setParticipantSearch('');
                        }}
                        className={`cursor-pointer transition-colors ${
                          isActive ? 'bg-blue-50/80' : 'hover:bg-blue-50/50'
                        }`}
                        title="Cliquer pour afficher les participants de ce club"
                      >
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                          <span className={idx < 3 ? 'text-amber-700' : 'text-slate-400'}>
                            {idx + 1}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                          <span className={isActive ? 'text-blue-800 font-semibold' : 'hover:text-blue-700'}>
                            {c.club}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatInt(c.participations)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {formatInt(c.uniqueRiders)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-emerald-700 tabular-nums whitespace-nowrap">
                          {formatInt(c.affiliatedRiders)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatKm(c.totalKm)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                          {formatInt(c.totalElevation)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {formatInt(c.avgKm)} km
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatInt(c.avgElevation)} m
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Optional button below clubs table to view all participants inline */}
      {!showAllParticipants ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-white px-5 py-4">
          <span className="text-xs text-slate-600">
            Cliquez sur n’importe quel club dans le tableau ci-dessus pour ouvrir la liste de ses participants sur{' '}
            <span className="font-semibold text-slate-900">{selectedRandoDisplay}</span>.
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedParticipantClub(null);
              setShowAllParticipants(true);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Afficher tous les participants ({formatInt(periodScopedRecords.length)})
          </button>
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-blue-200 bg-white px-5 py-4">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Tous les participants · {selectedRandoDisplay}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAllParticipants(false)}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    <X className="h-3 w-3" />
                    Fermer
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Cliquez sur un cycliste pour ouvrir sa fiche complète
                </p>
              </div>

              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                  placeholder="Rechercher un participant..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <span className="mr-2 text-xs text-slate-500 tabular-nums">
                {formatInt(sortedRows.length)} participations
              </span>
              <button
                type="button"
                onClick={() => {
                  const { headers, rows } = buildParticipantsExportData();
                  exportToCsv('participants-rando-club-ffbc.csv', headers, rows);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Exporter CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  const { headers, rows } = buildParticipantsExportData();
                  exportToXlsx('participants-rando-club-ffbc.xlsx', [
                    { name: 'Participants', headers, rows },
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
              labels={PARTICIPANT_LABELS}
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
                    <th className="px-4 py-3 whitespace-nowrap">
                      <SortHeaderButton
                        colKey="period"
                        label={groupBy === 'season' ? 'Saison' : 'Année'}
                        sorts={sorts}
                        onToggle={toggleSort}
                      />
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <SortHeaderButton
                        colKey="dateIso"
                        label="Date (Col A)"
                        sorts={sorts}
                        onToggle={toggleSort}
                      />
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <SortHeaderButton
                        colKey="fullName"
                        label="Participant (Col S / R)"
                        sorts={sorts}
                        onToggle={toggleSort}
                      />
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <SortHeaderButton
                        colKey="club"
                        label="Club participant (Col U)"
                        sorts={sorts}
                        onToggle={toggleSort}
                      />
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <SortHeaderButton
                        colKey="affiliated"
                        label="Statut FFBC (Col P)"
                        sorts={sorts}
                        onToggle={toggleSort}
                      />
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <SortHeaderButton
                        colKey="brevetType"
                        label="Type de rando (Col H)"
                        sorts={sorts}
                        onToggle={toggleSort}
                      />
                    </th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">
                      <SortHeaderButton
                        colKey="km"
                        label="Km (Col I)"
                        sorts={sorts}
                        align="right"
                        onToggle={toggleSort}
                      />
                    </th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">
                      <SortHeaderButton
                        colKey="elevation"
                        label="D+ m (Col J)"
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
                        Aucun participant ne correspond aux critères sélectionnés.
                      </td>
                    </tr>
                  ) : (
                    sortedRows.map((rec, idx) => {
                      const p = groupBy === 'season' ? rec.seasonYear : rec.calendarYear;
                      const pLabel =
                        p === null ? '—' : groupBy === 'season' ? formatSeasonShort(p) : String(p);
                      const standing = riderMap.get(rec.riderKey);
                      return (
                        <tr
                          key={`${rec.sourceFileName ?? 'src'}-${rec.rowIndex}-${idx}`}
                          onClick={() => {
                            if (standing) onInspectRider(standing);
                          }}
                          className={
                            standing
                              ? 'cursor-pointer transition-colors hover:bg-blue-50/50'
                              : 'hover:bg-slate-50'
                          }
                          title={standing ? 'Cliquer pour voir la fiche du cycliste' : undefined}
                        >
                          <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                            {pLabel}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {rec.dateDisplay}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                            {rec.fullName}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-700 whitespace-nowrap">
                            {rec.club}
                          </td>
                          <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                            {rec.isAffiliated === true ? (
                              <span className="font-medium text-emerald-700">
                                {rec.affiliatedRaw || 'Affilié FFBC'}
                              </span>
                            ) : rec.isAffiliated === false ? (
                              <span className="text-slate-700">
                                {rec.affiliatedRaw || 'Non affilié'}
                              </span>
                            ) : (
                              <span className="text-slate-400">Non précisé</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                            {rec.brevetType}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatKm(rec.km)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                            {formatInt(rec.elevation)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Modal Dialog showing clicked club's participants immediately on screen */}
      {selectedParticipantClub && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/35 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="club-participants-modal-title"
          onClick={() => setSelectedParticipantClub(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-5">
              <div>
                <h2 id="club-participants-modal-title" className="text-xl font-semibold text-slate-900">
                  Participants · {selectedParticipantClub}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {selectedRandoDisplay} · cliquez sur un cycliste pour ouvrir sa fiche complète
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedParticipantClub(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
                <span>Fermer</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {selectedClubSummary && (
                <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50 sm:grid-cols-4 sm:divide-y-0">
                  <div className="p-3.5">
                    <div className="text-xs text-slate-500">Participations</div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      {formatInt(selectedClubSummary.participations)}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-xs text-slate-500">Cyclistes distincts</div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      {formatInt(selectedClubSummary.uniqueRiders)}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-xs text-slate-500">Km totaux (Moy.)</div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      {formatKm(selectedClubSummary.totalKm)} km{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({formatInt(selectedClubSummary.avgKm)} km)
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-xs text-slate-500">Moy. D+ (hors 0)</div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                      {formatInt(selectedClubSummary.avgElevation)} m
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={participantSearch}
                    onChange={(e) => setParticipantSearch(e.target.value)}
                    placeholder="Rechercher un participant..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 no-print">
                  <span className="mr-2 text-xs text-slate-500 tabular-nums">
                    {formatInt(sortedRows.length)} participations
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const { headers, rows } = buildParticipantsExportData();
                      exportToCsv('participants-club-ffbc.csv', headers, rows);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Exporter CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const { headers, rows } = buildParticipantsExportData();
                      exportToXlsx('participants-club-ffbc.xlsx', [
                        { name: 'Participants club', headers, rows },
                      ]);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Exporter Excel
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-lg border border-slate-200">
                <MultiSortBar
                  sorts={sorts}
                  labels={PARTICIPANT_LABELS}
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
                        <th className="px-4 py-3 whitespace-nowrap">
                          <SortHeaderButton
                            colKey="period"
                            label={groupBy === 'season' ? 'Saison' : 'Année'}
                            sorts={sorts}
                            onToggle={toggleSort}
                          />
                        </th>
                        <th className="px-4 py-3 whitespace-nowrap">
                          <SortHeaderButton
                            colKey="dateIso"
                            label="Date (Col A)"
                            sorts={sorts}
                            onToggle={toggleSort}
                          />
                        </th>
                        <th className="px-4 py-3 whitespace-nowrap">
                          <SortHeaderButton
                            colKey="fullName"
                            label="Participant (Col S / R)"
                            sorts={sorts}
                            onToggle={toggleSort}
                          />
                        </th>
                        <th className="px-4 py-3 whitespace-nowrap">
                          <SortHeaderButton
                            colKey="affiliated"
                            label="Statut FFBC (Col P)"
                            sorts={sorts}
                            onToggle={toggleSort}
                          />
                        </th>
                        <th className="px-4 py-3 whitespace-nowrap">
                          <SortHeaderButton
                            colKey="brevetType"
                            label="Type de rando (Col H)"
                            sorts={sorts}
                            onToggle={toggleSort}
                          />
                        </th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">
                          <SortHeaderButton
                            colKey="km"
                            label="Km (Col I)"
                            sorts={sorts}
                            align="right"
                            onToggle={toggleSort}
                          />
                        </th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">
                          <SortHeaderButton
                            colKey="elevation"
                            label="D+ m (Col J)"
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
                          <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-500">
                            Aucun participant trouvé pour ce club.
                          </td>
                        </tr>
                      ) : (
                        sortedRows.map((rec, idx) => {
                          const p = groupBy === 'season' ? rec.seasonYear : rec.calendarYear;
                          const pLabel =
                            p === null ? '—' : groupBy === 'season' ? formatSeasonShort(p) : String(p);
                          const standing = riderMap.get(rec.riderKey);
                          return (
                            <tr
                              key={`${rec.sourceFileName ?? 'src'}-${rec.rowIndex}-${idx}`}
                              onClick={() => {
                                if (standing) onInspectRider(standing);
                              }}
                              className={
                                standing
                                  ? 'cursor-pointer transition-colors hover:bg-blue-50/50'
                                  : 'hover:bg-slate-50'
                              }
                              title={standing ? 'Cliquer pour voir la fiche du cycliste' : undefined}
                            >
                              <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                                {pLabel}
                              </td>
                              <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                                {rec.dateDisplay}
                              </td>
                              <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                                {rec.fullName}
                              </td>
                              <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                                {rec.isAffiliated === true ? (
                                  <span className="font-medium text-emerald-700">
                                    {rec.affiliatedRaw || 'Affilié FFBC'}
                                  </span>
                                ) : rec.isAffiliated === false ? (
                                  <span className="text-slate-700">
                                    {rec.affiliatedRaw || 'Non affilié'}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">Non précisé</span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                                {rec.brevetType}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                {formatKm(rec.km)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                                {formatInt(rec.elevation)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
