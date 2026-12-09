import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { api, type CreateResult } from "@/lib/api";
import { router as appRouter } from "expo-router";

// Use the in-memory demo backend with no delay, and freeze "now" at Tue 8 Dec 2026, 12:00 London.
// The demo seeds taken slots (10:00 laptop) on the next opening day, Wed 9 Dec.
jest.mock("@/lib/api", () => {
  const actual = jest.requireActual("@/lib/api");
  const { createDemoApi } = jest.requireActual("@/lib/demo-api");
  return { ...actual, api: createDemoApi({ now: () => new Date("2026-12-08T12:00:00Z"), delayMs: 0 }) };
});

// renderRouter switches on Jest's fake timers and keeps the current (faked) clock.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-08T12:00:00Z") });
});
afterEach(() => {
  // Restore only our own spies: restoreAllMocks would also undo the router harness's spies.
  spies.splice(0).forEach((s) => s.mockRestore());
});

const spies: jest.SpyInstance[] = [];
function spyOnApi<K extends "listServices" | "listTimes" | "createBooking">(method: K) {
  const s = jest.spyOn(api, method);
  spies.push(s as unknown as jest.SpyInstance);
  return s;
}

const APP = "./src/app";

/** Let promises resolve and timers (navigation animations, effects) run. */
async function settle() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(500);
  });
}

async function render(url: string) {
  const router = await renderRouter(APP, { initialUrl: url });
  await settle();
  return router;
}

async function type(el: Parameters<typeof fireEvent.changeText>[0], text: string) {
  await fireEvent.changeText(el, text);
  await settle();
}

async function press(el: Parameters<typeof fireEvent.press>[0]) {
  await fireEvent.press(el);
  await settle();
}

async function openBooking() {
  const router = await render("/book/svc-laptop");
  screen.getByText("1. Date");
  return router;
}

// The demo backend is shared by every test in this file, so a test that really books a slot
// passes its own time to keep it free for the others.
async function fillValidForm(time = "11:00") {
  await press(screen.getByRole("radio", { name: "Wed, 9 Dec 2026" }));
  await press(await screen.findByRole("radio", { name: time }));
  await type(screen.getByLabelText("Full name"), "Jordan Test");
  await type(screen.getByLabelText("Email"), "jordan@example.com");
}

describe("services screen", () => {
  it("lists services, filters them, and offers to clear a search with no matches", async () => {
    await render("/");
    expect(await screen.findByText("6 of 6 services")).toBeTruthy();
    expect(screen.getByText(/Demo mode/)).toBeTruthy();

    await type(screen.getByLabelText("Search services"), "backup");
    expect(screen.getByText("1 of 6 services")).toBeTruthy();

    await type(screen.getByLabelText("Search services"), "zzz");
    expect(screen.getByText("No matches")).toBeTruthy();
    await press(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("6 of 6 services")).toBeTruthy();
  });

  it("shows an error with a retry when services fail to load", async () => {
    spyOnApi("listServices").mockRejectedValueOnce(new Error("offline"));
    await render("/");
    await press(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("6 of 6 services")).toBeTruthy();
  });

  it("opens the booking screen for the tapped service", async () => {
    const router = await render("/");
    await press(await screen.findByRole("button", { name: /^Laptop health check/ }));
    await waitFor(() => expect(router.getPathname()).toBe("/book/svc-laptop"));
  });
});

describe("booking screen", () => {
  it("says so when the service doesn't exist", async () => {
    await render("/book/svc-nope");
    expect(await screen.findByText("Service not found")).toBeTruthy();
  });

  it("shows every problem on an empty submit, without calling the API", async () => {
    const create = spyOnApi("createBooking");
    await openBooking();
    await press(screen.getByRole("button", { name: "Book appointment" }));
    expect(await screen.findByText("4 things need fixing before you can book.")).toBeTruthy();
    expect(screen.getByText("Choose a date.")).toBeTruthy();
    expect(screen.getByText("Choose a time.")).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it("hides taken times and books a free one, then shows the confirmation", async () => {
    const router = await openBooking();
    await press(screen.getByRole("radio", { name: "Wed, 9 Dec 2026" }));
    await screen.findByRole("radio", { name: "11:00" });
    expect(screen.queryByRole("radio", { name: "10:00" })).toBeNull();

    await fillValidForm("15:00");
    await press(screen.getByRole("button", { name: "Book appointment" }));
    expect(screen.getByText("Booking received")).toBeTruthy();
    expect(router.getPathname()).toBe("/confirmation");
    expect(Object.keys(router.getSearchParams())).toEqual(["id"]);
    expect(screen.getByText("Laptop health check")).toBeTruthy();
    expect(screen.getByText("Wed, 9 Dec 2026 at 15:00")).toBeTruthy();
  });

  it("on a slot clash, explains, clears the time and reloads the free times", async () => {
    spyOnApi("createBooking").mockResolvedValueOnce({ kind: "slot_taken" });
    const listTimes = spyOnApi("listTimes");
    await openBooking();
    await fillValidForm();
    const loadsBefore = listTimes.mock.calls.length;
    await press(screen.getByRole("button", { name: "Book appointment" }));
    expect(await screen.findAllByText(/just booked by someone else/)).not.toHaveLength(0);
    await waitFor(() => expect(listTimes.mock.calls.length).toBeGreaterThan(loadsBefore));
    expect(screen.getByRole("radio", { name: "11:00" })).not.toBeChecked();
  });

  it("shows the server's field errors", async () => {
    spyOnApi("createBooking").mockResolvedValueOnce({ kind: "invalid", errors: { customerEmail: "That email can't be used." } });
    await openBooking();
    await fillValidForm();
    await press(screen.getByRole("button", { name: "Book appointment" }));
    expect(await screen.findByText("That email can't be used.")).toBeTruthy();
  });

  it("shows the server's unknown-service error with a way back to the list", async () => {
    spyOnApi("createBooking").mockResolvedValueOnce({ kind: "invalid", errors: { serviceId: "Choose a service from the list." } });
    const router = await openBooking();
    await fillValidForm();
    await press(screen.getByRole("button", { name: "Book appointment" }));
    expect(screen.getByText(/Choose a service from the list\./)).toBeTruthy();
    await press(screen.getByRole("button", { name: "Back to services" }));
    expect(router.getPathname()).toBe("/");
  });

  it("locks the form while saving and ignores a result that arrives after leaving", async () => {
    let finish!: (r: CreateResult) => void;
    spyOnApi("createBooking").mockReturnValueOnce(new Promise<CreateResult>((resolve) => (finish = resolve)));
    const router = await render("/");
    await press(screen.getByRole("button", { name: /^Laptop health check/ }));
    await fillValidForm();
    await press(screen.getByRole("button", { name: "Book appointment" }));
    expect(screen.getByRole("button", { name: "Saving booking…" })).toBeTruthy();

    // While saving: inputs can't change what's being submitted.
    expect(screen.getByLabelText("Full name").props.editable).toBe(false);
    expect(screen.getByRole("radio", { name: "12:00" })).toBeDisabled();

    // Leave, then let the request finish: no jump to a confirmation.
    await act(async () => appRouter.back());
    await settle();
    expect(router.getPathname()).toBe("/");
    await act(async () => finish({ kind: "created", booking: { id: "bk-late", serviceId: "svc-laptop", customerName: "Jordan Test", customerEmail: "jordan@example.com", date: "2026-12-09", time: "11:00", status: "pending", notes: "", createdAt: "2026-12-08T12:00:00.000Z" } }));
    await settle();
    expect(router.getPathname()).toBe("/");
  });

  it("shows a network failure and keeps what was typed", async () => {
    spyOnApi("createBooking").mockResolvedValueOnce({ kind: "error", message: "Can’t reach the booking server." });
    await openBooking();
    await fillValidForm();
    await press(screen.getByRole("button", { name: "Book appointment" }));
    expect(await screen.findByText("Can’t reach the booking server.")).toBeTruthy();
    expect(screen.getByLabelText("Full name").props.value).toBe("Jordan Test");
  });
});

describe("confirmation screen", () => {
  it("handles being opened with no booking", async () => {
    await render("/confirmation");
    expect(screen.getByText("There’s no booking to show.")).toBeTruthy();
  });

  it("won't show a booking for a typed-in reference, and keeps details out of the URL", async () => {
    await render("/confirmation?id=bk-anything");
    expect(screen.getByText("There’s no booking to show.")).toBeTruthy();
  });
});
