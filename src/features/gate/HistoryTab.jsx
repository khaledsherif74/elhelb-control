import { useGetLogQuery } from "./gateApi";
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

export default function HistoryTab({ device }) {
  const t = useT();
  const {
    data: log = [],
    isLoading,
    error,
    refetch,
    isFetching,
  } = useGetLogQuery(device.id);

  return (
    <section className="stack" aria-label={t("History")}>
      <div className="section-head">
        <h2>{t("Activity")}</h2>
        <button
          className="btn btn-sm btn-outline"
          onClick={refetch}
          disabled={isFetching}
        >
          {t("Refresh")}
        </button>
      </div>
      {isLoading && <p className="muted">{t("Loading…")}</p>}
      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
      {!isLoading && !error && log.length === 0 && (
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
              <span className="list-time">
                {e.time ? `${day(e.time, t)} ${hhmm(e.time)}` : "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
