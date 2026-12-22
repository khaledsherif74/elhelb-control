import { useEffect, useRef, useState } from "react";
import { useGetLogQuery } from "./gateApi";
import { ask, canReadBleLog, readLog } from "./bleLog";
import { canDo } from "./can";
import { errorMessage } from "../../app/api";
import { describeEntry, hhmm } from "../devices/statusLook";
import { useT } from "../../i18n";

const day = (iso, t) => {
  const d = new Date(iso).toDateString();
  if (d === new Date().toDateString()) return t("Today");
  if (d === new Date(Date.now() - 864e5).toDateString()) return t("Yesterday");
  return new Date(iso).toLocaleDateString([], {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
};

function Activity({ log, loading, error, onRefresh, busy, onAck, children }) {
  const t = useT();
  return (
    <section className="stack" aria-label={t("History")}>
      <div className="section-head">
        <h2>{t("Activity")}</h2>
        <button
          className="btn btn-sm btn-outline"
          onClick={onRefresh}
          disabled={busy}
        >
          {t("Refresh")}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && log.length === 0 && (
        <p className="muted">{t("No activity yet.")}</p>
      )}
      {log.length > 0 && (
        <ul className="list" role="list">
          {log.map((e) => (
            <li key={e.id} className="list-row">
              <div className="list-text">
                <span className="list-title">{describeEntry(e, t)}</span>
                {(e.who || (e.source === "c" && e.value)) && (
                  <span className="muted small">
                    {[
                      e.who,
                      e.source === "c" &&
                        e.value &&
                        t("Card {v}", { v: e.value }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </div>
              {onAck && e.result === 5 && e.acked === false && (
                <button
                  className="btn btn-sm btn-outline"
                  disabled={busy}
                  onClick={() => onAck(e.id)}
                >
                  {t("Acknowledge")}
                </button>
              )}
              <span className="list-time">
                {e.time ? `${day(e.time, t)} ${hhmm(e.time)}` : "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {loading && (
        <p className="muted" role="status">
          {t("Loading…")}
        </p>
      )}
      {children}
    </section>
  );
}

function ServerHistory({ device }) {
  const t = useT();
  const {
    data: log = [],
    isLoading,
    error,
    refetch,
    isFetching,
  } = useGetLogQuery(device.id);
  return (
    <Activity
      log={log}
      loading={isLoading}
      error={error && t(errorMessage(error))}
      onRefresh={refetch}
      busy={isFetching}
    />
  );
}

const READS_PER_PAGE = 5;
const UPDATE_MS = 10_000;

function BleHistory({ device, ble }) {
  const t = useT();
  const [log, setLog] = useState([]);
  const [next, setNext] = useState(null);
  const [busy, setBusy] = useState("loading");
  const [error, setError] = useState(null);
  const turn = useRef(0);
  const working = useRef(false);
  const newest = useRef(null);

  const run = async (what, work) => {
    const mine = ++turn.current;
    const current = () => mine === turn.current;
    working.current = true;
    setBusy(what);
    setError(null);
    try {
      await work(current);
    } catch (err) {
      if (current())
        setError(
          err.reason
            ? t("The gate said: {reason}", { reason: err.reason })
            : t(
                what === "loading"
                  ? "Could not read the activity over Bluetooth. Try again."
                  : "The gate did not respond. Check it before trying again.",
              ),
        );
    } finally {
      if (current()) {
        working.current = false;
        setBusy(null);
      }
    }
  };

  const load = (before) =>
    run("loading", async (current) => {
      if (before == null) {
        setLog([]);
        setNext(null);
      }
      let at = before;
      for (let i = 0; i < READS_PER_PAGE; i++) {
        const page = await readLog(ble, at);
        if (!current()) return;
        setLog((shown) => [...shown, ...page.entries]);
        setNext(page.next);
        at = page.next;
        if (at == null) return;
      }
    });

  const ack = (seq) =>
    run("ack", async (current) => {
      await ask(ble, "n_ack", { seq, only: 1 });
      if (current())
        setLog((shown) =>
          shown.map((e) => (e.id === seq ? { ...e, acked: true } : e)),
        );
    });

  const update = async () => {
    if (working.current) return;
    working.current = true;
    const mine = turn.current;
    const top = newest.current;
    try {
      const fresh = [];
      let at;
      let joined = false;
      for (let i = 0; i < READS_PER_PAGE && !joined && at !== null; i++) {
        const page = await readLog(ble, at);
        if (mine !== turn.current) return;
        fresh.push(...page.entries);
        at = page.next;
        joined = top != null && page.entries.some((e) => e.id <= top);
      }
      if (joined)
        return setLog((shown) => [
          ...fresh.filter((e) => e.id > top),
          ...shown,
        ]);
      setLog(fresh);
      setNext(at);
      setError(null);
    } catch {
      /* the next update tries again */
    } finally {
      if (mine === turn.current) working.current = false;
    }
  };

  useEffect(() => {
    newest.current = log[0]?.id ?? null;
  }, [log]);

  useEffect(() => {
    load();
    const timer = setInterval(update, UPDATE_MS);
    return () => {
      clearInterval(timer);
      turn.current++;
    };
  }, []);

  const { door, lock, relay, alarm } = ble.status ?? {};
  useEffect(() => {
    const timer = setTimeout(update, 1000);
    return () => clearTimeout(timer);
  }, [door, lock, relay, alarm]);

  return (
    <Activity
      log={log}
      loading={busy === "loading"}
      error={error}
      onRefresh={() => load()}
      busy={!!busy}
      onAck={canDo(device, "handleAlarms") ? ack : undefined}
    >
      {next != null && (
        <button
          className="btn btn-outline"
          disabled={!!busy}
          onClick={() => load(next)}
        >
          {t("Load more")}
        </button>
      )}
    </Activity>
  );
}

export default function HistoryTab({ device, ble, route }) {
  const t = useT();
  if (route !== "bluetooth" || ble.once || !canReadBleLog(device))
    return <ServerHistory device={device} />;
  if (ble.state === "on") return <BleHistory device={device} ble={ble} />;
  return (
    <p className="muted">{t("Connect over Bluetooth to see the activity.")}</p>
  );
}
