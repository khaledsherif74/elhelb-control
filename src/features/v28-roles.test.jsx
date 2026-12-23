import { describe, test, expect, vi } from "vitest";
import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderApp, device, people } from "../test/utils";
import { webcrypto } from "node:crypto";
import {
  openMessage,
  openOverBluetooth,
  savedPass,
  savePass,
  connectGate,
} from "./gate/bleOpen";

vi.mock("socket.io-client", async () => ({
  io: (await import("../test/socketMock")).ioMock,
}));

const me = {
  name: "Khaled",
  email: "k@test.local",
  language: "EN",
  theme: "SYSTEM",
  openStyle: "TAP",
};
const rules = {
  version: 28.1,
  flatCallExample: "*14#",
  pinLength: { min: 4, max: 12 },
  duress: "reversedPin",
  features: { cloudLink: true, ble: true },
};
const none = Object.fromEntries(
  [
    "activityLog",
    "guestPins",
    "editResidents",
    "addFamily",
    "credentials",
    "inviteResidents",
    "createRenter",
    "extendRenter",
    "handleAlarms",
    "securitySettings",
    "alarmSettings",
    "lockSettings",
    "restart",
    "backup",
  ].map((p) => [p, "none"]),
);

describe("roles in the app", () => {
  test("a resident with own-flat rights sees Family, not History or People", async () => {
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": device({
        role: "MEMBER",
        gateId: 3,
        flat: "14",
        rules,
        can: {
          ...none,
          guestPins: "own",
          addFamily: "own",
          credentials: "own",
        },
      }),
      "GET /api/devices/1/people": people(
          {
            id: 2,
            flat: "14",
            name: "Omar",
            phone: null,
            blocked: false,
            credentials: [],
          },
      ),
      "GET /api/devices/1/guest-pins": [],
    });
    renderApp("/devices/1");
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Family & users"]);
    const card = await screen.findByRole("article", { name: "Flat 14, Omar" });
    expect(
      within(card).getByRole("button", { name: "+ PIN" }),
    ).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(within(card).queryByRole("button", { name: "Edit" })).toBeNull();
  });

  test("a guard sees History and nothing to manage", async () => {
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": device({
        role: "GUARD",
        gateId: 3,
        flat: null,
        rules,
        can: { ...none, activityLog: "all", handleAlarms: "all" },
      }),
      "GET /api/devices/1/log": [],
    });
    renderApp("/devices/1");
    expect(
      (await screen.findAllByRole("tab")).map((t) => t.textContent),
    ).toEqual(["History"]);
  });

  test("a renter can't add people; a resident adds a renter for their own flat", async () => {
    const user = userEvent.setup();
    const posted = [];
    mockFetch({
      "GET /api/me": me,
      "GET /api/devices/1": device({
        role: "MEMBER",
        gateId: 3,
        flat: "14",
        rules,
        can: { ...none, createRenter: "own", extendRenter: "own" },
      }),
      "GET /api/devices/1/people": people({
        id: 1,
        key: "m1",
        app: true,
        flat: "14",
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
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Add person" }));
    const dlg = screen.getByRole("dialog", { name: "Add person" });
    expect(within(dlg).queryByRole("option", { name: "Resident" })).toBeNull();
    expect(within(dlg).getByLabelText("Flat")).toHaveValue("14");
    await user.type(within(dlg).getByLabelText("Full name"), "Rana");
    await user.type(within(dlg).getByLabelText(/^Email/), "r@test.local");
    await user.type(within(dlg).getByLabelText(/^Rent ends on/), "2099-01-01");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      name: "Rana",
      email: "r@test.local",
      role: "MEMBER",
      flat: "14",
    });
    expect(posted[0].endsAt).toMatch(/^2099-01-01/);
  });

  test("admin roles matrix saves a cell", async () => {
    const user = userEvent.setup();
    const sent = [];
    const cells = Object.fromEntries(
      ["openGate"].map((p) => [
        p,
        Object.fromEntries(
          ["installer", "mgmt", "mgmtFlat", "resident", "renter", "guard"].map(
            (r) => [r, { scope: "all", source: "default" }],
          ),
        ),
      ]),
    );
    mockFetch({
      "GET /api/me": { ...me, role: "ADMIN" },
      "GET /api/notifications": { unreadCount: 0, items: [] },
      "GET /api/admin/gates": [],
      "GET /api/admin/permissions": {
        roles: ["installer", "mgmt", "mgmtFlat", "resident", "renter", "guard"],
        perms: ["openGate"],
        gateId: 0,
        cells,
      },
      "PUT /api/admin/permissions": async (req) => {
        sent.push(await req.json());
        return [204];
      },
    });
    renderApp("/admin/roles");
    const cell = await screen.findByLabelText("Open the gate: Resident");
    await user.selectOptions(cell, "none");
    await waitFor(() =>
      expect(sent).toEqual([
        { gateId: 0, role: "resident", perm: "openGate", scope: "none" },
      ]),
    );
  });
});

describe("Bluetooth open", () => {
  test("signs the one-time code, or the time for a gate that sends none", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const passKey = Buffer.from("k".repeat(32)).toString("base64url");
    const { createHmac } = await import("node:crypto");
    const mac = (text) =>
      createHmac("sha256", Buffer.from("k".repeat(32)))
        .update(text)
        .digest("base64url");
    const p = { pass: "a.b", passKey, gate: "gc-e465b8f46f78" };
    expect(await openMessage(p, { n: "xyz", t: 1700000000 })).toBe(
      `a.b\nN:xyz\n${mac("BLE\ngc-e465b8f46f78\nxyz")}`,
    );
    expect(await openMessage(p, { t: 1700000000 })).toBe(
      `a.b\n1700000000\n${mac("POST\n/api/open\n1700000000")}`,
    );
  });

  test("writes pass, one-time code and signature, reads the result and disconnects", async () => {
    vi.stubGlobal("crypto", webcrypto);
    let written;
    const listeners = {};
    const result = {
      addEventListener: (_e, fn) => (listeners.fn = fn),
      startNotifications: async () => {},
    };
    const open = {
      writeValueWithResponse: async (bytes) => {
        written = new TextDecoder().decode(bytes);
        setTimeout(
          () =>
            listeners.fn({ target: { value: new TextEncoder().encode("ok") } }),
          0,
        );
      },
    };
    const info = {
      readValue: async () =>
        new TextEncoder().encode('{"t":1797913419,"p":2,"n":"abc"}'),
    };
    const service = {
      getCharacteristic: async (uuid) =>
        uuid.startsWith("6b8f0004")
          ? info
          : uuid.includes("0003")
            ? result
            : open,
    };
    const phone = {
      gatt: {
        connected: true,
        connect: async () => ({ getPrimaryService: async () => service }),
        disconnect: vi.fn(() => (phone.gatt.connected = false)),
      },
    };
    vi.stubGlobal("navigator", {
      bluetooth: { requestDevice: vi.fn(async () => phone) },
    });
    const passKey = Buffer.from("k".repeat(32)).toString("base64url");
    const r = await openOverBluetooth({
      pass: "aaa.bbb",
      passKey,
      gate: "gc-e465b8f46f78",
    });
    expect(r).toEqual({ ok: true });
    expect(written.split("\n")).toHaveLength(3);
    expect(written.startsWith("aaa.bbb\nN:abc\n")).toBe(true);
    expect(phone.gatt.disconnect).toHaveBeenCalled();
  });

  test("a failed connect is retried on the gate already picked: one chooser, one write", async () => {
    vi.stubGlobal("crypto", webcrypto);
    let writes = 0;
    let fn;
    const result = {
      addEventListener: (_e, f) => (fn = f),
      startNotifications: async () => {},
    };
    const open = {
      writeValueWithResponse: async () => {
        writes++;
        setTimeout(
          () => fn({ target: { value: new TextEncoder().encode("ok") } }),
          0,
        );
      },
    };
    const service = {
      getCharacteristic: async (uuid) =>
        uuid.includes("0003") ? result : open,
    };
    let attempts = 0;
    const phone = {
      gatt: {
        connected: false,
        connect: async () => {
          if (++attempts === 1)
            throw new DOMException(
              "Connection attempt failed.",
              "NetworkError",
            );
          phone.gatt.connected = true;
          return { getPrimaryService: async () => service };
        },
        disconnect: () => (phone.gatt.connected = false),
      },
    };
    vi.stubGlobal("navigator", {
      bluetooth: { requestDevice: vi.fn(async () => phone) },
    });
    const r = await openOverBluetooth({
      pass: "aaa.bbb",
      passKey: Buffer.from("k".repeat(32)).toString("base64url"),
      gate: "gc-e465b8f46f78",
    });
    expect(r).toEqual({ ok: true });
    expect(attempts).toBe(2);
    expect(navigator.bluetooth.requestDevice).toHaveBeenCalledTimes(1);
    expect(writes).toBe(1);
  });

  test("a saved pass is reused until it is about to expire", () => {
    const soon = {
      pass: "p",
      passKey: "k",
      exp: Math.floor(Date.now() / 1000) + 60,
    };
    const later = { ...soon, exp: Math.floor(Date.now() / 1000) + 3600 };
    savePass(9, soon);
    expect(savedPass(9)).toBeNull();
    savePass(9, later);
    expect(savedPass(9)).toMatchObject({ pass: "p" });
  });
});

describe("Bluetooth connect to a remembered gate", () => {
  const chooserGate = { gatt: { connect: async () => "server" } };

  test("not heard lately: no blind connect, straight to the chooser (by gate id, or the old name)", async () => {
    const remembered = {
      name: "Gate-f46f78",
      addEventListener: () => {},
      watchAdvertisements: async () => {},
      gatt: { connect: vi.fn(), disconnect: vi.fn() },
    };
    vi.stubGlobal("navigator", {
      bluetooth: {
        getDevices: async () => [remembered],
        requestDevice: vi.fn(async () => chooserGate),
      },
    });
    const c = await connectGate("gc-e465b8f46f78");
    expect(remembered.gatt.connect).not.toHaveBeenCalled();
    expect(c.phone).toBe(chooserGate);
    const opts = navigator.bluetooth.requestDevice.mock.calls[0][0];
    expect(opts.filters).toEqual([
      {
        manufacturerData: [
          {
            companyIdentifier: 0xffff,
            dataPrefix: new Uint8Array([0xe4, 0x65, 0xb8, 0xf4, 0x6f, 0x78]),
          },
        ],
      },
      { namePrefix: "Gate-f46f78" },
    ]);
    expect(opts.optionalServices).toHaveLength(1);
  });

  test("heard but the connect fails: the half-open try is cancelled before the chooser", async () => {
    const order = [];
    const remembered = {
      name: "Gate-f46f78",
      addEventListener: (_e, fn) => setTimeout(fn, 0),
      watchAdvertisements: async () => {},
      gatt: {
        connect: async () => {
          throw new DOMException("Connection attempt failed.", "NetworkError");
        },
        disconnect: () => order.push("disconnect"),
      },
    };
    vi.stubGlobal("navigator", {
      bluetooth: {
        getDevices: async () => [remembered],
        requestDevice: async () => (order.push("chooser"), chooserGate),
      },
    });
    await connectGate("gc-e465b8f46f78");
    expect(order).toEqual(["disconnect", "chooser"]);
  });

  test("a gate picked once is remembered by its phone id, whatever its name", async () => {
    const picked = {
      id: "phone-1",
      name: "Gate Controller-E465B8F46F78",
      gatt: { connect: async () => "server", disconnect: vi.fn() },
    };
    const requestDevice = vi.fn(async () => picked);
    const getDevices = vi.fn(async () => []);
    vi.stubGlobal("navigator", { bluetooth: { getDevices, requestDevice } });
    await connectGate("gc-e465b8f46f78");
    getDevices.mockResolvedValue([{ id: "other", name: "x" }, picked]);
    expect((await connectGate("gc-e465b8f46f78")).phone).toBe(picked);
    expect(requestDevice).toHaveBeenCalledTimes(1);
    localStorage.removeItem("gate-ble:gc-e465b8f46f78");
  });

  test("heard and reachable: opens without the chooser", async () => {
    const remembered = {
      name: "Gate-f46f78",
      addEventListener: (_e, fn) => setTimeout(fn, 0),
      watchAdvertisements: async () => {},
      gatt: { connect: async () => "server", disconnect: vi.fn() },
    };
    const requestDevice = vi.fn();
    vi.stubGlobal("navigator", {
      bluetooth: { getDevices: async () => [remembered], requestDevice },
    });
    const c = await connectGate("gc-e465b8f46f78");
    expect(c.server).toBe("server");
    expect(requestDevice).not.toHaveBeenCalled();
  });
});
