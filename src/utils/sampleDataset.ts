import type { LoadedWorkbook } from '../types/palmares';

/**
 * Génère une matrice tableur fidèle à la structure FFBC (colonnes A à U)
 * pour tester immédiatement les périodes (1 nov - 31 oct), les randos distinctes, les lauréats et les recoupements.
 */
export function buildSampleFfbcWorkbook(): LoadedWorkbook {
  const header: string[] = [
    'Date',              // A
    'Nom de la rando',   // B
    'Lieu',              // C
    'Club organisateur', // D
    'N° Rando',          // E
    'Province',        // F
    'Catégorie',       // G
    'Type de rando',   // H
    'Km',              // I
    'D+ (m)',          // J
    'Challenge(s)',    // K
    'Statut',          // L
    'Remarque',        // M
    'Licence',         // N
    'Année Naiss.',    // O
    'Affilié FFBC',    // P
    'Sexe',            // Q
    'Prénom',          // R
    'Nom',             // S
    'Code Club',       // T
    'Club',            // U
  ];

  const riders = [
    { nom: 'Dupont', prenom: 'Marc', sexe: 'H', affilie: 'Oui', club: 'Cyclo Club Namur', province: 'Namur' },
    { nom: 'Lambert', prenom: 'Sophie', sexe: 'F', affilie: 'Oui', club: 'Audax Club Liège', province: 'Liège' },
    { nom: 'Vandenberghe', prenom: 'Luc', sexe: 'H', affilie: 'Oui', club: 'Vélo Club Hainaut', province: 'Hainaut' },
    { nom: 'Delacroix', prenom: 'Claire', sexe: 'F', affilie: 'Oui', club: 'Rouleurs du Brabant', province: 'Brabant Wallon' },
    { nom: 'Martin', prenom: 'Jean-Paul', sexe: 'H', affilie: 'Oui', club: 'Ardenne Cyclo', province: 'Luxembourg' },
    { nom: 'Leclercq', prenom: 'Thomas', sexe: 'H', affilie: 'Non', club: 'Indépendant', province: 'Hainaut' },
    { nom: 'Goffin', prenom: 'Nadine', sexe: 'F', affilie: 'Oui', club: 'Cyclo Club Namur', province: 'Namur' },
    { nom: 'Peeters', prenom: 'Benoît', sexe: 'H', affilie: 'Oui', club: 'Rouleurs du Brabant', province: 'Bruxelles' },
    { nom: 'Renard', prenom: 'Olivier', sexe: 'H', affilie: 'Oui', club: 'Audax Club Liège', province: 'Liège' },
    { nom: 'Simon', prenom: 'Isabelle', sexe: 'F', affilie: 'Oui', club: 'Vélo Club Hainaut', province: 'Hainaut' },
    { nom: 'De Smet', prenom: 'François', sexe: 'H', affilie: 'Non', club: 'Indépendant', province: 'Brabant Wallon' },
    { nom: 'Henrard', prenom: 'Céline', sexe: 'F', affilie: 'Oui', club: 'Ardenne Cyclo', province: 'Luxembourg' },
    { nom: 'Charlier', prenom: 'Pascal', sexe: 'H', affilie: 'Oui', club: 'Meuse Cyclo Club', province: 'Namur' },
    { nom: 'Willems', prenom: 'Anne', sexe: 'F', affilie: 'Oui', club: 'Meuse Cyclo Club', province: 'Liège' },
    { nom: 'Bodart', prenom: 'Éric', sexe: 'H', affilie: 'Oui', club: 'Cyclo Club Mons', province: 'Hainaut' },
    { nom: 'Lemaire', prenom: 'Julien', sexe: 'H', affilie: 'Non', club: 'Cyclo Club Mons', province: 'Hainaut' },
  ];

  const randoTypes = [
    { type: 'Randonnée FFBC', km: 85, dplus: 920 },
    { type: 'Randonnée FFBC', km: 110, dplus: 1250 },
    { type: 'BRM 200', km: 204, dplus: 2350 },
    { type: 'BRM 300', km: 306, dplus: 3420 },
    { type: 'Audax 100', km: 100, dplus: 880 },
    { type: 'VTT FFBC', km: 55, dplus: 1120 },
    { type: 'Gravel FFBC', km: 75, dplus: 1150 },
    { type: 'Rando Permanente', km: 130, dplus: 1620 },
  ];

  const provinces = ['Namur', 'Liège', 'Hainaut', 'Brabant Wallon', 'Luxembourg', 'Bruxelles'];

  // Deterministic pseudo-random helper
  let seed = 4219;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const rows: unknown[][] = [header];

  const challengesList = [
    'Challenge FFBC',
    'Challenge Provincial, BCCB',
    'BCCB',
    'Challenge FFBC, Challenge National',
    'Challenge Provincial',
    'Challenge National',
  ];

  const orgClubs = [
    'Cyclo Club Namur',
    'Audax Club Liège',
    'Vélo Club Hainaut',
    'Rouleurs du Brabant',
    'Ardenne Cyclo',
    'Meuse Cyclo Club',
  ];

  // Build a realistic calendar of distinct rando events per season so multiple riders share events
  const seasons = [
    { startYear: 2023, participations: 110 },
    { startYear: 2024, participations: 145 },
    { startYear: 2025, participations: 215 },
  ];

  for (const s of seasons) {
    const events: Array<{ dateStr: string; province: string; orgClub: string; rando: string; challenge: string }> = [];
    const weights = [0.04, 0.03, 0.03, 0.05, 0.09, 0.13, 0.14, 0.15, 0.12, 0.10, 0.08, 0.04];

    for (let e = 0; e < 36; e++) {
      let r = rand();
      let mOffset = 0;
      for (let m = 0; m < weights.length; m++) {
        r -= weights[m];
        if (r <= 0) {
          mOffset = m;
          break;
        }
      }
      const actualMonth = (10 + mOffset) % 12;
      const actualYear = actualMonth >= 10 ? s.startYear : s.startYear + 1;
      const day = Math.min(28, 1 + Math.floor(rand() * 28));
      const dateStr = `${String(day).padStart(2, '0')}/${String(actualMonth + 1).padStart(2, '0')}/${actualYear}`;
      const province = provinces[e % provinces.length];
      const orgClub = orgClubs[e % orgClubs.length];
      const randoIdx = Math.floor(e / orgClubs.length) % 3 + 1;
      events.push({
        dateStr,
        province,
        orgClub,
        rando: `Rando ${province} #${randoIdx}`,
        challenge: challengesList[Math.floor(rand() * challengesList.length)],
      });
    }

    for (let i = 0; i < s.participations; i++) {
      const rider = riders[Math.floor(rand() * riders.length)];
      const sameProvEvents = events.filter((ev) => ev.province === rider.province);
      const ev =
        sameProvEvents.length > 0 && rand() < 0.72
          ? sameProvEvents[Math.floor(rand() * sameProvEvents.length)]
          : events[Math.floor(rand() * events.length)];
      const rt = randoTypes[Math.floor(rand() * randoTypes.length)];

      const row = new Array<unknown>(21).fill('');
      row[0] = ev.dateStr;              // A: Date
      row[1] = ev.rando;                // B: Nom de la rando
      row[3] = ev.orgClub;              // D: Club organisateur
      row[5] = ev.province;             // F: Province
      row[7] = rt.type;                 // H: Type de rando
      row[8] = rt.km;                   // I: Km
      row[9] = rt.dplus;                // J: D+
      row[10] = ev.challenge;           // K: Challenge(s)
      row[15] = rider.affilie;          // P: Affilié FFBC
      row[16] = rider.sexe;             // Q: Sexe
      row[17] = rider.prenom;           // R: Prénom
      row[18] = rider.nom;              // S: Nom
      row[20] = rider.club;             // U: Club
      rows.push(row);
    }
  }

  return {
    id: 'sample-ffbc',
    fileName: 'exemple_palmares_ffbc.xlsx',
    sourceLabel: 'Jeu de données exemple FFBC',
    sheetNames: ['Palmarès'],
    selectedSheet: 'Palmarès',
    sheetsData: { Palmarès: rows },
    hasHeaderRow: true,
    loadedAt: new Date().toISOString(),
  };
}
