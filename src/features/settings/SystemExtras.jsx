import { useState } from "react";
import {
  useSetWifiMutation,
  useRemoveWifiMutation,
  useScanWifiMutation,
  useLazyGetWifiScanQuery,
  useSetHotspotMutation,
  useGetBluButtonsQuery,
  useEditBluButtonMutation,
  useRemoveBluButtonMutation,
  useGetKeypadQuery,
  useSetRingMutation,
  useKeypadActionMutation,
  useGetDeviceSystemQuery,
} from "../gate/gateApi";
import { scopeOf, installerHere } from "../gate/can";
import {
  AddBluDialog,
  BluDeviceDialog,
  BluTestDialog,
  PRESS,
  PressDialog,
  bluKey,
} from "./BluDialogs";
import Dialog from "../../components/Dialog";
import { confirmAction } from "../../components/AskHost";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

const Err = ({ error }) => {
  const t = useT();
  return error ? (
    <p className="error" role="alert">
      {t(errorMessage(error))}
    </p>
  ) : null;
};
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const randomPw = (n = 10) => {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const v = crypto.getRandomValues(new Uint32Array(n));
  return [...v].map((x) => abc[x % abc.length]).join("");
};

export function WifiDialog({ device, slot, ssid = "", onClose }) {
  const t = useT();
  const [save, state] = useSetWifiMutation();
  const [f, setF] = useState({
    ssid,
    password: "",
    staticIp: false,
    ip: "",
    gateway: "",
    mask: "255.255.255.0",
    dns: "",
  });
  const set = (k) => (e) =>
    setF({
      ...f,
      [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value,
    });
  const submit = async (e) => {
    e.preventDefault();
    const body = { ssid: f.ssid.trim(), staticIp: f.staticIp };
    if (f.password) body.password = f.password;
    if (f.staticIp)
      Object.assign(body, {
        ip: f.ip,
        gateway: f.gateway,
        mask: f.mask,
        dns: f.dns,
      });
    try {
      await save({ deviceId: device.id, slot, ...body }).unwrap();
      onClose(true);
    } catch {
      /* shown below */
    }
  };
  return (
    <Dialog
      open
      title={t("WiFi network {n}", { n: slot + 1 })}
      onClose={() => onClose()}
    >
      <form className="stack" onSubmit={submit}>
        <label className="field">
          {t("Network name")}
          <input
            value={f.ssid}
            onChange={set("ssid")}
            required
            maxLength={32}
            autoComplete="off"
          />
        </label>
        <label className="field">
          {t("Password")}
          <input
            type="password"
            value={f.password}
            onChange={set("password")}
            minLength={8}
            maxLength={63}
            autoComplete="new-password"
          />
          <span className="hint">
            {t("Leave empty to keep the saved password.")}
          </span>
        </label>
        <label className="set-row">
          <span>{t("Fixed IP address")}</span>
          <input
            type="checkbox"
            className="switch"
            checked={f.staticIp}
            onChange={set("staticIp")}
          />
        </label>
        {f.staticIp &&
          [
            ["ip", "IP address", "192.168.1.50"],
            ["gateway", "Gateway", "192.168.1.1"],
            ["mask", "Mask", "255.255.255.0"],
            ["dns", "DNS (empty = gateway)", ""],
          ].map(([k, label, ph]) => (
            <label key={k} className="field">
              {t(label)}
              <input
                value={f[k]}
                onChange={set(k)}
                placeholder={ph}
                required={k !== "dns"}
                inputMode="decimal"
              />
            </label>
          ))}
        <p className="hint">
          {t(
            "The gate restarts to use it. A wrong network cuts it off until someone fixes it on site.",
          )}
        </p>
        <Err error={state.error} />
        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => onClose()}
          >
            {t("Cancel")}
          </button>
          <button className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? t("Saving…") : t("Save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const signalText = (dbm) =>
  dbm == null
    ? "Connected"
    : dbm >= -67
      ? "Connected, good signal"
      : dbm >= -75
        ? "Connected, fair signal"
        : "Connected, weak signal";

export function WifiActions({ device, networks, now }) {
  const t = useT();
  const [editing, setEditing] = useState(null);
  const [remove, removeState] = useRemoveWifiMutation();
  const [scan, scanState] = useScanWifiMutation();
  const [readScan, { data: found, isFetching }] = useLazyGetWifiScanQuery();
  const [done, setDone] = useState(null);
  const inUse = (n) => now.connected && !!n.ssid && n.ssid === now.ssid;
  const canChange = scopeOf(device, "restart") === "all";

  const startScan = async () => {
    try {
      await scan(device.id).unwrap();
      for (let i = 0; i < 6; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const r = await readScan(device.id).unwrap();
        if (r.networks.length && !/^Scanning/i.test(r.message ?? "")) break;
      }
    } catch {
      /* shown below */
    }
  };
  const drop = async (slot) => {
    if (
      await confirmAction(
        t("Remove network {n}? The gate restarts.", { n: slot + 1 }),
        {
          confirmLabel: t("Remove"),
          danger: true,
        },
      )
    )
      remove({ deviceId: device.id, slot })
        .unwrap()
        .then(
          () => setDone(t("Removed - restarting")),
          () => {},
        );
  };
  return (
    <>
      {networks.map((n, i) => (
        <div key={i} className="set-row">
          <span className="alarm-text">
            <span>{n.ssid ?? t(i ? "Second network" : "First network")}</span>
            <span className="muted small">
              {!n.ssid
                ? t("Not set")
                : inUse(n)
                  ? [t(signalText(now.signal)), canChange && now.ip]
                      .filter(Boolean)
                      .join(" · ")
                  : t("Saved")}
            </span>
          </span>
          {inUse(n) && <span className="pill pill-gate">{t("In use")}</span>}
          {canChange && (
            <span className="row-actions">
              <button
                type="button"
                className="btn btn-sm btn-outline"
                aria-label={
                  n.ssid
                    ? t("Change network {n}", { n: i + 1 })
                    : t("Set network {n}", { n: i + 1 })
                }
                onClick={() => setEditing({ slot: i, ssid: n.ssid ?? "" })}
              >
                {n.ssid ? t("Change") : t("Set")}
              </button>
              {n.ssid && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline danger"
                  aria-label={t("Remove network {n}", { n: i + 1 })}
                  onClick={() => drop(i)}
                >
                  {t("Remove")}
                </button>
              )}
            </span>
          )}
        </div>
      ))}
      {canChange && (
        <div className="set-row">
          <span>{t("Networks nearby")}</span>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={startScan}
            disabled={scanState.isLoading || isFetching}
          >
            {scanState.isLoading || isFetching ? t("Scanning…") : t("Scan")}
          </button>
        </div>
      )}
      <Err error={scanState.error || removeState.error} />
      {done && (
        <p className="ok-text" role="status">
          {done}
        </p>
      )}
      {found?.networks?.length > 0 && (
        <ul className="bare-list" role="list" aria-label={t("Networks nearby")}>
          {[...found.networks]
            .sort((a, b) => (b.signal ?? -999) - (a.signal ?? -999))
            .map((n) => (
              <li key={n.ssid} className="set-row">
                <span className="alarm-text">
                  <span>{n.ssid || t("Hidden network")}</span>
                  <span className="muted small">
                    {n.signal} dBm ·{" "}
                    {n.locked ? t("Needs a password") : t("Open network")}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => setEditing({ slot: 0, ssid: n.ssid })}
                >
                  {t("Use")}
                </button>
              </li>
            ))}
        </ul>
      )}
      {editing && (
        <WifiDialog
          device={device}
          slot={editing.slot}
          ssid={editing.ssid}
          onClose={(saved) => {
            setEditing(null);
            if (saved) setDone(t("Saved - restarting"));
          }}
        />
      )}
    </>
  );
}

export function HotspotActions({ device, hotspot }) {
  const t = useT();
  const [save, state] = useSetHotspotMutation();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [done, setDone] = useState(null);
  const canChange = scopeOf(device, "restart") === "all";
  const toggle = (on) =>
    save({ deviceId: device.id, on })
      .unwrap()
      .then(
        () => setDone(t("Saved - used after a restart")),
        () => {},
      );
  const submit = async (e) => {
    e.preventDefault();
    try {
      await save({ deviceId: device.id, password: pw }).unwrap();
      setOpen(false);
      setPw("");
      setDone(t("Saved - used after a restart"));
    } catch {
      /* shown in the dialog */
    }
  };
  return (
    <>
      <div className="group">
        <label className="set-row">
          <span className="alarm-text">
            <span>{t("Hotspot")}</span>
            <span className="muted small">
              {hotspot.active
                ? t("Open now")
                : hotspot.on
                  ? t("On standby: opens when the WiFi is lost")
                  : t(
                      "Off: opens only from the Shelly button or with no WiFi at all",
                    )}
            </span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={hotspot.on}
            disabled={!canChange || state.isLoading}
            onChange={(e) => toggle(e.target.checked)}
          />
        </label>
        {canChange && (
          <div className="set-row">
            <span>{t("Password")}</span>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              aria-label={t("Change hotspot password")}
              onClick={() => setOpen(true)}
            >
              {t("Change")}
            </button>
          </div>
        )}
      </div>
      {!open && <Err error={state.error} />}
      {done && (
        <p className="ok-text group-foot" role="status">
          {done}
        </p>
      )}
      <Dialog
        open={open}
        title={t("Hotspot password")}
        onClose={() => setOpen(false)}
      >
        <form className="stack" onSubmit={submit}>
          <label className="field">
            {t("New password (8 to 63 characters, empty = the page password)")}
            <input
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              minLength={8}
              maxLength={63}
              autoComplete="off"
              className="mono"
            />
            <span className="hint">
              {t("Not 12345678 or anything as easy.")}
            </span>
          </label>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setPw(randomPw())}
          >
            {t("Generate")}
          </button>
          <Err error={state.error} />
          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setOpen(false)}
            >
              {t("Cancel")}
            </button>
            <button className="btn btn-primary" disabled={state.isLoading}>
              {state.isLoading ? t("Saving…") : t("Save")}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

function BluDialog({ device, button, onClose }) {
  const t = useT();
  const [save, state] = useEditBluButtonMutation();
  const [name, setName] = useState(button.name);
  const [blocked, setBlocked] = useState(button.blocked);
  const submit = async (e) => {
    e.preventDefault();
    try {
      await save({
        deviceId: device.id,
        id: button.id,
        name: name.trim(),
        residentId: button.residentId ?? 0,
        blocked,
        key: bluKey(button),
      }).unwrap();
      onClose();
    } catch {
      /* shown below */
    }
  };
  return (
    <Dialog open title={t("BLU button")} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label className="field">
          {t("Name")}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={20}
          />
        </label>
        <label className="set-row">
          <span>{t("Allowed (off = blocked)")}</span>
          <input
            type="checkbox"
            className="switch"
            checked={!blocked}
            onChange={(e) => setBlocked(!e.target.checked)}
          />
        </label>
        <Err error={state.error} />
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? t("Saving…") : t("Save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function BluButtons({ device, installer = false, title = !installer }) {
  const t = useT();
  const {
    data = [],
    error,
    isLoading,
    refetch,
  } = useGetBluButtonsQuery(device.id, {
    skip: !device.online,
    refetchOnMountOrArgChange: true,
  });
  const [edit, editState] = useEditBluButtonMutation();
  const [remove, removeState] = useRemoveBluButtonMutation();
  const [dialog, setDialog] = useState(null);
  const canBlock = scopeOf(device, "blockResidents") === "all";
  if (data === null) return null;
  const canEdit = installer && scopeOf(device, "lockSettings") === "all";
  const newer = !!device.rules?.features?.bluAdd;
  const closeDialog = () => setDialog(null);
  const act = (what, b, label) => (
    <button
      type="button"
      className="btn btn-sm btn-outline"
      onClick={() => setDialog({ what, b })}
    >
      {t(label)}
    </button>
  );
  const drop = async (b) => {
    if (
      await confirmAction(
        t(
          "Remove {name}? It stops opening at once. To use it again, add it again on site.",
          { name: b.name },
        ),
        {
          confirmLabel: t("Remove"),
          danger: true,
        },
      )
    )
      remove({ deviceId: device.id, id: b.id, key: bluKey(b) });
  };
  return (
    <>
      {title && (
        <h3 className="group-title">{t("Buttons and door sensors")}</h3>
      )}
      {isLoading && <p className="muted group-foot">{t("Loading…")}</p>}
      <Err error={error || editState.error || removeState.error} />
      {data.length ? (
        <ul className="group" role="list">
          {data.map((b) => (
            <li key={b.id} className="set-row">
              <span className="alarm-text">
                <span>
                  {b.name}
                  {b.kind === "door" && (
                    <span className="muted"> · {t("Door sensor")}</span>
                  )}
                  {b.resident ? (
                    <span className="muted"> · {b.resident}</span>
                  ) : b.flat ? (
                    <span className="muted">
                      {" "}
                      · {t("Flat {flat}", { flat: b.flat })}
                    </span>
                  ) : null}
                </span>
                <span className="muted small">
                  {[
                    b.blocked ? t("Blocked") : null,
                    b.plain ? t("Not encrypted") : null,
                    b.unreadable
                      ? t("Heard, but the gate can't read it")
                      : null,
                    b.kind !== "door" && PRESS[b.press]
                      ? t(PRESS[b.press])
                      : null,
                    b.battery != null
                      ? t("battery {n}%", { n: b.battery })
                      : null,
                    b.signal != null ? `${b.signal} dBm` : null,
                    b.lastHeardSec != null
                      ? t("{s} s ago", { s: b.lastHeardSec })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="row-actions wrap">
                {newer &&
                  b.kind !== "door" &&
                  (canEdit || canBlock) &&
                  act("press", b, "Press")}
                {newer &&
                  b.kind !== "door" &&
                  canEdit &&
                  act("test", b, "Test")}
                {canEdit && act("edit", b, "Edit")}
                {newer && canEdit && act("device", b, "More")}
                {canEdit && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline danger"
                    onClick={() => drop(b)}
                  >
                    {t("Remove")}
                  </button>
                )}
                {!canEdit && canBlock && b.kind !== "door" && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    disabled={editState.isLoading}
                    onClick={() =>
                      edit({
                        deviceId: device.id,
                        id: b.id,
                        blocked: !b.blocked,
                        key: bluKey(b),
                      })
                    }
                  >
                    {b.blocked ? t("Unblock") : t("Block")}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        !isLoading &&
        !error && (
          <p className="muted group-foot">
            {t("No buttons or door sensors yet.")}
          </p>
        )
      )}
      {canEdit && newer && (
        <div>
          <button
            type="button"
            className="btn btn-soft"
            disabled={!device.online}
            onClick={() => setDialog({ what: "add" })}
          >
            {t("+ Add button or door sensor")}
          </button>
        </div>
      )}
      <p className="group-foot">
        {t(
          canEdit && newer
            ? "Every BLU button opens the gate. To add one, stand at the gate with it."
            : "Every BLU button opens the gate. The installer adds new ones at the gate.",
        )}
      </p>
      {dialog?.what === "edit" && (
        <BluDialog device={device} button={dialog.b} onClose={closeDialog} />
      )}
      {dialog?.what === "device" && (
        <BluDeviceDialog
          device={device}
          button={dialog.b}
          onClose={closeDialog}
        />
      )}
      {dialog?.what === "press" && (
        <PressDialog device={device} button={dialog.b} onClose={closeDialog} />
      )}
      {dialog?.what === "test" && (
        <BluTestDialog
          device={device}
          button={dialog.b}
          onClose={closeDialog}
        />
      )}
      {dialog?.what === "add" && (
        <AddBluDialog
          device={device}
          onClose={() => {
            closeDialog();
            refetch();
          }}
        />
      )}
    </>
  );
}

export function KeypadTools({ device }) {
  const t = useT();
  const allowed =
    scopeOf(device, "installerMode") === "all" &&
    (!device.rules?.features?.installerSettings || installerHere(device));
  const { data, error } = useGetKeypadQuery(device.id, {
    skip: !device.online || !allowed || !device.rules?.features?.network,
    refetchOnMountOrArgChange: true,
  });
  const [setRing, ringState] = useSetRingMutation();
  const [act, actState] = useKeypadActionMutation();
  const [pattern, setPattern] = useState(null);
  const [done, setDone] = useState(null);
  if (!allowed || !device.rules?.features?.network || !device.online)
    return null;
  const run = (action, body, msg) =>
    act({ deviceId: device.id, action, ...body })
      .unwrap()
      .then(
        () => setDone(t(msg)),
        () => {},
      );
  const ring = data?.ring;
  return (
    <>
      <h3 className="group-title">{t("Keypad tools")}</h3>
      <Err error={error || actState.error} />
      {data && (
        <div className="group">
          <div className="set-row">
            <span className="alarm-text">
              <span>{t("Test keypad")}</span>
              <span className="muted small">
                {t("Light (green, red), then a beep")}
              </span>
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => run("test", {}, "Watch the keypad")}
            >
              {t("Test keypad")}
            </button>
          </div>
          {device.rules.features.installerCodes && (
            <div className="set-row">
              <span className="alarm-text">
                <span>{t("Test alarm sound")}</span>
                <span className="muted small">
                  {t("Sounds on the keypad for 5 seconds")}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => run("alarm-test", {}, "Listen to the keypad")}
              >
                {t("Test alarm")}
              </button>
            </div>
          )}
          <div className="set-row">
            <span>{t("Wrong PINs lock")}</span>
            {data.keypadLockSec > 0 ? (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => run("unlock", {}, "Unlocked")}
              >
                {t("Unlock ({left} left)", { left: mmss(data.keypadLockSec) })}
              </button>
            ) : (
              <span className="muted">{t("Not locked")}</span>
            )}
          </div>
          <div className="set-row">
            <span className="alarm-text">
              <span>{t("Installer mode")}</span>
              <span className="muted small">
                {t(
                  "Pauses door, tamper and keypad alarms for 10 min while working on the gate",
                )}
              </span>
            </span>
            {data.installerModeSec > 0 ? (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => run("installer-mode", { on: false }, "Stopped")}
              >
                {t("Stop ({left} left)", { left: mmss(data.installerModeSec) })}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() =>
                  run(
                    "installer-mode",
                    { on: true },
                    "Installer mode on for 10 min",
                  )
                }
              >
                {t("Start (10 min)")}
              </button>
            )}
          </div>
        </div>
      )}
      {done && (
        <p className="ok-text group-foot" role="status">
          {done}
        </p>
      )}
      {ring && (
        <>
          <h3 className="group-title">{t("Call ring")}</h3>
          <div className="group">
            <label className="set-row">
              <span>
                {t("Ring on the keypad while a visitor calls a flat")}
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={ring.on}
                onChange={(e) =>
                  setRing({ deviceId: device.id, on: e.target.checked })
                }
              />
            </label>
            <label className="set-row">
              <span>{t("Ring length (5 to 120 s)")}</span>
              <input
                type="number"
                min={5}
                max={120}
                defaultValue={ring.seconds}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (v >= 5 && v <= 120 && v !== ring.seconds)
                    setRing({ deviceId: device.id, seconds: v });
                }}
              />
            </label>
            <label className="set-row">
              <span>{t("Pattern (on/off in ms)")}</span>
              <input
                className="mono pattern-input"
                value={pattern ?? ring.pattern}
                onChange={(e) => setPattern(e.target.value)}
                onBlur={() => {
                  const v = pattern?.replace(/\s+/g, "");
                  if (v && v !== ring.pattern)
                    setRing({ deviceId: device.id, pattern: v })
                      .unwrap()
                      .then(
                        () => setPattern(null),
                        () => {},
                      );
                }}
              />
            </label>
          </div>
          <Err error={ringState.error} />
        </>
      )}
    </>
  );
}

export function Health({ device }) {
  const t = useT();
  const { data } = useGetDeviceSystemQuery(device.id, {
    skip: !device.online || !device.rules?.features?.network,
  });
  const h = data?.health;
  if (!h) return null;
  const up =
    h.upSec != null
      ? t("{h} h {m} min", {
          h: Math.floor(h.upSec / 3600),
          m: Math.floor((h.upSec % 3600) / 60),
        })
      : "—";
  const rows = [
    ["Model", h.model],
    ["Build", h.build],
    [
      "Running for",
      up,
      h.lastRestart && t("Last start: {why}", { why: h.lastRestart }),
    ],
    [
      "Memory",
      h.freeKb != null
        ? t("{free} KB free · lowest {low} KB", {
            free: h.freeKb,
            low: h.lowestKb,
          })
        : null,
    ],
    ["Temperature", h.temperature != null ? `${h.temperature} °C` : null],
    [
      "Storage",
      h.storagePct != null
        ? t(
            "{pct}% used · Residents {r} / {rm} · Codes {c} / {cm} · log {l} of {lm}",
            {
              pct: h.storagePct,
              r: h.residents,
              rm: h.maxResidents,
              c: h.codes,
              cm: h.maxCodes,
              l: h.logs,
              lm: h.maxLogs,
            },
          )
        : null,
    ],
  ].filter((r) => r[1]);
  return (
    <>
      <h3 className="group-title">{t("Info and health")}</h3>
      <div className="group">
        {rows.map(([k, v, hint]) => (
          <div key={k} className="set-row">
            <span className="alarm-text">
              <span>{t(k)}</span>
              {hint && <span className="muted small">{hint}</span>}
            </span>
            <span className="muted small">{v}</span>
          </div>
        ))}
      </div>
    </>
  );
}
