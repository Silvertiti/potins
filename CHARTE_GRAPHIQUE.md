# Potins — Charte Graphique Totale (iOS)

> Charte construite autour du logo retenu ([logo_piste2.jpg](assets/logo_piste2.jpg)) : style **simple, minimaliste, moderne et lisible**, basé sur un contraste net (papier crème / encre noire), des traits épais arrondis et une touche signature **Corail Potin**.

---

## 1. Logo & Icônes d'application iOS

### Fichiers générés dans le projet
| Variante | Fichier | Usage principal |
|---|---|---|
| **Logo de référence** | `assets/logo_piste2.jpg` | Référence visuelle d'origine |
| **Icône App iOS — Clair** *(par défaut)* | `assets/icons/app_icon_light.png` | Écran d'accueil iOS clair, App Store, splash screen |
| **Icône App iOS — Sombre** *(iOS 18+)* | `assets/icons/app_icon_dark.png` | Mode sombre iOS automatique |
| **Icône App iOS — Corail** *(alternatif)* | `assets/icons/app_icon_coral.png` | Variante pop sélectionnable dans les réglages |
| **Logo transparent (encre noire)** | `assets/icons/logo_transparent_dark_ink.png` | Headers, onboarding, écrans clairs |
| **Logo transparent (encre claire)** | `assets/icons/logo_transparent_light_ink.png` | Headers, onboarding, écrans sombres |

### Règles d'usage du logo
- **Format icône iOS** : carré `1024×1024 px` sans coins arrondis dans le fichier source (iOS applique automatiquement le masque *squircle* `~22.5%`).
- **Marge de sécurité** : minimum `8%` à `10%` autour du logo dans l'icône pour éviter toute coupe sur les bords du *squircle*.
- **Interdits** : ne pas déformer les proportions, ne pas ajouter d'ombre portée lourde, ne pas placer de texte supplémentaire collé au logo.

---

## 2. Palette de couleurs

### A. Fondations & Surfaces
| Nom | HEX | Mode Clair | Mode Sombre | Rôle |
|---|---|---|---|---|
| **Corail Potin** *(Signature)* | `#FF4D6D` | Accent principal | Accent principal | CTA principaux, bouton `+`, ondes du logo, nouveaux potins |
| **Corail Appuyé** | `#E6395B` | État pressé | État pressé | Feedback au clic sur boutons corail |
| **Corail Doux** | `#FFE5EA` | Fond de badge | `#FF4D6D` à 15% | Chips actifs, focus léger |
| **Crème Papier** | `#FAF9F6` | Fond principal | Texte principal | Canvas du graphe (clair), identité du logo |
| **Blanc Pur** | `#FFFFFF` | Cartes / Sheets | — | Bottom sheets, cartes coffres-forts, nœuds |
| **Gris Brume** | `#F2F0EA` | Surface secondaire | — | Champs de saisie, pills surnoms, barres |
| **Bordure Claire** | `#E5E2D9` | Séparateurs | — | Contours fins, grille de fond |
| **Encre Noire** | `#111114` | Texte principal | Fond principal | Titres, bouton Apple, fond Dark Mode |
| **Carte Nuit** | `#1C1C22` | — | Cartes / Sheets | Cartes & bottom sheets en mode sombre |
| **Surface Nuit** | `#26262F` | — | Surface secondaire | Inputs & pills surnoms en mode sombre |
| **Bordure Sombre** | `#2E2E39` | — | Séparateurs | Contours fins en mode sombre |
| **Gris Ardoise** | `#6B6B76` | Texte secondaire | `#9A9AA6` | Dates, métadonnées (« ajouté par… »), placeholders |

### B. Couleurs des types de liens (Graphe)
Chaque type de lien a sa **couleur dédiée**, son **style de trait** et son **icône**, lisibles aussi bien sur fond Crème (`#FAF9F6`) que sur fond Charbon (`#111114`).

| Type de lien | Couleur | HEX | Fond badge (clair) | Style de trait sur le graphe | Icône (SF Symbol) |
|---|---|---|---|---|---|
| **Couché ensemble** | Corail Passion | `#FF4D6D` | `#FFE5EA` | Trait plein (`3pt`) | `flame.fill` |
| **Ex** | Violet Améthyste | `#8B5CF6` | `#EDE9FE` | Tireté long (`3pt`, dash `7-5`) | `heart.slash.fill` |
| **Flirt / Crush** | Rose Flirt | `#EC4899` | `#FCE7F3` | Trait plein (`3pt`) | `sparkles` |
| **Embrouille** | Ambre Drama | `#F59E0B` | `#FEF3C7` | Trait plein (`3pt`) | `bolt.fill` |
| **Meilleurs potes** *(extensible)* | Émeraude | `#10B981` | `#D1FAE5` | Trait plein (`2.5pt`) | `link` |
| **Pote / Ami(e)** *(extensible)* | Turquoise | `#14B8A6` | `#CCFBF1` | Trait plein (`2.5pt`) | `person.2.fill` |
| **Rumeur / Secret** *(extensible)* | Bleu Indigo | `#3B82F6` | `#DBEAFE` | Pointillé court (`2.5pt`, dash `3-4`) | `waveform` |

> **Règle du Multigraphe (liens multiples entre 2 personnes)** :
> - **Aucun texte affiché sur les liens** : seules les **couleurs** (et le style de trait) identifient visuellement le type de lien pour garder le graphe ultra-épuré ; un clic sur la courbe ouvre le détail du potin.
> - **1 lien** entre A et B → ligne droite.
> - **2 liens ou plus** entre A et B → courbes de Bézier symétriques espacées (ex : arc vers le haut pour *Ex* en violet, arc vers le bas pour *Embrouille* en ambre) afin que chaque lien reste distinct et facilement cliquable au doigt (zone tactile minimale `28pt` autour de chaque courbe).

---

## 3. Typographie (iOS Natif)

Polices système Apple (zéro latence, 100% cohérentes avec iOS et les courbes arrondies du logo) :
- **Titres, noms sur le graphe, badges** : `SF Pro Rounded`
- **Descriptions de potins, textes courants, formulaires** : `SF Pro Text`
- **Codes de coffres-forts** (ex : `482-910`) : `SF Mono` (espacement légèrement élargi)

| Niveau | Police | Taille | Graisse | Usage |
|---|---|---|---|---|
| **Titre d'écran (H1)** | SF Pro Rounded | `28 pt` | Bold (`700`) | Nom du coffre-fort, « Mon Solo » |
| **Nom Fiche Personne (H2)** | SF Pro Rounded | `22 pt` | Bold (`700`) | En-tête de la fiche récap |
| **Titre Carte / Sheet (H3)** | SF Pro Rounded | `17 pt` | Semibold (`600`) | Titre potin, carte coffre-fort |
| **Corps / Description** | SF Pro Text | `15 pt` | Regular (`400`) | Histoire / description du potin |
| **Nom sous un rond** | SF Pro Rounded | `13 pt` | Bold (`700`) | Label sous chaque nœud du graphe |
| **Métadonnées / Badges** | SF Pro Text | `12 pt` | Medium (`500`) | « Ajouté par Léa · 14 nov. », surnoms |
| **Code Coffre-fort** | SF Mono | `18–22 pt` | Bold (`700`) | Affichage & saisie du code d'accès |

---

## 4. Iconographie des éléments (ADN trait épais arrondi)

Toutes les icônes de l'interface suivent le style du logo : **trait uniforme (`2.2pt`), extrémités arrondies (`round cap` / `round join`)**, zéro surcharge. Sur iOS, privilégier les **SF Symbols** en poids `medium` / `semibold` (style `rounded` quand disponible).

### A. Navigation plein écran (Zéro barre fixe, boutons flottants)
Le graphe infini occupe **100% de l'écran** sans barre fixe en haut ni en bas. Toute la navigation passe par des contrôles flottants discrets :

| Contrôle flottant | Position | Rôle | Icône recommandée (SF Symbol) |
|---|---|---|---|
| **Profil & Réglages** | Haut gauche (`40×40 pt`) | Compte, thème Clair/Sombre, URL serveur souverain | Initiale ou `person.crop.circle` |
| **Pilule Espace actif** | Haut centre (`height 40 pt`) | Basculer entre **Mon Solo** et les **Coffres-forts** (+ codes & rejoindre) | `lock.fill` / `person.fill` + `chevron.down` |
| **Recherche** | Haut droite (`40×40 pt`) | Chercher par prénom, nom ou **surnoms** | `magnifyingglass` |
| **Filtres liens** | Haut droite (`40×40 pt`) | Déplier les filtres couleurs par type de lien | `slider.horizontal.3` |
| **Bouton `+` Corail** | Bas gauche (`54×54 pt`) | Ajout rapide : **Nouvelle personne** ou **Nouveau lien/potin** uniquement | `plus` blanc sur `#FF4D6D` |
| **Zoom & Recentrer** | Bas droite (`38 pt` large) | Zoom `+` / `−` et recentrage automatique sur l'arbre | `plus` / `minus` / `location` |

### B. Éléments & Actions de l'application
| Élément | Icône (SF Symbol) | Usage |
|---|---|---|
| **Coffre-fort (multi)** | `lock.fill` | Badge d'un espace partagé |
| **Code d'accès coffre-fort** | `number` | Affichage / partage du numéro de coffre-fort |
| **Importer vers Solo** | `square.and.arrow.down` | Ramener un potin d'un coffre-fort vers son espace solo |
| **Ajouter une personne** | `person.badge.plus` | Créer un nouveau rond sur le graphe |
| **Créer un lien / potin** | `line.diagonal.arrow` / `plus.bubble` | Relier 2 personnes |
| **Surnoms** | `tag.fill` | Liste des surnoms multiples sur une fiche |
| **Date du potin** | `calendar` | Quand l'événement s'est passé |
| **Auteur & date d'ajout** | `clock.arrow.circlepath` | Traçabilité en coffre-fort multi (qui + quand) |
| **Filtrer les liens** | `line.3.horizontal.decrease.circle` | Afficher/masquer certains types de liens |
| **Modifier / Supprimer** | `pencil` / `trash` | Actions sur une fiche personne ou un potin |

---

## 5. Composants UI & Règles visuelles

### A. Rayons de courbure & Espacements
- **Grille d'espacement** : multiples de `4 pt` (`8`, `12`, `16`, `20`, `24 pt`).
- **Nœuds personnes (ronds) & avatars** : `9999 px` (cercle parfait).
- **Bottom Sheets & Cartes Coffres-forts** : `24 pt`.
- **Boutons primaires, Auth & Champs texte** : `16 pt`.
- **Badges de liens & Surnoms (pills)** : `9999 px` (forme gélule).

### B. Nœud Personne sur le graphe (Rond)
- **Taille** : cercle `76×76 pt` (`NODE_RADIUS = 38`).
- **Nom intégré dans le rond (jamais décollé dessous)** :
  - Sans photo : **Prénom** (et **Nom** en plus petit dessous) centrés directement dans le cercle coloré.
  - Avec photo : photo plein cercle + léger bandeau sombre semi-transparent **à l'intérieur** du bas du rond avec le **Prénom** en blanc.
- **Contour** : bordure `3 pt` blanc (`#FFFFFF`) en mode clair ou `#2E2E39` en mode sombre ; passe à `#FF4D6D` quand sélectionné.
- **Zéro badge surchargé** : pas de pastille compteur noire sur les ronds (le bilan détaillé se trouve dans la fiche récap au clic).

### C. Fiche Détail d'un Potin (Bottom Sheet au clic sur un lien)
1. **En-tête** : pill colorée du type de lien + provenance (`Mon Solo` ou `Coffre-fort #482-910`).
2. **Personnes concernées** : 2 avatars ronds côte à côte + `Prénom A & Prénom B`.
3. **Quand ça s'est passé** : date de l'événement mise en avant avec icône `calendar`.
4. **Description** : bloc de texte sur surface secondaire (`#F2F0EA` clair / `#26262F` sombre).
5. **Traçabilité (en multi)** : *« Ajouté par [Prénom] · [Date] »* en Gris Ardoise.
6. **Action clé (en multi)** : bouton plein Corail **« Importer dans mon Solo »** (passe en état coché neutre une fois importé).

### D. Fiche Récap d'une Personne (au clic sur un rond)
1. **Photo en grand rond** (`88×88 pt`) + **Prénom Nom**.
2. **Surnoms multiples** : rangée de pills (`« Lulu »`, `« Le Fantôme »`, …) + bouton `+` pour en ajouter.
3. **Compteur rapide** : nombre total de liens répartis par couleur/type.
4. **Historique des liens** : liste chronologique cliquable (chaque ligne indique l'autre personne + badge coloré du type de lien + date).

### E. Écran Coffres-forts & Rejoindre par code
- **Carte Coffre-fort** : icône cadenas corail, **Nom du coffre-fort**, nombre de membres / potins, et badge cliquable copiant le **numéro/code** (`#482-910`).
- **Champ Rejoindre** : 6 cases carrées arrondies (`14 pt`) en `SF Mono Bold` avec bordure active `#FF4D6D`.

### F. Écran Authentification
- Logo centré en haut (`logo_transparent_dark_ink.png` / `logo_transparent_light_ink.png`).
- **Bloc principal en haut** : formulaire **Email + mot de passe** avec bouton plein **Corail (`#FF4D6D`)** (`hauteur 50 pt`, rayon `16 pt`).
- Séparateur *« ou continuer avec »*, puis les 2 boutons OAuth empilés (`hauteur 52 pt`, rayon `16 pt`) :
  1. **Continuer avec Apple** — fond `#111114` / texte blanc (inversé blanc / texte noir en Dark Mode, conforme aux guidelines Apple).
  2. **Continuer avec Google** — fond `#FFFFFF` (ou `#1C1C22` en sombre) avec bordure fine et logo Google officiel.

### G. Canvas du Graphe & Micro-interactions iOS
- **Graphe plein écran & barre flottante ultra-minimaliste** : pas de barre pleine largeur en haut sur l'écran du graphe ; le canvas occupe 100% de l'écran avec juste une **pilule flottante centrée** (`🔒 Nom du coffre ▾` pour basculer d'espace ou voir le code) et un **bouton rond flottant Filtre** à droite (qui déplie les filtres de couleurs uniquement au clic).
- **Fond du graphe (canvas infini)** : Crème Papier `#FAF9F6` (ou Charbon `#111114`) avec une **trame de points infinie** (`#D6D3CB` clair / `#2C2C38` sombre, pas `24 pt`) qui suit le pan et le zoom sans aucune bordure ni zone limitée.
- **Gestes** : pinch-to-zoom, glisser-déposer libre des ronds, tap sur un rond → fiche récap, tap sur un lien → sheet potin, appui long sur un rond → créer un lien vers une autre personne.
- **Retours haptiques (iOS)** : `UIImpactFeedbackGenerator(.light)` au tap sur un lien ou un rond, `.medium` à la création d'un potin, `.success` lors de l'accès à un coffre-fort avec un code valide.
