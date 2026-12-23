import { useEffect, useRef, useState } from "react";
import {
  useAckLogAlarmMutation,
  useGetLogPageQuery,
  useGetLogQuery,
  useLazyGetLogPageQuery,
} from "./gateApi";
import { ask, canReadBleLog, readLog } from "./bleLog";
import { canDo, scopeOf } from "./can";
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

const GROUPS = [
  [null, "All"],
  ["o", "Openings"],
  ["d", "Denied"],
  ["a", "Alarms"],
  ["s", "System"],
];

function Filters({ g, onPick }) {
  const t = useT();
  return (
    <div className="chips" role="group" aria-label={t("Filter")}>
      {GROUPS.map(([value, label]) => (
        <button
          key={label}
          type="button"
          className={`chip${g === value ? " chip-on" : ""}`}
          aria-pressed={g === value}
          onClick={() => onPick(value)}
        >
          {t(label)}
        </button>
      ))}
    </div>
  );
}

function Activity({
  log,
  loading,
  error,
  onRefresh,
  busy,
  onAck,
  filters,
  note,
  children,
}) {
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
      {filters}
      {note && <p className="error small">{note}</p>}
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

function PagedHistory({ device, g, filters }) {
  const t = useT();
  const args = { deviceId: device.id, ...(g && { g }) };
  const first = useGetLogPageQuery(args);
  const [loadOlder, olderState] = useLazyGetLogPageQuery();
  const [ack, ackState] = useAckLogAlarmMutation();
  const [older, setOlder] = useState(null);

  const newest = first.data?.entries ?? [];
  const next = older ? older.next : first.data?.next;
  const more = async () => {
    try {
      const page = await loadOlder({ ...args, before: next }).unwrap();
      setOlder((o) => ({
        entries: [...newest, ...(o?.entries ?? []), ...page.entries],
        next: page.next,
      }));
    } catch {
      /* shown below */
    }
  };
  const byId = new Map(
    [...(older?.entries ?? []), ...newest].map((e) => [e.id, e]),
  );
  const log = [...byId.values()].sort((a, b) => b.id - a.id);
  const alarms = first.data?.alarms;
  const error = first.error || olderState.error || ackState.error;
  const onAck = async (seq) => {
    try {
      await ack({ deviceId: device.id, seq }).unwrap();
      setOlder(
        (o) =>
          o && {
            ...o,
            entries: o.entries.map((e) =>
              e.id === seq ? { ...e, acked: true } : e,
            ),
          },
      );
    } catch {
      /* shown above the list */
    }
  };
  return (
    <Activity
      log={log}
      loading={first.isLoading}
      error={error && t(errorMessage(error))}
      onRefresh={first.refetch}
      busy={first.isFetching || ackState.isLoading}
      onAck={canDo(device, "handleAlarms") ? onAck : undefined}
      filters={filters}
      note={
        alarms?.waiting > 0 &&
        [
          t("Alarms waiting: {n}", { n: alarms.waiting }),
          alarms.system > 0 && t("system problems: {n}", { n: alarms.system }),
        ]
          .filter(Boolean)
          .join(" · ")
      }
    >
      {next != null && (
        <button
          className="btn btn-outline"
          disabled={olderState.isFetching}
          onClick={more}
        >
          {olderState.isFetching ? t("Loading…") : t("Load more")}
        </button>
      )}
    </Activity>
  );
}

const READS_PER_PAGE = 5;
const UPDATE_MS = 10_000;

function BleHistory({ device, ble, g, filters }) {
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
        const page = await readLog(ble, at, g);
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
        const page = await readLog(ble, at, g);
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
      filters={filters}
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
  const [g, setG] = useState(null);
  const pages = !!device.rules?.features?.logPages;
  const props = {
    device,
    g,
    filters: pages && scopeOf(device, "activityLog") === "all" && (
      <Filters g={g} onPick={setG} />
    ),
  };
  if (route !== "bluetooth" || ble.once || !canReadBleLog(device))
    return pages ? (
      <PagedHistory key={g} {...props} />
    ) : (
      <ServerHistory device={device} />
    );
  if (ble.state === "on") return <BleHistory key={g} {...props} ble={ble} />;
  return (
    <p className="muted">{t("Connect over Bluetooth to see the activity.")}</p>
  );
}
