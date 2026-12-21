import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  useAddMemberMutation,
  useGetDeviceQuery,
  useGetDeviceSettingsQuery,
  useUpdateDeviceSettingsMutation,
} from "../gate/gateApi";
import { useOpenDeviceMutation } from "../devices/devicesApi";
import AddDeviceDialog from "../devices/AddDeviceDialog";
import { errorMessage } from "../../app/api";
import { flatProps } from "../gate/ResidentDialog";
import { useT } from "../../i18n";

const STEPS = [
  "Before you start",
  "Connect to Wi-Fi",
  "Claim the gate",
  "Keypad",
  "Lock",
  "Door and exit button",
  "Alarms",
  "Summary",
  "Hand over",
];
const CLAIMED = 3; // steps from here need the claimed gate
const FORCED_DOOR = 2; // alarm id of "Door opened with no allowed entry"

const CHECKLIST = [
  "Controller (Shelly) fitted and powered",
  "Keypad wired to the controller",
  "Lock wired to the relay",
  "Door sensor fitted (if used)",
  "Exit button fitted (if used)",
  "Building Wi-Fi name and password at hand",
];

const SUMMARY = [
  ["keys", "Keypad keys beep and light"],
  ["card", "Keypad reads a card"],
  ["lock", "The lock opens"],
  ["door", "Door sensor follows the door"],
  ["exit", "Exit button opens the gate"],
  ["key", "Key question answered"],
];

const toTime = (m = 0) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromTime = (v) => {
  const [h, m] = (v || "0:0").split(":").map(Number);
  return h * 60 + m;
};

// shortcut: progress lives in this browser (localStorage), store it on the server if installers switch phones mid-install.
const saved = (id) => {
  try {
    return JSON.parse(localStorage.getItem(`install:${id}`)) ?? {};
  } catch {
    return {};
  }
};

// Pass / fail answers get green / red; choices (lock type, the key question) stay neutral.
const TONE = { Yes: "opt-yes", No: "opt-no" };

function YesNo({ label, value, onChange, options, neutral }) {
  const t = useT();
  const opts = options ?? [
    [true, "Yes"],
    [false, "No"],
  ];
  return (
    <fieldset className="yes-no">
      <legend>{t(label)}</legend>
      <div className="segmented" style={{ "--n": opts.length }}>
        {opts.map(([v, l]) => (
          <label key={String(v)} className={`segmented-item ${neutral ? "" : (TONE[l] ?? "")}`}>
            <input
              type="radio"
              checked={value === v}
              onChange={() => onChange(v)}
            />
            <span className="choice-label">{t(l)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// A fresh guide per gate, so one gate's answers never carry over to another.
export default function InstallGuide() {
  const id = Number(useParams().id) || null;
  return <Guide key={id ?? "new"} id={id} />;
}

function Guide({ id }) {
  const t = useT();
  const navigate = useNavigate();
  const { data: device } = useGetDeviceQuery(id, { skip: !id });
  const [state, setState] = useState(() =>
    id ? { step: CLAIMED, checks: {}, ...saved(id) } : { step: 0, checks: {} },
  );
  const { step, checks } = state;
  useEffect(() => {
    if (id) localStorage.setItem(`install:${id}`, JSON.stringify(state));
  }, [id, state]);
  const [handed, setHanded] = useState(false);
  const go = (n) => setState((s) => ({ ...s, step: n }));
  const check = (k, v) =>
    setState((s) => ({ ...s, checks: { ...s.checks, [k]: v } }));

  const why = {
    0: t("{n} of {total} checked", {
      n: CHECKLIST.filter((_, i) => checks[`c${i}`]).length,
      total: CHECKLIST.length,
    }),
    1: t("Tick when the gate is on the building Wi-Fi"),
    3: t("Answer both questions with Yes"),
    4: t('Test the lock, then answer "Did the lock open?" with Yes'),
    5: t("Answer each question"),
    7: t("Go back and fix each ✗ before you finish."),
  };
  const ok = {
    0: CHECKLIST.every((_, i) => checks[`c${i}`]),
    1: !!checks.wifi,
    3: checks.keys === true && checks.card === true,
    4: checks.lock === true,
    5: checks.door != null && checks.exit != null && checks.key != null,
    6: true,
    7: SUMMARY.every(([k]) => checks[k] === true || checks[k] === "none"),
  };

  return (
    <section className="stack install">
      <Link to="/" className="back-text">
        {t("My sites")}
      </Link>
      <div>
        <p className="muted small">
          {t("Step {n} of {total}", { n: step + 1, total: STEPS.length })}
          {STEPS[step + 1] &&
            ` · ${t("next: {step}", { step: t(STEPS[step + 1]) })}`}
        </p>
        <h1>{t(STEPS[step])}</h1>
        {device && <p className="muted">{device.name}</p>}
      </div>
      <ol className="install-progress" aria-label={t("Steps")}>
        {STEPS.map((s, i) => (
          <li
            key={s}
            className={i < step ? "done" : i === step ? "now" : ""}
            aria-current={i === step ? "step" : undefined}
          >
            <span className="sr-only">{t(s)}</span>
          </li>
        ))}
      </ol>
      {id && device && device.status === "offline" && step >= CLAIMED && (
        <p className="banner banner-warn" role="status">
          {t("The gate is offline. The tests need it online.")}
        </p>
      )}

      <div className="card stack">
        {step === 0 && (
          <>
            <p>{t("Check that everything is in place before you start.")}</p>
            <div className="group">
              {CHECKLIST.map((c, i) => (
                <label key={c} className="set-row check-row">
                  <input
                    type="checkbox"
                    className="tick"
                    checked={!!checks[`c${i}`]}
                    onChange={(e) => check(`c${i}`, e.target.checked)}
                  />
                  <span>{t(c)}</span>
                </label>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <ol className="steps-text">
              <li>{t("Power the controller.")}</li>
              <li>{t('On your phone, join the Wi-Fi "Shelly-Gate-Setup".')}</li>
              <li>
                {t(
                  "A setup page opens. Choose the building Wi-Fi and type its password.",
                )}
              </li>
              <li>
                {t(
                  "Wait about a minute, then join the building Wi-Fi again on your phone.",
                )}
              </li>
            </ol>
            <label className="set-row check-row">
              <input
                type="checkbox"
                className="tick"
                checked={!!checks.wifi}
                onChange={(e) => check("wifi", e.target.checked)}
              />
              <span>{t("The gate is on the building Wi-Fi")}</span>
            </label>
          </>
        )}

        {step === 2 && (
          <ClaimStep onClaimed={(d) => navigate(`/install/${d.id}`)} />
        )}

        {step === 3 && (
          <>
            <p>
              {t("Press a few keys on the keypad, then hold a card on it.")}
            </p>
            <YesNo
              label="Does each key beep and light up?"
              value={checks.keys}
              onChange={(v) => check("keys", v)}
            />
            <YesNo
              label="Does the keypad beep when it reads a card?"
              value={checks.card}
              onChange={(v) => check("card", v)}
            />
            {(checks.keys === false || checks.card === false) && (
              <p className="fix-tip">
                {t("Check the keypad wiring and power, then try again.")}
              </p>
            )}
          </>
        )}

        {step === 4 && device && (
          <LockStep
            device={device}
            value={checks.lock}
            onChange={(v) => check("lock", v)}
          />
        )}

        {step === 5 && device && (
          <DoorStep device={device} checks={checks} check={check} />
        )}

        {step === 6 && device && <AlarmStep device={device} />}

        {step === 7 && (
          <ul className="group" role="list">
            {SUMMARY.map(([k, label]) => (
              <li key={k} className="set-row">
                <span>{t(label)}</span>
                <span
                  className={
                    checks[k] === true || checks[k] === "none"
                      ? "ok-text"
                      : "error"
                  }
                >
                  {checks[k] === "none"
                    ? t("Not fitted")
                    : checks[k] === true
                      ? "✓"
                      : "✗"}
                </span>
              </li>
            ))}
          </ul>
        )}

        {step === 8 && device && (
          <HandOver
            device={device}
            onMade={() => setHanded(true)}
            onDone={() => {
              localStorage.removeItem(`install:${id}`);
              navigate("/");
            }}
          />
        )}
      </div>

      {!handed && (
        <div className="install-nav">
          {step > 0 && step !== CLAIMED && (
            <button className="btn btn-outline" onClick={() => go(step - 1)}>
              {t("Back")}
            </button>
          )}
          {!ok[step] && why[step] && step !== 2 && (
            <span className="install-why" role="status">
              {why[step]}
            </span>
          )}
          {step !== 2 && step < STEPS.length - 1 && (
            <button
              className="btn btn-primary"
              disabled={!ok[step]}
              onClick={() => go(step + 1)}
            >
              {step === 7 ? t("Finish setup") : t("Next")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function ClaimStep({ onClaimed }) {
  const t = useT();
  return (
    <>
      <div className="claim-picture" aria-hidden="true">
        <span className="claim-box">
          <span className="claim-button" />
        </span>
        <span className="claim-label">{t("Press once")}</span>
      </div>
      <p>
        {t(
          "Give the gate a name and building, then claim it with the claim code inside the enclosure, or press the controller's button once (short press) and choose Gate button.",
        )}
      </p>
      <AddDeviceDialog inline onAdded={onClaimed} />
    </>
  );
}

function useSettings(device) {
  const q = useGetDeviceSettingsQuery(device.id, { skip: !device.online });
  const [update, state] = useUpdateDeviceSettingsMutation();
  const save = (changes) =>
    update({ deviceId: device.id, ...changes }).unwrap();
  return { s: q.data, save, state };
}

function LockStep({ device, value, onChange }) {
  const t = useT();
  const { s, save, state } = useSettings(device);
  const [form, setForm] = useState(null);
  const [open, openState] = useOpenDeviceMutation();
  const [tested, setTested] = useState(false);
  useEffect(() => {
    if (s && !form)
      setForm({
        latchOn: !!s.latchOn,
        latchS: s.latchS ?? 5,
        pulseMs: s.pulseMs ?? 1000,
      });
  }, [s, form]);
  if (!form) return <p className="muted">{t("Loading…")}</p>;
  const test = async () => {
    try {
      const changes = Object.fromEntries(
        Object.entries(form).filter(
          ([k, v]) => s[k] !== undefined && s[k] !== v,
        ),
      );
      if (Object.keys(changes).length) await save(changes);
      await open(device.id).unwrap();
      setTested(true);
    } catch {
      /* shown below */
    }
  };
  return (
    <>
      <YesNo
        label="Lock type"
        value={form.latchOn}
        onChange={(v) => setForm({ ...form, latchOn: v })}
        options={[
          [false, "Normal (short pulse)"],
          [true, "Latch (held open)"],
        ]}
      />
      {form.latchOn ? (
        <label className="set-row">
          <span>{t("Held open for")}</span>
          <select
            value={form.latchS}
            onChange={(e) =>
              setForm({ ...form, latchS: Number(e.target.value) })
            }
          >
            {[3, 5, 8, 10].map((n) => (
              <option key={n} value={n}>
                {t("{s} s", { s: n })}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="set-row">
          <span>{t("Open pulse (ms)")}</span>
          <input
            type="number"
            min="100"
            max="10000"
            step="100"
            value={form.pulseMs}
            onChange={(e) =>
              setForm({ ...form, pulseMs: Number(e.target.value) })
            }
          />
        </label>
      )}
      <button
        className="btn btn-soft"
        onClick={test}
        disabled={state.isLoading || openState.isLoading || !device.online}
      >
        {openState.isLoading ? t("Opening…") : t("Save and test open")}
      </button>
      {(state.error || openState.error) && (
        <p className="error" role="alert">
          {t(errorMessage(state.error || openState.error))}
        </p>
      )}
      {tested && (
        <YesNo label="Did the lock open?" value={value} onChange={onChange} />
      )}
      {value === false && (
        <p className="fix-tip">
          {t("Check the lock wiring and the pulse length, then test again.")}
        </p>
      )}
    </>
  );
}

function DoorStep({ device, checks, check }) {
  const t = useT();
  const { s, save, state } = useSettings(device);
  const noSensor = s && !s.doorSensor;
  useEffect(() => {
    if (noSensor && checks.door == null) check("door", "none");
  }, [noSensor, checks.door, check]);
  if (!s) return <p className="muted">{t("Loading…")}</p>;
  const exitSeen = device.last?.source === "x";
  return (
    <>
      <label className="set-row">
        <span>{t("A door sensor is fitted")}</span>
        <input
          type="checkbox"
          className="switch"
          checked={!!s.doorSensor}
          onChange={(e) => {
            save({ doorSensor: e.target.checked }).catch(() => {});
            check("door", e.target.checked ? null : "none");
          }}
        />
      </label>
      {s.doorSensor && (
        <>
          <p>
            {t("The door is now: {state}", {
              state: t(device.status === "open" ? "Open" : "Closed"),
            })}
          </p>
          <YesNo
            label="Open the door, then close it. Did this follow?"
            value={checks.door}
            onChange={(v) => check("door", v)}
          />
        </>
      )}
      <YesNo
        label="Press the exit button. Did the gate open?"
        value={checks.exit}
        onChange={(v) => check("exit", v)}
        options={[
          [true, "Yes"],
          [false, "No"],
          ["none", "No exit button"],
        ]}
      />
      {exitSeen && (
        <p className="ok-text small">
          {t("The gate logged: opened with exit button.")}
        </p>
      )}
      <YesNo
        label="Will anyone open this door with a key?"
        neutral
        value={checks.keyAnswer}
        onChange={async (v) => {
          check("keyAnswer", v);
          try {
            // A key opening looks like a forced door: with keys in use that alarm is off.
            // v29 has the question itself (key_use) and refuses switching the alarm directly.
            await save(
              s.keyUse !== undefined
                ? { keyUse: v }
                : { alarms: [{ id: FORCED_DOOR, on: !v }] },
            );
            check("key", true);
          } catch {
            check("key", null);
          }
        }}
      />
      {checks.keyAnswer === true && (
        <p className="hint">
          {t(
            "The forced-door alarm is off. Openings without access are still logged.",
          )}
        </p>
      )}
      {state.error && (
        <p className="error" role="alert">
          {t(errorMessage(state.error))}
        </p>
      )}
    </>
  );
}

function AlarmStep({ device }) {
  const t = useT();
  const { s, save, state } = useSettings(device);
  if (!s) return <p className="muted">{t("Loading…")}</p>;
  return (
    <>
      <p>
        {t(
          "A forced door, keypad tamper and keypad lockout sound at the gate; other alarms only notify. You can change each alarm later in Settings.",
        )}
      </p>
      <label className="set-row">
        <span>{t("Quiet hours")}</span>
        <input
          type="checkbox"
          className="switch"
          checked={!!s.quietOn}
          onChange={(e) => save({ quietOn: e.target.checked }).catch(() => {})}
        />
      </label>
      {s.quietOn && (
        <div className="group">
          <label className="set-row">
            <span>{t("From")}</span>
            <input
              type="time"
              value={toTime(s.quietFrom)}
              onChange={(e) =>
                save({ quietFrom: fromTime(e.target.value) }).catch(() => {})
              }
            />
          </label>
          <label className="set-row">
            <span>{t("To")}</span>
            <input
              type="time"
              value={toTime(s.quietTo)}
              onChange={(e) =>
                save({ quietTo: fromTime(e.target.value) }).catch(() => {})
              }
            />
          </label>
        </div>
      )}
      {state.error && (
        <p className="error" role="alert">
          {t(errorMessage(state.error))}
        </p>
      )}
    </>
  );
}

function HandOver({ device, onMade, onDone }) {
  const t = useT();
  const [form, setForm] = useState({ name: "", email: "", flat: "" });
  const [add, state] = useAddMemberMutation();
  const [made, setMade] = useState(null);
  const [copied, setCopied] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  if (made) {
    const details = [
      t("Gate Control sign-in for {gate}", { gate: device.name }),
      `${t("Email")}: ${made.email}`,
      `${t("Password")}: ${made.password}`,
    ].join("\n");
    return (
      <div className="handover-done stack">
        <span className="done-mark" aria-hidden="true">
          ✓
        </span>
        <h2>{t("Gate handed over")}</h2>
        <p className="muted">
          {t("{gate} is now managed by {name}.", {
            gate: device.name,
            name: made.name,
          })}
        </p>
        {made.password ? (
          <>
            <ul className="group" role="list">
              <li className="set-row">
                <span>{t("Email")}</span>
                <span className="mono">{made.email}</span>
              </li>
              <li className="set-row">
                <span>{t("Password")}</span>
                <span className="row-actions">
                  <span className="mono">{made.password}</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-soft"
                    onClick={() =>
                      navigator.clipboard
                        ?.writeText(made.password)
                        .then(() => setCopied(true))
                    }
                  >
                    {copied ? t("Copied") : t("Copy")}
                  </button>
                </span>
              </li>
            </ul>
            <p className="hint">
              {t(
                "This password shows only once. Ask them to change it after signing in.",
              )}
            </p>
            {navigator.share && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  navigator.share({ text: details }).catch(() => {})
                }
              >
                {t("Share sign-in details")}
              </button>
            )}
          </>
        ) : (
          <p>
            {t("{name} already had an account; the gate is now in their app.", {
              name: made.name,
            })}
          </p>
        )}
        <button className="btn btn-outline" onClick={onDone}>
          {t("Done")}
        </button>
      </div>
    );
  }
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const result = await add({
            deviceId: device.id,
            email: form.email.trim(),
            name: form.name.trim(),
            role: "OWNER",
            ...(form.flat.trim() && { flat: form.flat.trim() }),
          }).unwrap();
          setMade(result);
          onMade();
        } catch {
          /* shown below */
        }
      }}
    >
      <p>
        {t(
          "Create the building management's account. They manage residents and PINs from here on.",
        )}
      </p>
      <label className="field">
        {t("Name")}
        <input
          value={form.name}
          onChange={set("name")}
          required
          maxLength={100}
        />
      </label>
      <label className="field">
        {t("Email")}
        <input
          type="email"
          value={form.email}
          onChange={set("email")}
          required
          maxLength={191}
          autoComplete="off"
        />
      </label>
      <label className="field">
        {t("Flat (only if they live in the building)")}
        <input value={form.flat} onChange={set("flat")} {...flatProps(device, t)} />
      </label>
      {state.error && (
        <p className="error" role="alert">
          {t(errorMessage(state.error))}
        </p>
      )}
      <button className="btn btn-primary" disabled={state.isLoading}>
        {state.isLoading ? t("Saving…") : t("Create account and hand over")}
      </button>
    </form>
  );
}
