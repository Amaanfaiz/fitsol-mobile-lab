# FITSOL Mobile Lab

Week 1 training lab for the FITSOL Engineering Academy: an Expo (React Native) version of the
booking prototype in [`fitsol-web-lab`](https://github.com/Amaanfaiz/fitsol-web-lab).
Synthetic data only.

**Screens:** Services (search; loading, error and empty states) → Book (date chips, live free
times, name, email and notes, validation) → Confirmation.

## Stack

Expo SDK 58, React Native 0.88, Expo Router, TypeScript (strict), Zod 4.
Tests: Jest (`jest-expo`) + React Native Testing Library, using Expo Router's `renderRouter`.

## Run it

```powershell
npm install
npm run web          # in the browser at http://localhost:8081 (demo mode)
npm start            # then scan the QR code with Expo Go on a phone
```

### Demo mode or the real API

| `EXPO_PUBLIC_API_URL` | What the app talks to |
|---|---|
| not set (default) | An in-memory **demo backend** on the device: the same six services and the same booking rules (shared `src/lib/booking.ts`), with two slots already taken. Nothing is saved. |
| `http://<your PC's LAN IP>:3000` | The web lab's real API (`/api/services`, `/api/slots`, `/api/bookings`) and its Postgres database. |

To use the real API from a phone on the same Wi-Fi:

1. In `fitsol-web-lab`, set up the database once (see its README): `npm run db:up`,
   `npm run db:migrate`, `npm run db:seed`. Then start it on the network: `npx next dev -H 0.0.0.0`.
2. Here: copy `.env.example` to `.env.local`, set `EXPO_PUBLIC_API_URL`, then `npm start`.

`EXPO_PUBLIC_*` values are compiled into the app, so they must never hold secrets.
The confirmation screen shows the booking from memory and puts only the reference in the URL,
so names and emails never land in browser history.

The browser build (`npm run web`) can't call the web lab on another port yet (no CORS headers),
so use demo mode in the browser.

## Checks

```powershell
npm run lint
npm run typecheck
npm test
npm run check:api    # needs the web lab running; writes one synthetic booking
```

CI runs lint, typecheck and tests on every pull request.

## Shared booking rules

`src/lib/booking.ts` is a **copy** of the web lab's file (from commit `bb0a65e`), so the app
validates exactly like the server. Week 2 moves it into a shared package; until then, change both
copies together.
