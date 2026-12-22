import { Link } from "react-router";
import { useOpenDeviceMutation } from "../devices/devicesApi";
import { errorMessage } from "../../app/api";
import DoorPicture from "../../components/DoorPicture";
import {
  DOOR_UNKNOWN,
  useLook,
  eventText,
  openMinutes,
} from "../devices/statusLook";
import { useT } from "../../i18n";
import OpenControl from "../../components/OpenControl";
import { useTamperOkMutation } from "./gateApi";
import { confirmAction } from "../../components/AskHost";
import { canDo } from "./can";
import { canUseBle } from "./useBleSession";

const CLOUD_ICON = "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z";
const BLE_ICON = "m7 7 10 10-5 5V2l5 5L7 17";
const ROUTES = [
  ["cloud", "Cloud", CLOUD_ICON],
  ["bluetooth", "Bluetooth", BLE_ICON],
  [
    "local",
    "Local",
    "M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0M12 19.5h.01",
  ],
];

const serverRoute = (device) =>
  device.gateId && !device.lan ? "cloud" : "local";

export const routeFor = (device, ble, chosen) =>
  chosen ??
  (ble.state !== "off" || (device.status === "offline" && canUseBle(device))
    ? "bluetooth"
    : serverRoute(device));

function RoutePicker({ device, ble, route, onRoute }) {
  const t = useT();
  const usable = (id) =>
    id === "bluetooth" ? canUseBle(device) : id === serverRoute(device);
  return (
    <label className="route-picker" title={t("Connection")}>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={ROUTES.find(([id]) => id === route)[2]} />
      </svg>
      <select
        aria-label={t("Connection")}
        value={route}
        disabled={ble.busy}
        onChange={(e) => {
          if (e.target.value === "bluetooth") ble.connect();
          else ble.close();
          onRoute(e.target.value);
        }}
      >
        {ROUTES.map(([id, name]) => (
          <option key={id} value={id} disabled={!usable(id)}>
            {usable(id)
              ? t(name)
              : t("{name} (not available)", { name: t(name) })}
          </option>
        ))}
      </select>
    </label>
  );
}

export function GateWarnings({ device }) {
  const t = useT();
  const [tamperOk, { isLoading, error }] = useTamperOkMutation();
  const tampered = device.tamper?.active && canDo(device, "handleAlarms");
  const clockOff = device.clock === "unknown" || device.clock === "estimated";
  if (!tampered && !device.installerDefault && !device.doorFault && !clockOff)
    return null;
  return (
    <div className="stack">
      {tampered && (
        <div className="banner banner-danger" role="alert">
          <span>
            <strong>{t("Keypad tampered")}</strong>{" "}
            {t(
              "The keypad was taken off the wall or opened. The alarm stays on until someone checks it.",
            )}
          </span>
          {error && (
            <span className="error small">{t(errorMessage(error))}</span>
          )}
          <button
            className="btn btn-sm btn-outline"
            disabled={isLoading}
            onClick={async () =>
              (await confirmAction(
                t(
                  "Did someone check the keypad at {name}? This turns the tamper alarm off.",
                  { name: device.name },
                ),
                {
                  confirmLabel: t("Keypad checked"),
                },
              )) && tamperOk(device.id)
            }
          >
            {t("Keypad checked")}
          </button>
        </div>
      )}
      {device.doorFault && (
        <div className="banner banner-warn" role="note">
          <span>
            <strong>{t("Door sensor not reading")}</strong>{" "}
            {t(
              "The gate is set to have a door sensor, but it gives no reading. Door alarms can't work until it is checked.",
            )}
          </span>
        </div>
      )}
      {clockOff && (
        <div className="banner banner-warn" role="note">
          <span>
            <strong>{t("Gate clock not synced")}</strong>{" "}
            {t(
              device.clock === "unknown"
                ? "The gate has no time yet, so history times are missing. It sets its clock when it reaches the internet."
                : "The gate restarted without internet and is estimating the time. History times may be a little off.",
            )}
          </span>
        </div>
      )}
      {device.installerDefault && (
        <div className="banner banner-warn" role="note">
          <span>
            {t(
              "The installer code is still the factory default. Change it on the gate's dashboard.",
            )}
          </span>
        </div>
      )}
    </div>
  );
}

const TITLE = {
  closed: "Closed",
  open: "Open",
  unlocked: "Unlocked",
  offline: "Offline",
  unknown: "Checking…",
};

const STATE_TEXT = {
  on: "On",
  wait: "Checking…",
  off: "Off",
  bad: "Tamper",
  unknown: "Unknown",
};
const KEYPAD_TEXT = {
  on: "Online",
  off: "Offline",
  bad: "Tamper",
  unknown: "Unknown",
};

export function StatusIcons({ device }) {
  const t = useT();
  if (device.role === "MEMBER") return null;
  const noData = (state) =>
    device.status === "offline" || (device.status === "unknown" && !state);
  const features = device.rules?.features;
  const cloud = noData(device.cloud)
    ? features?.cloudLink && "unknown"
    : device.cloud
      ? device.cloud.connected
        ? "on"
        : device.cloud.on
          ? "wait"
          : "off"
      : null;
  const ble = noData(device.ble)
    ? features?.ble && "unknown"
    : device.ble
      ? device.ble.mode === "on"
        ? "on"
        : device.ble.mode === "trial"
          ? "wait"
          : "off"
      : null;
  const keypad = noData(device.keypad)
    ? "unknown"
    : device.keypad
      ? device.keypad.tamper
        ? "bad"
        : device.keypad.online
          ? "on"
          : "off"
      : null;
  const items = [
    [
      "Keypad",
      keypad,
      "M5 4h14v16H5zM9 8h.01M12 8h.01M15 8h.01M9 12h.01M12 12h.01M15 12h.01M9 16h6",
      KEYPAD_TEXT,
    ],
    ["Cloud", cloud, CLOUD_ICON],
    ["Bluetooth", ble, BLE_ICON],
  ].filter(([, s]) => s);
  if (!items.length) return null;
  return (
    <ul className="status-tiles" role="list" aria-label={t("Connections")}>
      {items.map(([name, s, d, text = STATE_TEXT]) => (
        <li
          key={name}
          className={`status-tile tile-${s}`}
          title={`${t(name)}: ${t(text[s])}`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={d} />
          </svg>
          <span className="sr-only">
            {t(name)} {t(text[s])}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function GateHeader({ device, ble, route, onRoute }) {
  const t = useT();
  return (
    <div className="gate-head">
      <Link to="/" className="back-text">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 6-6 6 6 6" />
        </svg>
        {t("Devices")}
      </Link>
      <div className="gate-title">
        <h1>{device.name}</h1>
        <div className="gate-links">
          <RoutePicker
            device={device}
            ble={ble}
            route={route}
            onRoute={onRoute}
          />
          <StatusIcons device={device} />
        </div>
      </div>
      <span className="muted">
        {[
          device.location?.name,
          device.viaBluetooth
            ? t("via Bluetooth")
            : t(device.status === "offline" ? "offline" : "online"),
          !device.viaBluetooth && device.linked && t("cloud link"),
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </div>
  );
}

export default function StatusCard({ device, ble = {}, route }) {
  const [cloudOpen, { isLoading, error: cloudError }] = useOpenDeviceMutation();
  const via = device.viaBluetooth;
  const overBle = route === "bluetooth";
  const connecting = ble.state === "connecting";
  const busy = ble.busy || connecting || isLoading;
  const noStatus = overBle && !via && device.status === "unknown";
  const error = overBle ? null : cloudError;
  const said = ble.said;
  const open = () => (overBle ? ble.open() : cloudOpen(device.id));
  const offline = device.status === "offline" && !overBle;
  const look = useLook(device);
  const t = useT();
  const minutes = openMinutes(device);
  const title = t(
    connecting
      ? "Connecting…"
      : noStatus
        ? "Not connected"
        : device.status === "unknown" && device.doorNote
          ? DOOR_UNKNOWN
          : minutes
            ? "Open for {n} min"
            : (TITLE[device.status] ?? "Checking…"),
    { n: minutes },
  );
  const event = eventText(device, t);
  return (
    <div className="status-card">
      <div
        className={`door-frame tone-door-${look.tone}`}
        role="img"
        aria-label={t(look.label)}
      >
        <DoorPicture open={look.openIcon} size={112} />
      </div>
      <div className="status-card-text" aria-live="polite">
        <span className="status-title">{title}</span>
        {!connecting && !noStatus && event !== title && (
          <span className="muted">{event}</span>
        )}
        {device.linkError && !overBle && (
          <span className="error small" role="alert">
            {t(device.linkError)}
          </span>
        )}
        {device.ringing && (
          <span className="small">
            {t("The keypad is ringing for a visitor")}
          </span>
        )}
        {via && device.gateOffline && (
          <span className="small">
            {t("The gate is offline, using Bluetooth")}
          </span>
        )}
        {device.doorNote && device.status !== "unknown" && (
          <span className="small">{t(device.doorNote)}</span>
        )}
        {via && device.alarms > 0 && canDo(device, "handleAlarms") && (
          <span className="error small">
            {t("Alarms waiting: {n}", { n: device.alarms })}
          </span>
        )}
        {said && (
          <span
            className={said.bad ? "error" : "ok-text"}
            role={said.bad ? "alert" : "status"}
          >
            {said.text}
          </span>
        )}
        {error && (
          <span className="error" role="alert">
            {t(errorMessage(error, "Could not open"))}
          </span>
        )}
        {overBle && ble.state === "off" && !ble.once && !ble.busy && (
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={ble.connect}
          >
            {t("Connect")}
          </button>
        )}
      </div>
      <OpenControl
        name={device.name}
        disabled={offline}
        busy={busy}
        onOpen={open}
        tapButton={
          <button
            className="btn btn-primary open-wide"
            aria-label={t("Open {name}", { name: device.name })}
            disabled={offline || busy}
            onClick={open}
          >
            {ble.busy || isLoading ? t("Opening…") : t("Open")}
          </button>
        }
      />
    </div>
  );
}
