import {
  useGetDeviceSystemQuery,
  useSetBluetoothMutation,
} from "../gate/gateApi";
import { scopeOf } from "../gate/can";
import { errorMessage } from "../../app/api";
import { confirmAction } from "../../components/AskHost";
import { useT } from "../../i18n";
import { WifiActions, HotspotActions, BluButtons } from "./SystemExtras";

const when = (iso) =>
  iso
    ? new Date(iso).toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
const utc = (min) =>
  min == null ? "—" : `UTC${min < 0 ? "−" : "+"}${Math.abs(min) / 60}`;

function Row({ label, hint, children }) {
  const t = useT();
  return (
    <div className="set-row">
      <span className="alarm-text">
        <span>{t(label)}</span>
        {hint && <span className="muted small">{hint}</span>}
      </span>
      {children}
    </div>
  );
}

function Network({ device, n }) {
  const t = useT();
  return (
    <>
      <h3 className="group-title">{t("WiFi")}</h3>
      <div className="group">
        <Row
          label="Connected to"
          hint={
            n.connected
              ? t("Signal {dbm} dBm · IP {ip}", {
                  dbm: n.signal,
                  ip: n.ip ?? "—",
                })
              : null
          }
        >
          <span className={n.connected ? "" : "muted"}>
            {n.connected ? n.ssid : t("Not connected")}
          </span>
        </Row>
        <WifiActions device={device} networks={n.networks} />
      </div>
      {n.hotspot && (
        <>
          <h3 className="group-title">{t("Hotspot")}</h3>
          <div className="group">
            <Row
              label={n.hotspot.ssid ?? "Hotspot"}
              hint={
                n.hotspot.on
                  ? t("On standby: opens when the WiFi is lost")
                  : t(
                      "Off: opens only from the Shelly button or with no WiFi at all",
                    )
              }
            >
              <span className={n.hotspot.active ? "ok-text" : "muted"}>
                {n.hotspot.active
                  ? t("Open now")
                  : n.hotspot.on
                    ? t("On")
                    : t("Off")}
              </span>
            </Row>
            <Row label="Connected devices">
              <span className="muted">{n.hotspot.clients || t("None")}</span>
            </Row>
          </div>
          {(n.hotspot.weak || n.hotspot.open) && (
            <p className="warn-text group-foot" role="status">
              {t(
                "The hotspot password is easy to guess (like 12345678). Change it.",
              )}
            </p>
          )}
          <HotspotActions device={device} hotspot={n.hotspot} />
        </>
      )}
      <p className="group-foot">
        {t(
          "WiFi changes restart the gate. A wrong network cuts it off until someone fixes it on site (the hotspot opens when the WiFi is lost).",
        )}
      </p>
    </>
  );
}

function Bluetooth({ device, b }) {
  const t = useT();
  const [setBle, { isLoading, error }] = useSetBluetoothMutation();
  const canSwitch = scopeOf(device, "restart") === "all";
  const toggle = async (on) => {
    if (
      await confirmAction(
        t("Turn Bluetooth {state}? The gate restarts once (about 10 s).", {
          state: on ? t("on") : t("off"),
        }),
        { confirmLabel: on ? t("Turn on") : t("Turn off") },
      )
    )
      setBle({ deviceId: device.id, on });
  };
  return (
    <>
      <div className="group">
        <label className="set-row">
          <span className="alarm-text">
            <span>{t("Bluetooth")}</span>
            <span className="muted small">
              {t(
                "Phone open over Bluetooth and Shelly BLU buttons. On stays on, off stays off.",
              )}{" "}
              {!canSwitch &&
                device.rules?.features?.installerNetwork &&
                t("Only the installer can change this.")}
            </span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={b.on}
            disabled={!canSwitch || isLoading || !device.online}
            onChange={(e) => toggle(e.target.checked)}
          />
        </label>
        {b.on && (
          <Row label="Advertising" hint={b.failed}>
            <span className={b.advertising ? "ok-text" : "muted"}>
              {b.advertising ? t("Phones can find the gate") : t("No")}
            </span>
          </Row>
        )}
        <Row label="Phones today">
          <span className="muted">
            {t("connected {c} · opened {o} · refused {r}", {
              c: b.today.connected,
              o: b.today.opened,
              r: b.today.refused,
            })}
          </span>
        </Row>
      </div>
      {error && (
        <p className="error group-foot" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
      <h3 className="group-title">{t("Phones")}</h3>
      {b.phones.length ? (
        <ul className="group" role="list">
          {b.phones.map((p, i) => (
            <li key={i} className="set-row">
              <span className="alarm-text">
                <span>{p.name || t("Unknown")}</span>
                <span className={`small ${p.opened ? "ok-text" : "error"}`}>
                  {p.opened
                    ? t("Opened")
                    : t("Refused: {why}", { why: p.reason ?? "—" })}
                </span>
              </span>
              <span className="muted small">{when(p.at)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted group-foot">{t("No phone has tried yet.")}</p>
      )}
      <p className="group-foot">
        {t(
          "Phones get access from the app: add the resident there. Phones don't pair with the gate.",
        )}
      </p>
      {/* Installers and admins have their own section for these. */}
      {device.role !== "INSTALLER" && !device.adminView && (
        <BluButtons device={device} />
      )}
    </>
  );
}

function Time({ tm }) {
  const t = useT();
  return (
    <>
      <div className="group">
        <Row label="Gate time">
          <span className="muted">{when(tm.now)}</span>
        </Row>
        <Row label="Clock">
          <span className={tm.clock === "synced" ? "ok-text" : "warn-text"}>
            {tm.clock === "synced"
              ? t("Synced from the internet")
              : tm.clock === "estimated"
                ? t("Estimated")
                : t("Not set")}
          </span>
        </Row>
        <Row label="Time zone" hint={tm.tz}>
          <span className="muted">
            {utc(tm.utcOffsetMin)}
            {tm.dst ? ` · ${t("summer time")}` : ""}
          </span>
        </Row>
      </div>
      <p className="group-foot">{t("The time zone is set in the firmware.")}</p>
    </>
  );
}

export default function SystemSection({ device, section }) {
  const t = useT();
  const { data, error, isFetching } = useGetDeviceSystemQuery(device.id, {
    skip: !device.online,
    refetchOnMountOrArgChange: true,
  });
  if (!device.online)
    return (
      <p className="group-foot">
        {t("This gate is offline. These show when it is back.")}
      </p>
    );
  if (error)
    return (
      <p className="error group-foot" role="alert">
        {t(errorMessage(error))}
      </p>
    );
  if (!data)
    return (
      <p className="muted group-foot" role="status">
        {isFetching ? t("Loading…") : ""}
      </p>
    );
  const part = {
    network: data.network,
    bluetooth: data.bluetooth,
    time: data.time,
  }[section];
  if (!part)
    return (
      <p className="muted group-foot">
        {t("This gate's firmware doesn't show this yet. Update it to v29.1.")}
      </p>
    );
  return (
    <section className="group-form">
      {section === "network" && <Network device={device} n={part} />}
      {section === "bluetooth" && <Bluetooth device={device} b={part} />}
      {section === "time" && <Time tm={part} />}
    </section>
  );
}
