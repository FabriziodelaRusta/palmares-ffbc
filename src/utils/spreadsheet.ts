import * as XLSX from 'xlsx';
import { DEFAULT_LAUREAT_CONFIG } from '../types/palmares';
import type { BrevetRecord, ColumnMapping, LaureatConfig } from '../types/palmares';

export function colLetterToIndex(letter: string): number {
  const clean = letter.trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (!clean) return -1;
  let index = 0;
  for (let i = 0; i < clean.length; i++) {
    index = index * 26 + (clean.charCodeAt(i) - 64);
  }
  return index - 1;
}

export function indexToColLetter(index: number): string {
  if (index < 0) return '';
  let letter = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function decodeTextBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  // Check UTF-8 BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.slice(3));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function isLikelyDelimitedText(fileName: string, buffer: ArrayBuffer): boolean {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    return true;
  }
  const sample = new Uint8Array(buffer.slice(0, 512));
  if (sample.length === 0) return false;
  // ZIP magic bytes (xlsx/ods) or OLE2 magic bytes (xls)
  if (sample[0] === 0x50 && sample[1] === 0x4b) return false;
  if (sample[0] === 0xd0 && sample[1] === 0xcf) return false;
  // Check if mostly printable ASCII / UTF-8 text without null bytes
  let nullCount = 0;
  for (const b of sample) {
    if (b === 0) nullCount++;
  }
  return nullCount === 0;
}

function parseDelimitedText(text: string): unknown[][] {
  const firstLines = text.split(/\r?\n/).slice(0, 5).join('\n');
  const semiCount = (firstLines.match(/;/g) || []).length;
  const commaCount = (firstLines.match(/,/g) || []).length;
  const tabCount = (firstLines.match(/\t/g) || []).length;

  let delimiter = ',';
  if (tabCount > semiCount && tabCount > commaCount) delimiter = '\t';
  else if (semiCount >= commaCount && semiCount > 0) delimiter = ';';

  const wb = XLSX.read(text, {
    type: 'string',
    FS: delimiter,
    raw: false,
    cellDates: true,
  });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheet], {
    header: 1,
    defval: '',
    raw: false,
  });
}

export function parseSpreadsheetBuffer(
  buffer: ArrayBuffer,
  fileName: string,
): { sheetNames: string[]; sheetsData: Record<string, unknown[][]> } {
  if (isLikelyDelimitedText(fileName, buffer)) {
    const text = decodeTextBuffer(buffer);
    const trimmed = text.trimStart().toLowerCase();
    if (trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html')) {
      throw new Error(
        "L'URL a renvoyé une page HTML au lieu d'un fichier tableur (vérifiez les droits d'accès ou le lien direct).",
      );
    }
    const matrix = parseDelimitedText(text);
    const sheetName = 'Données';
    return {
      sheetNames: [sheetName],
      sheetsData: { [sheetName]: matrix },
    };
  }

  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    cellNF: false,
    cellText: false,
  });

  const sheetsData: Record<string, unknown[][]> = {};
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    sheetsData[name] = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: true,
    });
  }

  return {
    sheetNames: workbook.SheetNames,
    sheetsData,
  };
}

export function detectHeaderRow(matrix: unknown[][], mapping: ColumnMapping): boolean {
  if (matrix.length < 2) return false;
  const row0 = matrix[0] || [];
  const kmIdx = colLetterToIndex(mapping.km);
  const elevIdx = colLetterToIndex(mapping.elevation);
  const dateIdx = colLetterToIndex(mapping.date);
  const lastIdx = colLetterToIndex(mapping.lastName);

  const kmCell = String(row0[kmIdx] ?? '').trim();
  const elevCell = String(row0[elevIdx] ?? '').trim();
  const dateCell = row0[dateIdx];
  const lastCell = String(row0[lastIdx] ?? '').trim().toLowerCase();

  // If km or elevation cell contains letters (e.g. "Km", "Distance", "D+"), it's a header row
  const kmHasText = /[a-zA-Zéèêàù]/.test(kmCell) && Number.isNaN(Number(kmCell.replace(',', '.')));
  const elevHasText = /[a-zA-Zéèêàù]/.test(elevCell) && Number.isNaN(Number(elevCell.replace(',', '.')));
  const dateIsHeader = typeof dateCell === 'string' && /date|jour|quand/i.test(dateCell);
  const lastIsHeader = /nom|name|affili/i.test(lastCell);

  return kmHasText || elevHasText || dateIsHeader || lastIsHeader;
}

const FRENCH_MONTHS: Record<string, number> = {
  jan: 0,
  janv: 0,
  janvier: 0,
  fev: 1,
  fevr: 1,
  fevrier: 1,
  mar: 2,
  mars: 2,
  avr: 3,
  avril: 3,
  mai: 4,
  jun: 5,
  juin: 5,
  jul: 6,
  juil: 6,
  juillet: 6,
  aou: 7,
  aout: 7,
  sep: 8,
  sept: 8,
  septembre: 8,
  oct: 9,
  octobre: 9,
  nov: 10,
  novembre: 10,
  dec: 11,
  decembre: 11,
};

export function parseFlexibleDate(val: unknown): Date | null {
  if (val === null || val === undefined || val === '') return null;

  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    // Normalize to local noon to avoid timezone day-shifts
    return new Date(val.getFullYear(), val.getMonth(), val.getDate(), 12, 0, 0);
  }

  if (typeof val === 'number' && Number.isFinite(val)) {
    // Compact YYYYMMDD integer (e.g. 20260514)
    if (val >= 19900101 && val <= 21001231 && Number.isInteger(val)) {
      const y = Math.floor(val / 10000);
      const m = Math.floor((val % 10000) / 100) - 1;
      const d = val % 100;
      const dt = new Date(y, m, d, 12, 0, 0);
      if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) return dt;
    }
    // Excel serial date (roughly years 1968 to 2119)
    if (val > 25000 && val < 80000) {
      const utcDays = Math.floor(val - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12, 0, 0);
    }
    return null;
  }

  const str = String(val).trim();
  if (!str) return null;

  // Compact YYYYMMDD string
  if (/^(19|20)\d{6}$/.test(str)) {
    const y = Number(str.slice(0, 4));
    const m = Number(str.slice(4, 6)) - 1;
    const d = Number(str.slice(6, 8));
    const dt = new Date(y, m, d, 12, 0, 0);
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) return dt;
  }

  // Numeric string Excel serial
  if (/^\d{5}([.,]\d+)?$/.test(str)) {
    const num = Number(str.replace(',', '.'));
    if (num > 25000 && num < 80000) {
      const utcDays = Math.floor(num - 25569);
      const d = new Date(utcDays * 86400 * 1000);
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12, 0, 0);
    }
  }

  // ISO YYYY-MM-DD (optionally with time)
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    const dt = new Date(y, m, d, 12, 0, 0);
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) return dt;
  }

  // European DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const euMatch = str.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/);
  if (euMatch) {
    const d = Number(euMatch[1]);
    const m = Number(euMatch[2]) - 1;
    let y = Number(euMatch[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    const dt = new Date(y, m, d, 12, 0, 0);
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) return dt;
  }

  // French month name format (e.g. "15 mai 2026", "03-nov.-2025")
  const norm = str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const frMatch = norm.match(/^(\d{1,2})[\s.\-/]+([a-z]+)\.?[\s.\-/]+(\d{2,4})/);
  if (frMatch && frMatch[2] in FRENCH_MONTHS) {
    const d = Number(frMatch[1]);
    const m = FRENCH_MONTHS[frMatch[2]];
    let y = Number(frMatch[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    const dt = new Date(y, m, d, 12, 0, 0);
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) return dt;
  }

  const fallback = new Date(str);
  if (!Number.isNaN(fallback.getTime())) {
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate(), 12, 0, 0);
  }
  return null;
}

export function parseFlexibleNumber(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (val === null || val === undefined) return 0;
  const raw = String(val).trim();
  if (!raw || raw === '-' || raw === '—') return 0;

  // Strip units like km, m, D+ and spaces / non-breaking spaces
  let cleaned = raw
    .replace(/\u00A0/g, '')
    .replace(/\s+/g, '')
    .replace(/km|m|d\+/gi, '');

  // Handle European comma decimal vs thousand separator
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  }

  cleaned = cleaned.replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function parseAffiliation(val: unknown): boolean | null {
  const s = String(val ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!s) return null;

  // Check negative / non-FFBC / other-federation values FIRST
  const nonAffiliatedExact = new Set([
    'non',
    'n',
    'no',
    '0',
    'false',
    'faux',
    'non affilie',
    'non-affilie',
    'pas affilie',
    'libre',
    'externe',
    'ext',
    'exterieur',
    'sans',
    'aucun',
    'aucune',
    'autre',
    'independant',
    'passager',
    'journalier',
    'individuel',
    'touriste',
    'occasionnel',
    'carte',
    'jour',
  ]);
  if (
    nonAffiliatedExact.has(s) ||
    /\bnon\b/.test(s) ||
    /\bpas\b/.test(s) ||
    s.includes('non affilie') ||
    s.includes('non-affilie') ||
    s.includes('pas affilie') ||
    s.includes('non membre') ||
    s.includes('non ffbc') ||
    s.includes('non-ffbc') ||
    s.includes('pas ffbc') ||
    s.includes('hors ffbc') ||
    s.includes('hors-ffbc') ||
    s.includes('autre') ||
    s.includes('sans fed') ||
    s.includes('sans affil') ||
    s.includes('un jour') ||
    s.includes('1 jour') ||
    s.includes('carte d') ||
    s.includes('assurance') ||
    s.includes('ailleurs') ||
    s.includes('fcwb') ||
    s.includes('vwb') ||
    s.includes('wbv') ||
    s.includes('rlvb') ||
    s.includes('bloso') ||
    s.includes('fsgt') ||
    s.includes('ffct') ||
    s.includes('ufolep') ||
    s.includes('cycling vlaanderen') ||
    s.includes('sport vlaanderen')
  ) {
    return false;
  }

  if (
    ['oui', 'o', 'yes', 'y', '1', 'true', 'vrai', 'affilie', 'ffbc', 'membre'].includes(s) ||
    s.includes('ffbc') ||
    s.includes('affilie') ||
    s.includes('membre')
  ) {
    return true;
  }

  return null;
}

export function parseGender(val: unknown): 'H' | 'F' | 'Autre' {
  const s = String(val ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!s) return 'Autre';
  if (['h', 'm', 'homme', 'masculin', 'male', 'garcon', 'mr', 'monsieur'].includes(s)) {
    return 'H';
  }
  if (['f', 'w', 'femme', 'feminin', 'female', 'dame', 'fille', 'mme', 'madame'].includes(s)) {
    return 'F';
  }
  return 'Autre';
}

/**
 * FFBC cycling season runs from 1 November (year - 1) to 31 October (year).
 * Example: 15 Nov 2025 -> Season 2026 (2025-2026). 12 May 2026 -> Season 2026 (2025-2026).
 */
export function getFfbcSeasonYear(date: Date): number {
  const month = date.getMonth(); // 0 = Jan, 10 = Nov, 11 = Dec
  return month >= 10 ? date.getFullYear() + 1 : date.getFullYear();
}

export function formatSeasonShort(seasonYear: number): string {
  return `${seasonYear - 1}–${seasonYear}`;
}

export function formatSeasonLong(seasonYear: number): string {
  return `Saison ${seasonYear - 1}–${seasonYear} (1 nov ${seasonYear - 1} – 31 oct ${seasonYear})`;
}

function normalizeIdentityPart(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatNameCase(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  return clean;
}

function formatDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateDisplay(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
}

function matchesKeyword(val: unknown, normalizedKeyword: string): boolean {
  if (!normalizedKeyword) return false;
  const norm = String(val ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!norm) return false;
  return norm.includes(normalizedKeyword);
}

export function extractBrevetRecords(
  matrix: unknown[][],
  mapping: ColumnMapping,
  hasHeaderRow: boolean,
  _laureatConfig: LaureatConfig = DEFAULT_LAUREAT_CONFIG,
): BrevetRecord[] {
  const idx = {
    date: colLetterToIndex(mapping.date),
    randoName: colLetterToIndex(mapping.randoName),
    organizerClub: colLetterToIndex(mapping.organizerClub || 'D'),
    province: colLetterToIndex(mapping.province),
    brevetType: colLetterToIndex(mapping.brevetType),
    km: colLetterToIndex(mapping.km),
    elevation: colLetterToIndex(mapping.elevation),
    challenges: colLetterToIndex(mapping.challenges),
    affiliated: colLetterToIndex(mapping.affiliated),
    gender: colLetterToIndex(mapping.gender),
    firstName: colLetterToIndex(mapping.firstName),
    lastName: colLetterToIndex(mapping.lastName),
    club: colLetterToIndex(mapping.club),
    federationX: colLetterToIndex(mapping.federationX || 'X'),
  };

  const startRow = hasHeaderRow ? 1 : 0;
  const records: BrevetRecord[] = [];

  for (let r = startRow; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || row.length === 0) continue;

    const getCell = (colIdx: number): unknown => (colIdx >= 0 && colIdx < row.length ? row[colIdx] : '');

    const rawDate = getCell(idx.date);
    const randoNameRaw = String(getCell(idx.randoName) ?? '').trim();
    const organizerClubRaw = String(getCell(idx.organizerClub) ?? '').trim();
    const fallbackLieu = String(getCell(2) ?? '').trim();
    const fallbackCode = String(getCell(4) ?? '').trim();
    const province = String(getCell(idx.province) ?? '').trim() || 'Non précisée';
    const brevetType = String(getCell(idx.brevetType) ?? '').trim() || 'Non précisé';
    const randoName = randoNameRaw || fallbackLieu || fallbackCode || brevetType;
    const organizerClub = organizerClubRaw || 'Non précisé';

    const km = parseFlexibleNumber(getCell(idx.km));
    const elevation = parseFlexibleNumber(getCell(idx.elevation));
    const challengesRaw = String(getCell(idx.challenges) ?? '').trim();
    const challenges = challengesRaw
      ? challengesRaw.split(/[,;/]+/).map((s) => s.trim()).filter(Boolean)
      : ['Aucun challenge'];
    let affiliatedRaw = String(getCell(idx.affiliated) ?? '').trim();
    let isAffiliated = parseAffiliation(affiliatedRaw);
    const genderRaw = String(getCell(idx.gender) ?? '').trim();
    const firstName = formatNameCase(String(getCell(idx.firstName) ?? ''));
    const lastName = formatNameCase(String(getCell(idx.lastName) ?? ''));
    const club = String(getCell(idx.club) ?? '').trim() || 'Indépendant / Sans club';
    const clubNorm = normalizeIdentityPart(club);
    const isIndividualMembersColU =
      clubNorm === 'membres individuels' ||
      clubNorm === 'membre individuel' ||
      (clubNorm.includes('membre') && clubNorm.includes('individuel'));

    if (isIndividualMembersColU && isAffiliated !== false) {
      isAffiliated = true;
      affiliatedRaw = 'FFBC - Individuel';
    }

    const fedXRaw = String(getCell(idx.federationX) ?? '').trim();
    let federationX = fedXRaw;
    const affLower = affiliatedRaw.toLowerCase();
    const hasOtherFed =
      affLower.includes('autre') ||
      affLower.includes('fcwb') ||
      affLower.includes('vwb') ||
      affLower.includes('wbv') ||
      affLower.includes('bloso') ||
      affLower.includes('fsgt') ||
      affLower.includes('ffct') ||
      affLower.includes('gc') ||
      (isAffiliated === false && affLower.length > 0 && !affLower.includes('non') && !affLower.includes('libre'));

    if (!federationX && hasOtherFed) {
      federationX = 'Autre Federation';
    }
    if (!federationX) {
      federationX = 'Sans federation';
    }

    if (
      isAffiliated === null &&
      fedXRaw &&
      !fedXRaw.toLowerCase().includes('ffbc')
    ) {
      isAffiliated = false;
    }

    // Skip completely blank lines
    const hasAnyContent =
      Boolean(rawDate) ||
      Boolean(lastName) ||
      Boolean(firstName) ||
      Boolean(randoNameRaw) ||
      Boolean(organizerClubRaw) ||
      Boolean(challengesRaw) ||
      km > 0 ||
      elevation > 0 ||
      province !== 'Non précisée' ||
      brevetType !== 'Non précisé';
    if (!hasAnyContent) continue;

    const date = parseFlexibleDate(rawDate);
    const dateIso = date ? formatDateIso(date) : '';
    const dateDisplay = date ? formatDateDisplay(date) : String(rawDate || '—');
    const fullName = [lastName.toUpperCase(), firstName].filter(Boolean).join(' ') || `Participant #${r + 1}`;
    const riderKey = `${normalizeIdentityPart(lastName)}|${normalizeIdentityPart(firstName)}` || `row-${r}`;
    const randoKey = `${dateIso || normalizeIdentityPart(dateDisplay)}|${normalizeIdentityPart(province)}|${normalizeIdentityPart(randoName)}`;

    // Toutes les randos sont de type FFBC
    const isFfbcRando = true;

    records.push({
      rowIndex: r + 1,
      date,
      dateIso,
      dateDisplay,
      seasonYear: date ? getFfbcSeasonYear(date) : null,
      calendarYear: date ? date.getFullYear() : null,
      monthIndex: date ? date.getMonth() : null,
      randoName,
      organizerClub,
      lieu: fallbackLieu,
      randoCode: fallbackCode,
      randoKey,
      province,
      brevetType,
      km,
      elevation,
      challengesRaw,
      challenges,
      isFfbcRando,
      federationX,
      affiliatedRaw,
      isAffiliated,
      genderRaw,
      gender: parseGender(genderRaw),
      firstName,
      lastName,
      fullName,
      riderKey,
      club,
    });
  }

  return records;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number): string => {
    const str = String(val ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportToXlsx(
  filename: string,
  sheets: Array<{ name: string; headers: string[]; rows: (string | number)[][] }>,
): void {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([s.headers, ...s.rows]);
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename);
}
