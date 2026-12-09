# Test plan: FITSOL Mobile Lab

Status: **Pass** (automated or checked by hand on 9 Dec 2026), **Open** (still to do by a person).

| ID | What | How | Status |
|---|---|---|---|
| MB-01 | HTTP client: services, times, booking; URL joining and query encoding | `src/lib/api.test.ts` (mocked fetch) | Pass |
| MB-02 | HTTP client maps 201 / 409 / 400 / 404 and never throws on create | `api.test.ts` | Pass |
| MB-03 | HTTP client rejects a response with the wrong shape | `api.test.ts` | Pass |
| MB-04 | Demo backend applies the same rules (Sundays, past, taken, schema, clash) | `src/lib/demo-api.test.ts` | Pass |
| MB-05 | Date chips skip Sundays and stay inside the 60-day window; search filter | `src/lib/helpers.test.ts` | Pass |
| MB-06 | Services: list, search, no-match state with "Clear search", error with retry | `src/__tests__/screens.test.tsx` | Pass |
| MB-07 | Book: empty submit shows 4 problems and makes no API call | `screens.test.tsx` (fails if validation is removed) | Pass |
| MB-08 | Book: taken times hidden; a valid booking reaches the confirmation | `screens.test.tsx` | Pass |
| MB-09 | Book: 409 explains, clears the time and reloads times | `screens.test.tsx` (fails if the reload is removed) | Pass |
| MB-10 | Book: server field errors and network failures shown; typing kept | `screens.test.tsx` | Pass |
| MB-11 | Unknown service and an empty confirmation link are handled | `screens.test.tsx` | Pass |
| MB-12 | Real client against the real web lab API + Postgres (201, 409, 400, 404) | `npm run check:api`: 7/7 | Pass |
| MB-13 | Browser at 375 px: whole flow, no sideways scroll, focus to first error, heading focused on confirmation, `aria-checked` on chips | by hand, `npm run web` | Pass |
| MB-14 | On a real phone with Expo Go (demo mode and real API) | by hand | Open |
| MB-15 | TalkBack / VoiceOver pass over all three screens | by hand | Open |
