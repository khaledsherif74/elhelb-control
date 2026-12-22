import { useState } from "react";
import {
  makeMessage,
  savedPasses,
  sendRaw,
  withGate,
} from "./bleDiag";
import { readInfo } from "./bleOpen";
import { useGetMeQuery } from "../auth/authApi";
import NotFound from "../../pages/NotFound";

export default function BluetoothDiagnostics() {
  const { data: me, isLoading } = useGetMeQuery();
  if (isLoading) return null;
  return me?.role === "ADMIN" ? <Diagnostics /> : <NotFound />;
}

function Diagnostics() {
  const saved = savedPasses();
  const [gate, setGate] = useState(saved[0]?.gate ?? "");
  const [pass, setPass] = useState(saved[0]?.pass ?? "");
  const [passKey, setPassKey] = useState(saved[0]?.passKey ?? "");
  const [source, setSource] = useState("gate");
  const [offset, setOffset] = useState(0);
  const [stored, setStored] = useState(null);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);

  const say = (line) =>
    setLog((l) => [
      `${new Date().toLocaleTimeString([], { hour12: false })}  ${line}`,
      ...l,
    ]);
  const run = async (name, fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      say(
        `${name}: ${err.name === "NotFoundError" ? "chooser cancelled" : err.message}`,
      );
    } finally {
      setBusy(false);
    }
  };
  const need = () => {
    if (!gate || !pass || !passKey)
      throw new Error("fill gate id, pass and pass key");
  };
  const load = (s) => {
    setGate(s.gate ?? "");
    setPass(s.pass ?? "");
    setPassKey(s.passKey ?? "");
    say(
      `loaded ${s.key}, expires ${s.exp ? new Date(s.exp * 1000).toLocaleString() : "?"}`,
    );
  };

  const info = () =>
    run("info", async () => {
      if (!gate) throw new Error("fill gate id");
      const { value, marks } = await withGate(gate, readInfo);
      say(
        `INFO ${JSON.stringify(value)} (phone clock ${Math.floor(Date.now() / 1000)}) [${marks.join(", ")}]`,
      );
    });

  const sign = () =>
    run("sign", async () => {
      need();
      let time = Math.floor(Date.now() / 1000);
      let marks = [];
      if (source === "gate") {
        const r = await withGate(gate, readInfo);
        time = r.value.t;
        marks = r.marks;
      }
      time += Number(offset) || 0;
      const message = await makeMessage({ pass, passKey, gate, time });
      setStored({ message, time, at: Date.now() });
      say(
        `signed for time ${time} (${source} clock ${offset >= 0 ? "+" : ""}${offset} s) [${marks.join(", ")}]`,
      );
    });

  const send = () =>
    run("send", async () => {
      if (!stored) throw new Error("sign a message first");
      const age = Math.round((Date.now() - stored.at) / 1000);
      const { value, marks } = await withGate(gate, (service, mark) =>
        sendRaw(service, stored.message, mark),
      );
      say(`sent message aged ${age} s -> "${value}" [${marks.join(", ")}]`);
    });

  const openNow = () =>
    run("open", async () => {
      need();
      const { value, marks } = await withGate(gate, async (service, mark) => {
        const { t, n } = await readInfo(service);
        const shift = Number(offset) || 0;
        mark("info");
        return sendRaw(
          service,
          await makeMessage({
            pass,
            passKey,
            gate,
            time: t + shift,
            // An offset tests the gate clock check, which only the time form has.
            n: shift ? undefined : n,
          }),
          mark,
        );
      });
      say(`open -> "${value}" [${marks.join(", ")}]`);
    });

  return (
    <section className="stack narrow-page" aria-label="Bluetooth diagnostics">
      <h1>Bluetooth diagnostics</h1>
      <p className="muted">
        Test sheet A3–A8. Needs Chrome on Android or a computer. Every button
        asks Chrome for the gate.
      </p>
      {saved.length > 0 && (
        <label className="field">
          Saved passes on this phone
          <select
            defaultValue=""
            onChange={(e) =>
              e.target.value &&
              load(saved.find((s) => s.key === e.target.value))
            }
          >
            <option value="">Choose…</option>
            {saved.map((s) => (
              <option key={s.key} value={s.key}>
                {s.key} ({s.gate})
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        Gate id
        <input
          className="mono"
          value={gate}
          onChange={(e) => setGate(e.target.value)}
          placeholder="gc-e465b8f46f78"
        />
      </label>
      <label className="field">
        Pass
        <textarea
          className="mono"
          rows={3}
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          spellCheck={false}
        />
      </label>
      <label className="field">
        Pass key
        <input
          className="mono"
          value={passKey}
          onChange={(e) => setPassKey(e.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
      </label>
      <div className="row-2">
        <label className="field">
          Sign with
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="gate">Gate clock (INFO)</option>
            <option value="phone">Phone clock</option>
          </select>
        </label>
        <label className="field">
          Offset (seconds)
          <input
            type="number"
            value={offset}
            onChange={(e) => setOffset(e.target.value)}
          />
        </label>
      </div>
      <div className="action-row">
        <button className="btn btn-outline" disabled={busy} onClick={info}>
          Read INFO
        </button>
        <button className="btn btn-outline" disabled={busy} onClick={sign}>
          Sign message
        </button>
        <button
          className="btn btn-primary"
          disabled={busy || !stored}
          onClick={send}
        >
          Send stored message
          {stored
            ? ` (${Math.round((Date.now() - stored.at) / 1000)} s old)`
            : ""}
        </button>
        <button className="btn btn-primary" disabled={busy} onClick={openNow}>
          Open now
        </button>
      </div>
      {stored && (
        <p className="mono small">
          time {stored.time}: {stored.message.split("\n")[2]}
        </p>
      )}
      <ul className="group" role="list" aria-label="Log">
        {log.map((line, i) => (
          <li key={i} className="set-row">
            <span className="mono small">{line}</span>
          </li>
        ))}
        {!log.length && <li className="set-row muted">Nothing yet.</li>}
      </ul>
    </section>
  );
}
