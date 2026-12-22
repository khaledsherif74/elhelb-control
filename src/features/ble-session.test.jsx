import { beforeEach, describe, test, expect, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createHmac, webcrypto } from "node:crypto";
import { mockFetch, renderApp, device } from "../test/utils";
import { savePass } from "./gate/bleOpen";
import { startSession } from "./gate/bleSession";

vi.mock("socket.io-client", async () => ({
  io: (await import("../test/socketMock")).ioMock,
}));

const GATE = "gc-e465b8f46f78";
const KEY = Buffer.from("k".repeat(32));
const PASS = { pass: "aaa.bbb", passKey: KEY.toString("base64url"), gate: GATE };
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

// A gate as the v30.14 guide describes it: checks every signature, one-time codes.
function fakeGate({ p = 2, hello = "ok", split = false, mute = false } = {}) {
  let nonce = 0;
  let status = CLOSED;
  let whole = "";
  const g = { opens: 0, onceOpens: 0, reqs: [], reads: 0 };
  const bytes = (text) => new TextEncoder().encode(text);
  const char = (over = {}) =>
    Object.assign(new EventTarget(), { startNotifications: async () => {} }, over);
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
        const { id, ep } = JSON.parse(json);
        const good = sig === mac(`BLE-REQ\n${GATE}\nn${nonce}\n${json}`);
        g.reqs.push(ep);
        if (mute) return;
        if (good && ep === "open") g.opens++;
        whole = JSON.stringify({
          id,
          status: good ? 200 : 403,
          body: good ? { ok: true } : { ok: false, code: "bad_sig" },
          n: `n${++nonce}`,
        });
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
    user.click(
      await screen.findByRole("button", { name: "Open over Bluetooth" }),
    );

  test("one tap connects, opens once, then shows live status until hidden", async () => {
    const user = userEvent.setup();
    const g = fakeGate();
    const calls = show();
    await tap(user);
    expect(await screen.findByText("Opened over Bluetooth")).toBeInTheDocument();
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

  test("an older gate opens once without a session, and the list shows once", async () => {
    const user = userEvent.setup();
    const g = fakeGate({ p: 1 });
    show();
    await tap(user);
    expect(await screen.findByText("Opened over Bluetooth")).toBeInTheDocument();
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
    expect(await screen.findByText("Bluetooth disconnected")).toBeInTheDocument();
    expect(screen.queryByText(/via Bluetooth/)).toBeNull();
  });
});
