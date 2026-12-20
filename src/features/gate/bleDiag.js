import { connectGate, sign, SERVICE, OPEN, RESULT, INFO } from "./bleOpen";

const now = () => Math.round(performance.now());

export async function withGate(gateUid, fn) {
  const t0 = now();
  const marks = [];
  const mark = (label) => marks.push(`${label} ${now() - t0} ms`);
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let phone;
    let service;
    try {
      const c = await connectGate(`Gate-${gateUid.slice(-6)}`);
      phone = c.phone;
      mark(attempt > 1 ? `connected (try ${attempt})` : "connected");
      service = await c.server.getPrimaryService(SERVICE);
      mark("service");
    } catch (err) {
      lastErr = err;
      mark(`try ${attempt} failed: ${err.name}`);
      if (phone?.gatt?.connected) phone.gatt.disconnect();
      if (["NotFoundError", "SecurityError"].includes(err?.name)) throw err;
      await new Promise((r) => setTimeout(r, 800));
      continue;
    }
    try {
      return { value: await fn(service, mark), marks };
    } finally {
      if (phone.gatt?.connected) phone.gatt.disconnect();
    }
  }
  throw lastErr;
}

export async function readInfo(service) {
  const raw = await (await service.getCharacteristic(INFO)).readValue();
  return JSON.parse(new TextDecoder().decode(raw));
}

export async function makeMessage({ pass, passKey, time }) {
  return `${pass.trim()}\n${time}\n${await sign(passKey.trim(), time)}`;
}

export async function sendRaw(service, message, mark, timeoutMs = 10000) {
  const result = await service.getCharacteristic(RESULT);
  const answer = new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("timeout waiting for RESULT")),
      timeoutMs,
    );
    result.addEventListener("characteristicvaluechanged", (e) => {
      clearTimeout(timer);
      resolve(new TextDecoder().decode(e.target.value));
    });
  });
  await result.startNotifications();
  mark?.("notifications on");
  const open = await service.getCharacteristic(OPEN);
  await open.writeValueWithResponse(new TextEncoder().encode(message));
  mark?.("written");
  const text = (await answer).trim();
  mark?.("answer");
  return text;
}

export function savedPasses() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith("gate-pass:")) continue;
    try {
      out.push({ key, ...JSON.parse(localStorage.getItem(key)) });
    } catch {
      /* skip a broken entry */
    }
  }
  return out;
}
