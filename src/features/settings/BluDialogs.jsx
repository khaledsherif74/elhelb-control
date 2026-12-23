import { useEffect, useRef, useState } from "react";
import {
  useAddBluMutation,
  useCancelBluMutation,
  useChangeBluMutation,
  useGetBluButtonsQuery,
  useGetBluNearbyQuery,
  useGetResidentsQuery,
  useListenBluMutation,
  useSetBluPressMutation,
  useTestBluMutation,
} from "../gate/gateApi";
import { canDo } from "../gate/can";
import Dialog from "../../components/Dialog";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

const POLL_MS = 2000;
const LISTEN_AGAIN_MS = 60_000;
export const PRESS = {
  any: "Any press",
  single: "Single press",
  double: "Double press",
  triple: "Triple press",
  long: "Long press",
};
export const bluKey = (b) => b.mac ?? b.name;

const Problem = ({ error }) => {
  const t = useT();
  return error ? (
    <p className="error" role="alert">
      {t(errorMessage(error))}
    </p>
  ) : null;
};

export function PressDialog({ device, button, onClose }) {
  const t = useT();
  const [save, state] = useSetBluPressMutation();
  const [press, setPress] = useState(button.press ?? "");
  const [btn, setBtn] = useState(button.btn ?? 0);
  const submit = async (e) => {
    e.preventDefault();
    try {
      await save({
        deviceId: device.id,
        id: button.id,
        key: bluKey(button),
        press,
        btn,
      }).unwrap();
      onClose();
    } catch {
      /* shown below */
    }
  };
  return (
    <Dialog
      open
      title={t("Which press opens: {name}", { name: button.name })}
      onClose={onClose}
    >
      <form className="stack" onSubmit={submit}>
        <label className="field">
          {t("Press")}
          <select
            value={press}
            onChange={(e) => setPress(e.target.value)}
            required
          >
            {!button.press && <option value="">{t("Choose")}</option>}
            {Object.entries(PRESS).map(([v, l]) => (
              <option key={v} value={v}>
                {t(l)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t("Button on the device")}
          <select value={btn} onChange={(e) => setBtn(Number(e.target.value))}>
            <option value={0}>{t("Any button")}</option>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {t("Button {n}", { n })}
              </option>
            ))}
          </select>
          <span className="hint">
            {t("Only for devices with more than one button.")}
          </span>
        </label>
        <Problem error={state.error} />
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

export function BluTestDialog({ device, button, onClose }) {
  const t = useT();
  const [test, state] = useTestBluMutation();
  const args = { deviceId: device.id, id: button.id, key: bluKey(button) };
  const [startedAt, setStartedAt] = useState(null);
  const { data, fulfilledTimeStamp } = useGetBluButtonsQuery(device.id, {
    pollingInterval: POLL_MS,
  });
  const start = () =>
    test({ ...args, on: true })
      .unwrap()
      .then(
        () => setStartedAt(Date.now()),
        () => {},
      );
  useEffect(() => {
    start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = startedAt != null && fulfilledTimeStamp >= startedAt;
  const now = fresh && (data ?? []).find((b) => bluKey(b) === bluKey(button));
  const testing = !!now?.testing;
  const last = now?.lastPress;
  const heard =
    last?.press && last.ms != null && last.ms <= fulfilledTimeStamp - startedAt;
  const close = () => {
    if (testing) test({ ...args, on: false });
    onClose();
  };
  return (
    <Dialog
      open
      title={t("Test {name}", { name: button.name })}
      onClose={close}
    >
      <div className="stack">
        <p role="status">
          {testing
            ? t("Press the button now. The gate won't open during the test.")
            : now
              ? t("The test is over. The button opens the gate again.")
              : !state.error && t("Starting the test…")}
        </p>
        {heard && (
          <p className="ok-text" role="status">
            {t("Heard: {press}", { press: t(PRESS[last.press]) })}
            {last.btn > 0 && ` · ${t("Button {n}", { n: last.btn })}`}
          </p>
        )}
        <Problem error={state.error} />
        <div className="dialog-actions">
          {!testing && (
            <button
              type="button"
              className="btn btn-outline"
              disabled={state.isLoading}
              onClick={start}
            >
              {t("Test again")}
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={close}>
            {t("Done")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

const HOLD_MS = 70_000;
const WANTED = {
  beepOn: (b) => b.beep === true,
  beepOff: (b) => b.beep === false,
  encrypt: (b) => b.plain === false,
};

export function BluDeviceDialog({ device, button, onClose }) {
  const t = useT();
  const [change, state] = useChangeBluMutation();
  const [started, setStarted] = useState(null);
  const [now, setNow] = useState(0);
  const { data, fulfilledTimeStamp } = useGetBluNearbyQuery(device.id, {
    pollingInterval: POLL_MS,
    refetchOnMountOrArgChange: true,
  });
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const b =
    (data?.items ?? []).find((x) => bluKey(x) === bluKey(button)) ?? button;
  const fresh = started && fulfilledTimeStamp >= started.at;
  const holds = started && started.action !== "closedHere";
  const done = started && (holds ? fresh && WANTED[started.action](b) : true);
  const failed =
    holds &&
    !done &&
    ((fresh &&
      started.action === "encrypt" &&
      ["wrong", "timeout", "failed"].includes(data?.rekey)) ||
      now - started.at > HOLD_MS);
  const waiting = holds && !done && !failed;
  const run = async (action) => {
    setStarted(null);
    try {
      await change({
        deviceId: device.id,
        id: button.id,
        key: bluKey(button),
        action,
      }).unwrap();
      setStarted({ action, at: Date.now() });
      setNow(Date.now());
    } catch {
      /* shown below */
    }
  };
  const item = (label, hint, action, text) => (
    <div className="set-row">
      <span className="alarm-text">
        <span>{t(label)}</span>
        <span className="muted small">{t(hint)}</span>
      </span>
      <button
        type="button"
        className="btn btn-sm btn-outline"
        disabled={waiting || state.isLoading}
        onClick={() => run(action)}
      >
        {t(text)}
      </button>
    </div>
  );
  return (
    <Dialog open title={button.name} onClose={onClose}>
      <div className="stack">
        <div className="group">
          {b.kind === "door"
            ? item(
                "Closed position",
                "Close the door fully first.",
                "closedHere",
                "Set closed",
              )
            : item(
                "Beep when pressed",
                b.beep == null ? "Not known yet" : b.beep ? "On" : "Off",
                b.beep ? "beepOff" : "beepOn",
                b.beep ? "Turn off" : "Turn on",
              )}
          {b.plain &&
            item(
              "Encryption",
              "Off: someone could copy the signal.",
              "encrypt",
              "Turn on",
            )}
        </div>
        {waiting && (
          <p role="status">
            {t(
              "Hold the device's button for about 10 seconds, close to the gate.",
            )}
          </p>
        )}
        {done && (
          <p className="ok-text" role="status">
            {t("Done")}
          </p>
        )}
        {failed && (
          <p className="error" role="alert">
            {t("The device didn't answer. Try again, close to the gate.")}
          </p>
        )}
        <Problem error={state.error} />
        <div className="dialog-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {t("Close")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

const FAILED = {
  failed: "The device was not added. Try again, close to the gate.",
  cancelled: "Adding was cancelled.",
  nothing_heard:
    "The gate heard nothing from the device. Bring it closer and try again.",
  blu_key_wrong: "The saved key doesn't fit this device. Add it as a new one.",
};
const isDoor = (model) => /^SBDW/i.test(model ?? "");

function NearbyList({ near, onPick }) {
  const t = useT();
  if (!near.length)
    return (
      <p className="muted" role="status">
        {t("Listening… Press the button once, close to the gate.")}
      </p>
    );
  return (
    <ul className="group" role="list">
      {[...near]
        .sort((a, b) => (b.signal ?? -999) - (a.signal ?? -999))
        .map((d) => (
          <li key={d.mac} className="set-row">
            <span className="alarm-text">
              <span>{t(isDoor(d.model) ? "Door sensor" : "Button")}</span>
              <span className="muted small">
                {[
                  d.mac,
                  d.signal != null && `${d.signal} dBm`,
                  d.pressMs != null && d.pressMs < 5000 && t("pressed now"),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <button
              type="button"
              className="btn btn-sm btn-soft"
              aria-label={t("Choose {name}", { name: d.mac })}
              onClick={() => onPick(d)}
            >
              {t("Choose")}
            </button>
          </li>
        ))}
    </ul>
  );
}

const HOW = {
  new: "Hold the device's button for about 10 seconds, close to the gate.",
  plain: "Press the device's button once, close to the gate.",
  back: "Press the device's button once, close to the gate.",
};

export function AddBluDialog({ device, onClose }) {
  const t = useT();
  const [listen, listenState] = useListenBluMutation();
  const [add, addState] = useAddBluMutation();
  const [cancel] = useCancelBluMutation();
  const [phase, setPhase] = useState("find");
  const [picked, setPicked] = useState(null);
  const [form, setForm] = useState({
    name: "",
    kind: "button",
    residentId: "",
    plain: false,
  });
  const nearby = useGetBluNearbyQuery(device.id, {
    pollingInterval: phase === "find" || phase === "adding" ? POLL_MS : 0,
    refetchOnMountOrArgChange: true,
  });
  const { data: residents = [] } = useGetResidentsQuery(device.id, {
    skip: !canDo(device, "editResidents", "credentials"),
  });
  const data = nearby.data;
  const addedAt = useRef(0);
  const finished =
    phase === "adding" &&
    nearby.fulfilledTimeStamp > addedAt.current &&
    !data?.adding &&
    !data?.busy;
  const result = finished ? (data?.result ?? "failed") : null;

  const deviceId = device.id;
  useEffect(() => {
    if (phase !== "find") return;
    listen({ deviceId, on: true });
    const timer = setInterval(
      () => listen({ deviceId, on: true }),
      LISTEN_AGAIN_MS,
    );
    return () => clearInterval(timer);
  }, [phase, deviceId, listen]);
  useEffect(() => {
    if (result === "added") setPhase("done");
  }, [result]);

  const pick = (d) => {
    setPicked(d);
    setForm({ ...form, kind: isDoor(d.model) ? "door" : "button" });
    setPhase("details");
  };
  const mode = picked?.canReturn ? "back" : form.plain ? "plain" : "new";
  const submit = async (e) => {
    e.preventDefault();
    try {
      await add({
        deviceId,
        kind: form.kind,
        name: form.name.trim(),
        mac: picked.mac,
        mode,
        ...(form.kind === "button" &&
          form.residentId && { residentId: Number(form.residentId) }),
      }).unwrap();
      addedAt.current = Date.now();
      setPhase("adding");
    } catch {
      /* shown below */
    }
  };
  const close = () => {
    if (phase === "adding" && !finished) cancel({ deviceId });
    if (phase !== "done") listen({ deviceId, on: false });
    onClose();
  };
  const again = () => {
    addState.reset();
    setPhase("find");
  };

  return (
    <Dialog open title={t("Add a button or door sensor")} onClose={close}>
      {phase === "find" && (
        <div className="stack">
          {data?.full ? (
            <p className="error" role="alert">
              {t("This gate can't take more devices. Remove one first.")}
            </p>
          ) : (
            <>
              <p className="hint">
                {t(
                  "Stand at the gate with the device. It appears here when the gate hears it.",
                )}
              </p>
              <NearbyList near={data?.near ?? []} onPick={pick} />
            </>
          )}
          <Problem error={listenState.error || nearby.error} />
          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={close}>
              {t("Cancel")}
            </button>
          </div>
        </div>
      )}
      {phase === "details" && (
        <form className="stack" onSubmit={submit}>
          <p className="muted small">{picked.mac}</p>
          <label className="field">
            {t("Type")}
            <select
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value })}
            >
              <option value="button">{t("Button")}</option>
              <option value="door">{t("Door sensor")}</option>
            </select>
          </label>
          <label className="field">
            {t("Name")}
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              maxLength={20}
            />
          </label>
          {form.kind === "button" && residents.length > 0 && (
            <label className="field">
              {t("Resident (optional)")}
              <select
                value={form.residentId}
                onChange={(e) =>
                  setForm({ ...form, residentId: e.target.value })
                }
              >
                <option value="">{t("Nobody")}</option>
                {residents.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {t("Flat {flat}", { flat: r.flat })}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!picked.canReturn && (
            <label className="set-row">
              <span className="alarm-text">
                <span>{t("Without encryption")}</span>
                <span className="muted small">
                  {t("Quicker, but someone could copy the signal.")}
                </span>
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={form.plain}
                onChange={(e) => setForm({ ...form, plain: e.target.checked })}
              />
            </label>
          )}
          <Problem error={addState.error} />
          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={again}>
              {t("Back")}
            </button>
            <button
              className="btn btn-primary"
              disabled={addState.isLoading || !form.name.trim()}
            >
              {addState.isLoading ? t("Starting…") : t("Add")}
            </button>
          </div>
        </form>
      )}
      {phase === "adding" && (
        <div className="stack">
          {finished ? (
            <p className="error" role="alert">
              {t(FAILED[result] ?? FAILED.failed)}
            </p>
          ) : (
            <div className="soft-box" role="status">
              <span className="strong">{t(HOW[mode])}</span>
              <span className="hint">
                {data?.busy
                  ? t("Connecting to the device…")
                  : t("Waiting for the device…")}
              </span>
            </div>
          )}
          <Problem error={!finished && nearby.error} />
          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={close}>
              {t("Cancel")}
            </button>
            {finished && (
              <button type="button" className="btn btn-primary" onClick={again}>
                {t("Try again")}
              </button>
            )}
          </div>
        </div>
      )}
      {phase === "done" && (
        <div className="stack">
          <p className="ok-text" role="status">
            {t("{name} was added.", { name: form.name.trim() })}
          </p>
          <p className="hint">
            {form.kind === "door"
              ? t("The gate now hears this door sensor.")
              : t(
                  "It opens the gate with a single press. Use Test to try it without opening.",
                )}
          </p>
          <div className="dialog-actions">
            <button type="button" className="btn btn-primary" onClick={close}>
              {t("Done")}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
