import type { Booking } from "./booking";

/**
 * The booking just made on this device, kept in memory for the confirmation screen.
 * Only the reference goes in the route, so names and emails never appear in a web URL or
 * browser history, and a typed-in confirmation link can't show a booking that wasn't made here.
 */
export type Confirmed = { booking: Booking; serviceName: string };

let last: Confirmed | null = null;

export function rememberConfirmed(confirmed: Confirmed): void {
  last = confirmed;
}

export function getConfirmed(id: string | undefined): Confirmed | null {
  return last && id && last.booking.id === id ? last : null;
}
