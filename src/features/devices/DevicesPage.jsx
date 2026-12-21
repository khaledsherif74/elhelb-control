import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useGetNotificationsQuery } from "../notifications/notificationsApi";
import { useGetMeQuery } from "../auth/authApi";
import { initials } from "../../components/TopNav";
import { useGetDevicesQuery, useGetLocationsQuery } from "./devicesApi";
import DeviceTile from "./DeviceTile";
import AddDeviceDialog from "./AddDeviceDialog";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";
import InstallerHome from "../install/InstallerHome";

export default function DevicesPage() {
  const { data: me } = useGetMeQuery();
  return me?.role === "INSTALLER" ? <InstallerHome /> : <MyDevices />;
}

function MyDevices() {
  const { data: devices = [], isLoading, error } = useGetDevicesQuery();
  const { data: locations = [] } = useGetLocationsQuery();
  const [locationId, setLocationId] = useState(null);
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(false);
  const { data: me } = useGetMeQuery();
  const t = useT();
  const unread = useGetNotificationsQuery({}).data?.unreadCount ?? 0;

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return devices.filter(
      (d) =>
        (!locationId || d.location.id === locationId) &&
        (!needle || d.name.toLowerCase().includes(needle)),
    );
  }, [devices, locationId, q]);

  const offline = devices.filter((d) => d.status === "offline").length;

  return (
    <section className="stack-lg">
      <div className="page-head">
        <div className="page-title">
          <h1>{t("My devices")}</h1>
          {devices.length > 0 && (
            <span className="muted">
              {t("{on} online, {off} offline", {
                on: devices.length - offline,
                off: offline,
              })}
            </span>
          )}
        </div>
        {searching || q ? (
          <label className="search">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              autoFocus
              aria-label={t("Search devices")}
              placeholder={t("Search devices")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onBlur={() => !q && setSearching(false)}
            />
          </label>
        ) : (
          <button
            className="round-btn search-toggle"
            aria-label={t("Search devices")}
            onClick={() => setSearching(true)}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>
        )}
        <div className="m-only head-actions">
          <Link
            to="/notifications"
            className="round-btn"
            aria-label={
              t("Notifications") +
              (unread ? `, ${t("{n} unread", { n: unread })}` : "")
            }
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
            </svg>
            {unread > 0 && (
              <span className="round-badge" aria-hidden="true">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
          <Link
            to="/account"
            className="round-btn round-avatar"
            aria-label={t("Account")}
          >
            {initials(me?.name)}
          </Link>
        </div>
        <button
          className="fab m-only"
          aria-label={t("Add device")}
          onClick={() => setAdding(true)}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button
          className="btn btn-primary btn-icon-text d-only"
          onClick={() => setAdding(true)}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          {t("Add device")}
        </button>
      </div>

      {locations.length > 0 && (
        <div
          className="chips"
          role="group"
          aria-label={t("Filter by location")}
        >
          <button
            className={`chip${!locationId ? " chip-on" : ""}`}
            aria-pressed={!locationId}
            onClick={() => setLocationId(null)}
          >
            {t("All")}
          </button>
          {locations.map((l) => (
            <button
              key={l.id}
              className={`chip${locationId === l.id ? " chip-on" : ""}`}
              aria-pressed={locationId === l.id}
              onClick={() => setLocationId(l.id)}
            >
              {l.name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
      {isLoading && (
        <p className="muted" role="status">
          {t("Loading devices…")}
        </p>
      )}
      {!isLoading && !error && devices.length === 0 && (
        <div className="card empty">
          <p className="strong">{t("No devices yet")}</p>
          <p className="muted">
            {t(
              "Add your gate controller by its address on the building Wi-Fi.",
            )}
          </p>
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            {t("Add device")}
          </button>
        </div>
      )}
      {devices.length > 0 && shown.length === 0 && (
        <p className="muted">{t("No devices match.")}</p>
      )}

      <div className="tiles">
        {shown.map((d) => (
          <DeviceTile key={d.id} device={d} />
        ))}
      </div>

      <AddDeviceDialog open={adding} onClose={() => setAdding(false)} />
    </section>
  );
}
