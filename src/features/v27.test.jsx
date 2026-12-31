import { describe, test, expect, vi } from "vitest";
import { screen, within, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderApp, device, openGateSettings } from "../test/utils";
import { emitServer } from "../test/socketMock";

vi.mock("socket.io-client", async () => ({
  io: (await import("../test/socketMock")).ioMock,
}));

const rules27 = {
  version: 27,
  flatCallExample: "*14#",
  pinLength: { min: 4, max: 12 },
  duress: "reversedPin",
  features: { cloudLink: true, singleAck: true, logAfter: true, rev: true, pulseMs: true, doorSensor: true },
};
const me = { name: "Khaled", email: "k@test.local", language: "EN", theme: "SYSTEM", openStyle: "TAP" };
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
  doorSensor: false,
  alarms: [],
};

describe("v27", () => {
  test("Add device: a new gate is for the phone app, the button adds one already on Wi-Fi", async () => {
    const user = userEvent.setup();
    const posted = [];
    mockFetch({
      "GET /api/devices": [],
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/me": me,
      "POST /api/devices/claim/button": async (req) => {
        posted.push(await req.json());
        return [201, device({ id: 7, gateId: 3, role: "OWNER" })];
      },
    });
    renderApp("/");
    await user.click((await screen.findAllByRole("button", { name: "Add device" }))[0]);
    const dlg = screen.getByRole("dialog", { name: "Add device" });
    expect(within(dlg).queryByLabelText("Web password")).toBeNull();
    expect(within(dlg).getByText("Add it with the phone app")).toBeInTheDocument();
    expect(within(dlg).queryByText("Claim code")).toBeNull();
    expect(within(dlg).queryByRole("button", { name: "Add" })).toBeNull();
    await user.click(within(dlg).getByRole("radio", { name: "Gate already on Wi-Fi" }));
    await user.type(within(dlg).getByLabelText("Name"), "Back Gate");
    await user.click(within(dlg).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(posted).toEqual([{ name: "Back Gate", locationId: 1 }]));
  });

  test("gate page: door sensor fault warning and cloud link in the header", async () => {
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": device({ rules: rules27, firmware: "27", doorFault: true, linked: true }),
      "GET /api/devices/1/residents": { residents: [] },
      "GET /api/devices/1/guest-pins": [],
      "GET /api/devices/1/log": [],
    });
    renderApp("/devices/1");
    expect(await screen.findByText("Door sensor not reading")).toBeInTheDocument();
    expect(screen.getByText(/· cloud link$/)).toBeInTheDocument();
  });

  test("residents reload when the gate says its data changed", async () => {
    let reads = 0;
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": device({ rules: rules27, firmware: "27" }),
      "GET /api/devices/1/people": () => {
        reads++;
        return [200, { people: [] }];
      },
      "GET /api/devices/1/guest-pins": [],
      "GET /api/devices/1/log": [],
    });
    renderApp("/devices/1");
    await userEvent.setup().click(await screen.findByRole("tab", { name: "Family & users" }));
    await waitFor(() => expect(reads).toBe(1));
    act(() => emitServer("device:data", { id: 1 }));
    await waitFor(() => expect(reads).toBe(2));
  });

  test("settings: a claimed gate shows the backup download and no Cloud section; pulse is read-only", async () => {
    const user = userEvent.setup();
    let downloads = 0;
    mockFetch({
      "GET /api/me": me,
      "GET /api/notifications": { unreadCount: 0, items: [] },
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [device({ gateId: 3, role: "OWNER" })],
      "GET /api/devices/1": device({ firmware: "27.2", gateId: 3, role: "OWNER", rules: { ...rules27, features: { ...rules27.features, backup: true } }, linked: true }),
      "GET /api/devices/1/settings": keypad,
      "GET /api/devices/1/backup": () => {
        downloads++;
        return [200, { gate: "gc-1", residents: [], codes: [] }];
      },
    });
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    renderApp("/settings");
    let form = await openGateSettings(user, "Lock & door");
    expect(screen.queryByText("Cloud")).toBeNull();
    expect(await within(form).findByLabelText("Open pulse")).toHaveAttribute("readonly");
    form = await openGateSettings(user, "Device");
    expect(within(form).queryByRole("button", { name: "Use limited login" })).toBeNull();
    await user.click(within(form).getByRole("button", { name: "Download" }));
    await waitFor(() => expect(downloads).toBe(1));
  });
});
