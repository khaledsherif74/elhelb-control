import { useState } from "react";
import { Link } from "react-router";
import { useOpenDeviceMutation } from "../devices/devicesApi";
import { errorMessage } from "../../app/api";
import DoorPicture from "../../components/DoorPicture";
import { useLook, eventText } from "../devices/statusLook";
import { useT } from "../../i18n";
import OpenControl from "../../components/OpenControl";
import { useTamperOkMutation, useIssuePassMutation } from "./gateApi";
import { confirmAction } from "../../components/AskHost";
import { canDo } from "./can";
import {
  bleSupported,
  openOverBluetooth,
  savedPass,
  savePass,
} from "./bleOpen";

function BluetoothOpen({ device }) {
  const t = useT();
  const [issue] = useIssuePassMutation();
  const [state, setState] = useState({
    busy: false,
    cool: false,
    text: "",
    bad: false,
  });
  if (
    device.adminView ||
    !device.gateId ||
    !device.rules?.features?.ble ||
    !bleSupported()
  )
    return null;

  const finish = (next) => {
    setState({ ...next, busy: false, cool: true });
    setTimeout(() => setState((s) => ({ ...s, cool: false })), 4000);
  };

  const go = async () => {
    setState({ busy: true, cool: false, text: "", bad: false });
    const started = Date.now();
    try {
      let p = savedPass(device.id);
      if (!p) {
        try {
          p = await issue(device.id).unwrap();
          savePass(device.id, p);
        } catch {
          throw new Error("offline");
        }
      }
      const r = await openOverBluetooth(p);
      finish({
        bad: !r.ok,
        text: r.ok
          ? t("Opened over Bluetooth")
          : t("The gate said: {reason}", { reason: r.reason }),
      });
    } catch (err) {
      const cancelled = err?.name === "NotFoundError";
      const noChooser = cancelled && Date.now() - started < 1000;
      finish({
        bad: !cancelled || noChooser,
        text: noChooser
          ? t("This browser can't show nearby gates. Use Chrome or Edge.")
          : cancelled
            ? ""
            : err.message === "offline"
              ? t("Get online once to prepare Bluetooth for this gate.")
              : t("Could not open over Bluetooth"),
      });
    }
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-outline open-wide"
        disabled={state.busy || state.cool}
        onClick={go}
      >
        {state.busy ? t("Connecting…") : t("Open over Bluetooth")}
      </button>
      {state.text && (
        <span
          className={state.bad ? "error small" : "ok-text"}
          role={state.bad ? "alert" : "status"}
        >
          {state.text}
        </span>
      )}
    </>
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

const STATE_TEXT = { on: "On", wait: "Checking…", off: "Off", bad: "Tamper" };
const KEYPAD_TEXT = { on: "Online", off: "Offline", bad: "Tamper" };

export function StatusIcons({ device }) {
  const t = useT();
  if (device.role === "MEMBER") return null;
  const cloud = device.cloud
    ? device.cloud.connected
      ? "on"
      : device.cloud.on
        ? "wait"
        : "off"
    : null;
  const ble = device.ble
    ? device.ble.mode === "on"
      ? "on"
      : device.ble.mode === "trial"
        ? "wait"
        : "off"
    : null;
  const keypad = device.keypad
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
    ["Cloud", cloud, "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"],
    ["Bluetooth", ble, "m7 7 10 10-5 5V2l5 5L7 17"],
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

export function GateHeader({ device }) {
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
        <StatusIcons device={device} />
      </div>
      <span className="muted">
        {[
          device.location?.name,
          t(device.status === "offline" ? "offline" : "online"),
          device.linked && t("cloud link"),
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </div>
  );
}

export default function StatusCard({ device }) {
  const [open, { isLoading, error }] = useOpenDeviceMutation();
  const offline = device.status === "offline";
  const look = useLook(device);
  const t = useT();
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
        <span className="status-title">
          {t(TITLE[device.status] ?? "Checking…")}
        </span>
        <span className="muted">{eventText(device, t)}</span>
        {device.ringing && (
          <span className="small">
            {t("The keypad is ringing for a visitor")}
          </span>
        )}
        {error && (
          <span className="error" role="alert">
            {t(errorMessage(error, "Could not open"))}
          </span>
        )}
      </div>
      <OpenControl
        name={device.name}
        disabled={offline}
        busy={isLoading}
        onOpen={() => open(device.id)}
        tapButton={
          <button
            className="btn btn-primary open-wide"
            aria-label={t("Open {name}", { name: device.name })}
            disabled={offline || isLoading}
            onClick={() => open(device.id)}
          >
            {offline ? t("Offline") : isLoading ? t("Opening…") : t("Open")}
          </button>
        }
      />
      <BluetoothOpen device={device} />
    </div>
  );
}
