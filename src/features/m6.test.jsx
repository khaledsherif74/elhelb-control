import { describe, test, expect, vi, beforeEach } from "vitest";
import { screen, within, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderApp, device, openGateSettings } from "../test/utils";
import { act } from "@testing-library/react";
import { emitServer } from "../test/socketMock";

vi.mock("socket.io-client", async () => ({
  io: (await import("../test/socketMock")).ioMock,
}));

const now = new Date().toISOString();
const notes = {
  unreadCount: 2,
  items: [
    {
      id: 1,
      type: "ALARM",
      title: "Tamper alarm",
      body: "Main Gate: Keypad cover opened",
      readAt: null,
      handledAt: null,
      createdAt: now,
      device: { id: 1, name: "Main Gate" },
    },
    {
      id: 2,
      type: "CALL",
      title: "Flat call",
      body: "Flat 14 is calling Main Gate",
      readAt: null,
      handledAt: null,
      createdAt: now,
      device: { id: 1, name: "Main Gate" },
    },
    {
      id: 3,
      type: "OFFLINE",
      title: "Device offline",
      body: "x",
      readAt: now,
      handledAt: null,
      createdAt: now,
      device: { id: 4, name: "Garden Gate" },
    },
  ],
};

let me, sent, log;
function setup(over = {}) {
  log = [
    {
      id: 2,
      time: now,
      source: "p",
      result: 1,
      who: "Omar (flat 14)",
      value: null,
    },
    { id: 1, time: now, source: "c", result: 0, who: null, value: "99887766" },
  ];
  me = {
    name: "Khaled",
    email: "k@test.local",
    language: "EN",
    theme: "SYSTEM",
    openStyle: "TAP",
    ...over.me,
  };
  sent = [];
  const rec = (status, body) => async (req) => {
    const text = await req.text();
    sent.push([
      `${req.method} ${new URL(req.url).pathname}${new URL(req.url).search}`,
      text ? JSON.parse(text) : null,
    ]);
    return [status, typeof body === "function" ? body() : body];
  };
  mockFetch({
    "GET /api/me": () => [200, me],
    "PATCH /api/me": async (req) => {
      Object.assign(me, await req.json());
      return [200, me];
    },
    "GET /api/notifications": rec(200, notes),
    "POST /api/notifications/1/ack": rec(200, {}),
    "POST /api/notifications/2/answer": rec(200, {}),
    "POST /api/notifications/read-all": rec(204),
    "GET /api/devices": [device()],
    "GET /api/locations": [
      { id: 1, name: "Alex", _count: { devices: 1 } },
      { id: 2, name: "Cairo", _count: { devices: 0 } },
    ],
    "POST /api/devices/1/open": rec(200, { ok: true }),
    "GET /api/devices/1": device({
      firmware: "25",
      rules: {
        version: 25,
        flatCallExample: "14#",
        pinLength: { min: 5, max: 12 },
        duress: "checkbox",
      },
    }),
    "GET /api/devices/1/log": () => [200, log],
    "PATCH /api/devices/1": rec(200, {}),
    "GET /api/devices/1/residents": { residents: [] },
    "GET /api/devices/1/guest-pins": [],
    ...over.handlers,
  });
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("dir");
});

describe("notifications", () => {
  test("badge shows unread count; acknowledge alarm and open from a flat call", async () => {
    const user = userEvent.setup();
    setup();
    renderApp("/notifications");
    expect(await screen.findByLabelText("2 unread")).toHaveTextContent("2");
    const alarm = (await screen.findByText("Tamper alarm")).closest("li");
    await user.click(
      within(alarm).getByRole("button", { name: "Acknowledge" }),
    );
    const call = screen.getByText("Flat call").closest("li");
    await user.click(within(call).getByRole("button", { name: "Open gate" }));
    await waitFor(() =>
      expect(sent).toContainEqual([
        "POST /api/notifications/2/answer",
        { open: true },
      ]),
    );
    expect(sent.map((s) => s[0])).toContain("POST /api/notifications/1/ack");
    expect(screen.getByText("Garden Gate lost connection")).toBeInTheDocument();
  });

  test("a click on a notification marks it read; without the right there is no Acknowledge", async () => {
    const user = userEvent.setup();
    setup({
      handlers: {
        "GET /api/devices": [device({ role: "MEMBER", can: {} })],
        "POST /api/notifications/1/read": (_, body) => {
          sent.push(["POST /api/notifications/1/read", body]);
          return [204];
        },
      },
    });
    renderApp("/notifications");
    const alarm = (await screen.findByText("Tamper alarm")).closest("li");
    expect(
      within(alarm).queryByRole("button", { name: "Acknowledge" }),
    ).toBeNull();
    await user.click(within(alarm).getByText("Tamper alarm"));
    await waitFor(() =>
      expect(sent.map((x) => x[0])).toContain("POST /api/notifications/1/read"),
    );
  });

  test("filters and mark all read", async () => {
    const user = userEvent.setup();
    setup();
    renderApp("/notifications");
    await screen.findByText("Tamper alarm");
    await user.click(screen.getByRole("button", { name: "Alarms" }));
    await waitFor(() =>
      expect(sent.map((s) => s[0])).toContain(
        "GET /api/notifications?type=ALARM",
      ),
    );
    await user.click(screen.getByRole("button", { name: "Mark all read" }));
    await waitFor(() =>
      expect(sent.map((s) => s[0])).toContain(
        "POST /api/notifications/read-all",
      ),
    );
  });
});

describe("settings", () => {
  test("switching to Arabic sets RTL and translates the app", async () => {
    const user = userEvent.setup();
    setup();
    renderApp("/settings/general");
    await user.click(await screen.findByRole("radio", { name: "العربية" }));
    await waitFor(() => expect(document.documentElement.dir).toBe("rtl"));
    expect(document.documentElement.lang).toBe("ar");
    expect(
      screen.getByRole("heading", { name: "عام" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "الأجهزة" })).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "داكن" }));
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe("dark"),
    );
  });

  test("slide to open: opens only when pushed to the end", async () => {
    setup({ me: { openStyle: "SLIDE" } });
    renderApp("/");
    const slider = await screen.findByRole("slider", {
      name: "Slide to open Main Gate",
    });
    fireEvent.change(slider, { target: { value: "60" } });
    fireEvent.pointerUp(slider);
    expect(sent.map((s) => s[0])).not.toContain("POST /api/devices/1/open");
    fireEvent.change(slider, { target: { value: "100" } });
    fireEvent.pointerUp(slider);
    await waitFor(() =>
      expect(sent.map((s) => s[0])).toContain("POST /api/devices/1/open"),
    );
    expect(slider).toHaveValue("0");
  });
});

describe("gate tabs", () => {
  test("history describes the device log; unknown cards show their number", async () => {
    const user = userEvent.setup();
    setup();
    renderApp("/devices/1");
    await user.click(await screen.findByRole("tab", { name: "History" }));
    expect(await screen.findByText("Opened with PIN")).toBeInTheDocument();
    expect(screen.getByText("Omar (flat 14)")).toBeInTheDocument();
    expect(screen.getByText("Unknown or blocked card")).toBeInTheDocument();
    expect(screen.getByText("Card 99887766")).toBeInTheDocument();
  });

  test("history updates live when the device reports a new entry", async () => {
    const user = userEvent.setup();
    setup();
    renderApp("/devices/1");
    await user.click(await screen.findByRole("tab", { name: "History" }));
    await screen.findByText("Opened with PIN");
    const entry = {
      id: 3,
      time: now,
      source: "r",
      result: 4,
      who: "Opened from dashboard",
      value: null,
    };
    log = [entry, ...log];
    act(() =>
      emitServer("device:state", {
        id: 1,
        status: "closed",
        online: true,
        last: entry,
      }),
    );
    expect(
      await screen.findByText("Opened from dashboard"),
    ).toBeInTheDocument();
  });

  test("gate page: History first, then Family & users; settings live on the Settings page", async () => {
    setup();
    renderApp("/devices/1");
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((x) => x.textContent)).toEqual([
      "History",
      "Family & users",
    ]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
  });

  test("settings page: gate details and keypad settings, applied to all gates", async () => {
    const user = userEvent.setup();
    setup();
    const patched = [];
    const keypad = {
      lockAfter: 5,
      lockFirstMin: 1,
      lockMaxMin: 15,
      minPin: 5,
      exitOpens: true,
      exitWaitMs: 3000,
      exitWaitDefaultMs: 2000,
      keypadAlarmSec: 120,
      quietOn: false,
      quietFrom: 1320,
      quietTo: 360,
      alarms: [5, 1, 0, 0, 30, 0, 60, 0, 0, 10, 90, 80].map((limit, id) => ({
        id,
        on: true,
        keypad: id === 2 || id === 3,
        limit,
      })),
    };
    const rec = (url) => async (req) => {
      patched.push([url, await req.json()]);
      return [200, keypad];
    };
    mockFetch({
      "GET /api/me": () => [200, me],
      "GET /api/notifications": notes,
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [device(), device({ id: 2, name: "Side Door" })],
      "GET /api/devices/1": device({
        firmware: "25",
        rules: {
          version: 25,
          flatCallExample: "14#",
          pinLength: { min: 5, max: 12 },
          duress: "checkbox",
        },
      }),
      "GET /api/devices/1/settings": keypad,
      "PATCH /api/devices/1": rec("PATCH 1"),
      "PATCH /api/devices/1/settings": rec("PATCH 1/settings"),
      "PATCH /api/devices/2/settings": rec("PATCH 2/settings"),
    });
    renderApp("/settings");
    let form = await openGateSettings(user, "Device");
    expect(await within(form).findByLabelText("Firmware")).toHaveValue("v25");
    await user.clear(within(form).getByLabelText("Device name"));
    await user.type(within(form).getByLabelText("Device name"), "Front Gate");
    await user.click(
      within(form).getByRole("button", { name: "Save to Main Gate" }),
    );
    expect(await within(form).findByText("Saved")).toBeInTheDocument();

    form = await openGateSettings(user, "Lock & door");
    expect(within(form).queryByLabelText(/Pulse/)).toBeNull();
    form = await openGateSettings(user, "Keypad & codes");
    const lock = await within(form).findByLabelText(/Lock after wrong PINs/);
    expect(lock).toHaveValue(5);
    await user.clear(lock);
    await user.type(lock, "3");
    expect(within(form).getAllByRole("button", { name: /^Save/ })).toHaveLength(
      1,
    );
    await user.click(
      within(form).getByRole("button", { name: "Save to Main Gate" }),
    );
    expect(await within(form).findByText("Saved")).toBeInTheDocument();
    expect(patched).toContainEqual(["PATCH 1", { name: "Front Gate" }]);
    expect(patched).toContainEqual(["PATCH 1/settings", { lockAfter: 3 }]);
    expect(patched.map((p) => p[0])).not.toContain("PATCH 2/settings");
  });

  test("settings: saving one section keeps another section's unsaved edits and never sends them", async () => {
    const user = userEvent.setup();
    setup();
    let current = {
      lockAfter: 5,
      lockFirstMin: 1,
      lockMaxMin: 15,
      minPin: 5,
      exitOpens: true,
      exitWaitMs: 3000,
      exitWaitDefaultMs: 2000,
      keypadAlarmSec: 120,
      quietOn: false,
      quietFrom: 1320,
      quietTo: 360,
      alarms: [5, 1].map((limit, id) => ({
        id,
        on: true,
        keypad: false,
        limit,
      })),
    };
    const patched = [];
    mockFetch({
      "GET /api/me": () => [200, me],
      "GET /api/notifications": notes,
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [device()],
      "GET /api/devices/1": device({ firmware: "25" }),
      "GET /api/devices/1/settings": () => [200, current],
      "PATCH /api/devices/1/settings": async (req) => {
        const body = await req.json();
        patched.push(body);
        current = {
          ...current,
          ...body,
          alarms: current.alarms.map((x) => ({
            ...x,
            ...(body.alarms ?? []).find((b) => b.id === x.id),
          })),
        };
        return [200, current];
      },
    });
    renderApp("/settings");
    const codes = await openGateSettings(user, "Keypad & codes");
    const tries = () => within(codes).getByLabelText("Lock after wrong PINs");
    await within(codes).findByLabelText("Lock after wrong PINs");
    await user.clear(tries());
    await user.type(tries(), "10");

    const lock = await openGateSettings(user, "Lock & door");
    await user.click(
      await within(lock).findByRole("checkbox", {
        name: "Exit button opens the gate",
      }),
    );
    expect(await within(lock).findByText("Saved")).toBeInTheDocument();
    expect(patched).toEqual([{ exitOpens: false }]);

    await waitFor(() =>
      expect(tries()).toHaveValue(10),
    );
    await user.click(
      within(codes).getByRole("button", { name: "Save to Main Gate" }),
    );
    await waitFor(() =>
      expect(patched).toEqual([
        { exitOpens: false },
        { lockAfter: 10 },
      ]),
    );
  });

  test("settings: copy to my other gates sends only the changes", async () => {
    const user = userEvent.setup();
    setup();
    const patched = [];
    const keypad = {
      lockAfter: 5,
      lockFirstMin: 1,
      lockMaxMin: 15,
      minPin: 5,
      exitOpens: true,
      exitWaitMs: 3000,
      exitWaitDefaultMs: 2000,
      keypadAlarmSec: 120,
      quietOn: false,
      quietFrom: 1320,
      quietTo: 360,
      alarms: [5, 1, 0].map((limit, id) => ({
        id,
        on: true,
        keypad: false,
        limit,
      })),
    };
    const rec = (url) => async (req) => {
      patched.push([url, await req.json()]);
      return [200, keypad];
    };
    mockFetch({
      "GET /api/me": () => [200, me],
      "GET /api/notifications": notes,
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [device(), device({ id: 2, name: "Side Door" })],
      "GET /api/devices/1": device({ firmware: "25" }),
      "GET /api/devices/1/settings": keypad,
      "PATCH /api/devices/1/settings": rec("PATCH 1/settings"),
      "PATCH /api/devices/2/settings": rec("PATCH 2/settings"),
    });
    renderApp("/settings");
    let form = await openGateSettings(user, "Lock & door");
    await user.click(
      await within(form).findByRole("checkbox", {
        name: /Also save to my other gates \(1\)/,
      }),
    );
    await user.click(
      await within(form).findByRole("checkbox", {
        name: "Exit button opens the gate",
      }),
    );
    expect(
      await within(form).findByText("Saved to 2 gates"),
    ).toBeInTheDocument();

    form = await openGateSettings(user, "Alarms and sounds");
    await user.clear(within(form).getByLabelText("Door left open limit"));
    await user.type(within(form).getByLabelText("Door left open limit"), "10");
    await user.click(
      within(form).getByRole("checkbox", {
        name: /Also save to my other gates \(1\)/,
      }),
    );
    await user.click(
      within(form).getByRole("button", { name: "Save to 2 gates" }),
    );
    expect(
      await within(form).findByText("Saved to 2 gates"),
    ).toBeInTheDocument();
    expect(patched).toEqual([
      ["PATCH 1/settings", { exitOpens: false }],
      ["PATCH 2/settings", { exitOpens: false }],
      ["PATCH 1/settings", { alarms: [{ id: 1, limit: 10 }] }],
      ["PATCH 2/settings", { alarms: [{ id: 1, limit: 10 }] }],
    ]);
  });

  test("settings: a switch the gate refuses goes back, and a page with only switches has no Save button", async () => {
    const user = userEvent.setup();
    setup();
    const duress = { lockAfter: 0, lockFirstMin: 1, lockMaxMin: 15, minPin: 5, duressReverse: true, alarms: [] };
    const d = device({
      firmware: "30.14",
      gateId: 3,
      role: "OWNER",
      can: { securitySettings: "all" },
      rules: { version: 30, pinLength: { min: 4, max: 12 }, features: { installerSettings: true, fixedSecurity: true } },
    });
    mockFetch({
      "GET /api/me": () => [200, me],
      "GET /api/notifications": notes,
      "GET /api/locations": [{ id: 1, name: "Alex" }],
      "GET /api/devices": [d],
      "GET /api/devices/1": d,
      "GET /api/devices/1/settings": duress,
      "PATCH /api/devices/1/settings": () => [400, { error: { message: "Refused" } }],
    });
    renderApp("/settings");
    const page = await openGateSettings(user, "Keypad & codes");
    const sw = await within(page).findByRole("checkbox", { name: /duress/ });
    expect(within(page).queryByRole("button", { name: /^Save/ })).toBeNull();
    await user.click(sw);
    expect(await within(page).findByRole("alert")).toHaveTextContent("Refused");
    expect(sw).toBeChecked();
  });
});
