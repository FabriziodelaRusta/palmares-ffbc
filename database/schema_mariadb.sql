-- ============================================================================
-- FFBC Palmarès — Schéma relationnel MariaDB (InnoDB / utf8mb4)
-- Conçu d'après les colonnes A–X et règles métier actuelles de l'application
-- Compatible hébergement mutualisé / VPS (ex. iFastNet / phpMyAdmin)
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. Historique des fichiers importés (multi-fichiers / multi-années)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS imports_fichiers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nom_fichier VARCHAR(255) NOT NULL,
  libelle_source VARCHAR(255) NOT NULL,
  url_source TEXT NULL,
  feuille_selectionnee VARCHAR(120) NOT NULL DEFAULT 'Données',
  contient_entete TINYINT(1) NOT NULL DEFAULT 1,
  nb_lignes_importees INT UNSIGNED NOT NULL DEFAULT 0,
  importe_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_imports_date (importe_le)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Clubs (partagé entre Col D "Club organisateur" et Col U "Club participant")
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS clubs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nom_normalise VARCHAR(191) NOT NULL,
  nom_affiche VARCHAR(191) NOT NULL,
  est_membres_individuels TINYINT(1) NOT NULL DEFAULT 0, -- Col U = "Membres Individuels" / "Indépendant / Sans club"
  PRIMARY KEY (id),
  UNIQUE KEY uq_clubs_nom_normalise (nom_normalise),
  KEY idx_clubs_nom_affiche (nom_affiche)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Cyclistes distincts (Col S Nom, Col R Prénom, Col Q Sexe)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cyclistes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  cle_cycliste VARCHAR(191) NOT NULL, -- nom_normalise|prenom_normalise (riderKey)
  nom VARCHAR(100) NOT NULL,          -- Col S
  prenom VARCHAR(100) NOT NULL DEFAULT '', -- Col R
  nom_complet VARCHAR(191) NOT NULL,  -- NOM Prénom
  sexe ENUM('F', 'H', 'Autre') NOT NULL DEFAULT 'Autre', -- Col Q (Femmes, Hommes, N/A)
  sexe_brut VARCHAR(32) NULL,
  club_principal_id INT UNSIGNED NULL, -- Club principal déduit des participations
  PRIMARY KEY (id),
  UNIQUE KEY uq_cyclistes_cle (cle_cycliste),
  KEY idx_cyclistes_nom (nom_complet),
  KEY idx_cyclistes_sexe (sexe),
  KEY idx_cyclistes_club_principal (club_principal_id),
  CONSTRAINT fk_cyclistes_club_principal
    FOREIGN KEY (club_principal_id) REFERENCES clubs(id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Randos (Col A Date, Col B Nom de la rando, Col D Club org., Col F Province)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS randos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  cle_rando VARCHAR(191) NOT NULL,    -- date_iso|province_norm|nom_rando_norm|club_org_id
  nom_rando VARCHAR(191) NOT NULL,    -- Col B
  club_organisateur_id INT UNSIGNED NOT NULL, -- Col D
  date_rando DATE NULL,               -- Col A (ISO)
  date_affichage VARCHAR(32) NOT NULL DEFAULT '—',
  saison_ffbc SMALLINT UNSIGNED NULL, -- Année de fin de saison (1 nov N-1 -> 31 oct N)
  annee_civile SMALLINT UNSIGNED NULL,-- Année civile (1 jan -> 31 déc)
  mois_index TINYINT UNSIGNED NULL,   -- 0 (Jan) à 11 (Déc)
  province VARCHAR(100) NOT NULL DEFAULT 'Non précisée', -- Col F
  lieu VARCHAR(120) NULL,             -- Repli Col C
  code_rando VARCHAR(64) NULL,        -- Repli Col E
  PRIMARY KEY (id),
  UNIQUE KEY uq_randos_cle (cle_rando),
  KEY idx_randos_club_nom (club_organisateur_id, nom_rando),
  KEY idx_randos_saison (saison_ffbc),
  KEY idx_randos_annee (annee_civile),
  KEY idx_randos_date (date_rando),
  KEY idx_randos_province (province),
  CONSTRAINT fk_randos_club_organisateur
    FOREIGN KEY (club_organisateur_id) REFERENCES clubs(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Types de rando (Col H : Brevet, Route, VTT, Gravel, etc.)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS types_rando (
  id SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  libelle VARCHAR(120) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_types_rando_libelle (libelle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Table centrale des participations (150 000+ lignes par fichier/saison)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS participations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  import_id BIGINT UNSIGNED NOT NULL,
  numero_ligne_source INT UNSIGNED NOT NULL,
  rando_id INT UNSIGNED NOT NULL,
  cycliste_id INT UNSIGNED NOT NULL,
  club_participant_id INT UNSIGNED NOT NULL, -- Col U
  type_rando_id SMALLINT UNSIGNED NOT NULL,  -- Col H
  km DECIMAL(7,1) NOT NULL DEFAULT 0.0,      -- Col I
  denivele_dplus INT UNSIGNED NOT NULL DEFAULT 0, -- Col J (0 exclu des moyennes D+)
  est_affilie_ffbc TINYINT(1) NULL,          -- NULL si non précisé, 1 FFBC, 0 Non FFBC
  statut_ffbc ENUM(
    'FFBC - club',
    'FFBC - Individuel',
    'Autre Fédé',
    'Non Affiliés',
    'Non précisé'
  ) NOT NULL DEFAULT 'Non précisé',          -- Règle Col P + Col U "Membres Individuels"
  statut_ffbc_brut VARCHAR(120) NULL,        -- Col P valeur brute
  federation_x VARCHAR(120) NOT NULL DEFAULT 'Sans federation', -- Col X normalisée
  challenges_brut VARCHAR(255) NULL,         -- Col K valeur brute
  PRIMARY KEY (id),
  KEY idx_part_import (import_id),
  KEY idx_part_rando (rando_id),
  KEY idx_part_cycliste (cycliste_id),
  KEY idx_part_club (club_participant_id),
  KEY idx_part_type (type_rando_id),
  KEY idx_part_statut (statut_ffbc),
  KEY idx_part_fed_x (federation_x),
  -- Index composites pour accélérer les agrégations (Palmarès, Randos Club, Recoupements)
  KEY idx_part_rando_club_statut (rando_id, club_participant_id, statut_ffbc),
  KEY idx_part_cycliste_rando (cycliste_id, rando_id),
  CONSTRAINT fk_part_import
    FOREIGN KEY (import_id) REFERENCES imports_fichiers(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_part_rando
    FOREIGN KEY (rando_id) REFERENCES randos(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_part_cycliste
    FOREIGN KEY (cycliste_id) REFERENCES cyclistes(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_part_club_participant
    FOREIGN KEY (club_participant_id) REFERENCES clubs(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_part_type_rando
    FOREIGN KEY (type_rando_id) REFERENCES types_rando(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Challenges (Col K — une participation peut avoir plusieurs challenges)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS challenges (
  id SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nom VARCHAR(120) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_challenges_nom (nom)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS participation_challenges (
  participation_id BIGINT UNSIGNED NOT NULL,
  challenge_id SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (participation_id, challenge_id),
  KEY idx_pc_challenge (challenge_id),
  CONSTRAINT fk_pc_participation
    FOREIGN KEY (participation_id) REFERENCES participations(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_pc_challenge
    FOREIGN KEY (challenge_id) REFERENCES challenges(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Paramètres Lauréat (par défaut : 20 randos FFBC et 1 600 km)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS parametres_laureat (
  id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  min_randos_ffbc INT UNSIGNED NOT NULL DEFAULT 20,
  min_km INT UNSIGNED NOT NULL DEFAULT 1600,
  modifie_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO parametres_laureat (id, min_randos_ffbc, min_km)
VALUES (1, 20, 1600);

SET FOREIGN_KEY_CHECKS = 1;
