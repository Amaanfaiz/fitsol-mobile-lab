# Codex review: mobile booking app (9 Dec 2026)

Reviewer: Codex (`codex exec -s read-only`), on `master..feat/booking-app` (commit 964bc2a).
Verbatim findings below; how each was handled is in the table at the end.

**Verdict: Request changes.** An in-flight booking can navigate away from the user’s current screen, a valid 404 leaves the form without a recovery path, and confirmation exposes customer details in the URL.

| Severity | File:line | Problem and concrete failure scenario | Suggested fix |
|---|---|---|---|
| High | `src/app/book/[serviceId].tsx:133` | The POST result is applied unconditionally. On a slow connection, a user can press Back, open another service, and then be redirected to the original booking’s confirmation when the first POST finishes. A date change during the same request can also cause an old 409 to clear the newly selected time. | Guard submission synchronously, lock the submitted fields while pending, and apply the result only if the originating form is still active. Test with a deferred POST and navigation or edits before it resolves. |
| Medium | `src/app/book/[serviceId].tsx:143`, `src/app/confirmation.tsx:29` | Confirmation puts the customer’s name and email in the web URL and treats any `id` query parameter as proof of success. Browser history or a copied URL exposes the details, and opening `/confirmation?id=anything` renders “Booking received” without a booking. | Keep the confirmed result in transient app state. Render success only from that result or from a verified lookup if reloadable confirmations are needed. |
| Medium | `src/app/book/[serviceId].tsx:152` | The client maps the web lab’s 404 to `errors.serviceId`, but the form never displays that field error. If staff removes a service after the form loads, the customer gets “Some details need fixing” and no way to fix the service from that screen. | Display the service error and offer a return to the service list. Add a screen test with the actual 404 field payload. |
| Medium | `src/lib/api.ts:58` | The 10-second timeout ends when `fetch` returns headers. On web, a server can send headers and then stall the JSON body, leaving the screen loading or saving beyond the deadline. | Keep the abort deadline active through body consumption. Test a response whose headers arrive promptly and whose body stalls. |
| Medium | `src/lib/api.ts:36`, `src/lib/api.ts:111` | The Zod checks miss contract drift. Any 409 becomes a slot clash, slot arrays accept arbitrary strings, and a 201 can contain an empty booking ID or an invalid date. An unrelated conflict clears the selected time, and an empty ID sends a successful submission to “There’s no booking to show.” | Validate the `slot_taken` code, use the shared slot enum and date validator, require nonempty identifiers, and restrict field errors to supported keys. Add malformed-response tests for each branch. |
| Medium | `src/components/ui.tsx:96` | On web the date and time chips expose radio semantics, but the installed React Native Web press handler activates these controls with Enter only. Space does not select the focused chip, arrow keys do not move the selection, and every chip is a separate Tab stop. | Use native HTML radio inputs on web or implement radio-group keyboard behavior with one Tab stop, arrow navigation, and Space selection. Verify it in a browser. |
| Medium | `src/components/ui.tsx:66`, `src/app/book/[serviceId].tsx:110` | Field errors rely on `accessibilityHint`, which the installed React Native Web input does not forward as a description. The form also focuses inputs before React commits the new errors. A screen-reader user can land on “Email” after a server rejection without hearing what to fix. | Associate error text with the web input using `aria-describedby` and mark it invalid. On native, expose the specific error and move focus after it renders. Give date and time errors a focus target as well. |
| Low | `src/lib/api.test.ts:33` | The POST test asserts the method and parsed body but omits the endpoint and `Content-Type`. Changing the destination to `/api/services` or dropping the JSON header would still pass the mocked test. | Assert the exact URL and JSON header alongside the existing assertions. |
| Low | `README.md:32` | The live API quickstart skips database migration and seeding. On a fresh checkout, `db:up` starts Postgres, but the service endpoint still needs the tables and synthetic catalog. | Refer readers to the web lab’s full setup or include its migration and seed steps before starting Next.js. |

I found no committed credentials in the diff. The only `EXPO_PUBLIC_*` setting added is the API URL.

**Verification:** TypeScript and direct ESLint over `src` passed. Repository-wide ESLint reported one error at `scripts/screenshots.mjs:64` for an undeclared `Buffer`. The Expo lint wrapper and Jest were blocked by cache permissions, so Jest did not run. The live API and device accessibility findings were reviewed from source. I made no file edits.

## How each finding was handled

| Finding | Outcome |
|---|---|
| High: booking result applied after leaving the screen / after edits | Fixed. Synchronous double-submit guard, form inputs locked while saving, result ignored once the screen has unmounted. Test MB-11c (fails without the guard). |
| Medium: name and email in the confirmation URL; any `id` shows success | Fixed. The booking is kept in memory (`src/lib/confirmed.ts`); the route carries only the reference; an unknown reference shows "no booking". Test MB-11d. |
| Medium: 404 service error never shown | Fixed. Shown under the service card with "Back to services". Test MB-11b. |
| Medium: timeout stops at the headers | Fixed. The deadline covers reading the body. Test MB-03b (fails on the old client). |
| Medium: loose response schemas | Fixed. Slot-time enum, non-empty ids, valid dates, 409 must carry `slot_taken`, field errors limited to form fields. Test MB-03 (fails on the old client). |
| Medium: chip keyboard behaviour on web | Partly fixed. Space now selects (checked in the browser). Arrow-key navigation with one Tab stop per group is not built yet: MB-13c, open. |
| Medium: field errors not described on web; focus before errors render | Fixed. `aria-describedby` + `aria-invalid` on web; focus moves in an effect after render; date, time and service problems focus the summary. Checked in the browser (MB-13b). |
| Low: POST test missed URL and header | Fixed. |
| Low: README skipped migrate and seed | Fixed. |
| Lint error in `scripts/screenshots.mjs` (`Buffer`) | Fixed. |

Also found while fixing: an `async` `onPress` handler was being awaited by React as an async
action (tests hung while a request was pending). The button now calls `void submit()`.
