# Potin — Notes & Spécifications

## Concept & Objectif
- **Principe** : Application **simple et efficace** centrée sur les **potins et gossips** au sein de **groupes de potes**.
- **Public cible** : Groupes d'amis (cercles privés).

## Mécanique principale : Graphe / Arbre de connexions
- Fonctionnement inspiré d'un **arbre généalogique** (graphe relationnel).
- On **ajoute des personnes** (nœuds).
- On crée des **connexions / liens** entre les personnes (qui est lié à qui, et comment les personnes sont connectées entre elles au sein du réseau).

### Types de liens & règles
- **Exemples de types** :
  - Ont couché ensemble
  - Ex
  - Flirts
  - Embrouilles
  - Meilleurs potes
  - Pote / Ami(e)
  - Rumeur / Secret
  - *(et d'autres types similaires / personnalisables)*
- **Couleur par type** : chaque type de lien a sa propre couleur sur le graphe.
- **Liens multiples** : deux personnes peuvent avoir **plusieurs liens** entre elles en même temps (ex : ex + embrouille → multigraphe).

### Détail d'un potin (au clic sur un lien)
- Cliquer sur un lien donne accès au potin associé, qui contient :
  - **Quand ça s'est passé** (date de l'événement).
  - **Une description** (détails / histoire du potin).
  - **En coffre-fort multi** : affichage de **qui** l'a ajouté et **quand** (date d'ajout).

### Fiches & récaps des personnes
- Possibilité de consulter un **récap sur chaque personne** (résumé de son profil, ses liens, son historique / ses potins).
- **Données d'une personne (minimum)** :
  - **Prénom**
  - **Nom**
  - **Surnom(s)** (plusieurs surnoms possibles par personne)
  - **Photo** de la personne
  - **Note** (évaluation 1 à 5 étoiles)
  - **Commentaires & notes libres** sur la personne (avec auteur et date)

## Design & Interface
- **Charte graphique complète** : voir [`CHARTE_GRAPHIQUE.md`](CHARTE_GRAPHIQUE.md) (palette clair/sombre, code couleur des types de liens, typographie iOS, icônes des éléments, specs des composants).
- **Logo & Icônes d'application iOS** :
  - Style **très simple / minimaliste** (flat vector, trait épais arrondi).
  - Contient le mot **« Potins »** avec un effet visuel donnant l'impression de **quelqu'un qui chuchote à l'oreille d'une autre personne** (profil bouche + main qui chuchote à gauche → « Potins » → oreille à droite, avec petite onde de chuchotement corail).
  - Logo retenu : `assets/logo_piste2.jpg`
  - Déclinaisons d'icônes d'app iOS (`1024×1024`) + logos transparents : `assets/icons/` (`app_icon_light.png`, `app_icon_dark.png`, `app_icon_coral.png`, `logo_transparent_dark_ink.png`, `logo_transparent_light_ink.png`).
- **Représentation sur le graphe** : chaque personne est représentée (au minimum) par un **rond** (nœud circulaire) avec sa photo, son prénom et son nom.

## Espaces : Solo & Coffres-forts partagés
- **Espace récap solo (personnel)** :
  - Mélange de deux sources :
    1. Tout ce qui a été **ramené / importé depuis les autres coffres-forts**.
    2. Tout ce que l'utilisateur **ajoute directement dans son propre espace solo**.
- **Zones de potins à plusieurs (« Coffres-forts »)** :
  - Espaces partagés dédiés à un groupe de potes.
  - Chaque coffre-fort possède un **nom** et un **numéro / code** dédié.
  - L'accès se fait en **entrant ce code** pour rejoindre le coffre-fort.

## Plateforme
- **Cible** : Application **iOS**.

## Stack technique & Souveraineté
- **Principe directeur** : architecture **100% souveraine et auto-hébergeable** (zéro dépendance cloud US / zéro vendor lock-in pour les données, déployable via Docker Compose sur serveur perso ou VPS français/européen type Scaleway, OVH, Infomaniak, Hetzner).
- **Frontend (Mobile iOS)** : **React Native** (Expo + TypeScript).
- **Backend (API & Temps réel)** : **Rust** (`Axum` + `SQLx` + WebSockets natifs) — contrôle total sur l'authentification (`argon2` + JWT maison + vérification JWKS Apple/Google), les coffres-forts, les codes d'accès et l'import multi → solo. Voir [`API.md`](API.md).
- **Base de données** : **PostgreSQL** auto-hébergé — voir le schéma complet dans [`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md).
- **Stockage photos (avatars)** : **auto-hébergé** (volume local servi via l'API Rust ou stockage objet open-source S3-compatible comme **Garage** / **MinIO**, ou Object Storage UE).
- **Déploiement** : **Docker Compose** (API Rust + PostgreSQL + stockage photos + reverse proxy HTTPS automatique Caddy).
  - **Serveur souverain cible** : VPS dédié (projet Docker Compose isolé `name: potins`, en parallèle d'autres projets Docker).
  - **API HTTPS en ligne** : `https://potins.51-91-56-161.sslip.io` (certificat TLS Let's Encrypt automatique via Caddy).
  - **Page d'installation iPhone & PWA iOS en ligne** : `https://silvertiti.fr/` → redirige vers `https://silvertiti.fr/potins/` (source AltStore `altstore.json` + `.ipa` natif iOS + app web `/potins/app/`). *(Aucun identifiant ni mot de passe dans les fichiers suivis par Git.)*

## Comptes & Authentification
- Création de compte et connexion via :
  - **Apple** (Sign in with Apple)
  - **Google**
  - **Email + mot de passe**
- **Guide de première connexion (Onboarding animé)** :
  - Animation guidée en 4 étapes affichée automatiquement à la **première arrivée** dans l'app (graphe infini + liens colorés, clic sur lien/rond & fiches, coffres-forts par code + Solo, boutons flottants).
  - **Skippable** à tout moment via le bouton *« Passer »*, et rejouable depuis le Profil.
- **Personnalisation du profil utilisateur** :
  - **Photo de profil (PP)** modifiable depuis la galerie (affichée sur le profil et dans le bouton flottant en haut à gauche).
  - **Prénom / Pseudo** (affiché comme auteur dans les coffres-forts partagés).
  - **Bio / Statut** court (optionnel).
  - **Couleur d'avatar** personnalisable.

## Lancement, Coûts & Stratégie de Monétisation

### Coûts réels de mise en production (architecture souveraine)
- **Apple Developer Program** : **99 € / an** (App Store officiel, TestFlight jusqu'à 10 000 testeurs, Sign in with Apple, Push APNs).
- **Nom de domaine dédié** (ex : `potins.fr` / `potins.app`) : **~10–15 € / an** (API HTTPS + pages légales Confidentialité/CGU/Support).
- **Google Play Store *(optionnel Android)*** : **25 €** (paiement unique à vie).
- **Serveur & Infra** :
  - **0 → ~5 000 utilisateurs actifs** : **0 € / mois en plus** (VPS OVH actuel + backend Rust + PostgreSQL + Push Expo/APNs gratuits + emails gratuits jusqu'à 3 000/mois).
  - **10 000 → 100 000 utilisateurs** : **~20–35 € / mois** (VPS dédié + Object Storage UE pour les photos + backups DB).
- **Prérequis App Store avant soumission** : suppression de compte (`DELETE /api/v1/me` ✅ déjà fait), bouton *Signaler / Bloquer* + CGU & Confidentialité.

### Stratégie de monétisation (Zéro pub · 100 % privé)
- **Principe** : ne jamais bloquer la viralité d'invitation (rejoindre un coffre-fort reste toujours gratuit) et conserver une expérience sans bannières publicitaires.
- **Phase 1 (Lancement)** : 100 % gratuit pour valider la hype (`@potins027`) et maximiser la création de coffres-forts.
- **Phase 2 (Dès 500–1 000 actifs)** :
  1. **Abonnement « Potins+ » (`2,99 €/mois` ou `19,99 €/an`)** : coffres-forts & personnes illimités (vs 1–2 coffres / ~15 personnes en gratuit), **types de liens personnalisés** (`POST /link-types`), **« Potins Wrapped » / Stats & classements du groupe** (partageable en Story), export HD de l'arbre, thèmes & cadres exclusifs.
  2. **« Boost de Coffre-fort » (`4,99 €` achat unique)** : 1 seul membre débloque un coffre en **Coffre VIP** (illimité + liens custom + Wrapped) pour tout le groupe.
- **Paiements** : Apple In-App Purchase via RevenueCat (15 % commission Apple *Small Business Program*) sur iOS, et Stripe (~1,5 % de frais) sur Web.
