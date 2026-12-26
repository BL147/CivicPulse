# CivicPulse

AI-powered civic issue reporting: citizens report problems (potholes, trash, streetlights, leaks) with photo + GPS, Gemini triages and clusters them, workers fix them and prove it with a photo, and an admin dashboard runs the whole pipeline. Citizens earn points and streaks for reporting.

## Project structure

```
CivicPulse/
├── civicpulse-citizen/      # Standalone React Native component — citizens report issues
│   └── citizen.js
├── civicpulse-worker/       # Standalone React Native component — workers fix issues
│   └── worker.js
├── civicpulse-server/       # Node/Express backend + Gemini + Firestore + Cloudinary
│   ├── package.json
│   └── server.js
├── civicpulse-citizen.apk   # Prebuilt Android APK (citizen app)
├── civicpulse-worker.apk    # Prebuilt Android APK (worker app)
└── index.html               # Static admin dashboard (open directly in a browser)
```

> `civicpulse-citizen/` and `civicpulse-worker/` only contain the single `.js` component files (not full Expo project folders). See sections 3 and 4 below for how to drop them into an Expo app.

## Architecture

```
civicpulse-citizen (Expo)  ─┐
civicpulse-worker  (Expo)  ─┼──►  civicpulse-server (Express)  ──►  Firestore (data)
index.html (Admin)         ─┘                                  ──►  Cloudinary (images)
                                                                 ──►  Gemini (AI triage/cluster/verify)
```

All three clients talk to `civicpulse-server` over HTTP — there is no separate auth service; the server validates logins against Firestore.

---

## 1. Prerequisites

- **Node.js 18+ and npm** (`npm` is included with Node.js)
  - Download the **LTS** installer from [nodejs.org](https://nodejs.org), **or** on macOS run `brew install node`
  - Verify with `node -v` and `npm -v`
- **Expo Go** app on your phone (or an emulator) to run the citizen/worker apps from source
- Only needed if running **your own backend** locally (instead of a deployed URL):
  - A **Firebase** project with **Firestore** enabled
  - A **Cloudinary** account (free tier is fine)
  - A **Gemini API key** (Google AI Studio)
  - Your computer's **LAN IP address** (e.g. `192.168.1.39`) — your phone and computer must be on the same Wi-Fi network

---

## 2. Backend (`civicpulse-server`)

### Using the hosted backend
`index.html` is already configured to use the deployed Render backend:

```js
const API = 'https://civicpulse-s6ax.onrender.com';
```

To verify it's live, visit `https://civicpulse-s6ax.onrender.com/health` in your browser (it should return `{"status":"ok", ...}`).
> Visiting the root URL `/` returns `{"error":"Route not found."}` — that's expected because there is no `/` route defined, and it still means the server is up.

### Running locally instead

```bash
cd civicpulse-server
npm install
```

#### 2a. Firebase service account

1. Firebase Console → Project Settings → Service Accounts → **Generate new private key**
2. Save the downloaded JSON as `civicpulse-server/serviceAccountKey.json`
3. **Never commit this file** — see section 9 below

#### 2b. Environment variables

Create `civicpulse-server/.env`:

```env
GEMINI_API_KEY=your_gemini_key
GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret
PORT=3000

# Optional tuning (defaults shown)
CLUSTER_RADIUS_METERS=300
CLUSTER_MIN_ISSUES=2
CLUSTER_CONFIDENCE_THRESHOLD=60
POINTS_PER_REPORT=10
POINTS_PER_RESOLVED=20
STREAK_BONUS_PER_DAY=2
STREAK_BONUS_CAP=20
```

#### 2c. Start the server

```bash
node server.js
```

You should see a banner listing every route. Confirm it's reachable by visiting `http://localhost:3000/health` (or `http://YOUR_LAN_IP:3000/health` from your phone).

> Firestore collections (`issues`, `clusters`, `workers`, `citizens`) are created automatically the first time something writes to them — no manual setup needed.

---

## 3. Set up the Citizen App (`civicpulse-citizen/citizen.js`)

> **Fastest option (Android):** Install `civicpulse-citizen.apk` from the repo root directly on an Android phone (note: whatever `API_BASE` was set at build time is baked into the APK).

To run from source with Expo Go:

### Option A — Blank template (recommended, matches a single `App.js`)

```bash
npx create-expo-app citizen-app --template blank
cd citizen-app
npx expo install expo-camera expo-location react-native-maps @react-native-async-storage/async-storage
```

1. Copy the contents of `civicpulse-citizen/citizen.js` into `citizen-app/App.js`.
2. Update `API_BASE` at the top of `App.js`:
   ```js
   const API_BASE = 'https://civicpulse-s6ax.onrender.com'; // hosted backend
   // or for a local server on the same Wi-Fi:
   // const API_BASE = 'http://YOUR_LAN_IP:3000';
   ```
3. Run:
   ```bash
   npx expo start
   ```
   Scan the QR code with **Expo Go**.

### Option B — Default Expo Router template (if you ran `create-expo-app` without `--template blank`)

Newer versions of `npx create-expo-app` generate a `src/app/` folder with TypeScript instead of `App.js`:

1. Copy `civicpulse-citizen/citizen.js` into `citizen-app/citizen.js` (next to `package.json`) and update `API_BASE`.
2. Replace `src/app/index.tsx` with:
   ```js
   import CitizenApp from '../../citizen';
   export default CitizenApp;
   ```
3. *(Optional)* If you see an extra top header bar from Expo Router, set `headerShown: false` in `src/app/_layout.tsx`.
4. Install the dependencies above and run `npx expo start`.

First launch shows a **create account / log in** screen — citizen accounts are stored in the `citizens` Firestore collection.

---

## 4. Set up the Worker App (`civicpulse-worker/worker.js`)

> **Fastest option (Android):** Install `civicpulse-worker.apk` from the repo root directly on an Android phone.

To run from source with Expo Go, follow the same steps as section 3:

```bash
npx create-expo-app worker-app --template blank
cd worker-app
npx expo install expo-camera expo-location react-native-maps @react-native-async-storage/async-storage
```

- **With `--template blank`:** Paste `civicpulse-worker/worker.js` into `worker-app/App.js`.
- **With Expo Router (`src/app/`):** Copy `civicpulse-worker/worker.js` into `worker-app/worker.js`, and replace `src/app/index.tsx` with:
  ```js
  import WorkerApp from '../../worker';
  export default WorkerApp;
  ```
- Update `API_BASE` at the top of the file to `https://civicpulse-s6ax.onrender.com` (or `http://YOUR_LAN_IP:3000` for local).
- Run `npx expo start` and scan the QR code with **Expo Go**.

Worker accounts **aren't** self-registered — they're created by an admin in the dashboard (next section).

> `DEV_MODE = true` at the top of `worker.js` bypasses the 10‑metre geofence check so you can test the "mark as fixed" flow without physically standing at the issue. Set it to `false` before real-world use.

---

## 5. Admin Dashboard (`index.html`)

No build step — it's a static file. Open it directly in your browser:

```bash
open index.html      # macOS
# or double-click it in Finder/Explorer
```

Inside the `<script>` tag, `API` defaults to the hosted backend:

```js
const API = 'https://civicpulse-s6ax.onrender.com';
// Change to 'http://localhost:3000' if running civicpulse-server locally
```

If the backend isn't reachable, the dashboard falls back to demo data.

From the dashboard you can:

- Review and assign issues/clusters to workers
- **+ Add Worker** — create the username/password a worker uses to log into the Worker App
- **🏆 Leaderboard** — see citizens ranked by points and streaks
- **↓ Export CSV** — download all issues as a CSV

---

## 6. First-run walkthrough

1. Make sure the backend is live (visit `/health`)
2. Open `index.html` → **+ Add Worker** → create a worker account
3. Open the Worker App → log in with that worker account
4. Open the Citizen App → **create an account** → report an issue (camera + GPS)
5. Watch the issue land in the admin dashboard → assign it to the worker
6. In the Worker App, walk to (or, in `DEV_MODE`, simulate being at) the issue → take an "after" photo → Gemini verifies the fix
7. The reporting citizen automatically gets bonus points — check the leaderboard

---

## 7. Gamification reference

| Event                    | Points                                | Notes                                                                                             |
| ------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Filing a report          | `POINTS_PER_REPORT` (default 10)      | Awarded instantly                                                                                 |
| Daily reporting streak   | up to `STREAK_BONUS_CAP` (default 20) | `streak × STREAK_BONUS_PER_DAY`, only the first report of a calendar day counts toward the streak |
| Report verified as fixed | `POINTS_PER_RESOLVED` (default 20)    | Paid to the original reporting citizen when a worker's "after" photo is AI-confirmed              |

All of these are tunable via the server's `.env` file.

---

## 8. Troubleshooting

- **Root URL `/` shows `{"error":"Route not found."}`** → that's normal; there is no `/` route. Check `/health` instead.
- **"Network request failed" on phone, works on computer** → your phone and computer aren't on the same Wi-Fi, or `API_BASE` still says `localhost` / an old IP (`192.168.1.39`).
- **No `App.js` after running `create-expo-app`** → newer Expo defaults to Expo Router (`src/app/`). Either use `--template blank` or follow **Option B** in section 3.
- **CORS errors in the admin dashboard** → the server already sets `cors({ origin: '*' })`; double-check `API` in `index.html` matches where the server is running.
- **Worker login always fails** → no worker account exists yet, or it was created before the gamification update (old worker docs without `username`/`passwordHash` can't log in — recreate them via **+ Add Worker**).
- **Geofence blocking testing** → set `DEV_MODE = true` in `worker.js`.

---

## 9. Putting this on GitHub safely

The only things in this project that are actually secret are: `serviceAccountKey.json`, the `.env` file, and anything inside Expo's `.expo/` cache. Everything else (your LAN IP, the code itself) is fine to publish.

### 9a. Create a `.gitignore` first — before your first commit

Put this at the **root** of `CivicPulse/` (next to the three folders and `index.html`), as `.gitignore`:

```gitignore
# Secrets — never commit these
civicpulse-server/.env
civicpulse-server/serviceAccountKey.json
.env
*.env.local

# Dependencies
node_modules/
.npm/

# Expo / React Native
.expo/
.expo-shared/
dist/
web-build/
*.jks
*.p8
*.p12
*.key
*.mobileprovision

# Build & cache
*.log
.cache/
.DS_Store

# Editor
.vscode/
.idea/
```

(I've included this as a separate `.gitignore` file alongside this README — just drop it in your project root.)

### 9b. Double-check before committing

```bash
cd civicpulse
git init
git status            # confirm .env and serviceAccountKey.json do NOT appear in the list
```

If either file shows up under "Untracked files," your `.gitignore` isn't catching it — fix the path before continuing. `git status` is your safety net; always glance at it before `git add .`.

### 9c. First commit and push

1. Create a new **empty** repo on GitHub (don't let it auto-generate a README/.gitignore/license — you already have a README and .gitignore, and adding theirs too just causes a merge conflict on first push).
2. Then:

```bash
git add .
git commit -m "Initial commit: CivicPulse citizen, worker, server, admin dashboard"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/civicpulse.git
git push -u origin main
```

### 9d. If you've already committed a secret

If `serviceAccountKey.json` or `.env` made it into a commit (even a previous one, even if you later deleted it), removing the file in a new commit is **not enough** — it's still sitting in your git history, and now it's a quick `git log` away from anyone with repo access.

1. **Rotate the leaked credentials immediately** — in Firebase, delete that service account key and generate a new one; in Cloudinary/Google AI Studio, regenerate the API keys. Treat the old ones as burned, even if the repo is private.
2. Then strip the file from history with [`git filter-repo`](https://github.com/newren/git-filter-repo) (BFG Repo-Cleaner works too):
   ```bash
   git filter-repo --path civicpulse-server/serviceAccountKey.json --invert-paths
   ```
3. Force-push the cleaned history: `git push origin --force --all`
4. If anyone else cloned the repo before the cleanup, their local copies still have the secret in history — rotation in step 1 is what actually protects you, not the history rewrite alone.

### 9e. A couple of extra habits worth keeping

- Add a `civicpulse-server/.env.example` file (committed, no real values) so anyone setting the project up knows which variables to fill in, without you ever risking a real key going in:
  ```env
  GEMINI_API_KEY=
  GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json
  CLOUDINARY_CLOUD_NAME=
  CLOUDINARY_API_KEY=
  CLOUDINARY_API_SECRET=
  PORT=3000
  ```
- GitHub scans public repos for known secret patterns and will block a push that contains one (push protection) — useful, but don't rely on it as your only safeguard; it doesn't catch everything (e.g. it generally won't flag a Firebase service-account JSON).
- If the repo will stay private, you can relax slightly, but it's still worth keeping secrets out of git entirely — private repos get shared, forked, or made public by accident more often than people expect.

---

## 10. License

Add a license of your choice (MIT is a common default for personal/hackathon projects) before making the repo public.
