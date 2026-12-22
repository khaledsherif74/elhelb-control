import {
  connectService,
  decode,
  readInfo,
  sign,
  RESULT,
  STATUS,
  HELLO,
  REQ,
  ANSWER,
} from "./bleOpen";

const KEEP_ALIVE_MS = 45_000;
const encode = (text) => new TextEncoder().encode(text);
const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

// Resolves with the first notification that `pick` accepts.
function nextValue(char, pick, timeoutMs) {
  const next = new Promise((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      char.removeEventListener("characteristicvaluechanged", listen);
    };
    const listen = (e) => {
      const value = pick(decode(e.target.value));
      if (value == null) return;
      done();
      resolve(value);
    };
    const timer = setTimeout(() => {
      done();
      reject(new Error("timeout"));
    }, timeoutMs);
    char.addEventListener("characteristicvaluechanged", listen);
  });
  next.catch(() => {}); // a failed write is reported instead
  return next;
}

export async function startSession(
  { pass, passKey, gate },
  { phone: known, onStatus, onEnd, timeoutMs = 8000 },
) {
  const { phone, service } = await connectService(gate, 4, known);
  let n;
  let seq = 0;
  let keepAlive;
  let queue = Promise.resolve();
  // Chrome allows one Bluetooth operation at a time.
  const inTurn = (fn) => {
    const run = queue.then(fn);
    queue = run.catch(() => {});
    return run;
  };
  const ended = () => {
    clearInterval(keepAlive);
    onEnd?.();
  };
  const close = () => {
    clearInterval(keepAlive);
    phone.removeEventListener("gattserverdisconnected", ended);
    if (phone.gatt.connected) phone.gatt.disconnect();
  };

  try {
    const info = await readInfo(service);
    if (!(info.p >= 2)) throw new Error("no session");
    const result = await service.getCharacteristic(RESULT);
    const status = await service.getCharacteristic(STATUS);
    const answer = await service.getCharacteristic(ANSWER);
    const hello = await service.getCharacteristic(HELLO);
    const req = await service.getCharacteristic(REQ);
    for (const c of [result, status, answer]) await c.startNotifications();

    const said = nextValue(result, (text) => text.trim(), timeoutMs);
    const sig = await sign(passKey, `BLE-HELLO\n${gate}\n${info.n}`);
    await hello.writeValueWithResponse(encode(`${pass}\nN:${info.n}\n${sig}`));
    const reply = await said;
    if (reply !== "ok") {
      const err = new Error("refused");
      err.reason = reply.replace(/^no:\s*/, "");
      throw err;
    }

    let reading = false;
    const show = (value) => {
      const s = parse(decode(value));
      if (s) onStatus(s);
      return !!s;
    };
    const refresh = () =>
      inTurn(async () => {
        reading = true;
        try {
          show(await status.readValue());
        } finally {
          reading = false;
        }
      });
    status.addEventListener("characteristicvaluechanged", (e) => {
      // A notification is cut when the phone got a small MTU: read it whole.
      if (!reading && !show(e.target.value)) refresh().catch(() => {});
    });
    phone.addEventListener("gattserverdisconnected", ended);
    await refresh();
    keepAlive = setInterval(() => refresh().catch(() => {}), KEEP_ALIVE_MS);

    const request = (ep, args = {}) =>
      inTurn(async () => {
        const nonce = n ?? (await readInfo(service)).n;
        n = null; // spent, whatever happens next
        const id = `r${++seq}`;
        const json = JSON.stringify({ id, ep, args });
        const mac = await sign(passKey, `BLE-REQ\n${gate}\n${nonce}\n${json}`);
        const first = nextValue(
          answer,
          (text) => {
            const a = parse(text);
            return a && (a.read || a.id === id) ? a : null;
          },
          timeoutMs,
        );
        await req.writeValueWithResponse(encode(`${json}\n${mac}`));
        let a = await first;
        if (a.read) a = parse(decode(await answer.readValue()));
        if (a?.id !== id) throw new Error("bad answer");
        n = a.n;
        return a;
      });

    return { phone, request, close };
  } catch (err) {
    close();
    err.phone = phone;
    throw err;
  }
}
