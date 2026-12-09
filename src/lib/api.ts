import { z } from "zod";
import {
  BOOKING_STATUSES,
  SERVICE_CATEGORIES,
  SLOT_TIMES,
  isValidDate,
  type Booking,
  type BookingField,
  type BookingInput,
  type Service,
} from "./booking";
import { createDemoApi } from "./demo-api";

/**
 * Talks to the web lab's API (GET /api/services, GET /api/slots, POST /api/bookings).
 * Every response is checked with Zod, so a changed API shows an error instead of bad data.
 * Without EXPO_PUBLIC_API_URL the app uses a built-in demo backend with the same rules.
 */

export type CreateResult =
  | { kind: "created"; booking: Booking }
  | { kind: "slot_taken" }
  | { kind: "invalid"; errors: Partial<Record<BookingField, string>> }
  | { kind: "error"; message: string };

export type BookingApi = {
  mode: "live" | "demo";
  listServices(): Promise<Service[]>;
  /** Free start times for a service on a date ("YYYY-MM-DD"). */
  listTimes(serviceId: string, date: string): Promise<string[]>;
  createBooking(input: BookingInput): Promise<CreateResult>;
};

/** Thrown when a read fails; screens show `message` with a retry. */
export class ApiError extends Error {}

const BOOKING_FIELDS = ["customerName", "customerEmail", "serviceId", "date", "time", "notes"] as const satisfies readonly BookingField[];

const id = z.string().min(1);
const date = z.string().refine(isValidDate);
const serviceSchema = z.object({
  id,
  name: z.string().min(1),
  description: z.string(),
  category: z.enum(SERVICE_CATEGORIES),
  durationMin: z.number().int().positive(),
  pricePence: z.number().int().nonnegative(),
});
const bookingSchema = z.object({
  id,
  serviceId: id,
  customerName: z.string(),
  customerEmail: z.string(),
  date,
  time: z.enum(SLOT_TIMES),
  status: z.enum(BOOKING_STATUSES),
  notes: z.string(),
  createdAt: z.string(),
});
const servicesResponse = z.object({ services: z.array(serviceSchema) });
const timesResponse = z.object({ times: z.array(z.enum(SLOT_TIMES)) });
const createdResponse = z.object({ booking: bookingSchema });
const slotTakenResponse = z.object({ code: z.literal("slot_taken") });
// Only fields the form knows about; anything else is ignored rather than shown nowhere.
const fieldErrorsResponse = z.object({
  errors: z.partialRecord(z.enum(BOOKING_FIELDS), z.string().min(1)).optional(),
});

const TIMEOUT_MS = 10_000;
const OFFLINE = "Can’t reach the booking server. Check your connection and try again.";
const UNREADABLE = "The server sent a response the app couldn’t read.";

/** Thrown inside `request` handlers when the body doesn't match the contract. */
class BadResponse extends Error {}

export function createHttpApi(baseUrl: string, fetchImpl: typeof fetch = fetch): BookingApi {
  const root = baseUrl.replace(/\/+$/, "");

  /**
   * Sends a request and hands the response to `handle`. The 10 s deadline covers the whole
   * exchange, including reading the body, so a server that stalls mid-body still times out.
   */
  async function request<T>(path: string, init: RequestInit | undefined, handle: (res: Response) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      let res: Response;
      try {
        res = await fetchImpl(`${root}${path}`, { ...init, signal: controller.signal });
      } catch {
        throw new ApiError(OFFLINE);
      }
      try {
        return await handle(res);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(controller.signal.aborted ? OFFLINE : UNREADABLE);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async function readJson<T>(res: Response, schema: z.ZodType<T>): Promise<T> {
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) throw new BadResponse(UNREADABLE);
    return parsed.data;
  }

  return {
    mode: "live",

    listServices: () =>
      request("/api/services", undefined, async (res) => {
        if (!res.ok) throw new ApiError("Services couldn’t be loaded.");
        return (await readJson(res, servicesResponse)).services;
      }),

    listTimes(serviceId, day) {
      const q = `serviceId=${encodeURIComponent(serviceId)}&date=${encodeURIComponent(day)}`;
      return request(`/api/slots?${q}`, undefined, async (res) => {
        if (!res.ok) throw new ApiError("Times couldn’t be loaded.");
        return (await readJson(res, timesResponse)).times;
      });
    },

    async createBooking(input) {
      const init: RequestInit = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) };
      try {
        return await request("/api/bookings", init, async (res): Promise<CreateResult> => {
          if (res.status === 201) return { kind: "created", booking: (await readJson(res, createdResponse)).booking };
          if (res.status === 409) {
            // Only a slot clash clears the chosen time; any other conflict is a plain error.
            const clash = slotTakenResponse.safeParse(await res.json().catch(() => null));
            if (clash.success) return { kind: "slot_taken" };
          } else if (res.status === 400 || res.status === 404) {
            const body = fieldErrorsResponse.safeParse(await res.json().catch(() => null));
            const errors = body.success ? body.data.errors : undefined;
            if (errors && Object.keys(errors).length > 0) return { kind: "invalid", errors };
          }
          return { kind: "error", message: "The booking couldn’t be saved. Please try again." };
        });
      } catch (error) {
        return { kind: "error", message: error instanceof ApiError ? error.message : OFFLINE };
      }
    },
  };
}

// Read with the full name so Expo inlines it at build time.
const API_URL = process.env.EXPO_PUBLIC_API_URL?.trim() ?? "";

export const api: BookingApi = API_URL ? createHttpApi(API_URL) : createDemoApi();
