import { beforeEach, describe, test, expect, vi } from "vitest";
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createHmac, webcrypto } from "node:crypto";
import { mockFetch, renderApp, device } from "../test/utils";
import { savePass } from "./gate/bleOpen";
import { startSession } from "./gate/bleSession";
import { saveRoutePref } from "./gate/route";

vi.mock("socket.io-client", async () => ({
  io: (await import("../test/socketMock")).ioMock,
}));

const GATE = "gc-e465b8f46f78";
const KEY = Buffer.from("k".repeat(32));
const PASS = {
  pass: "aaa.bbb",
  passKey: KEY.toString("base64url"),
  gate: GATE,
};
const mac = (text) =>
  createHmac("sha256", KEY).update(text).digest("base64url");
const CLOSED = {
  t: 1797913420,
  door: "closed",
  lock: "locked",
  relay: false,
  open_since: 0,
  alarm: 0,
  sys: 0,
  kp: { online: true, tamper: false },
  online: false,
};

function fakeGate({
  p = 2,
  hello = "ok",
  split = false,
  mute = false,
  log = [],
} = {}) {
  let nonce = 0;
  let status = CLOSED;
  let whole = "";
  const g = { opens: 0, onceOpens: 0, reqs: [], acks: [], reads: 0 };
  const bytes = (text) => new TextEncoder().encode(text);
  const char = (over = {}) =>
    Object.assign(
      new EventTarget(),
      { startNotifications: async () => {} },
      over,
    );
  const notify = (c, text) => {
    const e = new Event("characteristicvaluechanged");
    Object.defineProperty(e, "target", { value: { value: bytes(text) } });
    c.dispatchEvent(e);
  };
  const c = {
    2: char({
      writeValueWithResponse: async (b) => {
        const [, , sig] = new TextDecoder().decode(b).split("\n");
        const good = sig === mac(`BLE\n${GATE}\nn${nonce}`);
        if (good) g.onceOpens++;
        notify(c[3], good ? "ok" : "no: Wrong signature");
      },
    }),
    3: char(),
    4: char({
      readValue: async () =>
        bytes(JSON.stringify({ id: GATE, p, n: `n${++nonce}` })),
    }),
    5: char({
      readValue: async () => (g.reads++, bytes(JSON.stringify(status))),
    }),
    6: char({
      writeValueWithResponse: async (b) => {
        const [pass, n, sig] = new TextDecoder().decode(b).split("\n");
        const good =
          pass === PASS.pass &&
          n === `N:n${nonce}` &&
          sig === mac(`BLE-HELLO\n${GATE}\nn${nonce}`);
        nonce++;
        notify(c[3], good ? hello : "no: Wrong signature");
      },
    }),
    7: char({
      writeValueWithResponse: async (b) => {
        const [json, sig] = new TextDecoder().decode(b).split("\n");
        const { id, ep, args } = JSON.parse(json);
        const good = sig === mac(`BLE-REQ\n${GATE}\nn${nonce}\n${json}`);
        g.reqs.push(ep);
        if (mute) return;
        if (good && ep === "open") g.opens++;
        let body = good ? { ok: true } : { ok: false, code: "bad_sig" };
        if (good && ep === "log") {
          const left = log.filter((e) => !(e.seq >= args.before));
          body = { log: left.slice(0, args.n), more: left.length > args.n };
        }
        if (good && ep === "n_ack") g.acks.push(args);
        whole = JSON.stringify({
          id,
          status: good ? 200 : 403,
          body,
          n: `n${++nonce}`,
        });
        if (whole.length > 512) {
          const size = whole.length;
          whole = whole.slice(0, 512);
          return notify(c[8], `{"read":${size},"n":"n${nonce}"}`);
        }
        notify(c[8], '{"id":"old","status":200,"n":"stale"}');
        if (split) notify(c[8], `{"read":${whole.length},"n":"n${nonce}"}`);
        notify(c[8], whole);
      },
    }),
    8: char({ readValue: async () => bytes(whole) }),
  };
  const service = { getCharacteristic: async (uuid) => c[Number(uuid[7])] };
  const phone = Object.assign(new EventTarget(), { id: "phone-1" });
  phone.gatt = {
    connected: false,
    connect: async () => {
      phone.gatt.connected = true;
      return { getPrimaryService: async () => service };
    },
    disconnect: vi.fn(() => {
      phone.gatt.connected = false;
      phone.dispatchEvent(new Event("gattserverdisconnected"));
    }),
  };
  g.phone = phone;
  g.push = (over, cut) => {
    status = { ...status, ...over };
    const text = JSON.stringify(status);
    notify(c[5], cut ? text.slice(0, 20) : text);
  };
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("navigator", {
    userAgent: "test",
    bluetooth: { requestDevice: vi.fn(async () => phone) },
  });
  return g;
}

beforeEach(() => localStorage.clear());

describe("Bluetooth session", () => {
  test("logs in, then signs each request with a fresh one-time code", async () => {
    const g = fakeGate();
    const onStatus = vi.fn();
    const s = await startSession(PASS, { onStatus });
    expect(onStatus).toHaveBeenLastCalledWith(CLOSED);
    expect((await s.request("status")).status).toBe(200);
    expect((await s.request("open")).status).toBe(200);
    expect(g.opens).toBe(1);
    s.close();
    expect(g.phone.gatt.connected).toBe(false);
  });

  test("long answers are read whole; requests sent together go one by one", async () => {
    const g = fakeGate({ split: true });
    const s = await startSession(PASS, { onStatus: () => {} });
    const both = await Promise.all([s.request("status"), s.request("status")]);
    expect(both.map((a) => [a.id, a.status])).toEqual([
      ["r1", 200],
      ["r2", 200],
    ]);
    expect(g.reqs).toEqual(["status", "status"]);
    s.close();
  });

  test("a cut status notification is read again in full", async () => {
    const g = fakeGate();
    const onStatus = vi.fn();
    const s = await startSession(PASS, { onStatus });
    g.push({ door: "open" }, true);
    await waitFor(() =>
      expect(onStatus).toHaveBeenLastCalledWith({ ...CLOSED, door: "open" }),
    );
    s.close();
  });

  test("a refused pass and an older gate both disconnect", async () => {
    let g = fakeGate({ hello: "no: Pass expired" });
    await expect(
      startSession(PASS, { onStatus: () => {} }),
    ).rejects.toMatchObject({ reason: "Pass expired" });
    expect(g.phone.gatt.connected).toBe(false);
    g = fakeGate({ p: 1 });
    await expect(startSession(PASS, { onStatus: () => {} })).rejects.toThrow(
      "no session",
    );
    expect(g.phone.gatt.connected).toBe(false);
  });

  test("an open without an answer is sent once, never again", async () => {
    const g = fakeGate({ mute: true });
    const s = await startSession(PASS, { onStatus: () => {}, timeoutMs: 50 });
    await expect(s.request("open")).rejects.toThrow("timeout");
    expect(g.reqs).toEqual(["open"]);
    s.close();
  });
});

describe("gate page over Bluetooth", () => {
  const show = () => {
    savePass(1, { ...PASS, exp: Date.now() / 1000 + 3600 });
    const calls = mockFetch({
      "GET /api/me": { name: "K", email: "k@test.local", settings: {} },
      "GET /api/devices/1": device({
        gateId: 7,
        status: "offline",
        online: false,
        rules: { features: { ble: true } },
      }),
    });
    renderApp("/devices/1");
    return calls;
  };

  const tap = async (user) =>
    user.click(await screen.findByRole("button", { name: "Open Main Gate" }));

  test("one tap connects, opens once, then shows live status until hidden", async () => {
    const user = userEvent.setup();
    const g = fakeGate();
    const calls = show();
    await tap(user);
    expect(
      await screen.findByText("Opened over Bluetooth"),
    ).toBeInTheDocument();
    expect(screen.getByText(/via Bluetooth/)).toBeInTheDocument();
    expect(
      screen.getByText("The gate is offline, using Bluetooth"),
    ).toBeInTheDocument();
    const main = () => screen.getByRole("button", { name: "Open Main Gate" });
    await user.click(main());
    expect(g.opens).toBe(1);

    act(() => g.push({ door: "ajar", open_since: 90, alarm: 2 }));
    expect(
      await screen.findByRole("img", { name: "Open for over a minute" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Alarms waiting: 2")).toBeInTheDocument();

    await waitFor(() => expect(main()).toBeEnabled(), { timeout: 4500 });
    await user.click(main());
    await waitFor(() => expect(g.opens).toBe(2));
    expect(navigator.bluetooth.requestDevice).toHaveBeenCalledTimes(1);
    expect(calls).not.toContain("POST /api/devices/1/open");

    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    hidden.mockRestore();
    expect(g.phone.gatt.connected).toBe(false);
    expect(screen.queryByText(/via Bluetooth/)).toBeNull();
  }, 10000);

  const offline = {
    gateId: 7,
    role: "OWNER",
    status: "offline",
    online: false,
    linked: false,
    rules: { features: { ble: true } },
  };
  const cloudGate = (over) => ({
    "GET /api/me": { name: "K", email: "k@test.local", settings: {} },
    "GET /api/devices/1": device({ ...offline, ...over }),
    "POST /api/devices/1/open": { ok: true },
  });

  test("automatic: the cloud first, with no picker on the gate page", async () => {
    const user = userEvent.setup();
    const g = fakeGate();
    const calls = mockFetch(cloudGate({ status: "closed", online: true }));
    renderApp("/devices/1");
    expect(
      await screen.findByTitle("The app is connected over Cloud"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Connection" })).toBeNull();
    await waitFor(() => expect(calls).toContain("POST /api/devices/1/pass"));
    await tap(user);
    await waitFor(() => expect(calls).toContain("POST /api/devices/1/open"));
    expect(g.phone.gatt.connected).toBe(false);
  });

  test("automatic: when the cloud can't reach the gate, a phone that knows it connects without a tap and opens nothing", async () => {
    const user = userEvent.setup();
    const g = fakeGate();
    navigator.bluetooth.getDevices = async () => [g.phone];
    localStorage.setItem(`gate-ble:${GATE}`, "phone-1");
    savePass(1, { ...PASS, exp: Date.now() / 1000 + 3600 });
    const calls = mockFetch(cloudGate());
    renderApp("/devices/1");
    expect(await screen.findByText(/via Bluetooth/)).toBeInTheDocument();
    expect(navigator.bluetooth.requestDevice).not.toHaveBeenCalled();
    expect(g.reqs).not.toContain("open");
    await tap(user);
    await screen.findByText("Opened over Bluetooth");
    expect(g.opens).toBe(1);
    expect(calls).not.toContain("POST /api/devices/1/open");
  });

  test("automatic: other phones get a Connect button and no error", async () => {
    const user = userEvent.setup();
    fakeGate();
    savePass(1, { ...PASS, exp: Date.now() / 1000 + 3600 });
    mockFetch(cloudGate());
    renderApp("/devices/1");
    expect(await screen.findByText("Cloud not available")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Connect" }));
    expect(await screen.findByText(/via Bluetooth/)).toBeInTheDocument();
  });

  test("Cloud only in Settings: never Bluetooth, and Open is off while the gate is offline", async () => {
    const user = userEvent.setup();
    fakeGate();
    mockFetch({ ...cloudGate(), "GET /api/devices": [device(offline)] });
    renderApp("/settings/general");
    await user.click(await screen.findByRole("radio", { name: "Cloud only" }));
    expect(screen.queryByRole("radio", { name: "Local only" })).toBeNull();
    cleanup();
    renderApp("/devices/1");
    expect(
      await screen.findByRole("button", { name: "Open Main Gate" }),
    ).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Connect" })).toBeNull();
  });

  const LOG = Array.from({ length: 13 }, (_, i) => ({
    seq: 113 - i,
    ts: 1797913420 - i * 60,
    t: "b",
    res: 4,
    v: "",
    who: `Opened from P${113 - i} (Bluetooth)`,
  }));
  const pick = async (over, options) => {
    const user = userEvent.setup();
    const g = fakeGate({ log: LOG, ...options });
    savePass(1, { ...PASS, exp: Date.now() / 1000 + 3600 });
    const calls = mockFetch({
      "GET /api/me": { name: "K", email: "k@test.local", settings: {} },
      "GET /api/devices/1": device({
        gateId: 7,
        role: "OWNER",
        status: "offline",
        online: false,
        rules: { features: { ble: true } },
        ...over,
      }),
      "GET /api/devices/1/log": [],
    });
    renderApp("/devices/1");
    return { user, g, calls };
  };

  test("the activity log comes over Bluetooth, page by page; alarms can be acknowledged", async () => {
    const log = LOG.map((e) => ({ ...e }));
    Object.assign(log[1], {
      t: "e",
      res: 5,
      who: "Door left open for 1 min",
      ack: false,
    });
    const { user, g, calls } = await pick({}, { log });
    expect(
      await screen.findByText("Connect over Bluetooth to see the activity."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Connect" }));
    const more = await screen.findByRole("button", { name: "Load more" });
    await waitFor(() => expect(more).toBeEnabled());
    expect(screen.getAllByText(/^Opened from P/)).toHaveLength(9);
    expect(screen.getAllByText("Opened over Bluetooth")).toHaveLength(9);

    await user.click(screen.getByRole("button", { name: "Acknowledge" }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Acknowledge" })).toBeNull(),
    );
    expect(g.acks).toEqual([{ seq: 112, only: 1 }]);

    await waitFor(() => expect(more).toBeEnabled());
    await user.click(more);
    expect(await screen.findByText(/P101 /)).toBeInTheDocument();
    expect(screen.getAllByText(/^Opened from P/)).toHaveLength(12);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    expect(calls).not.toContain("GET /api/devices/1/log");
    expect(g.opens).toBe(0);
  });

  test("new events appear on top by themselves, once, without reconnecting", async () => {
    const log = LOG.map((e) => ({ ...e }));
    const { user, g } = await pick({}, { log });
    await user.click(await screen.findByRole("button", { name: "Connect" }));
    const more = await screen.findByRole("button", { name: "Load more" });
    await waitFor(() => expect(more).toBeEnabled());
    expect(screen.getAllByText(/^Opened from P/)).toHaveLength(10);

    log.unshift(
      ...[116, 115, 114].map((seq) => ({
        ...LOG[0],
        seq,
        who: `Opened from P${seq} (Bluetooth)`,
      })),
    );
    act(() => g.push({ relay: true, lock: "unlocked" }));
    await screen.findByText(/P116 /, {}, { timeout: 3000 });
    const shown = screen
      .getAllByText(/^Opened from P/)
      .map((x) => x.textContent);
    expect(shown).toHaveLength(13);
    expect(new Set(shown).size).toBe(13);
    expect(shown[0]).toMatch(/P116 /);
    expect(g.opens).toBe(0);
  });

  test("a server on the gate's network shows Local instead of Cloud", async () => {
    await pick({ lan: true, status: "closed", online: true });
    expect(
      await screen.findByTitle("The app is connected over Local"),
    ).toBeInTheDocument();
  });

  test("events too long for one Bluetooth answer are read one at a time", async () => {
    const log = LOG.slice(0, 3).map((e) => ({ ...e, who: "x".repeat(250) }));
    const { user } = await pick({}, { log });
    await user.click(await screen.findByRole("button", { name: "Connect" }));
    await waitFor(() => expect(screen.getAllByText(/^x+$/)).toHaveLength(3));
  });

  test("people who may see only their own flat never read the gate's whole log", async () => {
    const { user, g, calls } = await pick({ can: { activityLog: "own" } });
    await user.click(await screen.findByRole("button", { name: "Connect" }));
    await screen.findByText(/via Bluetooth/);
    expect(g.reqs).toEqual([]);
    expect(calls).toContain("GET /api/devices/1/log");
  });

  test("a failed Bluetooth pick says so and can be tried again without opening", async () => {
    const user = userEvent.setup();
    const g = fakeGate();
    const ask = navigator.bluetooth.requestDevice;
    savePass(1, { ...PASS, exp: Date.now() / 1000 + 3600 });
    mockFetch({
      "GET /api/me": { name: "K", email: "k@test.local", settings: {} },
      "GET /api/devices/1": device({
        gateId: 7,
        status: "unknown",
        rules: { features: { ble: true } },
      }),
    });
    saveRoutePref("bluetooth");
    renderApp("/devices/1");
    let fail;
    ask.mockReset();
    ask.mockImplementationOnce(
      () => new Promise((_, reject) => (fail = reject)),
    );
    ask.mockResolvedValue(g.phone);
    await user.click(await screen.findByRole("button", { name: "Connect" }));
    expect(await screen.findAllByText("Connecting…")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Open Main Gate" }),
    ).toBeDisabled();
    await waitFor(() => expect(fail).toBeTruthy());
    fail(new DOMException("No gesture", "SecurityError"));
    expect(
      await screen.findByText("Could not connect over Bluetooth"),
    ).toBeInTheDocument();
    expect(screen.getByText("Not connected")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Connect" }));
    expect(await screen.findByText(/via Bluetooth/)).toBeInTheDocument();
    expect(g.reqs).toEqual([]);
    expect(g.onceOpens).toBe(0);
  });

  test("Cloud only asks the gate for its status now and says why it can't", async () => {
    fakeGate();
    saveRoutePref("cloud");
    mockFetch({
      ...cloudGate({ status: "unknown" }),
      "GET /api/devices/1/live": () => [
        502,
        { error: { message: "The gate's cloud link is not connected" } },
      ],
    });
    renderApp("/devices/1");
    expect(
      await screen.findByText("The gate's cloud link is not connected"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Checking…")).toBeNull();
  });

  test("an older gate opens once without a session, and the list shows once", async () => {
    const user = userEvent.setup();
    const g = fakeGate({ p: 1 });
    show();
    await tap(user);
    expect(
      await screen.findByText("Opened over Bluetooth"),
    ).toBeInTheDocument();
    expect(g.onceOpens).toBe(1);
    expect(g.reqs).toEqual([]);
    expect(navigator.bluetooth.requestDevice).toHaveBeenCalledTimes(1);
    expect(g.phone.gatt.connected).toBe(false);
  });

  test("leaving the page while connecting opens nothing", async () => {
    const user = userEvent.setup();
    const g = fakeGate();
    show();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await tap(user);
    await waitFor(() => expect(g.phone.gatt.disconnect).toHaveBeenCalled());
    hidden.mockRestore();
    expect(g.reqs).toEqual([]);
  });

  test("a refused pass says why and opens nothing", async () => {
    const user = userEvent.setup();
    const g = fakeGate({ hello: "no: Pass expired" });
    show();
    await tap(user);
    expect(
      await screen.findByText("The gate said: Pass expired"),
    ).toBeInTheDocument();
    expect(g.reqs).toEqual([]);
  });

  test("a browser without a device list says so", async () => {
    const user = userEvent.setup();
    fakeGate();
    navigator.bluetooth.requestDevice = async () => {
      throw new DOMException("User cancelled", "NotFoundError");
    };
    show();
    await tap(user);
    expect(
      await screen.findByText(
        "This browser can't show nearby gates. Use Chrome or Edge.",
      ),
    ).toBeInTheDocument();
  });

  test("a lost connection falls back to the cloud status and says so", async () => {
    const user = userEvent.setup();
    const g = fakeGate();
    show();
    await tap(user);
    await screen.findByText("Opened over Bluetooth");
    act(() => g.phone.gatt.disconnect());
    expect(
      await screen.findByText("Bluetooth disconnected"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/via Bluetooth/)).toBeNull();
  });
});
