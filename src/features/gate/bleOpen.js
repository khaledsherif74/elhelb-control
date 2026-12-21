export const SERVICE = "6b8f0001-3c2e-4f6a-9d1b-6a1e5c2a7f10";
export const OPEN = "6b8f0002-3c2e-4f6a-9d1b-6a1e5c2a7f10";
export const RESULT = "6b8f0003-3c2e-4f6a-9d1b-6a1e5c2a7f10";
export const INFO = "6b8f0004-3c2e-4f6a-9d1b-6a1e5c2a7f10";

export const bleSupported = () =>
  typeof navigator !== "undefined" && !!navigator.bluetooth;

const fromB64u = (s) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
const toB64u = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export async function sign(passKey, time) {
  const key = await crypto.subtle.importKey(
    "raw",
    fromB64u(passKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`POST\n/api/open\n${time}`),
  );
  return toB64u(new Uint8Array(mac));
}

const slot = (deviceId) => `gate-pass:${deviceId}`;
export function savedPass(deviceId) {
  try {
    const p = JSON.parse(localStorage.getItem(slot(deviceId)));
    return p && p.exp > Date.now() / 1000 + 300 ? p : null;
  } catch {
    return null;
  }
}
export function clearPasses() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith("gate-pass:")) localStorage.removeItem(key);
  } catch {
    /* storage blocked: nothing was saved */
  }
}
export const savePass = (deviceId, p) => {
  try {
    localStorage.setItem(slot(deviceId), JSON.stringify(p));
  } catch {
    /* storage full or blocked: the pass is then fetched each time */
  }
};

const wait = (ms) => new Promise((r) => setTimeout(() => r(false), ms));

async function heardLately(device, ms) {
  if (!device.watchAdvertisements) return true;
  const stop = new AbortController();
  try {
    const heard = new Promise((r) =>
      device.addEventListener("advertisementreceived", () => r(true), {
        once: true,
      }),
    );
    await device.watchAdvertisements({ signal: stop.signal });
    return await Promise.race([heard, wait(ms)]);
  } catch {
    return true;
  } finally {
    stop.abort();
  }
}

export async function connectGate(prefix, { allowChooser = true } = {}) {
  const known = (await navigator.bluetooth.getDevices?.()) ?? [];
  const remembered = known.find((d) => d.name?.startsWith(prefix));
  if (remembered && (await heardLately(remembered, 2000))) {
    try {
      const server = await Promise.race([
        remembered.gatt.connect(),
        wait(2500).then(() => {
          throw new Error("NetworkError: gate not reachable");
        }),
      ]);
      return { phone: remembered, server };
    } catch (err) {
      remembered.gatt.disconnect();
      if (!allowChooser) throw err;
    }
  }
  if (!allowChooser) throw new Error("NetworkError: gate not reachable");
  const phone = await navigator.bluetooth.requestDevice({
    filters: [{ namePrefix: prefix }],
    optionalServices: [SERVICE],
  });
  try {
    return { phone, server: await phone.gatt.connect() };
  } catch (err) {
    err.phone = phone;
    throw err;
  }
}

async function connectService(prefix, tries = 4) {
  let lastErr;
  let picked;
  for (let i = 1; i <= tries; i++) {
    let phone;
    let stage = "connect";
    try {
      const c = picked
        ? { phone: picked, server: await picked.gatt.connect() }
        : await connectGate(prefix, { allowChooser: i === 1 });
      phone = picked = c.phone;
      stage = "service";
      return { phone, service: await c.server.getPrimaryService(SERVICE) };
    } catch (err) {
      err.stage = stage;
      picked ??= err.phone;
      lastErr = err;
      if (phone?.gatt?.connected) phone.gatt.disconnect();
      if (["NotFoundError", "SecurityError"].includes(err?.name)) throw err;
      if (i < tries) await new Promise((r) => setTimeout(r, 800 * i));
    }
  }
  throw lastErr;
}

export async function openOverBluetooth(
  { pass, passKey, gate },
  timeoutMs = 10000,
) {
  const { phone, service } = await connectService(`Gate-${gate.slice(-6)}`);

  try {
    let time = Math.floor(Date.now() / 1000);
    try {
      const raw = await (await service.getCharacteristic(INFO)).readValue();
      const info = JSON.parse(new TextDecoder().decode(raw));
      if (Number.isInteger(info.t) && info.t > 1e9) time = info.t;
    } catch {
      /* no INFO or no clock: use the phone clock */
    }
    const signature = await sign(passKey, time);

    const result = await service.getCharacteristic(RESULT);
    const answer = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      result.addEventListener("characteristicvaluechanged", (e) => {
        clearTimeout(timer);
        resolve(new TextDecoder().decode(e.target.value));
      });
    });
    await result.startNotifications();

    const open = await service.getCharacteristic(OPEN);
    await open.writeValueWithResponse(
      new TextEncoder().encode(`${pass}\n${time}\n${signature}`),
    );
    const text = (await answer).trim();
    return text === "ok"
      ? { ok: true }
      : { ok: false, reason: text.replace(/^no:\s*/, "") };
  } finally {
    if (phone.gatt?.connected) phone.gatt.disconnect();
  }
}
