# Documentation de la base MariaDB — FFBC Palmarès

Ce document décrit la correspondance exacte entre les colonnes importées depuis les fichiers Excel/CSV (colonnes **A–X**) et la structure relationnelle définie dans `database/schema_mariadb.sql`.

---

## 1. Correspondance des colonnes importées (A–X)

| Colonne source | Libellé dans l'app | Table(s) cible(s) | Colonne(s) SQL | Règles / Transformations appliquées |
| :--- | :--- | :--- | :--- | :--- |
| **Col A** | Date | `randos` | `date_rando`, `date_affichage`, `saison_ffbc`, `annee_civile`, `mois_index` | Convertie en `DATE` SQL ; calcul automatique de `saison_ffbc` (`1 nov N-1 → 31 oct N`), `annee_civile` et `mois_index` (`0–11`). |
| **Col B** | Nom de la rando | `randos` | `nom_rando` | Repli sur Col C (`lieu`), Col E (`code_rando`) ou Col H si vide. |
| **Col C** *(repli)* | Lieu | `randos` | `lieu` | Conservé en champ complémentaire / repli de nom. |
| **Col D** | Club organisateur | `clubs` → `randos` | `clubs.nom_affiche` (`randos.club_organisateur_id`) | Normalisé dans le référentiel unique `clubs` (`'Non précisé'` si vide). |
| **Col E** *(repli)* | Code rando | `randos` | `code_rando` | Conservé en champ complémentaire / repli de nom. |
| **Col F** | Province | `randos` | `province` | `'Non précisée'` si vide. |
| **Col H** | Type de rando | `types_rando` → `participations` | `types_rando.libelle` (`participations.type_rando_id`) | Référentiel dédupliqué (`'Non précisé'` si vide). |
| **Col I** | Km | `participations` | `km` | `DECIMAL(7,1)` ; `0.0` si absent/invalide. |
| **Col J** | D+ (Dénivelé) | `participations` | `denivele_dplus` | Entier positif (`0` exclu des moyennes de D+). |
| **Col K** | Challenge | `challenges`, `participation_challenges`, `participations` | `challenges.nom`, `participations.challenges_brut` | Découpé sur `,`, `;`, `/` vers la relation N–N (`'Aucun challenge'` si vide). |
| **Col P** | Statut FFBC | `participations` | `statut_ffbc`, `statut_ffbc_brut`, `est_affilie_ffbc` | Normalisé en `'FFBC - club'`, `'FFBC - Individuel'`, `'Autre Fédé'`, `'Non Affiliés'` ou `'Non précisé'`. |
| **Col Q** | Sexe | `cyclistes` | `sexe`, `sexe_brut` | Normalisé en `'F'` (Femmes), `'H'` (Hommes) ou `'Autre'` (N/A). |
| **Col R** | Prénom | `cyclistes` | `prenom` | Participent à `nom_complet` et `cle_cycliste`. |
| **Col S** | Nom de l'affilié | `cyclistes` | `nom`, `nom_complet`, `cle_cycliste` | `cle_cycliste = nom_norm\|prenom_norm` pour dédupliquer chaque cycliste. |
| **Col U** | Club participant | `clubs` → `participations` | `clubs.nom_affiche` (`participations.club_participant_id`) | `'Indépendant / Sans club'` si vide. Si **Membres Individuels** (et non marqué non affilié), force `statut_ffbc = 'FFBC - Individuel'`. |
| **Col X** | Fédération | `participations` | `federation_x` | Si vide et Col P indique une autre fédération → `'Autre Federation'` ; si toujours vide → `'Sans federation'`. |
| *(Métadonnées)* | Fichier / feuille | `imports_fichiers` | `nom_fichier`, `url_source`, `feuille_selectionnee`, `nb_lignes_importees` | Permet l'import multi-fichiers/multi-années et la suppression ciblée d'un import. |
| *(Paramètres)* | Seuils Lauréat | `parametres_laureat` | `min_randos_ffbc`, `min_km` | Valeurs par défaut : `20` randos FFBC et `1600` km. |

---

## 2. Tables, Clés Primaires (PK), Clés Étrangères (FK) et Index (KEY)

| Table | Clé Primaire (PK) | Clés Étrangères (FK) | Clés Uniques (UQ) & Index (KEY) | Rôle & volumétrie estimée |
| :--- | :--- | :--- | :--- | :--- |
| `imports_fichiers` | `id` (`BIGINT`) | *Aucune* | `idx_imports_date (importe_le)` | Traçabilité de chaque fichier importé (quelques lignes). |
| `clubs` | `id` (`INT`) | *Aucune* | `uq_clubs_nom_normalise (nom_normalise)`, `idx_clubs_nom_affiche` | Référentiel unique des clubs (Col D et Col U, ~quelques centaines de lignes). |
| `cyclistes` | `id` (`INT`) | `club_principal_id` → `clubs.id` | `uq_cyclistes_cle (cle_cycliste)`, `idx_cyclistes_nom`, `idx_cyclistes_sexe`, `idx_cyclistes_club_principal` | Cyclistes distincts dédupliqués (~quelques milliers à dizaines de milliers). |
| `randos` | `id` (`INT`) | `club_organisateur_id` → `clubs.id` | `uq_randos_cle (cle_rando)`, `idx_randos_club_nom`, `idx_randos_saison`, `idx_randos_annee`, `idx_randos_date`, `idx_randos_province` | Éditions de randos par date/nom/club/province (~quelques centaines à milliers). |
| `types_rando` | `id` (`SMALLINT`) | *Aucune* | `uq_types_rando_libelle (libelle)` | Référentiel Col H (quelques dizaines de lignes). |
| `participations` | `id` (`BIGINT`) | `import_id` → `imports_fichiers.id` (`CASCADE`)<br>`rando_id` → `randos.id`<br>`cycliste_id` → `cyclistes.id`<br>`club_participant_id` → `clubs.id`<br>`type_rando_id` → `types_rando.id` | `idx_part_import`, `idx_part_rando`, `idx_part_cycliste`, `idx_part_club`, `idx_part_type`, `idx_part_statut`, `idx_part_fed_x`, `idx_part_rando_club_statut`, `idx_part_cycliste_rando` | Table de faits centrale : **1 ligne = 1 participation** (150 000+ lignes par fichier/an). |
| `challenges` | `id` (`SMALLINT`) | *Aucune* | `uq_challenges_nom (nom)` | Référentiel des challenges extraits de Col K. |
| `participation_challenges` | `(participation_id, challenge_id)` *(PK composite)* | `participation_id` → `participations.id` (`CASCADE`)<br>`challenge_id` → `challenges.id` | `idx_pc_challenge (challenge_id)` | Liaison N–N entre participations et challenges (Col K multi-valeurs). |
| `parametres_laureat` | `id` (`TINYINT`) | *Aucune* | *Aucune* | Configuration des seuils Lauréat (1 ligne). |

---

## 3. Faut-il une clé à chaque date ?

Il faut distinguer **clé primaire** et **index (`KEY`)** :

1. **Pas de clé primaire sur la date :** Plusieurs randos différentes (et des milliers de participations) ont lieu le même jour — une date n'est donc **jamais unique** dans `randos` ni dans `participations`.
2. **Oui à un index sur la date (déjà présent) :** Dans `randos`, `date_rando`, `saison_ffbc` et `annee_civile` ont chacune un **index (`KEY`)** (`idx_randos_date`, `idx_randos_saison`, `idx_randos_annee`) pour filtrer instantanément par saison, année ou plage `Du / Au`.
3. **Faut-il une table séparée `dates` / `calendrier` avec une FK ?**
   - En MariaDB, `DATE` ne prend que **3 octets** (plus léger qu'un `INT` sur 4 octets) et les tris/plages `BETWEEN` fonctionnent nativement sans jointure supplémentaire.
   - Une table `calendrier(date_jour PK, ...)` n'est donc pas indispensable. En revanche, lors de la migration sur des fichiers de **150 000+ lignes/an**, un bon **index sur `(saison_ffbc)` et `(date_rando)`** dans `randos` (ou même la copie indexée de `saison_ffbc` / `date_rando` sur `participations` si besoin de requêtes ultra-rapides sans jointure) suffit largement.
