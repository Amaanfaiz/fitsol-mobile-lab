# FITSOL Mobile Lab: agent instructions

Shared by Claude Code (via CLAUDE.md) and Codex. Change rules here only.

## Scope
Training lab for the FITSOL Engineering Academy (week 1, 7–11 Dec 2026): the Expo client for the
booking prototype in `fitsol-web-lab`. The API and database live in the web lab.

## Stack
Expo SDK 58, React Native 0.88 (new type definitions: use `TextInputInstance`,
`ScrollViewInstance`, `TextInstance` for refs), Expo Router (file routes in `src/app`),
TypeScript strict, Zod 4, Jest via `jest-expo`, React Native Testing Library 14 (its
`fireEvent` is async: always `await` it).

## Commands
- `npm run web`: browser build on http://localhost:8081
- `npm start`: Expo dev server for Expo Go
- `npm run lint` / `npm run typecheck` / `npm test`
- `npm run check:api [url]`: runs the real HTTP client against a running web lab (writes one
  synthetic booking to its local dev database)

Run lint, typecheck and tests before saying a change is done, and report their real output.

## Code layout
- `src/app`: screens only (route files must not export helpers).
- `src/lib/booking.ts`: copy of the web lab's rules. Keep it identical; change both together.
- `src/lib/api.ts`: HTTP client (validates every response with Zod) or the demo backend.
- `src/components/ui.tsx`, `src/theme.ts`: shared UI and the web lab's colour tokens.
- Every screen handles loading, empty, error and success states. Inputs have labels, touch
  targets are at least 48 px, state is exposed to screen readers. Target WCAG 2.2 AA.

## Security boundaries
- Synthetic data only. No real customer data, credentials or contracts in code, prompts or commits.
- `EXPO_PUBLIC_*` variables are bundled into the app: never put secrets in them.
- The server is the authority on validation; the app validates only to give fast feedback.
- Never disable safeguards, bypass permissions or run destructive commands to fix a dev problem.

## Workflow and approvals
- One issue per feature branch; small diffs; the other agent reviews without editing.
- Manager approval needed for: an Expo/EAS account or builds, app-store accounts, paid services,
  new dependencies with licences or costs, any use of real data.
