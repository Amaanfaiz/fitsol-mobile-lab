import { upcomingOpenDays } from "./dates";
import { DEMO_SERVICES } from "./demo-api";
import { filterServices } from "./filter";

describe("upcomingOpenDays", () => {
  it("skips Sundays and includes today when open", () => {
    expect(upcomingOpenDays("2026-12-12", 3)).toEqual(["2026-12-12", "2026-12-14", "2026-12-15"]);
    expect(upcomingOpenDays("2026-12-13", 1)).toEqual(["2026-12-14"]);
  });
  it("never goes past the 60-day window", () => {
    const days = upcomingOpenDays("2026-12-08", 100);
    expect(days.at(-1)! <= "2027-02-06").toBe(true);
  });
});

describe("filterServices", () => {
  it("matches name, description or category, ignoring case and spaces", () => {
    expect(filterServices(DEMO_SERVICES, "  BACKUP ").map((s) => s.id)).toEqual(["svc-backup"]);
    expect(filterServices(DEMO_SERVICES, "consulting")).toHaveLength(2);
    expect(filterServices(DEMO_SERVICES, "")).toHaveLength(6);
    expect(filterServices(DEMO_SERVICES, "zzz")).toEqual([]);
  });
});
