import { ApiError, createHttpApi } from "./api";
import type { BookingInput } from "./booking";

const service = { id: "svc-web", name: "Website consultation", description: "Review.", category: "Consulting", durationMin: 60, pricePence: 6000 };
const booking = { id: "bk-1", serviceId: "svc-web", customerName: "Jordan Test", customerEmail: "jordan@example.com", date: "2026-12-10", time: "11:00", status: "pending", notes: "", createdAt: "2026-12-09T12:00:00.000Z" };
const input: BookingInput = { customerName: "Jordan Test", customerEmail: "jordan@example.com", serviceId: "svc-web", date: "2026-12-10", time: "11:00", notes: "" };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
function apiWith(respond: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fetchImpl = jest.fn((url: string | URL | Request, init?: RequestInit) => Promise.resolve(respond(String(url), init)));
  return { api: createHttpApi("http://192.168.1.20:3000/", fetchImpl as unknown as typeof fetch), fetchImpl };
}

describe("createHttpApi", () => {
  it("lists services from the API (and joins the URL without a double slash)", async () => {
    const { api, fetchImpl } = apiWith(() => json(200, { services: [service] }));
    expect(await api.listServices()).toEqual([service]);
    expect(fetchImpl.mock.calls[0][0]).toBe("http://192.168.1.20:3000/api/services");
  });

  it("throws a readable ApiError for a server error, a bad shape or no connection", async () => {
    await expect(apiWith(() => json(500, {})).api.listServices()).rejects.toThrow("Services couldn’t be loaded.");
    await expect(apiWith(() => json(200, { services: [{ id: 1 }] })).api.listServices()).rejects.toBeInstanceOf(ApiError);
    await expect(apiWith(() => { throw new TypeError("Network request failed"); }).api.listServices()).rejects.toThrow(/Can’t reach/);
  });

  it("encodes the slot query and returns times", async () => {
    const { api, fetchImpl } = apiWith(() => json(200, { times: ["09:00", "11:00"] }));
    expect(await api.listTimes("svc web", "2026-12-10")).toEqual(["09:00", "11:00"]);
    expect(fetchImpl.mock.calls[0][0]).toBe("http://192.168.1.20:3000/api/slots?serviceId=svc%20web&date=2026-12-10");
  });

  it("posts the booking as JSON and returns it on 201", async () => {
    const { api, fetchImpl } = apiWith(() => json(201, { booking }));
    expect(await api.createBooking(input)).toEqual({ kind: "created", booking });
    expect(fetchImpl.mock.calls[0][0]).toBe("http://192.168.1.20:3000/api/bookings");
    const init = fetchImpl.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body as string)).toEqual(input);
  });

  it("maps 409, 400 and 404 like the web form does", async () => {
    expect(await apiWith(() => json(409, { code: "slot_taken" })).api.createBooking(input)).toEqual({ kind: "slot_taken" });
    expect(await apiWith(() => json(400, { errors: { customerEmail: "Bad email" } })).api.createBooking(input)).toEqual({ kind: "invalid", errors: { customerEmail: "Bad email" } });
    expect(await apiWith(() => json(404, { errors: { serviceId: "Choose a service from the list." } })).api.createBooking(input)).toMatchObject({ kind: "invalid" });
  });

  it("returns an error result (never throws) for other failures", async () => {
    expect(await apiWith(() => json(413, { error: "too large" })).api.createBooking(input)).toMatchObject({ kind: "error" });
    expect(await apiWith(() => json(400, { error: "Request body must be JSON." })).api.createBooking(input)).toMatchObject({ kind: "error" });
    expect(await apiWith(() => json(201, { booking: { id: 1 } })).api.createBooking(input)).toMatchObject({ kind: "error" });
    expect(await apiWith(() => { throw new TypeError("offline"); }).api.createBooking(input)).toMatchObject({ kind: "error", message: expect.stringMatching(/Can’t reach/) });
  });

  it("rejects responses that drift from the contract", async () => {
    // Times must be real slot times; a 201 needs a non-empty id and a valid date.
    await expect(apiWith(() => json(200, { times: ["9am"] })).api.listTimes("svc-web", "2026-12-10")).rejects.toBeInstanceOf(ApiError);
    expect(await apiWith(() => json(201, { booking: { ...booking, id: "" } })).api.createBooking(input)).toMatchObject({ kind: "error" });
    expect(await apiWith(() => json(201, { booking: { ...booking, date: "2026-02-31" } })).api.createBooking(input)).toMatchObject({ kind: "error" });
    // Only a 409 that says slot_taken counts as a clash.
    expect(await apiWith(() => json(409, { error: "Conflict" })).api.createBooking(input)).toMatchObject({ kind: "error" });
    // Field errors for fields the form doesn't have are not shown as "invalid".
    expect(await apiWith(() => json(400, { errors: { password: "x" } })).api.createBooking(input)).toMatchObject({ kind: "error" });
  });

  it("times out when the body stalls after the headers arrive", async () => {
    jest.useFakeTimers();
    try {
      const fetchImpl = jest.fn((_url: string, init?: RequestInit) =>
        Promise.resolve({
          ok: true,
          status: 200,
          // Like a real body stream: never finishes, but fails once the request is aborted.
          json: () => new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
        } as unknown as Response),
      );
      const api = createHttpApi("http://localhost:3000", fetchImpl as unknown as typeof fetch);
      const result = api.listServices();
      const assertion = expect(result).rejects.toThrow(/Can’t reach/);
      await jest.advanceTimersByTimeAsync(10_000);
      await assertion;
    } finally {
      jest.useRealTimers();
    }
  });
});
