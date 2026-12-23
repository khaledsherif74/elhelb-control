import { scopeOf } from "./can";

export const canReadBleLog = (device) =>
  ["OWNER", "INSTALLER"].includes(device.role) &&
  scopeOf(device, "activityLog") === "all";

export async function ask(ble, ep, args) {
  const a = await ble.request(ep, args);
  if (a.status === 200) return a.body;
  const err = new Error("refused");
  err.reason = a.body?.error ?? a.body?.code ?? a.status;
  throw err;
}

const entry = (e) => ({
  id: e.seq,
  time: e.ts ? new Date(e.ts * 1000).toISOString() : null,
  source: e.t,
  result: e.res,
  who: e.who || null,
  value: e.t === "c" || e.res === 3 ? (e.v ?? null) : null,
  acked: e.ack,
});

export async function readLog(ble, before, g) {
  const get = (n) =>
    ask(ble, "log", { n, ...(before != null && { before }), ...(g && { g }) });
  const body = await get(2).catch((err) => {
    if (err.message !== "bad answer") throw err;
    return get(1);
  });
  const entries = (body.log ?? []).map(entry);
  return { entries, next: body.more ? (entries.at(-1)?.id ?? null) : null };
}
