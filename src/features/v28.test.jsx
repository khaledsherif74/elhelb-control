import { describe, test, expect, vi } from "vitest";
import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderApp, device } from "../test/utils";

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
    const form = await screen.findByRole("form", { name: "Gate settings" });
    expect(
      await within(form).findByLabelText("PIN typed backwards = duress"),
    ).toBeInTheDocument();
    expect(within(form).queryByLabelText("Lock after wrong PINs")).toBeNull();
    expect(
      within(form).queryByLabelText("Shortest PIN for new PINs"),
    ).toBeNull();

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
    const form = await screen.findByRole("form", { name: "Gate settings" });
    expect(
      await within(form).findByLabelText("Lock after wrong PINs"),
    ).toBeInTheDocument();
    expect(within(form).queryByRole("button", { name: "Restart" })).toBeNull();
  });
});
