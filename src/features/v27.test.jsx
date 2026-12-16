import { describe, test, expect, vi } from "vitest";
import { screen, within, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderApp, device } from "../test/utils";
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
const link = { url: "wss://elhelb-control.runasp.net/gate-link", key: "gl_abcdefghijklmnopqrstuvwxyz012345" };

describe("v27", () => {
  test("Add device by cloud link: name and location only, then the key once", async () => {
    const user = userEvent.setup();
    const posted = [];
    mockFetch({
      "GET /api/devices": [],
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/me": me,
      "POST /api/devices/cloud": async (req) => {
        posted.push(await req.json());
        return [201, { device: device({ id: 7, online: false }), link }];
      },
    });
    renderApp("/");
    await user.click((await screen.findAllByRole("button", { name: "Add device" }))[0]);
    const dlg = screen.getByRole("dialog", { name: "Add device" });
    await user.click(within(dlg).getByRole("radio", { name: "Cloud link (v27)" }));
    expect(within(dlg).queryByLabelText(/Device address/)).toBeNull();
    expect(within(dlg).queryByLabelText("Web password")).toBeNull();
    await user.type(within(dlg).getByLabelText("Name"), "Back Gate");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(posted).toEqual([{ name: "Back Gate", locationId: 1 }]));
    expect(await within(dlg).findByLabelText("Server address")).toHaveValue(link.url);
    expect(within(dlg).getByLabelText("Key")).toHaveValue(link.key);
    expect(within(dlg).getByText(/shown only once/)).toBeInTheDocument();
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
      "GET /api/devices/1/residents": () => {
        reads++;
        return [200, { residents: [] }];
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

  test("settings: make a cloud link key; pulse and door sensor are read-only", async () => {
    const user = userEvent.setup();
    const posted = [];
    mockFetch({
      "GET /api/me": me,
      "GET /api/notifications": { unreadCount: 0, items: [] },
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [device()],
      "GET /api/devices/1": device({ firmware: "27", rules: rules27, linkSince: null, linked: false }),
      "GET /api/devices/1/settings": keypad,
      "POST /api/devices/1/cloud-link": () => {
        posted.push("key");
        return [201, { ...link, since: new Date().toISOString() }];
      },
    });
    renderApp("/settings");
    const form = await screen.findByRole("form", { name: "Gate settings" });
    expect(await within(form).findByText("Not set up")).toBeInTheDocument();
    expect(await within(form).findByLabelText("Open pulse")).toHaveValue("1000 ms");
    expect(within(form).getByLabelText("Open pulse")).toHaveAttribute("readonly");
    expect(within(form).getByLabelText("Door sensor connected")).toHaveValue("No");

    await user.click(within(form).getByRole("button", { name: "Make key" }));
    await waitFor(() => expect(posted).toEqual(["key"]));
    const dlg = await screen.findByRole("dialog", { name: "Cloud link key" });
    expect(within(dlg).getByLabelText("Key")).toHaveValue(link.key);
  });
});
