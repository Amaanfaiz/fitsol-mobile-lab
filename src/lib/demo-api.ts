import type { BookingApi } from "./api";
import {
  SLOT_TIMES,
  addDays,
  bookingInputSchema,
  businessNow,
  fieldErrors,
  isBookableDate,
  isFutureSlot,
  weekday,
  type Booking,
  type Service,
} from "./booking";

/**
 * Offline demo backend, used when EXPO_PUBLIC_API_URL isn't set. Synthetic data only.
 * Same rules as the web lab's server (same schema, same slot rules), but bookings live in memory
 * and reset when the app restarts. The real server is still the one that counts.
 */

export const DEMO_SERVICES: Service[] = [
  { id: "svc-laptop", name: "Laptop health check", category: "IT support", durationMin: 45, pricePence: 3500, description: "Speed, storage, updates and security settings checked and fixed." },
  { id: "svc-m365", name: "Microsoft 365 setup", category: "IT support", durationMin: 60, pricePence: 5500, description: "Email, Teams and OneDrive set up for a new starter or small team." },
  { id: "svc-backup", name: "Cloud backup setup", category: "IT support", durationMin: 90, pricePence: 8500, description: "Automatic, tested backups for your files and key business data." },
  { id: "svc-web", name: "Website consultation", category: "Consulting", durationMin: 60, pricePence: 6000, description: "Review your current site and plan improvements with a consultant." },
  { id: "svc-app", name: "Mobile app discovery session", category: "Consulting", durationMin: 90, pricePence: 9500, description: "Shape an app idea into users, features and a first-release plan." },
  { id: "svc-security", name: "Cyber security review", category: "Security", durationMin: 120, pricePence: 15000, description: "Passwords, devices, phishing risks and access checked against good practice." },
];

type DemoOptions = { now?: () => Date; delayMs?: number };

/** The next opening day after `date` (skips Sundays). */
function nextOpenDay(date: string): string {
  let d = addDays(date, 1);
  while (weekday(d) === 0) d = addDays(d, 1);
  return d;
}

export function createDemoApi({ now = () => new Date(), delayMs = 350 }: DemoOptions = {}): BookingApi {
  const today = businessNow(now()).date;
  const tomorrow = nextOpenDay(today);
  // A couple of taken slots so the demo shows that times disappear.
  const bookings: Booking[] = [
    { id: "bk-demo-1", serviceId: "svc-laptop", customerName: "Priya Shah", customerEmail: "priya@example.com", date: tomorrow, time: "10:00", status: "confirmed", notes: "", createdAt: now().toISOString() },
    { id: "bk-demo-2", serviceId: "svc-web", customerName: "Tom Okafor", customerEmail: "tom@example.com", date: tomorrow, time: "14:00", status: "pending", notes: "", createdAt: now().toISOString() },
  ];
  let counter = 0;
  // A short pause so loading states are visible in the demo; none at all when delayMs is 0 (tests).
  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());

  return {
    mode: "demo",

    async listServices() {
      await wait();
      return [...DEMO_SERVICES];
    },

    async listTimes(serviceId, date) {
      await wait();
      const current = businessNow(now());
      if (!isBookableDate(date, current.date)) return [];
      const taken = new Set(
        bookings.filter((b) => b.serviceId === serviceId && b.date === date && b.status !== "cancelled").map((b) => b.time),
      );
      return SLOT_TIMES.filter((t) => !taken.has(t) && isFutureSlot(date, t, current));
    },

    async createBooking(input) {
      await wait();
      const current = businessNow(now());
      const parsed = bookingInputSchema(current.date, current.time).safeParse(input);
      if (!parsed.success) return { kind: "invalid", errors: fieldErrors(parsed.error) };
      const data = parsed.data;
      if (!DEMO_SERVICES.some((s) => s.id === data.serviceId)) {
        return { kind: "invalid", errors: { serviceId: "Choose a service from the list." } };
      }
      const clash = bookings.some(
        (b) => b.serviceId === data.serviceId && b.date === data.date && b.time === data.time && b.status !== "cancelled",
      );
      if (clash) return { kind: "slot_taken" };
      counter += 1;
      const booking: Booking = { id: `bk-demo-${100 + counter}`, ...data, status: "pending", createdAt: now().toISOString() };
      bookings.push(booking);
      return { kind: "created", booking };
    },
  };
}
