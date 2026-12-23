import { describe, test, expect, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { mockFetch, renderApp, device, openGateSettings, people } from "../test/utils";

vi.mock("socket.io-client", async () => ({
  io: (await import("../test/socketMock")).ioMock,
}));

const rules272 = {
  version: 27.2,
  flatCallExample: "*14#",
  pinLength: { min: 4, max: 12 },
  duress: "reversedPin",
  features: {
    cloudLink: true,
    singleAck: true,
    logAfter: true,
    rev: true,
    pulseMs: true,
    doorSensor: true,
    latch: true,
    unlockedAlarm: true,
    installerSettings: true,
  },
};
const me = {
  name: "Khaled",
  email: "k@test.local",
  language: "EN",
  theme: "SYSTEM",
  openStyle: "TAP",
};
const keypad = {
  lockAfter: 5,
  lockFirstMin: 1,
  lockMaxMin: 15,
  minPin: 4,
  exitOpens: true,
  exitWaitMs: 3000,
  exitWaitDefaultMs: 2000,
  keypadAlarmSec: 120,
  quietOn: false,
  quietFrom: 1320,
  quietTo: 360,
  duressReverse: true,
  pulseMs: 1000,
  doorSensor: true,
  latchOn: true,
  latchS: 8,
  alarms: [{ id: 12, on: true, keypad: false, limit: 30 }],
};

describe("v27.2", () => {
  test("gate page: Unlocked status, ringing, clock warning", async () => {
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": device({
        rules: rules272,
        firmware: "27.2",
        status: "unlocked",
        ringing: true,
        clock: "estimated",
      }),
      "GET /api/devices/1/residents": { residents: [] },
      "GET /api/devices/1/guest-pins": [],
      "GET /api/devices/1/log": [],
    });
    renderApp("/devices/1");
    expect(
      await screen.findByText("Gate clock not synced"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("The keypad is ringing for a visitor"),
    ).toBeInTheDocument();
    expect(screen.getByText("Unlocked")).toBeInTheDocument();
  });

  test("settings: latch shown, relay and exit button read-only, alarm 12 listed", async () => {
    mockFetch({
      "GET /api/me": me,
      "GET /api/notifications": { unreadCount: 0, items: [] },
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [device()],
      "GET /api/devices/1": device({
        firmware: "27.2",
        rules: rules272,
        linkSince: null,
        linked: false,
      }),
      "GET /api/devices/1/settings": keypad,
    });
    renderApp("/settings");
    const user = (await import("@testing-library/user-event")).default.setup();
    let form = await openGateSettings(user, "Lock & door");
    expect(await within(form).findByLabelText("Relay mode")).toHaveValue(
      "Latch, held 8 s",
    );
    expect(within(form).queryByLabelText("Open pulse")).toBeNull();
    expect(
      within(form).getByLabelText("Exit button opens the gate"),
    ).toHaveAttribute("readonly");
    expect(
      within(form).getByLabelText("Wait between openings (ms)"),
    ).toHaveAttribute("readonly");
    form = await openGateSettings(user, "Alarms and sounds");
    expect(
      within(form).getByText("Unlocked, nobody entered"),
    ).toBeInTheDocument();
  });
});

describe("v27.2 roles and admin console", () => {
  test("settings: App first, then the chosen gate; every gate page names its gate", async () => {
    const user = (await import("@testing-library/user-event")).default.setup();
    const gate = (id, name) =>
      device({
        id,
        name,
        firmware: "27.2",
        rules: rules272,
        gateId: id,
        role: "INSTALLER",
        linked: true,
      });
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices": [gate(1, "Main Gate"), gate(2, "Garage")],
      "GET /api/devices/1": gate(1, "Main Gate"),
      "GET /api/devices/2": gate(2, "Garage"),
      "GET /api/devices/2/settings": keypad,
    });
    renderApp("/settings");
    const pick = await screen.findByRole("combobox", { name: "Gate" });
    await user.selectOptions(pick, "Garage");
    const rows = () =>
      screen
        .getAllByRole("link")
        .map((l) => l.getAttribute("href"))
        .filter((h) => h.startsWith("/settings/"));
    await vi.waitFor(() =>
      expect(rows()).toEqual([
        "/settings/general",
        "/settings/notifications",
        "/settings/gate/2/family",
        "/settings/gate/2/lock",
        "/settings/gate/2/alarms",
        "/settings/gate/2/device",
      ]),
    );
    const form = await openGateSettings(user, "Lock & door");
    expect(screen.getByText("Garage")).toBeInTheDocument();
    expect(
      await within(form).findByRole("checkbox", { name: "Latch relay mode" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Back" }));
    expect(await screen.findByRole("combobox", { name: "Gate" })).toHaveValue(
      "2",
    );
  });

  const owned = (over = {}) =>
    device({
      firmware: "27.2",
      rules: rules272,
      gateId: 3,
      role: "OWNER",
      linked: true,
      ...over,
    });

  test("a resident sees status and Open only", async () => {
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": owned({ role: "MEMBER" }),
    });
    renderApp("/devices/1");
    expect(
      await screen.findByRole("button", { name: /Open/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  test("building management shares the gate from the People tab", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    const posted = [];
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": owned(),
      "GET /api/devices/1/log": [],
      "GET /api/devices/1/people": people({
        id: 1,
        key: "m1",
        residentId: null,
        app: true,
        role: "OWNER",
        name: "Khaled",
        email: "k@test.local",
        you: true,
      }),
      "POST /api/devices/1/people": async (req) => {
        posted.push(await req.json());
        return [201, { key: "m2", residentId: 2 }];
      },
    });
    renderApp("/devices/1");
    await user.click(
      await screen.findByRole("tab", { name: "Family & users" }),
    );
    expect(await screen.findByText("Khaled (you)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add person" }));
    const dlg = screen.getByRole("dialog", { name: "Add person" });
    await user.type(within(dlg).getByLabelText("Full name"), "Omar");
    await user.type(within(dlg).getByLabelText("Flat"), "14");
    await user.type(within(dlg).getByLabelText(/^Email/), "o@test.local");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await vi.waitFor(() =>
      expect(posted).toEqual([
        { role: "MEMBER", name: "Omar", flat: "14", email: "o@test.local" },
      ]),
    );
  });

  test("the admin console is for admins only", async () => {
    mockFetch({ "GET /api/me": me });
    renderApp("/admin");
    expect(await screen.findByText("Page not found")).toBeInTheDocument();
  });

  test("admins see the fleet and the firmware matrix", async () => {
    mockFetch({
      "GET /api/me": { ...me, role: "ADMIN" },
      "GET /api/notifications": { unreadCount: 0, items: [] },
      "GET /api/admin/gates": [
        {
          id: 3,
          uid: "gc-e465b8f46f78",
          name: "Main Gate",
          online: true,
          blocked: false,
          claimed: true,
          owners: [{ email: "admin@x.test" }],
          people: 2,
          firmware: "27.2",
          batch: null,
        },
      ],
    });
    renderApp("/admin/gates");
    expect(
      await screen.findByRole("link", { name: "Main Gate" }),
    ).toBeInTheDocument();
    expect(screen.getByText("gc-e465b8f46f78")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Admin" }),
    ).not.toBeInTheDocument();
  });
});

test("batch rows: id, key, claim per line; bad lines are reported", async () => {
  const { parseBatch } = await import("./admin/AdminPages");
  const { rows, bad } = parseBatch(
    "id,key,claim\ngc-E465B8F46F78, abcdefghijklmnopqrstu, k7m3pq9xrt\nnope,1,2\n",
  );
  expect(rows).toEqual([
    {
      uid: "gc-e465b8f46f78",
      key: "abcdefghijklmnopqrstu",
      claim: "K7M3PQ9XRT",
    },
  ]);
  expect(bad).toEqual([2]);
});
