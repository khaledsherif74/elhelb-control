const SERVICE = "6b8f0001-3c2e-4f6a-9d1b-6a1e5c2a7f10";
const OPEN = "6b8f0002-3c2e-4f6a-9d1b-6a1e5c2a7f10";
const RESULT = "6b8f0003-3c2e-4f6a-9d1b-6a1e5c2a7f10";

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

// Pass kept on this phone so it works without internet until it expires.
const slot = (deviceId) => `gate-pass:${deviceId}`;
export function savedPass(deviceId) {
  try {
    const p = JSON.parse(localStorage.getItem(slot(deviceId)));
    return p && p.exp > Date.now() / 1000 + 300 ? p : null;
  } catch {
    return null;
  }
}
export const savePass = (deviceId, p) => {
  try {
    localStorage.setItem(slot(deviceId), JSON.stringify(p));
  } catch {
    /* storage full or blocked: the pass is then fetched each time */
  }
};

const INFO = "6b8f0004-3c2e-4f6a-9d1b-6a1e5c2a7f10";

async function connectGate(prefix) {
  const known = (await navigator.bluetooth.getDevices?.()) ?? [];
  const remembered = known.find((d) => d.name?.startsWith(prefix));
  if (remembered) {
    try {
      return { phone: remembered, server: await remembered.gatt.connect() };
    } catch {
      /* not in range or not advertising: fall through to the chooser */
    }
  }
  const phone = await navigator.bluetooth.requestDevice({
    filters: [{ services: [SERVICE], namePrefix: prefix }],
  });
  return { phone, server: await phone.gatt.connect() };
}

export async function openOverBluetooth(
  { pass, passKey, gate },
  timeoutMs = 10000,
) {
  const { phone, server } = await connectGate(`Gate-${gate.slice(-6)}`);
  try {
    const service = await server.getPrimaryService(SERVICE);

    // Sign with the gate's own clock (INFO "t"), so a wrong phone clock doesn't matter.
    let time = Math.floor(Date.now() / 1000);
    try {
      const raw = await (await service.getCharacteristic(INFO)).readValue();
      const info = JSON.parse(new TextDecoder().decode(raw));
      if (Number.isInteger(info.t) && info.t > 1e9) time = info.t;
    } catch {
      /* no INFO or no clock: use the phone clock */
    }
    const signature = await sign(passKey, time);

    // Listen for the answer BEFORE writing.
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
