import { describe, test, expect, vi } from "vitest";
import { screen, within, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderApp, device, openGateSettings } from "../test/utils";

vi.mock("socket.io-client", async () => ({
  io: (await import("../test/socketMock")).ioMock,
}));

const rules28 = {
  version: 28.2,
  flatCallExample: "*14#",
  pinLength: { min: 4, max: 12 },
  duress: "reversedPin",
  features: {
    cloudLink: true,
    installerSettings: true,
    ble: true,
    restart: true,
    fixedSecurity: true,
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
  alarms: [],
};

describe("v28", () => {
  test("settings: lock and PIN rules are hidden, Restart asks first and posts once", async () => {
    const user = userEvent.setup();
    let restarts = 0;
    mockFetch({
      "GET /api/me": me,
      "GET /api/notifications": { unreadCount: 0, items: [] },
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [device()],
      "GET /api/devices/1": device({ firmware: "28.2", rules: rules28 }),
      "GET /api/devices/1/settings": keypad,
      "POST /api/devices/1/restart": () => {
        restarts++;
        return [204];
      },
    });
    renderApp("/settings");
    let form = await openGateSettings(user, "Keypad & codes");
    expect(
      await within(form).findByLabelText("PIN typed backwards = duress"),
    ).toBeInTheDocument();
    expect(within(form).queryByLabelText("Lock after wrong PINs")).toBeNull();
    expect(
      within(form).queryByLabelText("Shortest PIN for new PINs"),
    ).toBeNull();
    form = await openGateSettings(user, "Device");

    await user.click(within(form).getByRole("button", { name: "Restart" }));
    const ask = await screen.findByRole("dialog", { name: "Are you sure?" });
    await user.click(within(ask).getByRole("button", { name: "Restart" }));
    await waitFor(() => expect(restarts).toBe(1));
    expect(await within(form).findByText("Restart sent")).toBeInTheDocument();
  });

  test("gate page: cloud and Bluetooth pills", async () => {
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": device({
        firmware: "28.2",
        rules: rules28,
        cloud: { on: true, connected: true },
        ble: { mode: "trial", on: true },
      }),
      "GET /api/devices/1/log": [],
    });
    renderApp("/devices/1");
    const pills = await screen.findByRole("list", { name: "Connections" });
    expect(within(pills).getByTitle("Cloud: On")).toBeInTheDocument();
    expect(within(pills).getByTitle("Bluetooth: Checking…")).toBeInTheDocument();
  });

  test("an older gate has no Restart row", async () => {
    mockFetch({
      "GET /api/me": me,
      "GET /api/notifications": { unreadCount: 0, items: [] },
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [device()],
      "GET /api/devices/1": device({
        firmware: "27.2",
        rules: { ...rules28, version: 27.2, features: { cloudLink: true } },
      }),
      "GET /api/devices/1/settings": keypad,
    });
    renderApp("/settings");
    const user = userEvent.setup();
    let form = await openGateSettings(user, "Keypad & codes");
    expect(
      await within(form).findByLabelText("Lock after wrong PINs"),
    ).toBeInTheDocument();
    form = await openGateSettings(user, "Device");
    expect(within(form).queryByRole("button", { name: "Restart" })).toBeNull();
  });

  test("v29: Network, Bluetooth and Time sections; Bluetooth asks first and posts once", async () => {
    const user = userEvent.setup();
    const posted = [];
    const system = {
      network: {
        connected: true,
        ssid: "Office",
        signal: -56,
        ip: "192.168.1.53",
        networks: [{ ssid: "Office", staticIp: false }, { ssid: null, staticIp: false }],
        hotspot: { on: true, active: false, ssid: "Gate Controller-AB12", open: false, weak: true, clients: 0 },
      },
      time: { now: "2026-12-21T12:31:00.000Z", clock: "synced", tz: "EET-2EEST", utcOffsetMin: 120, dst: false },
      bluetooth: {
        on: false,
        advertising: false,
        failed: null,
        today: { connected: 2, opened: 1, refused: 1 },
        phones: [{ name: "u2", opened: false, reason: "expired", at: "2026-12-21T12:00:00.000Z" }],
      },
    };
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices": [device()],
      "GET /api/devices/1": device({
        firmware: "29",
        rules: { ...rules28, version: 29, features: { ...rules28.features, network: true } },
      }),
      "GET /api/devices/1/settings": keypad,
      "GET /api/devices/1/log": [],
      "GET /api/devices/1/system": system,
      "POST /api/devices/1/bluetooth": async (req) => {
        posted.push(await req.json());
        return [204];
      },
    });
    renderApp("/settings");
    await openGateSettings(user, "Network");
    expect(await screen.findByText("Office", { selector: "span:not(.muted)" })).toBeInTheDocument();
    expect(screen.getByText(/hotspot password is easy to guess/)).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/12345678/)).toBeNull();

    await openGateSettings(user, "Time");
    expect(await screen.findByText("UTC+2")).toBeInTheDocument();
    expect(screen.getByText("Synced from the internet")).toBeInTheDocument();

    await openGateSettings(user, "Bluetooth");
    expect(await screen.findByText("Refused: expired")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /Bluetooth/ }));
    const ask = await screen.findByRole("dialog", { name: "Are you sure?" });
    await user.click(within(ask).getByRole("button", { name: "Turn on" }));
    await waitFor(() => expect(posted).toEqual([{ on: true }]));
  });

  test("v29: a part the gate won't show this login has no section, and no error", async () => {
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices": [device()],
      "GET /api/devices/1": device({
        firmware: "29",
        rules: { ...rules28, version: 29, features: { ...rules28.features, network: true } },
      }),
      "GET /api/devices/1/settings": keypad,
      "GET /api/devices/1/log": [],
      "GET /api/devices/1/system": { network: null, bluetooth: null, health: null, time: { now: "2026-12-21T12:31:00.000Z", clock: "synced", tz: "EET-2EEST", utcOffsetMin: 120, dst: false } },
    });
    renderApp("/settings");
    expect(await screen.findByRole("region", { name: "Time" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("region", { name: "Network" })).toBeNull());
    expect(screen.queryByRole("region", { name: "Bluetooth" })).toBeNull();
    expect(screen.getByRole("region", { name: "Alarms & sounds" })).toBeInTheDocument();
    expect(screen.queryByText("Your access to this gate doesn't allow this")).toBeNull();
  });

  test("v29: hotspot password, BLU block, and an installer's keypad tools", async () => {
    const user = userEvent.setup();
    const sent = [];
    const rec = (key) => async (req) => {
      sent.push([key, await req.json().catch(() => null)]);
      return [key.includes("ring") ? 200 : 204, key.includes("ring") ? { on: true, seconds: 30, pattern: "200/200" } : undefined];
    };
    const rules29 = { ...rules28, version: 29, features: { ...rules28.features, network: true } };
    const system = {
      network: { connected: true, ssid: "Office", signal: -56, ip: "192.168.1.53", networks: [{ ssid: "Office", staticIp: false }, { ssid: null, staticIp: false }], hotspot: { on: true, active: false, ssid: "GC", open: false, weak: true, clients: 0 } },
      time: null,
      health: { model: "Shelly Plus 1", upSec: 3700, temperature: 35.7, freeKb: 68, lowestKb: 39 },
      bluetooth: { on: true, advertising: true, failed: null, today: { connected: 0, opened: 0, refused: 0 }, phones: [] },
    };
    const routes = (role) => ({
      "GET /api/me": me,
      "GET /api/devices": [device()],
      "GET /api/devices/1": device({ firmware: "29", rules: rules29, gateId: 3, role, linked: true }),
      "GET /api/devices/1/settings": keypad,
      "GET /api/devices/1/log": [],
      "GET /api/devices/1/system": system,
      "GET /api/devices/1/blu-buttons": [{ id: 0, name: "Car 1", flat: "15", blocked: false, battery: 70, signal: -80, lastHeardSec: 9 }],
      "GET /api/devices/1/keypad": { ring: { on: true, seconds: 30, pattern: "100/100" }, installerModeSec: 0, keypadLockSec: 0 },
      "PATCH /api/devices/1/hotspot": rec("hotspot"),
      "PATCH /api/devices/1/blu-buttons/0": rec("blu"),
      "PATCH /api/devices/1/keypad/ring": rec("ring"),
      "POST /api/devices/1/keypad/installer-mode": rec("inst"),
    });

    mockFetch(routes("OWNER"));
    renderApp("/settings");
    await openGateSettings(user, "Network");
    await user.click(await screen.findByRole("button", { name: "Change hotspot password" }));
    const dlg = await screen.findByRole("dialog", { name: "Hotspot password" });
    await user.type(within(dlg).getByLabelText(/New password/), "Gx7-kq2-Lm");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toContainEqual(["hotspot", { password: "Gx7-kq2-Lm" }]));

    await openGateSettings(user, "Bluetooth");
    await user.click(await screen.findByRole("button", { name: "Block" }));
    await waitFor(() => expect(sent).toContainEqual(["blu", { blocked: true, key: "Car 1" }]));

    await openGateSettings(user, "Device");
    expect(await screen.findByText("35.7 °C")).toBeInTheDocument();
    cleanup();

    mockFetch(routes("INSTALLER"));
    renderApp("/settings");
    await openGateSettings(user, "Keypad & codes");
    await user.click(await screen.findByRole("button", { name: "Start (10 min)" }));
    await waitFor(() => expect(sent).toContainEqual(["inst", { on: true }]));
    const pattern = screen.getByLabelText("Pattern (on/off in ms)");
    await user.clear(pattern);
    await user.type(pattern, "200/200");
    await user.click(within(pattern.closest("label")).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toContainEqual(["ring", { pattern: "200/200" }]));
  });
});
