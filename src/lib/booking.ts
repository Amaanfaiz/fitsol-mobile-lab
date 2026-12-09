/**
 * COPIED from fitsol-web-lab/src/lib/booking.ts (master @ bb0a65e), unchanged below this header.
 * Both apps must validate bookings the same way. In week 2 this moves to packages/shared in the
 * fitsol-booking monorepo so there is one copy. Until then: change both files together.
 */

import { z } from "zod";

/**
 * Booking domain: types, validation and formatting shared by the UI and the API.
 * Synthetic data only. Dates and times are the business's local time (Europe/London),
 * stored as plain strings ("2026-12-09", "14:00") to keep the lab free of time-zone bugs.
 */

export const BUSINESS_TIME_ZONE = "Europe/London";

export const SERVICE_CATEGORIES = ["IT support", "Consulting", "Security"] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export const BOOKING_STATUSES = ["pending", "confirmed", "completed", "cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export type Service = {
  id: string;
  name: string;
  description: string;
  category: ServiceCategory;
  durationMin: number;
  /** Price in pence. Money is never stored as a float. */
  pricePence: number;
};

export type Booking = {
  id: string;
  serviceId: string;
  customerName: string;
  customerEmail: string;
  date: string;
  time: string;
  status: BookingStatus;
  notes: string;
  createdAt: string;
};

/** Opening hours: one slot per hour, 09:00 to 16:00, Monday to Saturday. */
export const SLOT_TIMES = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** 0 = Sunday … 6 = Saturday, for a "YYYY-MM-DD" string. */
export function weekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isOpenDay(date: string): boolean {
  return isValidDate(date) && weekday(date) !== 0;
}

export const MAX_DAYS_AHEAD = 60;

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Today's date in the business time zone, as "YYYY-MM-DD". */
export function todayInBusinessZone(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Current date and time ("HH:MM", 24-hour) in the business time zone. */
export function businessNow(now: Date): { date: string; time: string } {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: BUSINESS_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return { date: todayInBusinessZone(now), time };
}

/** Open, not in the past, and inside the booking window. */
export function isBookableDate(date: string, today: string): boolean {
  return isOpenDay(date) && date >= today && date <= addDays(today, MAX_DAYS_AHEAD);
}

/** A slot can be booked only if it starts after `nowTime` when it is today. */
export function isFutureSlot(date: string, time: string, now: { date: string; time: string }): boolean {
  return date !== now.date || time > now.time;
}

/** PostgreSQL text columns can't store the NUL character, so reject it up front (400, not 500). */
const NO_NUL = (value: string) => !value.includes("\u0000");
const NUL_MESSAGE = "Remove the unsupported character from this field.";

/**
 * Form input for a new booking. `today` (and on the server `nowTime`) are passed in so validation
 * is the same in the browser and on the server, and testable.
 */
export function bookingInputSchema(today: string, nowTime?: string) {
  return z.object({
    customerName: z
      .string()
      .trim()
      .min(2, "Enter the customer’s full name.")
      .max(80, "Keep the name under 80 characters.")
      .refine(NO_NUL, NUL_MESSAGE),
    customerEmail: z
      .string()
      .trim()
      .toLowerCase()
      .max(254, "Keep the email under 254 characters.")
      .refine(NO_NUL, NUL_MESSAGE)
      .pipe(z.email("Enter a valid email address, like name@example.com.")),
    serviceId: z.string().min(1, "Choose a service."),
    date: z
      .string()
      .refine(isValidDate, "Choose a date.")
      .refine((d) => d >= today, "Choose today or a later date.")
      .refine((d) => d <= addDays(today, MAX_DAYS_AHEAD), `Bookings open up to ${MAX_DAYS_AHEAD} days ahead.`)
      .refine((d) => !isValidDate(d) || weekday(d) !== 0, "We’re closed on Sundays. Choose another day."),
    time: z.enum(SLOT_TIMES, "Choose a time."),
    notes: z.string().trim().max(500, "Keep notes under 500 characters.").refine(NO_NUL, NUL_MESSAGE).default(""),
  }).refine(
    (v) => nowTime === undefined || isFutureSlot(v.date, v.time, { date: today, time: nowTime }),
    { path: ["time"], message: "That time has already passed. Choose a later time." },
  );
}
export type BookingInput = z.infer<ReturnType<typeof bookingInputSchema>>;
export type BookingField = keyof BookingInput;

/** Field errors keyed by field name: the first message per field. */
export function fieldErrors(error: z.ZodError): Partial<Record<BookingField, string>> {
  const out: Partial<Record<BookingField, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as BookingField | undefined;
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
export function formatPrice(pence: number): string {
  return gbp.format(pence / 100);
}

export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

/** "Wed, 9 Dec 2026" for a "YYYY-MM-DD" string. Same output on server and client. */
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** A booking counts as upcoming if it is on or after today and still active. */
export function isUpcoming(b: Booking, today: string): boolean {
  return b.date >= today && (b.status === "pending" || b.status === "confirmed");
}

export function sortByDateTime(a: Pick<Booking, "date" | "time">, b: Pick<Booking, "date" | "time">): number {
  return a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date);
}
