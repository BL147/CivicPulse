# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

- **Primary:** Citizens reporting civic infrastructure issues (potholes, trash, streetlights, water leaks, and other problems) from their phone using the Citizen App (`civicpulse-citizen/citizen.js`).
- **Secondary:**
  - Field workers (`civicpulse-worker/worker.js`) who navigate to assigned issues, verify presence within a 10m geofence, and submit "after" photos as proof of fix.
  - Municipal admins (`index.html`) who monitor incoming reports, review AI-detected clusters, assign work, manage worker accounts, view the citizen leaderboard, and export CSVs.

## Product Purpose

CivicPulse enables citizens to quickly report local civic problems with photo + GPS evidence, uses AI to triage, cluster related issues, and verify fixes, and rewards citizens with points and streaks for participating. Success means fast, trustworthy issue reporting and verified resolution.

## Positioning

Combines citizen photo+GPS reporting with automated Gemini AI triage, background clustering of nearby unresolved same-category issues into systemic patterns, AI before/after fix verification, and citizen gamification (points, daily streaks, and resolution bonuses) in one pipeline.

## Operating Context

- Citizens report outdoors on iOS and Android phones using camera and high-accuracy GPS (`expo-camera`, `expo-location`, `react-native-maps`).
- Workers navigate on mobile with native maps and submit proof photos on site (`DEV_MODE = true` currently bypasses the 10m geofence for testing).
- Admins operate from a static browser dashboard (`index.html`) backed by the Express API (`civicpulse-server/server.js`, hosted at `https://civicpulse-s6ax.onrender.com`).

## Capabilities and Constraints

- Preserve the **CivicPulse** name, **AI clustering**, and **gamification** features (points per report, daily streak bonus capped, bonus points when an issue is verified as resolved).
- Mobile apps (`civicpulse-citizen/citizen.js` and `civicpulse-worker/worker.js`) are currently standalone React Native / Expo component files rather than full Expo project scaffolds; prebuilt Android APKs (`civicpulse-citizen.apk`, `civicpulse-worker.apk`) also exist in the repo root.
- Backend uses Node/Express, Firestore (`issues`, `clusters`, `workers`, `citizens`), Cloudinary for photos, Gemini (`gemini-2.5-flash`) for AI analysis, and `bcryptjs` for password hashing.
- Citizen accounts are self-registered; worker accounts are created by admins.

## Brand Commitments

- Name: **CivicPulse**
- Keep AI clustering and citizen gamification (points/streaks/leaderboard) as core parts of the product.

## Evidence on Hand

- Citizen app: `civicpulse-citizen/citizen.js`
- Worker app: `civicpulse-worker/worker.js`
- Admin dashboard: `index.html` (includes fallback demo data when backend is unreachable)
- Backend server: `civicpulse-server/server.js` and `civicpulse-server/package.json`
- Prebuilt Android APKs: `civicpulse-citizen.apk`, `civicpulse-worker.apk`
- Setup guide: `Readme.md`

## Product Principles

1. **Fast, low-friction reporting:** Let citizens capture a photo, confirm the GPS pin, and file a report with minimal steps.
2. **Verified accountability:** Use AI triage and before/after photo verification to keep issue status and resolution trustworthy.
3. **Systemic visibility:** Surface nearby related reports as AI clusters so root causes can be addressed instead of isolated symptoms.
4. **Rewarding participation:** Reinforce repeat civic reporting through clear points, daily streaks, and resolution bonuses.
