import { createDemoApi } from "./demo-api";
import type { BookingInput } from "./booking";

// Tue 8 Dec 2026, 12:00 London. The demo seeds 10:00 laptop and 14:00 web bookings for Wed 9 Dec.
const now = () => new Date("2026-12-08T12:00:00Z");
const valid: BookingInput = { customerName: "Jordan Test", customerEmail: "jordan@example.com", serviceId: "svc-laptop", date: "2026-12-09", time: "11:00", notes: "" };

describe("demo backend", () => {
  it("has the six seed services", async () => {
    expect(await createDemoApi({ now, delayMs: 0 }).listServices()).toHaveLength(6);
  });

  it("hides taken and past times, and offers none on Sundays or past dates", async () => {
    const api = createDemoApi({ now, delayMs: 0 });
    expect(await api.listTimes("svc-laptop", "2026-12-09")).not.toContain("10:00");
    expect(await api.listTimes("svc-laptop", "2026-12-08")).toEqual(["13:00", "14:00", "15:00", "16:00"]);
    expect(await api.listTimes("svc-laptop", "2026-12-13")).toEqual([]);
    expect(await api.listTimes("svc-laptop", "2026-12-07")).toEqual([]);
  });

  it("creates a booking, then refuses the same slot", async () => {
    const api = createDemoApi({ now, delayMs: 0 });
    expect(await api.createBooking(valid)).toMatchObject({ kind: "created", booking: { status: "pending", time: "11:00" } });
    expect(await api.createBooking({ ...valid, customerEmail: "other@example.com" })).toEqual({ kind: "slot_taken" });
    expect(await api.listTimes("svc-laptop", "2026-12-09")).not.toContain("11:00");
  });

  it("validates like the server (same schema)", async () => {
    const r = await createDemoApi({ now, delayMs: 0 }).createBooking({ ...valid, customerEmail: "nope", time: "10:30" as never });
    expect(r).toMatchObject({ kind: "invalid", errors: { customerEmail: expect.any(String), time: expect.any(String) } });
    expect(await createDemoApi({ now, delayMs: 0 }).createBooking({ ...valid, serviceId: "svc-nope" })).toMatchObject({ kind: "invalid", errors: { serviceId: expect.any(String) } });
  });
});
