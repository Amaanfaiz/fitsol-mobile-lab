import { z } from "zod";
import { BOOKING_STATUSES, SERVICE_CATEGORIES, type Booking, type BookingField, type BookingInput, type Service } from "./booking";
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

const serviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  category: z.enum(SERVICE_CATEGORIES),
  durationMin: z.number().int(),
  pricePence: z.number().int(),
});
const bookingSchema = z.object({
  id: z.string(),
  serviceId: z.string(),
  customerName: z.string(),
  customerEmail: z.string(),
  date: z.string(),
  time: z.string(),
  status: z.enum(BOOKING_STATUSES),
  notes: z.string(),
  createdAt: z.string(),
});
const servicesResponse = z.object({ services: z.array(serviceSchema) });
const timesResponse = z.object({ times: z.array(z.string()) });
const createdResponse = z.object({ booking: bookingSchema });
const fieldErrorsResponse = z.object({ errors: z.record(z.string(), z.string()).optional() });

const TIMEOUT_MS = 10_000;
const OFFLINE = "Can’t reach the booking server. Check your connection and try again.";

export function createHttpApi(baseUrl: string, fetchImpl: typeof fetch = fetch): BookingApi {
  const root = baseUrl.replace(/\/+$/, "");

  async function request(path: string, init?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await fetchImpl(`${root}${path}`, { ...init, signal: controller.signal });
    } catch {
      throw new ApiError(OFFLINE);
    } finally {
      clearTimeout(timer);
    }
  }

  async function readJson<T>(res: Response, schema: z.ZodType<T>): Promise<T> {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new ApiError("The server sent a response the app couldn’t read.");
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ApiError("The server sent a response the app couldn’t read.");
    return parsed.data;
  }

  return {
    mode: "live",

    async listServices() {
      const res = await request("/api/services");
      if (!res.ok) throw new ApiError("Services couldn’t be loaded.");
      return (await readJson(res, servicesResponse)).services;
    },

    async listTimes(serviceId, date) {
      const q = `serviceId=${encodeURIComponent(serviceId)}&date=${encodeURIComponent(date)}`;
      const res = await request(`/api/slots?${q}`);
      if (!res.ok) throw new ApiError("Times couldn’t be loaded.");
      return (await readJson(res, timesResponse)).times;
    },

    async createBooking(input) {
      let res: Response;
      try {
        res = await request("/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
      } catch (error) {
        return { kind: "error", message: error instanceof ApiError ? error.message : OFFLINE };
      }
      try {
        if (res.status === 201) return { kind: "created", booking: (await readJson(res, createdResponse)).booking };
        if (res.status === 409) return { kind: "slot_taken" };
        if (res.status === 400 || res.status === 404) {
          const { errors } = await readJson(res, fieldErrorsResponse);
          if (errors && Object.keys(errors).length > 0) return { kind: "invalid", errors };
        }
      } catch (error) {
        if (error instanceof ApiError) return { kind: "error", message: error.message };
        throw error;
      }
      return { kind: "error", message: "The booking couldn’t be saved. Please try again." };
    },
  };
}

// Read with the full name so Expo inlines it at build time.
const API_URL = process.env.EXPO_PUBLIC_API_URL?.trim() ?? "";

export const api: BookingApi = API_URL ? createHttpApi(API_URL) : createDemoApi();
