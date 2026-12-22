export const SERVICE = "6b8f0001-3c2e-4f6a-9d1b-6a1e5c2a7f10";
export const OPEN = "6b8f0002-3c2e-4f6a-9d1b-6a1e5c2a7f10";
export const RESULT = "6b8f0003-3c2e-4f6a-9d1b-6a1e5c2a7f10";
export const INFO = "6b8f0004-3c2e-4f6a-9d1b-6a1e5c2a7f10";

export const STATUS = "6b8f0005-3c2e-4f6a-9d1b-6a1e5c2a7f10";
export const HELLO = "6b8f0006-3c2e-4f6a-9d1b-6a1e5c2a7f10";
export const REQ = "6b8f0007-3c2e-4f6a-9d1b-6a1e5c2a7f10";
export const ANSWER = "6b8f0008-3c2e-4f6a-9d1b-6a1e5c2a7f10";

export const decode = (value) => new TextDecoder().decode(value);
export async function readInfo(service) {
  const char = await service.getCharacteristic(INFO);
  return JSON.parse(decode(await char.readValue()));
}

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

export async function sign(passKey, text) {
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
    new TextEncoder().encode(text),
  );
  return toB64u(new Uint8Array(mac));
}

// Gates that send no nonce (v28.1) still get the time-signed form.
export async function openMessage({ pass, passKey, gate }, { n, t }) {
  return n
    ? `${pass}\nN:${n}\n${await sign(passKey, `BLE\n${gate}\n${n}`)}`
    : `${pass}\n${t}\n${await sign(passKey, `POST\n/api/open\n${t}`)}`;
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

const phoneSlot = (gate) => `gate-ble:${gate}`;
const oldName = (gate) => `Gate-${gate.slice(-6)}`;
function rememberedId(gate) {
  try {
    return localStorage.getItem(phoneSlot(gate));
  } catch {
    return null;
  }
}
function rememberId(gate, id) {
  try {
    localStorage.setItem(phoneSlot(gate), id);
  } catch {
    /* storage blocked: the chooser is shown each time */
  }
}

export async function connectGate(gate, { allowChooser = true } = {}) {
  const known = (await navigator.bluetooth.getDevices?.()) ?? [];
  const remembered = known.find(
    (d) => d.id === rememberedId(gate) || d.name?.startsWith(oldName(gate)),
  );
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
  const asked = Date.now();
  const phone = await navigator.bluetooth
    .requestDevice({
      filters: [
        {
          manufacturerData: [
            {
              companyIdentifier: 0xffff,
              dataPrefix: Uint8Array.from(gate.slice(-12).match(/../g), (h) =>
                parseInt(h, 16),
              ),
            },
          ],
        },
        { namePrefix: oldName(gate) },
      ],
      optionalServices: [SERVICE],
    })
    .catch((err) => {
      // Cancelled faster than a person can: this browser has no device list.
      if (err.name === "NotFoundError" && Date.now() - asked < 1000)
        throw new Error("no chooser");
      throw err;
    });
  if (phone.id) rememberId(gate, phone.id);
  try {
    return { phone, server: await phone.gatt.connect() };
  } catch (err) {
    err.phone = phone;
    throw err;
  }
}

export async function connectService(gate, tries = 4, known = null) {
  let lastErr;
  let picked = known;
  for (let i = 1; i <= tries; i++) {
    let phone;
    let stage = "connect";
    try {
      const c = picked
        ? { phone: picked, server: await picked.gatt.connect() }
        : await connectGate(gate, { allowChooser: i === 1 });
      phone = picked = c.phone;
      stage = "service";
      return { phone, service: await c.server.getPrimaryService(SERVICE) };
    } catch (err) {
      err.stage = stage;
      picked ??= err.phone;
      lastErr = err;
      if (phone?.gatt?.connected) phone.gatt.disconnect();
      if (
        ["NotFoundError", "SecurityError"].includes(err?.name) ||
        err?.message === "no chooser"
      )
        throw err;
      if (i < tries) await new Promise((r) => setTimeout(r, 800 * i));
    }
  }
  throw lastErr;
}

export async function openOverBluetooth(
  { pass, passKey, gate },
  { phone: known, timeoutMs = 10000 } = {},
) {
  const { phone, service } = await connectService(gate, 4, known);

  try {
    let t = Math.floor(Date.now() / 1000);
    let n;
    try {
      const info = await readInfo(service);
      if (Number.isInteger(info.t) && info.t > 1e9) t = info.t;
      n = info.n;
    } catch {
      /* no INFO or no clock: use the phone clock */
    }
    const message = await openMessage({ pass, passKey, gate }, { n, t });

    const result = await service.getCharacteristic(RESULT);
    const answer = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      result.addEventListener("characteristicvaluechanged", (e) => {
        clearTimeout(timer);
        resolve(decode(e.target.value));
      });
    });
    await result.startNotifications();

    const open = await service.getCharacteristic(OPEN);
    await open.writeValueWithResponse(new TextEncoder().encode(message));
    const text = (await answer).trim();
    return text === "ok"
      ? { ok: true }
      : { ok: false, reason: text.replace(/^no:\s*/, "") };
  } finally {
    if (phone.gatt?.connected) phone.gatt.disconnect();
  }
}
