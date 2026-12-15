# Potins — Direction Artistique Vidéos TikTok / Shorts (`@potins027`)

Ce document est la **bible officielle de production** pour générer de nouvelles vidéos promotionnelles **Potins** dans exactement la même direction artistique (visuel, rythme, voix IA Gemini, son et publication Zernio) depuis n'importe quel PC.

> Les outils réutilisables prêts à l'emploi sont dans `promo/studio/` :
> - `promo/studio/video_engine.py` : moteur complet (voix Gemini TTS + musique/SFX 124–128 BPM + rendu 1080×1920 60fps Playwright → FFmpeg + captures QA)
> - `promo/studio/templates_scenes.py` : briques visuelles réutilisables (CSS officiel, iPhone 3D, HUD Potins, coffre à 6 chiffres, fiche récap, End Card CTA)
> - `promo/studio/example_v6_groupe.py` : exemple complet fonctionnel (Épisode #6 — graphe 6 potes)
> - `promo/studio/publish_zernio.py` : upload & publication/programmation TikTok sur `@potins027` via Zernio

---

## 1. Règles absolues (À NE JAMAIS ENFREINDRE)

1. **Zéro emoji yeux (`👀`)** nulle part (ni dans la vidéo, ni dans la caption TikTok, ni dans les faux commentaires).
2. **Zéro lien de redirection** tant que le lancement public n'est pas déclenché : la carte de fin affiche toujours la pilule **`BIENTÔT DISPONIBLE`** et incite à **commenter** (hype / tag un pote / débat).
3. **Graphe fidèle à l'app réelle** (`CHARTE_GRAPHIQUE.md`) :
   - **Aucun texte ni pilule posé sur les courbes du graphe** : seules les **couleurs** et le **style de trait** (plein / tireté / pointillé) identifient les liens. La légende apparaît en bas sous l'iPhone.
   - **Nom intégré dans chaque rond** (`Prénom` + `Nom` centrés dans le cercle coloré), **jamais décollé dessous**, et **zéro pastille compteur noire**.
   - **Zéro barre fixe** en haut ou en bas dans l'iPhone : uniquement les contrôles flottants officiels (pastille profil en haut à gauche, pilule coffre-fort centrée, boutons recherche/filtres en haut à droite, bouton `+` corail en bas à gauche, pilule zoom `+/−` en bas à droite).
4. **Voix humaine naturelle uniquement** : utiliser **Google Gemini Flash TTS** (`Puck`, `Kore`, `Aoede`), **jamais** de distorsion `tanh` ni de pitch artificiel.
5. **QA visuelle obligatoire** : toujours sauvegarder et inspecter 2 à 3 captures clés (graphe + carte de fin) avant de publier, pour vérifier zéro chevauchement de texte et zéro débordement hors cadre.

---

## 2. Format technique

| Paramètre | Valeur exacte |
|---|---|
| Résolution | `1080 × 1920` (9:16 vertical) |
| Cadence | `60 fps` (rendu déterministe frame par frame `window.renderFrame(t)` via Chromium headless) |
| Durée idéale | `16 s` à `23 s` (calée sur un multiple exact de 4 temps au BPM choisi) |
| Codec vidéo | `H.264` (`libx264`, `-preset medium`, `-crf 17`, `-pix_fmt yuv420p`) |
| Codec audio | `AAC 192 kbps`, `44.1 kHz` stéréo, `-movflags +faststart` |

---

## 3. Direction Artistique Visuelle

### A. Fonds & Atmosphère
- **Mode Clair (Crème Papier)** : fond `#FAF9F6` avec trame de points `#D5D2C9` (`radial-gradient`, pas `40px`) qui dérive doucement (`(t*14)%40`, `(t*10)%40`).
- **Mode Sombre (Charbon Nuit)** : fond `#111114` avec trame de points `#2D2D3C` (`40px`).
- **Transition Clair → Sombre** : fondu fluide (`0.35s – 0.45s`) pour les révélations de coffres-forts secrets et systématiquement avant la **End Card CTA**.
- **Orbes lumineuses ambiantes** : 2 cercles géants (`600–820px`, `filter: blur(120px)`) en Corail (`rgba(255,77,109,0.26)`) et Violet (`rgba(139,92,246,0.22)`), pulsant légèrement au rythme du beat (`scale(1 + pulse * 0.07)`).

### B. Typographie & Accroches (Hook)
- Police : `"Segoe UI Variable Display", "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif` (graisses `800` / `900`, `letter-spacing: -0.035em`).
- **Structure de Hook signature** :
  - Ligne 1 en gros titre gras (`70–86px`, `#111114` sur clair ou `#FAF9F6` sur sombre)
  - Ligne 2 dans une **pilule Corail `#FF4D6D`** inclinée à `-2deg`, ombre portée corail (`0 24px 56px rgba(255,77,109,0.40)`), entrée rebondie `easeOutBack`.
  - Variante narration : bulle de message reçue (`#FFFFFF`, bordure `#E5E2D9`, avatar rond) ou badge chrono (`23h30` → `01h15` → `03h00`).

### C. Maquette iPhone 3D & Graphe Potins
- **Cadre iPhone** : centré à `top: 365–375px`, `650 × 1270px`, coins `border-radius: 86px`, bordure titane sombre dégradé, ombre profonde, écran interne `614 × 1234px` (`border-radius: 68px`), **Dynamic Island** (`168 × 44px` noire en haut).
- **Trame interne** : points `1.8px` espacés de `28px` (`#D6D3CB` sur `#FAF9F6` ou `#2E2E3E` sur `#111114`).
- **Nœuds Personnes** : cercles `116–128px`, dégradé lumineux 145°, bordure `5–6px`, `Prénom` (`23–24px`, `900`, blanc) + `Nom` (`14–15px`, `700`, blanc 90%).
- **Les 7 Types de liens officiels (SVG courbes de Bézier quadratiques)** :

| Type de lien | Couleur HEX | Trait SVG | Épaisseur |
|---|---|---|---|
| **Couché ensemble** | `#FF4D6D` | Plein | `8.5–9.5px` |
| **Ex** | `#8B5CF6` | Tireté (`stroke-dasharray="15 11"`) | `8–8.5px` |
| **Flirt / Crush** | `#EC4899` | Plein | `8–8.5px` |
| **Embrouille** | `#F59E0B` | Plein | `8–8.5px` |
| **Meilleurs potes** | `#10B981` | Plein | `8–8.5px` |
| **Pote / Ami(e)** | `#14B8A6` | Plein | `8–8.5px` |
| **Rumeur / Secret** | `#3B82F6` | Pointillé (`stroke-dasharray="6 13"`) | `8–8.5px` |

- **Légende flottante sous l'iPhone** (`top: 1665–1672px`) : pills arrondies colorées avec petit point blanc qui apparaissent en `easeOutBack` au moment exact où la couleur correspondante se dessine sur le graphe.
- **Motifs UI réutilisables déjà validés** :
  - **Code Coffre-fort à 6 cases** (`739402` en monospace avec bordure qui s'illumine en `#FF4D6D` chiffre par chiffre + badge vert `✓ Coffre déverrouillé`).
  - **Fiche Récap personne** (Bottom Sheet sombre avec surnoms en pills, note en étoiles, commentaire daté).
  - **Toast live temps réel** (`+ Jade a ajouté un lien à l'instant`) + bouton **`Importer dans mon Solo`** passant du corail `#FF4D6D` au vert `#10B981`.

### D. Carte de Fin Standardisée (End Card Dark Mode — 5 à 6 secondes)
Toujours sur fond `#111114` avec grille de points :
1. **Icône officielle** `assets/icons/app_icon_light.png` (`194×194px`, `border-radius: 46px`) avec halo radial corail pulsant au beat.
2. **Logo typographique clair** `assets/icons/logo_transparent_light_ink.png` (`width: 510px`).
3. **Pilule `BIENTÔT DISPONIBLE`** : dégradé `#FF4D6D → #FF2E5B`, reflet brillant (`shimmer`) qui traverse la pilule 2 fois.
4. **Encart CTA Commentaires** (`width: 890px`, fond `rgba(28,28,36,0.94)`, bordure corail) :
   - Question punchy personnalisée à l'épisode (ex : *« TAG LE POTE QUI AURAIT LE PLUS DE LIENS ! »*)
   - **2 faux commentaires TikTok** qui glissent depuis la gauche (`translateX(-40px → 0)`) en synchro avec la fin de la voix-off + effet sonore `pop`.
5. **Sous-ligne discrète** : `iPhone & Web • Abonne-toi pour la sortie`.

---

## 4. Direction Audio & Voix-off (Google Gemini TTS)

### Voix validées (100% gratuit via Google AI Studio free-tier)
- **Client Python (`google-genai`)** :
  ```python
  genai.Client(vertexai=False, api_key=GEMINI_API_KEY, http_options={"api_version": "v1beta"})
  ```
- **Modèles recommandés (dans l'ordre de priorité)** :
  1. `gemini-2.5-flash-preview-tts`
  2. `gemini-3.1-flash-tts-preview`
  *(Éviter `gemini-3.8-flash-tts` qui peut parfois halluciner des silences longs.)*
- **Voix préférées en français** (alterner d'une vidéo à l'autre pour la variété) :
  - **`Puck`** : voix masculine jeune, rythmée, naturelle (ex : Vidéos #4 et #6)
  - **`Kore`** : voix féminine dynamique, espiègle (ex : Vidéo #3)
  - **`Aoede`** : voix féminine chaleureuse, fluide (ex : Vidéo #5)
- **Prompt directeur de voix** :
  > *« Parle en français de France à un rythme TikTok vif, naturel, spontané, drôle et énergique (comme un jeune de 20 ans qui présente une app virale à ses potes, rythme enlevé). Dis uniquement le texte suivant : »*
- **Traitement studio propre (obligatoire)** :
  - Rééchantillonnage PCM `24 kHz → 44.1 kHz` mono
  - Découpe automatique des silences avant/après (`seuil 0.012`, marge `30ms`)
  - Si un segment dépasse légèrement sa fenêtre visuelle : léger `atempo` plafonné à **`1.20` max**
  - Filtre passe-haut doux **`75 Hz`** + normalisation linéaire à `0.85`
  - **INTERDIT** : ne jamais appliquer `np.tanh(...)` sur le bus voix (cela rend les voix métalliques/robotiques).

### Bande-son procédurale & SFX (`video_engine.py`)
- **Tempo** : `124` à `128 BPM` (4 temps par mesure, 36 à 48 temps au total).
- **Instrumentation** : kick house avec sidechain sur les accords, claps stéréo sur les temps 2 & 4, charleys 16e syncopés, basse synthé filtrée + accords stéréo électriques chaleureux (ex : `Am7 → FMaj7 → CMaj7 → G6`).
- **Auto-ducking voix** : enveloppe Hanning (`200ms`) abaissant la musique de **-58%** automatiquement dès que la voix parle.
- **SFX synchronisés aux visuels** : `pop` (apparition d'un titre, d'un rond, d'un lien, d'un commentaire), `whoosh` (transition de scène), `sub` (impact/plot-twist), `chime` (déverrouillage coffre / ouverture End Card).

---

## 5. Catalogue des vidéos déjà produites (`@potins027`)

Pour garder la continuité de la série et ne pas répéter les mêmes idées :

| # | Fichier | Concept / Angle | Voix | Durée / BPM |
|---|---|---|---|---|
| 1 | `potins_tiktok_promo.mp4` | Présentation globale Potins (graphe + coffre-fort + multigraphe) | Edge (legacy) | 22.8s / 126 BPM |
| 2 | `potins_tiktok_v2_pov.mp4` | POV soirée qui dérape (`23h30` → `01h15` → `03h00`) + fiche Enzo | Edge (legacy) | 25.4s / 128 BPM |
| 3 | `potins_tiktok_v3_secret.mp4` | « Ton pote discret » → Coffre `739402` → Fiche Jules (`007`) | **Gemini Kore** | 19.2s / 125 BPM |
| 4 | `potins_tiktok_v4_couleurs.mp4` | Démo rapide des **7 couleurs** officielles (incluant `Pote / Ami(e)`) | **Gemini Puck** | 22.5s / 128 BPM |
| 5 | `potins_tiktok_v5_solo_vs_coffre.mp4` | **2 façons** : Coffre partagé live (`+ Jade`) vs Espace Solo 100% privé | **Gemini Aoede** | 21.3s / 124 BPM |
| 6 | `potins_tiktok_v6_groupe.mp4` | Graphe de 6 potes en hexagone qui part en vrille en 2 minutes | **Gemini Puck** | 16.9s / 128 BPM |

---

## 6. Installation & reprise rapide sur un autre PC

### Étape 1 — Cloner le projet et installer les dépendances Python
```bash
git clone https://github.com/Silvertiti/potins.git
cd potins
pip install google-genai playwright imageio-ffmpeg numpy
playwright install chromium
```

### Étape 2 — Copier tes 2 fichiers secrets locaux (hors Git)
Copie en privé (clé USB, dossier sécurisé, etc.) depuis ton premier PC vers la racine du dossier `potins/` :
- `.env.gemini` *(voir `.env.gemini.example`)*
- `.env.zernio` *(voir `.env.zernio.example`)*

### Étape 3 — Tester la génération en 1 commande
```bash
python promo/studio/example_v6_groupe.py
```
Cela génère `promo/potins_tiktok_v6_groupe_test.mp4` + 2 images QA dans `promo/build/`.

### Étape 4 — Publier ou programmer sur `@potins027` via Zernio
```bash
# Publication immédiate :
python promo/studio/publish_zernio.py promo/ma_video.mp4 --caption "Ton texte..." --cover-ms 9500 --now

# Programmation (heure de Paris — créneaux optimaux France : 17h30–19h30) :
python promo/studio/publish_zernio.py promo/ma_video.mp4 --caption "Ton texte..." --cover-ms 9500 --schedule "2026-12-20T18:30:00"
```

### Étape 5 — Prompt prêt à donner à Antigravity sur le nouveau PC
> *« Lis `promo/DA_TIKTOK.md`, `promo/studio/video_engine.py` et `promo/studio/example_v6_groupe.py`. Crée l'épisode #7 pour TikTok `@potins027` dans exactement la même DA (voix Gemini Flash TTS, 1080×1920 60fps, zéro emoji yeux, zéro lien de redirection, End Card `BIENTÔT DISPONIBLE` + CTA commentaires), vérifie les captures QA visuellement, puis prépare la publication Zernio. Thème : [ton idée ici]. »*
