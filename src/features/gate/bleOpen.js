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

export async function openOverBluetooth(
  { pass, passKey, gate },
  timeoutMs = 10000,
) {
  const time = Math.floor(Date.now() / 1000);
  const signature = await sign(passKey, time);
  const phone = await navigator.bluetooth.requestDevice({
    filters: [{ services: [SERVICE], namePrefix: `Gate-${gate.slice(-6)}` }],
  });
  try {
    const server = await phone.gatt.connect();
    const service = await server.getPrimaryService(SERVICE);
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
