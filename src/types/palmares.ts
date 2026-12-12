export interface ColumnMapping {
  date: string;          // Col A
  randoName: string;     // Col B (Nom de la rando)
  organizerClub: string; // Col D (Club organisateur)
  province: string;      // Col F
  brevetType: string;    // Col H (Type de rando)
  km: string;            // Col I
  elevation: string;     // Col J
  challenges: string;    // Col K
  affiliated: string;    // Col P
  gender: string;        // Col Q
  firstName: string;     // Col R
  lastName: string;      // Col S
  club: string;          // Col U
  federationX: string;   // Col X (Fédération)
}

export const DEFAULT_COLUMN_MAPPING: ColumnMapping = {
  date: 'A',
  randoName: 'B',
  organizerClub: 'D',
  province: 'F',
  brevetType: 'H',
  km: 'I',
  elevation: 'J',
  challenges: 'K',
  affiliated: 'P',
  gender: 'Q',
  firstName: 'R',
  lastName: 'S',
  club: 'U',
  federationX: 'X',
};

export interface LaureatConfig {
  minRandosFfbc: number;
  minKm: number;
}

export const DEFAULT_LAUREAT_CONFIG: LaureatConfig = {
  minRandosFfbc: 20,
  minKm: 1600,
};

export type PeriodMode = 'season' | 'year' | 'all' | 'custom';

export type AffiliationFilter = string;
export type GenderFilter = 'all' | 'H' | 'F' | 'Autre';

export interface BrevetRecord {
  rowIndex: number;
  sourceFileName?: string;
  date: Date | null;
  dateIso: string;
  dateDisplay: string;
  seasonYear: number | null;
  calendarYear: number | null;
  monthIndex: number | null; // 0-11
  randoName: string;
  organizerClub: string;
  lieu: string;
  randoCode: string;
  randoKey: string;
  province: string;
  brevetType: string;
  km: number;
  elevation: number;
  challengesRaw: string;
  challenges: string[];
  isFfbcRando: boolean;
  federationX: string;
  affiliatedRaw: string;
  isAffiliated: boolean | null;
  genderRaw: string;
  gender: 'H' | 'F' | 'Autre';
  firstName: string;
  lastName: string;
  fullName: string;
  riderKey: string;
  club: string;
}

export interface FilterCriteria {
  periodMode: PeriodMode;
  selectedSeason: number | null; // e.g. 2026 means 1 Nov 2025 - 31 Oct 2026
  selectedYear: number | null;
  customStart: string; // YYYY-MM-DD
  customEnd: string;   // YYYY-MM-DD
  affiliation: AffiliationFilter;
  gender: GenderFilter;
  brevetType: string; // '' = all
  province: string;   // '' = all
  challenge: string;  // '' = all
  club: string;       // '' = all
}

export interface RiderStanding {
  riderKey: string;
  lastName: string;
  firstName: string;
  fullName: string;
  club: string;
  clubs: string[];
  gender: 'H' | 'F' | 'Autre';
  isAffiliated: boolean | null;
  participations: number;
  ffbcParticipations: number;
  totalKm: number;
  totalElevation: number;
  avgKm: number;
  elevationPer100Km: number;
  isLaureat: boolean;
  byBrevetType: Record<string, { count: number; km: number; elevation: number }>;
  byProvince: Record<string, { count: number; km: number; elevation: number }>;
  byChallenge: Record<string, { count: number; km: number; elevation: number }>;
  records: BrevetRecord[];
}

export interface ClubStanding {
  club: string;
  memberCount: number;
  affiliatedMembers: number;
  participations: number;
  totalKm: number;
  totalElevation: number;
  avgKmPerMember: number;
  avgKmPerParticipation: number;
  byBrevetType: Record<string, number>;
  byChallenge: Record<string, number>;
  provinces: string[];
}

export interface DimensionBreakdownItem {
  label: string;
  count: number; // total participations
  uniqueRandos: number; // distinct randos
  km: number;
  elevation: number;
  uniqueRiders: number;
  uniqueClubs: number;
  shareCountPct: number;
  shareKmPct: number;
}

export interface MonthlyPoint {
  monthIndex: number;
  label: string;
  count: number;
  uniqueRandos: number;
  km: number;
  elevation: number;
  uniqueRiders: number;
}

export interface OverviewStats {
  totalParticipations: number;
  totalUniqueRandos: number;
  totalKm: number;
  totalElevation: number;
  uniqueRiders: number;
  affiliatedParticipations: number;
  nonAffiliatedParticipations: number;
  unknownAffiliationParticipations: number;
  affiliatedRiders: number;
  nonAffiliatedRiders: number;
  unknownRiders: number;
  uniqueClubs: number;
  distinctBrevetTypes: number;
  distinctProvinces: number;
  distinctChallenges: number;
  genderCounts: { H: number; F: number; Autre: number };
  avgKmPerParticipation: number;
  avgElevationPerParticipation: number;
  byBrevetType: DimensionBreakdownItem[];
  byProvince: DimensionBreakdownItem[];
  byChallenge: DimensionBreakdownItem[];
  monthlySeries: MonthlyPoint[];
}

export type CrossTabAxis =
  | 'brevetType'
  | 'province'
  | 'challenge'
  | 'club'
  | 'gender'
  | 'affiliated'
  | 'federationX'
  | 'month';

export type CrossTabMetric = 'count' | 'km' | 'elevation' | 'uniqueRiders';

export interface CrossTabResult {
  rowLabels: string[];
  colLabels: string[];
  cells: Record<string, Record<string, number>>;
  rowTotals: Record<string, number>;
  colTotals: Record<string, number>;
  grandTotal: number;
}

export interface LoadedWorkbook {
  id: string;
  fileName: string;
  sourceLabel: string;
  sourceUrl?: string;
  sheetNames: string[];
  selectedSheet: string;
  sheetsData: Record<string, unknown[][]>;
  hasHeaderRow: boolean;
  loadedAt: string;
}
