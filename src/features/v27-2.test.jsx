import { describe, test, expect, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { mockFetch, renderApp, device, openGateSettings } from "../test/utils";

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
    form = await openGateSettings(user, "Alarms & sounds");
    expect(
      within(form).getByText("Unlocked, nobody entered"),
    ).toBeInTheDocument();
  });
});

describe("v27.2 roles and admin console", () => {
  test("settings page: every section one under the other, the installer's after an Installer heading", async () => {
    const user = (await import("@testing-library/user-event")).default.setup();
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices": [device()],
      "GET /api/devices/1": device({
        firmware: "27.2",
        rules: rules272,
        gateId: 3,
        role: "INSTALLER",
        linked: true,
      }),
      "GET /api/devices/1/settings": keypad,
      "GET /api/devices/1/log": [],
    });
    renderApp("/settings");
    await screen.findByRole("region", { name: "Lock & door" });
    const titles = [
      ...document.querySelectorAll(".settings-block .section-title"),
    ].map((h) => h.textContent);
    expect(titles).toEqual([
      "Cloud",
      "Alarms & sounds",
      "Device",
      "Lock & door",
      "Keypad & codes",
    ]);
    expect(
      screen.getByRole("heading", { level: 2, name: "Installer" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Settings sections" }),
    ).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Gate" })).toBeNull();
    let form = await openGateSettings(user, "Lock & door");
    expect(
      await within(form).findByRole("checkbox", { name: "Latch relay mode" }),
    ).toBeInTheDocument();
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
      "GET /api/devices/1/members": [
        {
          id: 1,
          role: "OWNER",
          name: "Khaled",
          email: "k@test.local",
          you: true,
        },
      ],
      "POST /api/devices/1/members": async (req) => {
        posted.push(await req.json());
        return [
          201,
          { id: 2, role: "MEMBER", name: "Omar", email: "o@test.local" },
        ];
      },
    });
    renderApp("/devices/1");
    await user.click(
      await screen.findByRole("tab", { name: "Family & users" }),
    );
    expect(await screen.findByText("Khaled (you)")).toBeInTheDocument();
    await user.type(
      screen.getByLabelText("Their account email"),
      "o@test.local",
    );
    await user.type(screen.getByLabelText("Flat"), "14");
    await user.click(screen.getByRole("button", { name: "Add person" }));
    await vi.waitFor(() =>
      expect(posted).toEqual([
        { email: "o@test.local", role: "MEMBER", flat: "14" },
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
