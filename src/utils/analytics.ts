import { DEFAULT_LAUREAT_CONFIG } from '../types/palmares';
import type {
  BrevetRecord,
  ClubStanding,
  CrossTabAxis,
  CrossTabMetric,
  CrossTabResult,
  DimensionBreakdownItem,
  FilterCriteria,
  LaureatConfig,
  MonthlyPoint,
  OverviewStats,
  PeriodMode,
  RiderStanding,
} from '../types/palmares';

const MONTH_LABELS_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const SEASON_MONTH_ORDER = [10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]; // Nov -> Oct
const YEAR_MONTH_ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // Jan -> Dec

export function extractAvailablePeriods(records: BrevetRecord[]): {
  seasons: number[];
  years: number[];
  brevetTypes: string[];
  provinces: string[];
  challenges: string[];
  clubs: string[];
  affiliations: string[];
  hasEmptyAffiliation: boolean;
} {
  const seasonSet = new Set<number>();
  const yearSet = new Set<number>();
  const brevetSet = new Set<string>();
  const provinceSet = new Set<string>();
  const challengeSet = new Set<string>();
  const clubSet = new Set<string>();
  const affiliationSet = new Set<string>();
  let hasEmptyAffiliation = false;

  for (const r of records) {
    if (r.seasonYear !== null) seasonSet.add(r.seasonYear);
    if (r.calendarYear !== null) yearSet.add(r.calendarYear);
    if (r.brevetType) brevetSet.add(r.brevetType);
    if (r.province) provinceSet.add(r.province);
    for (const c of r.challenges) {
      if (c) challengeSet.add(c);
    }
    if (r.club) clubSet.add(r.club);
    if (r.affiliatedRaw) affiliationSet.add(r.affiliatedRaw);
    else hasEmptyAffiliation = true;
  }

  return {
    seasons: Array.from(seasonSet).sort((a, b) => b - a),
    years: Array.from(yearSet).sort((a, b) => b - a),
    brevetTypes: Array.from(brevetSet).sort((a, b) => a.localeCompare(b, 'fr')),
    provinces: Array.from(provinceSet).sort((a, b) => a.localeCompare(b, 'fr')),
    challenges: Array.from(challengeSet).sort((a, b) => a.localeCompare(b, 'fr')),
    clubs: Array.from(clubSet).sort((a, b) => a.localeCompare(b, 'fr')),
    affiliations: Array.from(affiliationSet).sort((a, b) => a.localeCompare(b, 'fr')),
    hasEmptyAffiliation,
  };
}

function normFilterText(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isAutreFederationRecord(r: BrevetRecord): boolean {
  const raw = normFilterText(r.affiliatedRaw);
  const fedX = normFilterText(r.federationX);
  return (
    raw.includes('autre') ||
    raw.includes('fcwb') ||
    raw.includes('vwb') ||
    raw.includes('wbv') ||
    raw.includes('rlvb') ||
    raw.includes('bloso') ||
    raw.includes('fsgt') ||
    raw.includes('ffct') ||
    raw.includes('ufolep') ||
    raw.includes('vlaanderen') ||
    fedX === 'autre federation'
  );
}

export function getFfbcStatusLabel(r: BrevetRecord): string {
  if (r.isAffiliated === true) {
    const raw = normFilterText(r.affiliatedRaw);
    const clubNorm = normFilterText(r.club);
    const isIndividualClub =
      !clubNorm ||
      clubNorm.includes('independant') ||
      clubNorm.includes('sans club') ||
      (clubNorm.includes('membre') && clubNorm.includes('individuel'));
    if (isIndividualClub || (raw.includes('individuel') && !raw.includes('club'))) {
      return 'FFBC - Individuel';
    }
    return 'FFBC - club';
  }
  if (isAutreFederationRecord(r)) {
    return 'Autre Fédé';
  }
  if (r.isAffiliated === false) {
    return 'Non Affiliés';
  }
  return 'Non précisé';
}

export function filterRecords(records: BrevetRecord[], criteria: FilterCriteria): BrevetRecord[] {
  return records.filter((r) => {
    if (criteria.periodMode === 'season' && criteria.selectedSeason !== null) {
      if (r.seasonYear !== criteria.selectedSeason) return false;
    } else if (criteria.periodMode === 'year' && criteria.selectedYear !== null) {
      if (r.calendarYear !== criteria.selectedYear) return false;
    } else if (criteria.periodMode === 'custom') {
      if (!r.dateIso) return false;
      if (criteria.customStart && r.dateIso < criteria.customStart) return false;
      if (criteria.customEnd && r.dateIso > criteria.customEnd) return false;
    }

    if (criteria.affiliation === 'ffbc_all' || criteria.affiliation === 'affiliated') {
      if (r.isAffiliated !== true) return false;
    } else if (criteria.affiliation === 'ffbc_club') {
      if (getFfbcStatusLabel(r) !== 'FFBC - club') return false;
    } else if (criteria.affiliation === 'ffbc_individuel') {
      if (getFfbcStatusLabel(r) !== 'FFBC - Individuel') return false;
    } else if (criteria.affiliation === 'autre_fede') {
      if (getFfbcStatusLabel(r) !== 'Autre Fédé') return false;
    } else if (criteria.affiliation === 'non_affilies' || criteria.affiliation === 'non_affiliated') {
      if (getFfbcStatusLabel(r) !== 'Non Affiliés') return false;
    }

    if (criteria.gender !== 'all' && r.gender !== criteria.gender) return false;
    if (criteria.brevetType && r.brevetType !== criteria.brevetType) return false;
    if (criteria.province && r.province !== criteria.province) return false;
    if (criteria.challenge && !r.challenges.includes(criteria.challenge)) return false;
    if (criteria.club && r.club !== criteria.club) return false;

    return true;
  });
}

function computeDimensionBreakdown(
  records: BrevetRecord[],
  accessor: (r: BrevetRecord) => string,
  totalCount: number,
  totalKm: number,
): DimensionBreakdownItem[] {
  const map = new Map<
    string,
    { count: number; randos: Set<string>; km: number; elevation: number; riders: Set<string>; clubs: Set<string> }
  >();

  for (const r of records) {
    const key = accessor(r) || 'Non précisé';
    let entry = map.get(key);
    if (!entry) {
      entry = { count: 0, randos: new Set(), km: 0, elevation: 0, riders: new Set(), clubs: new Set() };
      map.set(key, entry);
    }
    entry.count += 1;
    entry.randos.add(r.randoKey);
    entry.km += r.km;
    entry.elevation += r.elevation;
    entry.riders.add(r.riderKey);
    if (r.club && r.club !== 'Indépendant / Sans club') {
      entry.clubs.add(r.club);
    }
  }

  return Array.from(map.entries())
    .map(([label, d]) => ({
      label,
      count: d.count,
      uniqueRandos: d.randos.size,
      km: Math.round(d.km * 10) / 10,
      elevation: Math.round(d.elevation),
      uniqueRiders: d.riders.size,
      uniqueClubs: d.clubs.size,
      shareCountPct: totalCount > 0 ? (d.count / totalCount) * 100 : 0,
      shareKmPct: totalKm > 0 ? (d.km / totalKm) * 100 : 0,
    }))
    .sort((a, b) => b.km - a.km || b.count - a.count);
}

function computeMultiDimensionBreakdown(
  records: BrevetRecord[],
  accessor: (r: BrevetRecord) => string[],
  totalCount: number,
  totalKm: number,
): DimensionBreakdownItem[] {
  const map = new Map<
    string,
    { count: number; randos: Set<string>; km: number; elevation: number; riders: Set<string>; clubs: Set<string> }
  >();

  for (const r of records) {
    const keys = accessor(r);
    const uniqueKeys = Array.from(new Set(keys.length > 0 ? keys : ['Aucun challenge']));
    for (const key of uniqueKeys) {
      let entry = map.get(key);
      if (!entry) {
        entry = { count: 0, randos: new Set(), km: 0, elevation: 0, riders: new Set(), clubs: new Set() };
        map.set(key, entry);
      }
      entry.count += 1;
      entry.randos.add(r.randoKey);
      entry.km += r.km;
      entry.elevation += r.elevation;
      entry.riders.add(r.riderKey);
      if (r.club && r.club !== 'Indépendant / Sans club') {
        entry.clubs.add(r.club);
      }
    }
  }

  return Array.from(map.entries())
    .map(([label, d]) => ({
      label,
      count: d.count,
      uniqueRandos: d.randos.size,
      km: Math.round(d.km * 10) / 10,
      elevation: Math.round(d.elevation),
      uniqueRiders: d.riders.size,
      uniqueClubs: d.clubs.size,
      shareCountPct: totalCount > 0 ? (d.count / totalCount) * 100 : 0,
      shareKmPct: totalKm > 0 ? (d.km / totalKm) * 100 : 0,
    }))
    .sort((a, b) => b.km - a.km || b.count - a.count);
}

export function computeMultiPeriodMonthlySeries(
  records: BrevetRecord[],
  periods: number[],
  periodMode: PeriodMode,
): { months: Array<{ monthIndex: number; label: string }>; series: Record<number, MonthlyPoint[]> } {
  const order = periodMode === 'year' ? YEAR_MONTH_ORDER : SEASON_MONTH_ORDER;
  const months = order.map((mIdx) => ({
    monthIndex: mIdx,
    label: MONTH_LABELS_FR[mIdx].slice(0, 4),
  }));

  const series: Record<number, MonthlyPoint[]> = {};

  for (const p of periods) {
    const pRecords = records.filter((r) =>
      periodMode === 'year' ? r.calendarYear === p : r.seasonYear === p
    );
    const monthlyMap = new Map<
      number,
      { count: number; randos: Set<string>; km: number; elevation: number; riders: Set<string> }
    >();

    for (const r of pRecords) {
      if (r.monthIndex !== null) {
        let m = monthlyMap.get(r.monthIndex);
        if (!m) {
          m = { count: 0, randos: new Set(), km: 0, elevation: 0, riders: new Set() };
          monthlyMap.set(r.monthIndex, m);
        }
        m.count += 1;
        m.randos.add(r.randoKey);
        m.km += r.km;
        m.elevation += r.elevation;
        m.riders.add(r.riderKey);
      }
    }

    series[p] = order.map((mIdx) => {
      const m = monthlyMap.get(mIdx);
      return {
        monthIndex: mIdx,
        label: MONTH_LABELS_FR[mIdx].slice(0, 4),
        count: m?.count ?? 0,
        uniqueRandos: m?.randos.size ?? 0,
        km: Math.round((m?.km ?? 0) * 10) / 10,
        elevation: Math.round(m?.elevation ?? 0),
        uniqueRiders: m?.riders.size ?? 0,
      };
    });
  }

  return { months, series };
}

export function computeOverviewStats(
  records: BrevetRecord[],
  periodMode: PeriodMode,
): OverviewStats {
  let totalKm = 0;
  let totalElevation = 0;
  let elevationPositiveCount = 0;
  let affiliatedParticipations = 0;
  let nonAffiliatedParticipations = 0;
  let unknownAffiliationParticipations = 0;

  const ridersMap = new Map<string, boolean | null>();
  const randosSet = new Set<string>();
  const clubsSet = new Set<string>();
  const brevetSet = new Set<string>();
  const provinceSet = new Set<string>();
  const challengeSet = new Set<string>();
  const genderCounts = { H: 0, F: 0, Autre: 0 };

  const monthlyMap = new Map<
    number,
    { count: number; randos: Set<string>; km: number; elevation: number; riders: Set<string> }
  >();

  for (const r of records) {
    totalKm += r.km;
    totalElevation += r.elevation;
    if (r.elevation > 0) elevationPositiveCount += 1;
    randosSet.add(r.randoKey);

    if (r.isAffiliated === true) affiliatedParticipations++;
    else if (r.isAffiliated === false) nonAffiliatedParticipations++;
    else unknownAffiliationParticipations++;

    const prevAff = ridersMap.get(r.riderKey);
    if (prevAff === undefined) {
      ridersMap.set(r.riderKey, r.isAffiliated);
    } else if (r.isAffiliated === true) {
      ridersMap.set(r.riderKey, true);
    } else if (prevAff === null && r.isAffiliated === false) {
      ridersMap.set(r.riderKey, false);
    }

    if (r.club && r.club !== 'Indépendant / Sans club') {
      clubsSet.add(r.club);
    }
    brevetSet.add(r.brevetType);
    provinceSet.add(r.province);
    for (const c of r.challenges) {
      challengeSet.add(c);
    }
    genderCounts[r.gender]++;

    if (r.monthIndex !== null) {
      let m = monthlyMap.get(r.monthIndex);
      if (!m) {
        m = { count: 0, randos: new Set(), km: 0, elevation: 0, riders: new Set() };
        monthlyMap.set(r.monthIndex, m);
      }
      m.count += 1;
      m.randos.add(r.randoKey);
      m.km += r.km;
      m.elevation += r.elevation;
      m.riders.add(r.riderKey);
    }
  }

  let affiliatedRiders = 0;
  let nonAffiliatedRiders = 0;
  let unknownRiders = 0;
  for (const aff of ridersMap.values()) {
    if (aff === true) affiliatedRiders++;
    else if (aff === false) nonAffiliatedRiders++;
    else unknownRiders++;
  }

  const order = periodMode === 'year' ? YEAR_MONTH_ORDER : SEASON_MONTH_ORDER;
  const monthlySeries: MonthlyPoint[] = order.map((mIdx) => {
    const m = monthlyMap.get(mIdx);
    return {
      monthIndex: mIdx,
      label: MONTH_LABELS_FR[mIdx].slice(0, 4),
      count: m?.count ?? 0,
      uniqueRandos: m?.randos.size ?? 0,
      km: Math.round((m?.km ?? 0) * 10) / 10,
      elevation: Math.round(m?.elevation ?? 0),
      uniqueRiders: m?.riders.size ?? 0,
    };
  });

  const totalParticipations = records.length;

  return {
    totalParticipations,
    totalUniqueRandos: randosSet.size,
    totalKm: Math.round(totalKm * 10) / 10,
    totalElevation: Math.round(totalElevation),
    uniqueRiders: ridersMap.size,
    affiliatedParticipations,
    nonAffiliatedParticipations,
    unknownAffiliationParticipations,
    affiliatedRiders,
    nonAffiliatedRiders,
    unknownRiders,
    uniqueClubs: clubsSet.size,
    distinctBrevetTypes: brevetSet.size,
    distinctProvinces: provinceSet.size,
    distinctChallenges: challengeSet.size,
    genderCounts,
    avgKmPerParticipation: totalParticipations > 0 ? Math.round(totalKm / totalParticipations) : 0,
    avgElevationPerParticipation:
      elevationPositiveCount > 0 ? Math.round(totalElevation / elevationPositiveCount) : 0,
    byBrevetType: computeDimensionBreakdown(records, (r) => r.brevetType, totalParticipations, totalKm),
    byProvince: computeDimensionBreakdown(records, (r) => r.province, totalParticipations, totalKm),
    byChallenge: computeMultiDimensionBreakdown(records, (r) => r.challenges, totalParticipations, totalKm),
    monthlySeries,
  };
}

export function computeRiderStandings(
  records: BrevetRecord[],
  laureatConfig: LaureatConfig = DEFAULT_LAUREAT_CONFIG,
): RiderStanding[] {
  const map = new Map<string, RiderStanding>();

  for (const r of records) {
    let entry = map.get(r.riderKey);
    if (!entry) {
      entry = {
        riderKey: r.riderKey,
        lastName: r.lastName || '—',
        firstName: r.firstName || '',
        fullName: r.fullName,
        club: r.club,
        clubs: r.club ? [r.club] : [],
        gender: r.gender,
        isAffiliated: r.isAffiliated,
        participations: 0,
        ffbcParticipations: 0,
        totalKm: 0,
        totalElevation: 0,
        avgKm: 0,
        elevationPer100Km: 0,
        isLaureat: false,
        byBrevetType: {},
        byProvince: {},
        byChallenge: {},
        records: [],
      };
      map.set(r.riderKey, entry);
    }

    entry.participations += 1;
    if (r.isFfbcRando) entry.ffbcParticipations += 1;
    entry.totalKm += r.km;
    entry.totalElevation += r.elevation;
    entry.records.push(r);

    if (r.isAffiliated === true) entry.isAffiliated = true;
    else if (entry.isAffiliated === null && r.isAffiliated === false) entry.isAffiliated = false;

    if (r.gender !== 'Autre' && entry.gender === 'Autre') entry.gender = r.gender;
    if (r.club && !entry.clubs.includes(r.club)) {
      entry.clubs.push(r.club);
      if (entry.club === 'Indépendant / Sans club') {
        entry.club = r.club;
      }
    }

    const bt = entry.byBrevetType[r.brevetType] ?? { count: 0, km: 0, elevation: 0 };
    bt.count += 1;
    bt.km += r.km;
    bt.elevation += r.elevation;
    entry.byBrevetType[r.brevetType] = bt;

    const pv = entry.byProvince[r.province] ?? { count: 0, km: 0, elevation: 0 };
    pv.count += 1;
    pv.km += r.km;
    pv.elevation += r.elevation;
    entry.byProvince[r.province] = pv;

    const uniqueChal = Array.from(new Set(r.challenges.length > 0 ? r.challenges : ['Aucun challenge']));
    for (const chal of uniqueChal) {
      const ch = entry.byChallenge[chal] ?? { count: 0, km: 0, elevation: 0 };
      ch.count += 1;
      ch.km += r.km;
      ch.elevation += r.elevation;
      entry.byChallenge[chal] = ch;
    }
  }

  const hasActiveCondition =
    laureatConfig.minRandosFfbc > 0 ||
    laureatConfig.minKm > 0;

  return Array.from(map.values())
    .map((e) => {
      const roundedKm = Math.round(e.totalKm * 10) / 10;
      const isLaureat =
        hasActiveCondition &&
        e.ffbcParticipations >= laureatConfig.minRandosFfbc &&
        roundedKm >= laureatConfig.minKm;
      return {
        ...e,
        totalKm: roundedKm,
        totalElevation: Math.round(e.totalElevation),
        avgKm: e.participations > 0 ? Math.round(e.totalKm / e.participations) : 0,
        elevationPer100Km: e.totalKm > 0 ? Math.round((e.totalElevation / e.totalKm) * 100) : 0,
        isLaureat,
        records: e.records.sort((a, b) => b.dateIso.localeCompare(a.dateIso)),
      };
    })
    .sort((a, b) => b.totalKm - a.totalKm || b.totalElevation - a.totalElevation || b.participations - a.participations);
}

export function computeClubStandings(records: BrevetRecord[]): ClubStanding[] {
  const map = new Map<
    string,
    {
      riders: Map<string, boolean | null>;
      participations: number;
      totalKm: number;
      totalElevation: number;
      byBrevetType: Record<string, number>;
      byChallenge: Record<string, number>;
      provinces: Set<string>;
    }
  >();

  for (const r of records) {
    const clubName = r.club || 'Indépendant / Sans club';
    let entry = map.get(clubName);
    if (!entry) {
      entry = {
        riders: new Map(),
        participations: 0,
        totalKm: 0,
        totalElevation: 0,
        byBrevetType: {},
        byChallenge: {},
        provinces: new Set(),
      };
      map.set(clubName, entry);
    }

    entry.participations += 1;
    entry.totalKm += r.km;
    entry.totalElevation += r.elevation;
    entry.byBrevetType[r.brevetType] = (entry.byBrevetType[r.brevetType] ?? 0) + 1;

    const uniqueChal = Array.from(new Set(r.challenges.length > 0 ? r.challenges : ['Aucun challenge']));
    for (const chal of uniqueChal) {
      entry.byChallenge[chal] = (entry.byChallenge[chal] ?? 0) + 1;
    }

    if (r.province && r.province !== 'Non précisée') {
      entry.provinces.add(r.province);
    }

    const prev = entry.riders.get(r.riderKey);
    if (prev === undefined || r.isAffiliated === true || (prev === null && r.isAffiliated === false)) {
      entry.riders.set(r.riderKey, r.isAffiliated);
    }
  }

  return Array.from(map.entries())
    .map(([club, d]) => {
      let affiliatedMembers = 0;
      for (const aff of d.riders.values()) {
        if (aff === true) affiliatedMembers++;
      }
      const memberCount = d.riders.size;
      return {
        club,
        memberCount,
        affiliatedMembers,
        participations: d.participations,
        totalKm: Math.round(d.totalKm * 10) / 10,
        totalElevation: Math.round(d.totalElevation),
        avgKmPerMember: memberCount > 0 ? Math.round(d.totalKm / memberCount) : 0,
        avgKmPerParticipation:
          d.participations > 0 ? Math.round(d.totalKm / d.participations) : 0,
        byBrevetType: d.byBrevetType,
        byChallenge: d.byChallenge,
        provinces: Array.from(d.provinces).sort((a, b) => a.localeCompare(b, 'fr')),
      };
    })
    .sort((a, b) => b.totalKm - a.totalKm || b.participations - a.participations);
}

function getAxisValue(r: BrevetRecord, axis: CrossTabAxis): string {
  switch (axis) {
    case 'brevetType':
      return r.brevetType;
    case 'province':
      return r.province;
    case 'challenge':
      return r.challenges.join(', ') || 'Aucun challenge';
    case 'club':
      return r.club;
    case 'gender':
      return r.gender === 'F' ? 'Femmes (F)' : r.gender === 'H' ? 'Hommes (H)' : 'N/A';
    case 'affiliated':
      return getFfbcStatusLabel(r);
    case 'federationX':
      return r.federationX || 'Sans federation';
    case 'month':
      return r.monthIndex !== null ? MONTH_LABELS_FR[r.monthIndex] : 'Date inconnue';
  }
}

export function computeCrossTab(
  records: BrevetRecord[],
  rowAxis: CrossTabAxis,
  colAxis: CrossTabAxis,
  metric: CrossTabMetric,
  periodMode: PeriodMode,
): CrossTabResult {
  const cellSums = new Map<string, Map<string, number>>();
  const cellRiders = new Map<string, Map<string, Set<string>>>();
  const rowSet = new Set<string>();
  const colSet = new Set<string>();

  const rowRiderTotals = new Map<string, Set<string>>();
  const colRiderTotals = new Map<string, Set<string>>();
  const allRiders = new Set<string>();

  // If challenge is row or col axis, we can expand multi-challenges or use the combined string. Using expanded or combined string works. Combined string is robust.
  for (const r of records) {
    const rKey = getAxisValue(r, rowAxis);
    const cKey = getAxisValue(r, colAxis);
    rowSet.add(rKey);
    colSet.add(cKey);
    allRiders.add(r.riderKey);

    if (!rowRiderTotals.has(rKey)) rowRiderTotals.set(rKey, new Set());
    rowRiderTotals.get(rKey)!.add(r.riderKey);

    if (!colRiderTotals.has(cKey)) colRiderTotals.set(cKey, new Set());
    colRiderTotals.get(cKey)!.add(r.riderKey);

    if (metric === 'uniqueRiders') {
      let rMap = cellRiders.get(rKey);
      if (!rMap) {
        rMap = new Map();
        cellRiders.set(rKey, rMap);
      }
      let set = rMap.get(cKey);
      if (!set) {
        set = new Set();
        rMap.set(cKey, set);
      }
      set.add(r.riderKey);
    } else {
      const addVal = metric === 'count' ? 1 : metric === 'km' ? r.km : r.elevation;
      let rMap = cellSums.get(rKey);
      if (!rMap) {
        rMap = new Map();
        cellSums.set(rKey, rMap);
      }
      rMap.set(cKey, (rMap.get(cKey) ?? 0) + addVal);
    }
  }

  const monthOrder = (periodMode === 'year' ? YEAR_MONTH_ORDER : SEASON_MONTH_ORDER).map(
    (idx) => MONTH_LABELS_FR[idx],
  );

  const GENDER_ORDER = ['Femmes (F)', 'Hommes (H)', 'N/A'];
  const STATUS_FFBC_ORDER = [
    'FFBC - club',
    'FFBC - Individuel',
    'Autre Fédé',
    'Non Affiliés',
    'Non précisé',
  ];

  const sortLabels = (labels: string[], axis: CrossTabAxis, totalsMap: Record<string, number>): string[] => {
    if (axis === 'month') {
      return labels.sort((a, b) => {
        const ia = monthOrder.indexOf(a);
        const ib = monthOrder.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
    }
    if (axis === 'gender') {
      return labels.sort((a, b) => {
        const ia = GENDER_ORDER.indexOf(a);
        const ib = GENDER_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
    }
    if (axis === 'affiliated') {
      return labels.sort((a, b) => {
        const ia = STATUS_FFBC_ORDER.indexOf(a);
        const ib = STATUS_FFBC_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
    }
    return labels.sort((a, b) => (totalsMap[b] ?? 0) - (totalsMap[a] ?? 0) || a.localeCompare(b, 'fr'));
  };

  const cells: Record<string, Record<string, number>> = {};
  const rowTotals: Record<string, number> = {};
  const colTotals: Record<string, number> = {};
  let grandTotal = 0;

  for (const rKey of rowSet) {
    cells[rKey] = {};
    let rSum = 0;
    for (const cKey of colSet) {
      const val =
        metric === 'uniqueRiders'
          ? (cellRiders.get(rKey)?.get(cKey)?.size ?? 0)
          : Math.round((cellSums.get(rKey)?.get(cKey) ?? 0) * 10) / 10;
      cells[rKey][cKey] = val;
      rSum += val;
      colTotals[cKey] = (colTotals[cKey] ?? 0) + val;
    }
    rowTotals[rKey] = metric === 'uniqueRiders' ? (rowRiderTotals.get(rKey)?.size ?? 0) : Math.round(rSum * 10) / 10;
    grandTotal += rSum;
  }

  if (metric === 'uniqueRiders') {
    for (const cKey of colSet) {
      colTotals[cKey] = colRiderTotals.get(cKey)?.size ?? 0;
    }
    grandTotal = allRiders.size;
  } else {
    for (const cKey of colSet) {
      colTotals[cKey] = Math.round((colTotals[cKey] ?? 0) * 10) / 10;
    }
    grandTotal = Math.round(grandTotal * 10) / 10;
  }

  const rowLabels = sortLabels(Array.from(rowSet), rowAxis, rowTotals);
  const colLabels = sortLabels(Array.from(colSet), colAxis, colTotals);

  return {
    rowLabels,
    colLabels,
    cells,
    rowTotals,
    colTotals,
    grandTotal,
  };
}
