import { useEffect, useRef, useState } from "react";
import {
  useGetDeviceSettingsQuery,
  useLazyGetBackupQuery,
  useSwitchToAppLoginMutation,
  useUpdateDeviceMutation,
  useUpdateDeviceSettingsMutation,
  useRestartDeviceMutation,
} from "../gate/gateApi";
import { scopeOf, canDo, installerHere as isInstallerHere } from "../gate/can";
import {
  useGetDevicesQuery,
  useGetLocationsQuery,
} from "../devices/devicesApi";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";
import { confirmAction, promptText } from "../../components/AskHost";

const ALARMS = [
  ["Wrong PINs", "Wrong PINs in a row", "", [1, 50]],
  ["Door left open", "Door open longer than", "min", [1, 240]],
  ["Forced door", "Door opened with no allowed entry just before"],
  ["Tamper", "Keypad taken off the wall or opened"],
  ["Keypad offline", "Keypad not answering for", "s", [10, 3600]],
  ["Restart", "Gate restarted or power came back"],
  ["Exit button stuck", "Exit input held on for", "s", [5, 3600]],
  ["Refused code", "Blocked, expired or already used code tried"],
  ["Duress PIN", "A duress PIN was used (gate opens, silent alarm)"],
  ["Clock not set", "Clock still not set after", "min", [1, 1440]],
  ["Storage almost full", "Storage above", "%", [50, 100]],
  ["Board too hot", "Board temperature above", "°C", [40, 120]],
  [
    "Unlocked, nobody entered",
    "Unlocked but the door not used within",
    "s",
    [10, 600],
  ],
  [
    "Door sensor not heard",
    "Nothing from the door sensor for",
    "min",
    [5, 1440],
  ],
];
const KEYS = [
  "keyUse",
  "exitMinMs",
  "exitPulseMs",
  "lockAfter",
  "lockFirstMin",
  "lockMaxMin",
  "minPin",
  "exitOpens",
  "exitWaitMs",
  "keypadAlarmSec",
  "quietOn",
  "quietFrom",
  "quietTo",
  "duressReverse",
  "pulseMs",
  "doorSensor",
  "latchOn",
  "latchS",
  "doorSource",
  "doorTilt",
  "keypadInstalled",
  "bluSignal",
];

function AppLoginRow({ device }) {
  const t = useT();
  const [switchLogin, { isLoading, error }] = useSwitchToAppLoginMutation();
  if (!(Number(device.firmware) >= 26)) return null;
  const limited = device.username === "app";
  const owner = !!device.rules?.features?.ownerLogin;
  const start = async () => {
    const password = await promptText(
      t("Password of the gate's app login (set on its Dev page)"),
      "",
      {
        title: t(owner ? "Use app login" : "Use the limited app login"),
        confirmLabel: t("Switch"),
      },
    );
    if (password) switchLogin({ deviceId: device.id, password });
  };
  return (
    <>
      <div className="set-row">
        <span>{t("App login")}</span>
        {limited ? (
          <span className="muted">{t(owner ? "On" : "Limited")}</span>
        ) : (
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={isLoading}
            onClick={start}
          >
            {isLoading
              ? t("Switching…")
              : t(owner ? "Use app login" : "Use limited login")}
          </button>
        )}
      </div>
      {error && (
        <p className="error group-foot" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
    </>
  );
}

function BackupRow({ device }) {
  const t = useT();
  const [load, { isFetching, error }] = useLazyGetBackupQuery();
  if (!device.gateId) return null;
  const canBackup =
    device.rules?.features?.backup && scopeOf(device, "backup") !== "none";
  const download = async () => {
    try {
      const data = await load(device.id).unwrap();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      a.download = `gate-backup-${device.uid ?? device.id}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      /* shown below */
    }
  };
  return (
    <>
      {canBackup && (
        <div className="set-row">
          <span>{t("Backup")}</span>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={isFetching}
            onClick={download}
          >
            {isFetching ? t("Downloading…") : t("Download")}
          </button>
        </div>
      )}
      {error && (
        <p className="error group-foot" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
    </>
  );
}

function RestartRow({ device }) {
  const t = useT();
  const [restart, { isLoading, error, isSuccess }] = useRestartDeviceMutation();
  if (!device.rules?.features?.restart || scopeOf(device, "restart") === "none")
    return null;
  const go = async () => {
    if (
      await confirmAction(
        t(
          "Restart {name}? The keypad and the app can't reach it for about a minute. The restart is written to the log.",
          { name: device.name },
        ),
        { confirmLabel: t("Restart"), danger: true },
      )
    )
      restart(device.id);
  };
  return (
    <>
      <div className="set-row">
        <span>{t("Restart gate")}</span>
        <button
          type="button"
          className="btn btn-sm btn-outline"
          disabled={isLoading || !device.online}
          onClick={go}
        >
          {isLoading ? t("Restarting…") : t("Restart")}
        </button>
      </div>
      {isSuccess && (
        <p className="ok-text group-foot" role="status">
          {t("Restart sent")}
        </p>
      )}
      {error && (
        <p className="error group-foot" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
    </>
  );
}

const toTime = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromTime = (v) => {
  const [h, m] = (v || "0:0").split(":").map(Number);
  return h * 60 + m;
};

const ALARM_KEYS = ["on", "keypad", "quiet", "limit"];

function changesBetween(base, form) {
  const out = {};
  for (const k of KEYS) if (form[k] !== base[k]) out[k] = form[k];
  const alarms = form.alarms
    .map((a, i) => {
      const c = Object.fromEntries(
        ALARM_KEYS.filter((k) => a[k] !== base.alarms[i][k]).map((k) => [
          k,
          a[k],
        ]),
      );
      return Object.keys(c).length ? { id: a.id, ...c } : null;
    })
    .filter(Boolean);
  if (alarms.length) out.alarms = alarms;
  return out;
}

const withChanges = (settings, { alarms = [], ...changes }) => ({
  ...settings,
  ...changes,
  alarms: settings.alarms.map((a) => ({
    ...a,
    ...alarms.find((x) => x.id === a.id),
  })),
});

const FORM_SECTIONS = ["keypad", "lock", "alarms"];
const SECTION_PERM = {
  keypad: "securitySettings",
  lock: "lockSettings",
  alarms: "alarmSettings",
};

export default function KeypadSettings({ device, sections }) {
  const t = useT();
  const show = (s) => sections.includes(s);
  const formShown = FORM_SECTIONS.filter(show);
  const formHere = formShown.length > 0;
  const { data: allDevices = [] } = useGetDevicesQuery(undefined, {
    skip: !!device.adminView,
  });
  const others = allDevices.filter(
    (d) =>
      d.id !== device.id &&
      d.role === device.role &&
      formShown.some((s) => scopeOf(d, SECTION_PERM[s]) === "all"),
  );
  const [copyAll, setCopyAll] = useState(false);
  const targets =
    copyAll && formHere && others.length ? [device, ...others] : [device];
  const canKeypad = canDo(
    device,
    "securitySettings",
    "alarmSettings",
    "lockSettings",
  );
  const canSec = scopeOf(device, "securitySettings") === "all";
  const canAlarm = scopeOf(device, "alarmSettings") === "all";
  const canLock = scopeOf(device, "lockSettings") === "all";
  const canBackup =
    device.rules?.features?.backup && scopeOf(device, "backup") !== "none";
  const { data: base, error: loadError } = useGetDeviceSettingsQuery(
    device.id,
    { skip: !device.online || !canKeypad },
  );
  const { data: locations = [] } = useGetLocationsQuery();
  const [updateDevice] = useUpdateDeviceMutation();
  const [update] = useUpdateDeviceSettingsMutation();
  const [name, setName] = useState(device.name);
  const [form, setForm] = useState(null);
  const [status, setStatus] = useState(null);

  const saved = useRef(null);

  useEffect(() => {
    if (!base) return;
    const before = saved.current;
    saved.current = base;
    setForm((prev) =>
      prev ? withChanges(base, changesBetween(before, prev)) : base,
    );
  }, [base]);

  const set = (k, v) => {
    setStatus(null);
    setForm({ ...form, [k]: v });
  };
  const installerFirmware = !!device.rules?.features?.installerSettings;
  const installerHere = isInstallerHere(device);
  const installerOnly = installerFirmware && !installerHere;
  const fixedSecurity = !!device.rules?.features?.fixedSecurity;
  const quietHours = !!device.rules?.features?.quietHours;
  const num = (k) => ({
    type: "number",
    required: true,
    value: form[k],
    onChange: (e) =>
      set(k, e.target.value === "" ? "" : Number(e.target.value)),
  });
  const setAlarm = (id, change) => {
    setStatus(null);
    setForm((f) => withChanges(f, { alarms: [{ id, ...change }] }));
  };

  const send = async (changes) => {
    const errors = [];
    let own = true;
    for (const d of targets) {
      try {
        await update({ deviceId: d.id, ...changes }).unwrap();
        if (d === device) saved.current = withChanges(saved.current, changes);
      } catch (err) {
        if (d === device) own = false;
        errors.push(`${d.name}: ${t(errorMessage(err))}`);
      }
    }
    return { errors, own };
  };
  const report = (errors, n = 1) =>
    setStatus(
      errors.length
        ? { errors }
        : { ok: n > 1 ? t("Saved to {n} gates", { n }) : t("Saved") },
    );
  const saveNow = async (changes, before) => {
    setStatus(null);
    setForm((f) => withChanges(f, changes));
    const { errors, own } = await send(changes);
    if (!own) setForm((f) => withChanges(f, before));
    report(errors, targets.length);
  };
  const setNow = (k, v) => saveNow({ [k]: v }, { [k]: form[k] });
  const setAlarmNow = (a, k, v) =>
    saveNow(
      { alarms: [{ id: a.id, [k]: v }] },
      { alarms: [{ id: a.id, [k]: a[k] }] },
    );
  const moveTo = async (locationId) => {
    setStatus(null);
    try {
      await updateDevice({
        deviceId: device.id,
        locationId: Number(locationId),
      }).unwrap();
      report([]);
    } catch (err) {
      report([t(errorMessage(err))]);
    }
  };

  const inQuiet = (form?.alarms ?? []).filter(
    (a) => a.quiet !== undefined && a.on && a.keypad && !a.fixed,
  );

  const save = async (e) => {
    e.preventDefault();
    const changes =
      saved.current && form ? changesBetween(saved.current, form) : {};
    const rename = name.trim() !== device.name;
    const n = Object.keys(changes).length;
    if (!n && !rename) return setStatus({ ok: t("Nothing changed") });
    if (form && form.lockMaxMin < form.lockFirstMin)
      return setStatus({
        errors: [t("Longest lock must be at least the first lock")],
      });
    setStatus({ busy: true });
    const errors = [];
    if (rename) {
      try {
        await updateDevice({ deviceId: device.id, name: name.trim() }).unwrap();
      } catch (err) {
        errors.push(t(errorMessage(err)));
      }
    }
    if (n) errors.push(...(await send(changes)).errors);
    report(errors, n ? targets.length : 1);
  };

  const typed =
    (show("device") && !device.adminView) ||
    (!!form &&
      ((show("alarms") && canAlarm) ||
        (show("lock") && canLock && !installerOnly) ||
        (show("keypad") && canSec && !fixedSecurity)));

  const row = (label, control, extra) => (
    <label className="set-row">
      <span>{t(label)}</span>
      {control}
      {extra}
    </label>
  );
  const sw = (k, label) =>
    row(
      label,
      <input
        type="checkbox"
        className="switch"
        checked={form[k]}
        onChange={(e) => setNow(k, e.target.checked)}
      />,
    );

  return (
    <form
      className="group-form"
      onSubmit={save}
      aria-label={t("Gate settings")}
    >
      {show("device") && !device.adminView && (
        <>
          <div className="group">
            {row(
              "Device name",
              <input
                value={name}
                onChange={(e) => {
                  setStatus(null);
                  setName(e.target.value);
                }}
                required
                maxLength={60}
              />,
            )}
            {row(
              "Location",
              <select
                value={device.location?.id ?? ""}
                onChange={(e) => moveTo(e.target.value)}
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>,
            )}
            {row(
              "Firmware",
              <input
                value={device.firmware ? `v${device.firmware}` : "—"}
                readOnly
                tabIndex={-1}
              />,
            )}
            {!device.gateId && <AppLoginRow device={device} />}
            <BackupRow device={device} />
            <RestartRow device={device} />
          </div>
          {canBackup && (
            <p className="group-foot">
              {t("The backup holds every PIN. Keep the file somewhere safe.")}
            </p>
          )}
          {!device.gateId && Number(device.firmware) >= 26 && (
            <p className="group-foot">
              {t(
                "With the limited login the gate refuses factory reset, restore and backup from this app.",
              )}
            </p>
          )}
        </>
      )}
      {formHere && !device.online && (
        <p className="group-foot">
          {t(
            "This gate is offline. Its keypad and alarm settings show when it is back.",
          )}
        </p>
      )}
      {formHere && loadError && (
        <p className="error group-foot" role="alert">
          {t(errorMessage(loadError))}
        </p>
      )}
      {formHere && device.online && canKeypad && !form && !loadError && (
        <p className="muted group-foot" role="status">
          {t("Loading…")}
        </p>
      )}
      {form && formHere && others.length > 0 && (
        <label className="set-row copy-all">
          <span>
            {t("Also save to my other gates ({n})", { n: others.length })}
            <span className="muted small block">
              {t("Only what you change here is copied.")}
            </span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={copyAll}
            onChange={(e) => setCopyAll(e.target.checked)}
          />
        </label>
      )}
      {form && formHere && (
        <>
          {canLock && show("lock") && (
            <>
              {(form.pulseMs !== undefined ||
                form.doorSensor !== undefined) && (
                <>
                  <h3 className="group-title">
                    {t("Gate relay and door sensor")}
                  </h3>
                  {installerHere ? (
                    <div className="group">
                      {form.latchOn !== undefined &&
                        sw("latchOn", "Latch relay mode")}
                      {form.latchOn
                        ? row(
                            "Held open for",
                            <select
                              value={form.latchS}
                              onChange={(e) =>
                                setNow("latchS", Number(e.target.value))
                              }
                            >
                              {[3, 5, 8, 10].map((n) => (
                                <option key={n} value={n}>
                                  {t("{s} s", { s: n })}
                                </option>
                              ))}
                            </select>,
                          )
                        : form.pulseMs !== undefined &&
                          row(
                            "Open pulse (ms)",
                            <input
                              {...num("pulseMs")}
                              min="100"
                              max="10000"
                              step="100"
                            />,
                          )}
                      {form.doorSensor !== undefined &&
                        sw("doorSensor", "Door sensor connected")}
                      {form.doorSource !== undefined &&
                        form.doorSensor &&
                        row(
                          "Door state comes from",
                          <select
                            value={form.doorSource}
                            onChange={(e) =>
                              setNow("doorSource", Number(e.target.value))
                            }
                          >
                            {[
                              "Wired sensor",
                              "BLU door sensor",
                              "Wired and BLU",
                            ].map((l, n) => (
                              <option key={l} value={n}>
                                {t(l)}
                              </option>
                            ))}
                          </select>,
                        )}
                      {form.doorTilt !== undefined &&
                        form.doorSensor &&
                        form.doorSource > 0 &&
                        row(
                          "Not fully closed from (degrees, 0 = off)",
                          <input {...num("doorTilt")} min="0" max="45" />,
                        )}
                      {form.keyUse !== undefined &&
                        sw("keyUse", "Will anyone open this door with a key?")}
                      {form.keypadInstalled !== undefined &&
                        sw("keypadInstalled", "Keypad installed")}
                      {form.bluSignal !== undefined &&
                        row(
                          "Weakest BLU button signal (−dBm)",
                          <input {...num("bluSignal")} min="40" max="100" />,
                        )}
                    </div>
                  ) : (
                    <div className="group">
                      {form.latchOn
                        ? row(
                            "Relay mode",
                            <input
                              value={t("Latch, held {s} s", { s: form.latchS })}
                              readOnly
                              tabIndex={-1}
                            />,
                          )
                        : form.pulseMs !== undefined &&
                          row(
                            "Open pulse",
                            <input
                              value={t("{ms} ms", { ms: form.pulseMs })}
                              readOnly
                              tabIndex={-1}
                            />,
                          )}
                      {form.doorSensor !== undefined &&
                        row(
                          "Door sensor connected",
                          <input
                            value={form.doorSensor ? t("Yes") : t("No")}
                            readOnly
                            tabIndex={-1}
                          />,
                        )}
                      {form.keyUse !== undefined &&
                        row(
                          "Will anyone open this door with a key?",
                          <input
                            value={form.keyUse ? t("Yes") : t("No")}
                            readOnly
                            tabIndex={-1}
                          />,
                        )}
                    </div>
                  )}
                  <p className="group-foot">
                    {installerHere
                      ? t("With the door sensor off, door alarms are off too.")
                      : installerOnly
                        ? t(
                            "Set by the installer. With the door sensor off, door alarms are off too.",
                          )
                        : t(
                            "Change these on the gate's own dashboard (admin login). With the door sensor off, door alarms are off too.",
                          )}
                  </p>
                </>
              )}

              <h3 className="group-title">{t("Exit button")}</h3>
              <div className="group">
                {installerOnly ? (
                  <>
                    {row(
                      "Exit button opens the gate",
                      <input
                        value={form.exitOpens ? t("Yes") : t("No")}
                        readOnly
                        tabIndex={-1}
                      />,
                    )}
                    {row(
                      "Wait between openings (ms)",
                      <input value={form.exitWaitMs} readOnly tabIndex={-1} />,
                    )}
                    {form.exitMinMs !== undefined &&
                      row(
                        "Shortest press that counts (ms)",
                        <input value={form.exitMinMs} readOnly tabIndex={-1} />,
                      )}
                    {form.exitPulseMs !== undefined &&
                      row(
                        "Exit relay time (ms)",
                        <input
                          value={form.exitPulseMs || t("Same as the lock")}
                          readOnly
                          tabIndex={-1}
                        />,
                      )}
                  </>
                ) : (
                  <>
                    {sw("exitOpens", "Exit button opens the gate")}
                    {row(
                      "Wait between openings (ms)",
                      <input
                        {...num("exitWaitMs")}
                        min="0"
                        max="60000"
                        step="100"
                      />,
                    )}
                    {form.exitMinMs !== undefined &&
                      row(
                        "Shortest press that counts (ms)",
                        <input
                          {...num("exitMinMs")}
                          min="10"
                          max="500"
                          step="5"
                        />,
                      )}
                    {form.exitPulseMs !== undefined &&
                      row(
                        "Exit relay time (ms, 0 = same as the lock)",
                        <input
                          {...num("exitPulseMs")}
                          min="0"
                          max="10000"
                          step="100"
                        />,
                      )}
                  </>
                )}
              </div>
              <p className="group-foot">
                {installerOnly
                  ? t("Set by the installer.")
                  : t("Default {ms} ms", { ms: form.exitWaitDefaultMs })}
              </p>
            </>
          )}

          {canSec && show("keypad") && (
            <>
              <h3 className="group-title">{t("Keypad security")}</h3>
              <div className="group">
                {!fixedSecurity && (
                  <>
                    {row(
                      "Lock after wrong PINs",
                      <input {...num("lockAfter")} min="0" max="20" />,
                    )}
                    {row(
                      "First lock (min)",
                      <input {...num("lockFirstMin")} min="1" max="1440" />,
                    )}
                    {row(
                      "Longest lock (min)",
                      <input {...num("lockMaxMin")} min="1" max="1440" />,
                    )}
                    {row(
                      "Shortest PIN for new PINs",
                      <select
                        value={form.minPin}
                        onChange={(e) =>
                          setNow("minPin", Number(e.target.value))
                        }
                      >
                        {[4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                          <option key={n} value={n}>
                            {t("{n} digits", { n })}
                          </option>
                        ))}
                      </select>,
                    )}
                  </>
                )}
                {form.duressReverse !== undefined &&
                  sw("duressReverse", "PIN typed backwards = duress")}
              </div>
              <p className="group-foot">
                {fixedSecurity ? (
                  t(
                    "On this firmware the keypad lock after wrong PINs and the shortest PIN are fixed. Cards and flat calls still work during a lock.",
                  )
                ) : (
                  <>
                    {t(
                      "Wrong PINs lock the keypad. Each further lock doubles the time, up to the longest lock. Cards and flat calls still work.",
                    )}{" "}
                    {t("0 = never")}
                  </>
                )}
              </p>
            </>
          )}

          {canAlarm && show("alarms") && (
            <>
              <h3 className="group-title">
                {t("Keypad alarm and quiet hours")}
              </h3>
              <div className="group">
                {row(
                  "Keypad alarm length (seconds)",
                  <input {...num("keypadAlarmSec")} min="5" max="600" />,
                )}
                {sw(
                  "quietOn",
                  quietHours
                    ? "Quiet hours"
                    : "Only raise alarms between these times",
                )}
                {row(
                  "From",
                  <input
                    type="time"
                    required
                    value={toTime(form.quietFrom)}
                    onChange={(e) => set("quietFrom", fromTime(e.target.value))}
                  />,
                )}
                {row(
                  "To",
                  <input
                    type="time"
                    required
                    value={toTime(form.quietTo)}
                    onChange={(e) => set("quietTo", fromTime(e.target.value))}
                  />,
                )}
              </div>
              <p className="group-foot">
                {t(
                  quietHours
                    ? "During quiet hours the keypad stays silent for most alarms. Forced door and keypad tamper still sound, unless changed on the gate. Every alarm still shows in the app."
                    : "Outside these times alarms only go to the history. Forced door, tamper and duress always raise an alarm.",
                )}
              </p>

              <h3 className="group-title">{t("Alarms")}</h3>
              <ul className="group" role="list">
                {form.alarms.map((a) => {
                  const [name, what, unit, range] = ALARMS[a.id] ?? [
                    `Alarm ${a.id}`,
                    "",
                  ];
                  return (
                    <li key={a.id} className="set-row alarm-row">
                      <span className="alarm-text">
                        <span>{t(name)}</span>
                        <span className="muted small">
                          {a.fixed
                            ? t(
                                "Follows the key question: on when nobody opens with a key.",
                              )
                            : t(what)}
                        </span>
                      </span>
                      {range && (
                        <span className="alarm-limit">
                          <input
                            type="number"
                            required
                            min={range[0]}
                            max={range[1]}
                            value={a.limit}
                            aria-label={t("{name} limit", { name: t(name) })}
                            onChange={(e) =>
                              setAlarm(a.id, {
                                limit:
                                  e.target.value === ""
                                    ? ""
                                    : Number(e.target.value),
                              })
                            }
                          />
                          {unit && <span className="muted small">{unit}</span>}
                        </span>
                      )}
                      <button
                        type="button"
                        className={`sound-btn${a.keypad ? " on" : ""}`}
                        aria-pressed={a.keypad}
                        aria-label={t("{name}: keypad sound", {
                          name: t(name),
                        })}
                        title={t("Keypad sound")}
                        disabled={a.fixed}
                        onClick={() => setAlarmNow(a, "keypad", !a.keypad)}
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M4 9v6h4l5 4V5L8 9H4z" />
                          {a.keypad ? (
                            <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
                          ) : (
                            <path d="m17 9 5 6M22 9l-5 6" />
                          )}
                        </svg>
                      </button>
                      <input
                        type="checkbox"
                        className="switch"
                        checked={a.on}
                        aria-label={t("{name}: on", { name: t(name) })}
                        disabled={a.fixed}
                        onChange={(e) => setAlarmNow(a, "on", e.target.checked)}
                      />
                    </li>
                  );
                })}
              </ul>
              <p className="group-foot">
                {t("The speaker button also sounds the alarm on the keypad.")}
              </p>
              {installerHere && inQuiet.length > 0 && (
                <>
                  <h3 className="group-title">
                    {t("Sound during quiet hours too")}
                  </h3>
                  <div className="group">
                    {inQuiet.map((a) => (
                      <label key={a.id} className="set-row">
                        <span>{t(ALARMS[a.id]?.[0] ?? `Alarm ${a.id}`)}</span>
                        <input
                          type="checkbox"
                          className="switch"
                          checked={a.quiet}
                          onChange={(e) =>
                            setAlarmNow(a, "quiet", e.target.checked)
                          }
                        />
                      </label>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}

      {status?.errors && (
        <ul className="error save-note" role="alert">
          {status.errors.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {status?.ok && (
        <p className="ok-text save-note" role="status">
          {status.ok}
        </p>
      )}
      {typed && (
        <button
          className="btn btn-primary btn-lg save-all"
          disabled={status?.busy}
        >
          {status?.busy
            ? t("Saving…")
            : targets.length > 1
              ? t("Save to {n} gates", { n: targets.length })
              : t("Save to {name}", { name: device.name })}
        </button>
      )}
    </form>
  );
}
