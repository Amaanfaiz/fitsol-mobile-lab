/**
 * Checks the app's real HTTP client against a running web lab API.
 * It writes ONE synthetic booking to that server's database (the local dev database).
 *
 *   npm run check:api                         # uses http://localhost:3000
 *   npm run check:api -- http://192.168.1.20:3000
 */
import { createHttpApi } from "../src/lib/api";
import { businessNow, type BookingInput } from "../src/lib/booking";
import { upcomingOpenDays } from "../src/lib/dates";

const baseUrl = process.argv[2] ?? process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";
let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
}

async function main() {
  console.log(`Checking ${baseUrl}\n`);
  const api = createHttpApi(baseUrl);

  const services = await api.listServices();
  check("lists services", services.length > 0, `${services.length} services`);
  const service = services[0];

  // Find the first open day (after today) that still has a free time.
  const today = businessNow(new Date()).date;
  let date = "";
  let times: string[] = [];
  for (const d of upcomingOpenDays(today, 30).slice(1)) {
    times = await api.listTimes(service.id, d);
    if (times.length > 0) {
      date = d;
      break;
    }
  }
  check("finds free times", times.length > 0, `${service.id} on ${date}: ${times.join(", ")}`);
  const time = times.at(-1)!;

  const input: BookingInput = {
    customerName: "API Check (mobile)",
    customerEmail: "api-check@example.com",
    serviceId: service.id,
    date,
    time: time as BookingInput["time"],
    notes: "Synthetic booking made by fitsol-mobile-lab scripts/check-api.ts",
  };
  const created = await api.createBooking(input);
  check("creates a booking (201)", created.kind === "created", created.kind === "created" ? created.booking.id : created.kind);

  const again = await api.createBooking({ ...input, customerEmail: "api-check-2@example.com" });
  check("same slot again is refused (409 → slot_taken)", again.kind === "slot_taken", again.kind);

  const after = await api.listTimes(service.id, date);
  check("booked time no longer offered", !after.includes(time), `${time} gone`);

  const invalid = await api.createBooking({ ...input, customerEmail: "not-an-email", time: "16:00" });
  check("bad email is refused with field errors (400 → invalid)", invalid.kind === "invalid" && "customerEmail" in invalid.errors, invalid.kind);

  const unknown = await api.createBooking({ ...input, serviceId: "svc-does-not-exist" });
  check("unknown service is refused (404 → invalid)", unknown.kind === "invalid", unknown.kind);

  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(`\nCould not complete the checks: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
