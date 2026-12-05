# Potins — Application iOS & Backend Souverain

Application simple et efficace autour des **potins de groupes de potes**, sous forme de **graphe multigraphe interactif**, avec **Espace Solo** (perso + importé) et **Coffres-forts partagés par code**.

## Documentation du projet
- [`SPEC.md`](SPEC.md) — Concept, fonctionnalités & choix techniques souverains
- [`CHARTE_GRAPHIQUE.md`](CHARTE_GRAPHIQUE.md) — Logo, icônes iOS (`assets/icons/`), palette & composants
- [`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md) — Schéma PostgreSQL complet
- [`API.md`](API.md) — Routes REST & WebSockets temps réel

---

## 1. Lancer l'application iOS sur ton iPhone (immédiatement)

> Fonctionne tout de suite sur Windows grâce à **Expo Go** + le **mode local intégré** (sans avoir besoin de lancer le serveur tout de suite).

```powershell
cd mobile
npx.cmd expo start
```

1. Installe **Expo Go** sur ton iPhone depuis l'App Store.
2. Scanne le QR code affiché dans le terminal.
3. Clique sur **« Tester l'app en mode local (sans serveur) »** pour manipuler immédiatement le graphe multigraphe, déplacer les ronds, ajouter personnes/surnoms/photos/liens, ouvrir un coffre-fort (`482910`) et importer un potin vers ton Solo.

---

## 2. Lancer le backend souverain (Rust + PostgreSQL)

### Option A — Tout-en-un avec Docker (recommandé)
1. Installe **Docker Desktop** (ou Docker Engine sur ton serveur/VPS).
2. Copie `.env.example` en `.env` et change les mots de passe / `JWT_SECRET`.
3. Démarre PostgreSQL + l'API Rust (`Axum`) + migrations automatiques :

```powershell
docker compose up --build -d
```

L'API est disponible sur `http://localhost:3000` (check : `GET /health`).
Pour la production avec HTTPS automatique (Caddy) :

```bash
docker compose --profile prod up --build -d
```

### Option B — Compilation locale avec Rust (`cargo`)
1. Installe Rust via [rustup.rs](https://rustup.rs) (`winget install Rustlang.Rustup`).
2. Lance PostgreSQL (via Docker ou installation locale) et configure `backend/.env` avec `DATABASE_URL` et `JWT_SECRET`.
3. Lance le serveur :

```powershell
cd backend
cargo run
```

Puis dans l'app mobile (écran Connexion ou onglet **Profil**), renseigne l'URL de ton serveur souverain (`https://potins.51-91-56-161.sslip.io` est déjà configurée par défaut !).

---

## 3. Générer le vrai `Potins.ipa` natif iOS gratuitement (sans Mac, Mode Développeur)

Le workflow [`.github/workflows/build-ios-ipa.yml`](.github/workflows/build-ios-ipa.yml) compile un vrai `Potins.ipa` natif iOS sur un runner `macos-15` gratuit de GitHub Actions (pour **AltStore / SideStore / Sideloadly**) :

1. Pousse ce dossier sur un dépôt **GitHub** (`git init`, `git add .`, `git commit`, `git push`).
2. *(Optionnel — publication auto sur `silvertiti.fr`)* Dans GitHub → **Settings → Secrets and variables → Actions**, ajoute 3 secrets :
   - `OVH_FTP_HOST` (ton serveur FTP OVH)
   - `OVH_FTP_USER` (ton login FTP OVH)
   - `OVH_FTP_PASS` (ton mot de passe FTP OVH)
3. Dans l'onglet **Actions → Build Potins iOS IPA → Run workflow** :
   - En ~10 min, `Potins.ipa` est généré en artifact (et publié automatiquement sur `https://silvertiti.fr/potins/Potins.ipa` si les 3 secrets OVH sont renseignés).
   - Le bouton noir sur **https://silvertiti.fr/** et la source AltStore (`https://silvertiti.fr/potins/altstore.json`) pointent directement dessus !
