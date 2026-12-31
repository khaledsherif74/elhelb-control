import { useMemo, useState } from "react";
import {
  useAckAlarmMutation,
  useAnswerCallMutation,
  useGetNotificationsQuery,
  useMarkAllReadMutation,
  useMarkReadMutation,
} from "./notificationsApi";
import { errorMessage } from "../../app/api";
import { useGetDevicesQuery } from "../devices/devicesApi";
import { canDo } from "../gate/can";
import { useT } from "../../i18n";
import BackLink from "../../components/BackLink";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "ALARM", label: "Alarms" },
  { key: "CALL", label: "Calls" },
  { key: "OFFLINE", label: "Devices" },
];

const ICONS = {
  ALARM: [
    "kind-alarm",
    "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM12 8v4M12 16h.01",
  ],
  CALL: [
    "kind-info",
    "M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14.5 12h.01",
  ],
  OFFLINE: [
    "kind-muted",
    "M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.6a10 10 0 0 1 5.2-2.6M12 19.5h.01",
  ],
};

const hhmm = (iso) =>
  new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

function dayLabel(iso, t) {
  const d = new Date(iso).toDateString();
  if (d === new Date().toDateString()) return t("Today");
  if (d === new Date(Date.now() - 864e5).toDateString()) return t("Yesterday");
  return new Date(iso).toLocaleDateString([], {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

const bodyOf = (n, t) =>
  n.type === "OFFLINE"
    ? t("{device} lost connection", { device: n.device.name })
    : n.body;

function Row({ n, device }) {
  const t = useT();
  const [markRead] = useMarkReadMutation();
  const [ack, ackState] = useAckAlarmMutation();
  const [answer, answerState] = useAnswerCallMutation();
  const [icon, path] = ICONS[n.type];
  const unread = !n.readAt;
  const error = ackState.error || answerState.error;
  const may = (perm) => !n.handledAt && !!device && canDo(device, perm);
  const busy = ackState.isLoading || answerState.isLoading;

  return (
    <li
      className={`list-row${unread ? " unread" : ""}`}
      onClick={(e) => unread && !e.target.closest("button") && markRead(n.id)}
    >
      <span className={`list-icon ${icon}`} aria-hidden="true">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={path} />
        </svg>
      </span>
      <div className="list-text">
        <span className="list-title">
          {t(n.title)}
          {unread && <span className="sr-only"> {t("(unread)")}</span>}
        </span>
        <span className="muted small">{bodyOf(n, t)}</span>
        {error && (
          <span className="error small" role="alert">
            {t(errorMessage(error))}
          </span>
        )}
      </div>
      <div className="row-actions wrap">
        {n.type === "ALARM" && may("handleAlarms") && (
          <button
            className="btn btn-sm btn-outline"
            disabled={busy}
            onClick={() => ack(n.id)}
          >
            {t("Acknowledge")}
          </button>
        )}
        {n.type === "CALL" && may("answerCalls") && (
          <>
            <button
              className="btn btn-sm btn-primary"
              disabled={busy}
              onClick={() => answer({ id: n.id, open: true })}
            >
              {t("Open gate")}
            </button>
            <button
              className="btn btn-sm btn-outline"
              disabled={busy}
              onClick={() => answer({ id: n.id, open: false })}
            >
              {t("Dismiss")}
            </button>
          </>
        )}
        {n.handledAt && (
          <span className="muted small">
            {t(n.type === "CALL" ? "Answered" : "Acknowledged")}
          </span>
        )}
        {unread && (
          <button
            className="btn btn-sm btn-outline"
            onClick={() => markRead(n.id)}
          >
            {t("Mark read")}
          </button>
        )}
      </div>
      <span className="list-time">{hhmm(n.createdAt)}</span>
    </li>
  );
}

export default function NotificationsPage() {
  const t = useT();
  const [filter, setFilter] = useState("all");
  const { data, isLoading, error } = useGetNotificationsQuery(
    filter === "all" ? {} : { type: filter },
  );
  const { data: devices = [] } = useGetDevicesQuery();
  const [markAll, markAllState] = useMarkAllReadMutation();

  const groups = useMemo(() => {
    const out = [];
    for (const n of data?.items ?? []) {
      const day = dayLabel(n.createdAt, t);
      if (out.at(-1)?.day !== day) out.push({ day, items: [] });
      out.at(-1).items.push(n);
    }
    return out;
  }, [data, t]);

  return (
    <section className="stack-lg">
      <div className="page-head sub-head">
        <BackLink to="/" />
        <div className="page-title">
          <h1>{t("Notifications")}</h1>
        </div>
        <button
          className="btn btn-outline btn-sm mark-all"
          disabled={!data?.unreadCount || markAllState.isLoading}
          onClick={() => markAll()}
        >
          {t("Mark all read")}
        </button>
      </div>
      <div
        className="chips"
        role="group"
        aria-label={t("Filter notifications")}
      >
        {FILTERS.map((f) => (
          <button
            key={f.key}
            className={`chip${filter === f.key ? " chip-on" : ""}`}
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
          >
            {t(f.label)}
          </button>
        ))}
      </div>
      {isLoading && (
        <p className="muted" role="status">
          {t("Loading…")}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
      {data && data.items.length === 0 && (
        <div className="card empty">
          <p className="muted">{t("No notifications.")}</p>
        </div>
      )}
      {groups.map((g) => (
        <div key={g.day} className="stack">
          <h2 className="day">{g.day}</h2>
          <ul className="list" role="list">
            {g.items.map((n) => (
              <Row
                key={n.id}
                n={n}
                device={devices.find((d) => d.id === n.device.id)}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
