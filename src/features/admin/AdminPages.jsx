import { useState } from "react";
import { Link } from "react-router";
import Dialog from "../../components/Dialog";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";
import {
  useAddAdminUserMutation,
  useGetAdminGatesQuery,
  useGetAdminUsersQuery,
  useGetAuditQuery,
  useGetFirmwareQuery,
  useGetOverviewQuery,
  useRegisterBatchMutation,
} from "./adminApi";

export const when = (iso) =>
  iso
    ? new Date(iso).toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

export function Loading({ q }) {
  const t = useT();
  if (q.isLoading)
    return (
      <p className="muted" role="status">
        {t("Loading…")}
      </p>
    );
  if (q.error)
    return (
      <p className="error" role="alert">
        {t(errorMessage(q.error))}
      </p>
    );
  return null;
}

export function GateState({ g }) {
  const t = useT();
  if (g.blocked)
    return <span className="pill pill-danger">{t("Blocked")}</span>;
  return (
    <span className="pill">
      <span
        className={`dot ${g.online ? "dot-on" : "dot-off"}`}
        aria-hidden="true"
      />
      {g.online ? t("Online") : t("Offline")}
    </span>
  );
}

function AuditTable({ rows }) {
  const t = useT();
  return (
    <div className="table-wrap">
      <table className="data-table cards">
        <thead>
          <tr>
            <th>{t("Action")}</th>
            <th>{t("When")}</th>
            <th>{t("Who")}</th>
            <th>{t("Target")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td className="cell-title" data-label={t("Action")}>{t(a.action)}</td>
              <td data-label={t("When")}>{when(a.createdAt)}</td>
              <td data-label={t("Who")}>{a.user?.email ?? t("System")}</td>
              <td data-label={t("Target")} className="mono">{a.target ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminOverview() {
  const t = useT();
  const q = useGetOverviewQuery();
  const o = q.data;
  return (
    <>
      <h1>{t("Overview")}</h1>
      <Loading q={q} />
      {o && (
        <>
          <div className="stat-row">
            {[
              ["Gates", o.gates],
              ["Online", o.online],
              ["Claimed", o.claimed],
              ["Waiting to be claimed", o.unclaimed],
              ["Blocked", o.blocked],
              ["Users", o.users],
            ].map(([label, n]) => (
              <div key={label} className="stat">
                <span className="stat-n">{n}</span>
                <span className="muted">{t(label)}</span>
              </div>
            ))}
          </div>
          <h2>{t("Firmware in the field")}</h2>
          <ul className="group" role="list">
            {o.firmware.map((f) => (
              <li key={f.version} className="set-row">
                <span>
                  {f.version === "unknown" ? t("Unknown") : `v${f.version}`}
                </span>
                <span className="muted">{t("{n} gates", { n: f.count })}</span>
              </li>
            ))}
          </ul>
          <h2>{t("Recent activity")}</h2>
          <AuditTable rows={o.recent} />
        </>
      )}
    </>
  );
}

const FILTERS = [
  ["", "All"],
  ["online", "Online"],
  ["offline", "Offline"],
  ["unclaimed", "Unclaimed"],
  ["blocked", "Blocked"],
];

export function AdminGates() {
  const t = useT();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const res = useGetAdminGatesQuery({
    ...(q && { q }),
    ...(status && { status }),
  });
  return (
    <>
      <h1>{t("Gates")}</h1>
      <div className="page-head">
        <input
          type="search"
          className="search"
          placeholder={t("Gate id, name, batch or owner email")}
          aria-label={t("Search gates")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="chips" role="group" aria-label={t("Filter")}>
          {FILTERS.map(([v, label]) => (
            <button
              key={v}
              className={`chip${status === v ? " active" : ""}`}
              aria-pressed={status === v}
              onClick={() => setStatus(v)}
            >
              {t(label)}
            </button>
          ))}
        </div>
      </div>
      <Loading q={res} />
      {res.data && (
        <div className="table-wrap">
          <table className="data-table cards">
            <thead>
              <tr>
                <th>{t("Gate")}</th>
                <th>{t("Status")}</th>
                <th>{t("Building manager")}</th>
                <th>{t("People")}</th>
                <th>{t("Firmware")}</th>
                <th>{t("Batch")}</th>
              </tr>
            </thead>
            <tbody>
              {res.data.map((g) => (
                <tr key={g.id}>
                  <td className="cell-title" data-label={t("Gate")}>
                    <Link to={`/admin/gates/${g.id}`}>
                      {g.name ?? t("Unclaimed")}
                    </Link>
                    <div className="muted small mono">{g.uid}</div>
                  </td>
                  <td className="cell-end" data-label={t("Status")}>
                    <GateState g={g} />
                  </td>
                  <td data-label={t("Building manager")}>{g.owners.map((o) => o.email).join(", ") || "—"}</td>
                  <td data-label={t("People")}>{g.people}</td>
                  <td data-label={t("Firmware")}>{g.firmware ? `v${g.firmware}` : "—"}</td>
                  <td data-label={t("Batch")}>{g.batch ?? "—"}</td>
                </tr>
              ))}
              {!res.data.length && (
                <tr>
                  <td colSpan={6} className="muted">
                    {t("No gates match.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function parseBatch(text) {
  const rows = [];
  const bad = [];
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^(id|uid)\b/i.test(l))
    .forEach((line, i) => {
      const [uid, key, claim] = line.split(/[,;\t]/).map((s) => s.trim());
      if (
        /^gc-[0-9a-f]{12}$/i.test(uid ?? "") &&
        key?.length >= 16 &&
        key.length <= 64 &&
        /^[A-Z0-9-]{6,12}$/i.test(claim ?? "")
      )
        rows.push({ uid: uid.toLowerCase(), key, claim: claim.toUpperCase() });
      else bad.push(i + 1);
    });
  return { rows, bad };
}

export function AdminInventory() {
  const t = useT();
  const unclaimed = useGetAdminGatesQuery({ status: "unclaimed" });
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="section-head">
        <h1>{t("Inventory")}</h1>
        <button className="btn btn-primary" onClick={() => setOpen(true)}>
          {t("Register batch")}
        </button>
      </div>
      <p className="muted">
        {t("Gates registered and waiting for their first owner.")}
      </p>
      <Loading q={unclaimed} />
      {unclaimed.data && (
        <div className="table-wrap">
          <table className="data-table cards">
            <thead>
              <tr>
                <th>{t("Gate id")}</th>
                <th>{t("Batch")}</th>
                <th>{t("Registered")}</th>
                <th>{t("Status")}</th>
              </tr>
            </thead>
            <tbody>
              {unclaimed.data.map((g) => (
                <tr key={g.id}>
                  <td data-label={t("Gate id")} className="mono cell-title">
                    <Link to={`/admin/gates/${g.id}`}>{g.uid}</Link>
                  </td>
                  <td data-label={t("Batch")}>{g.batch ?? "—"}</td>
                  <td data-label={t("Registered")}>{when(g.createdAt)}</td>
                  <td className="cell-end" data-label={t("Status")}>
                    <GateState g={g} />
                  </td>
                </tr>
              ))}
              {!unclaimed.data.length && (
                <tr>
                  <td colSpan={4} className="muted">
                    {t("Nothing in stock.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <RegisterBatch open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function RegisterBatch({ open, onClose }) {
  const t = useT();
  const [text, setText] = useState("");
  const [batch, setBatch] = useState("");
  const [step, setStep] = useState(1);
  const [register, state] = useRegisterBatchMutation();
  const parsed = parseBatch(text);
  const close = () => {
    setText("");
    setBatch("");
    setStep(1);
    state.reset();
    onClose();
  };
  const send = async () => {
    try {
      await register({ ...(batch && { batch }), gates: parsed.rows }).unwrap();
      setStep(3);
    } catch {
      /* shown below */
    }
  };
  return (
    <Dialog open={open} title={t("Register batch")} onClose={close}>
      <ol className="stepper" aria-label={t("Steps")}>
        {["Paste", "Check", "Done"].map((s, i) => (
          <li key={s} aria-current={step === i + 1 ? "step" : undefined}>
            {t(s)}
          </li>
        ))}
      </ol>
      {step === 1 && (
        <div className="stack">
          <label className="field">
            {t("Batch name")}
            <input
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              placeholder="2026-12 A"
              maxLength={60}
            />
          </label>
          <label className="field">
            {t("Gates, one per line: gate id, factory key, claim code")}
            <textarea
              rows={8}
              className="mono"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"gc-e465b8f46f78, <factory key>, K7M3PQ9XRT"}
              spellCheck={false}
            />
            <span className="hint">
              {t(
                "From each gate's GET fac (dashboard admin), before locking it. Keys are stored encrypted and never shown again.",
              )}
            </span>
          </label>
          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={close}>
              {t("Cancel")}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!parsed.rows.length}
              onClick={() => setStep(2)}
            >
              {t("Next")}
            </button>
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="stack">
          <p>{t("{n} gates ready to register.", { n: parsed.rows.length })}</p>
          {parsed.bad.length > 0 && (
            <p className="error" role="alert">
              {t("Lines {lines} are not valid and will be left out.", {
                lines: parsed.bad.join(", "),
              })}
            </p>
          )}
          <ul className="group" role="list">
            {parsed.rows.map((r) => (
              <li key={r.uid} className="set-row">
                <span className="mono">{r.uid}</span>
                <span className="muted mono">{r.claim}</span>
              </li>
            ))}
          </ul>
          {state.error && (
            <p className="error" role="alert">
              {t(errorMessage(state.error))}
            </p>
          )}
          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setStep(1)}
            >
              {t("Back")}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={state.isLoading}
              onClick={send}
            >
              {state.isLoading ? t("Registering…") : t("Register")}
            </button>
          </div>
        </div>
      )}
      {step === 3 && state.data && (
        <div className="stack">
          <p>{t("{n} gates registered.", { n: state.data.added.length })}</p>
          {state.data.skipped.length > 0 && (
            <ul className="group" role="list" aria-label={t("Skipped")}>
              {state.data.skipped.map((s) => (
                <li key={s.uid} className="set-row">
                  <span className="mono">{s.uid}</span>
                  <span className="muted">{t(s.reason)}</span>
                </li>
              ))}
            </ul>
          )}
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

export function AdminUsers() {
  const t = useT();
  const [q, setQ] = useState("");
  const res = useGetAdminUsersQuery(q ? { q } : {});
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="section-head">
        <h1>{t("Users")}</h1>
        <button className="btn btn-primary" onClick={() => setOpen(true)}>
          {t("Add user")}
        </button>
      </div>
      <input
        type="search"
        className="search"
        placeholder={t("Name or email")}
        aria-label={t("Search users")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <Loading q={res} />
      {res.data && (
        <div className="table-wrap">
          <table className="data-table cards">
            <thead>
              <tr>
                <th>{t("Name")}</th>
                <th>{t("Email")}</th>
                <th>{t("Manages")}</th>
                <th>{t("Resident of")}</th>
                <th>{t("Joined")}</th>
                <th>{t("Account")}</th>
              </tr>
            </thead>
            <tbody>
              {res.data.map((u) => (
                <tr key={u.id}>
                  <td className="cell-title" data-label={t("Name")}>
                    <Link to={`/admin/users/${u.id}`}>{u.name}</Link>
                  </td>
                  <td data-label={t("Email")}>{u.email}</td>
                  <td data-label={t("Manages")}>{u.manages}</td>
                  <td data-label={t("Resident of")}>{u.resident}</td>
                  <td data-label={t("Joined")}>{when(u.createdAt)}</td>
                  <td className="cell-end" data-label={t("Account")}>
                    {t(ACCOUNT[u.role] ?? u.role)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AddUser open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const ACCOUNT = { USER: "Regular", INSTALLER: "Installer", ADMIN: "Admin" };

function AddUser({ open, onClose }) {
  const t = useT();
  const [form, setForm] = useState({ name: "", email: "", role: "USER" });
  const [add, state] = useAddAdminUserMutation();
  const close = () => {
    setForm({ name: "", email: "", role: "USER" });
    state.reset();
    onClose();
  };
  return (
    <Dialog open={open} title={t("Add user")} onClose={close}>
      {state.data ? (
        <div className="stack">
          <p>
            {t(
              "{email} can sign in with this temporary password. It is shown only once; ask them to change it.",
              { email: state.data.user.email },
            )}
          </p>
          <input
            className="mono"
            readOnly
            value={state.data.password}
            aria-label={t("Temporary password")}
            onFocus={(e) => e.target.select()}
          />
          <div className="dialog-actions">
            <button className="btn btn-primary" onClick={close}>
              {t("Done")}
            </button>
          </div>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            add(form);
          }}
        >
          <label className="field">
            {t("Name")}
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              maxLength={100}
            />
          </label>
          <label className="field">
            {t("Email")}
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              maxLength={191}
            />
          </label>
          <label className="field">
            {t("Account type")}
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="USER">{t("Regular")}</option>
              <option value="INSTALLER">{t("Installer")}</option>
            </select>
          </label>
          {state.error && (
            <p className="error" role="alert">
              {t(errorMessage(state.error))}
            </p>
          )}
          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="btn btn-primary" disabled={state.isLoading}>
              {t("Add user")}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

const FEATURES = [
  ["cloudLink", "Cloud link (no Pi)"],
  ["singleAck", "Acknowledge one alarm"],
  ["logAfter", "History: only newer entries"],
  ["rev", "Tells when residents change"],
  ["pulseMs", "Pulse length setting"],
  ["doorSensor", "Door sensor setting"],
  ["latch", "Latch relay mode"],
  ["unlockedAlarm", "Alarm: unlocked, nobody entered"],
  ["installerSettings", "Relay and exit button need installer"],
  ["roles", "Roles on cloud calls"],
  ["claiming", "Claim by code or button"],
  ["backup", "Owner backup download"],
  ["ble", "Bluetooth phone open"],
  ["restart", "Restart from the app"],
  ["fixedSecurity", "Lock and PIN rules fixed on the gate"],
  ["installerNetwork", "Restart, WiFi and Bluetooth on/off need installer"],
  ["latchAutoRed", "Latch: red again when the door opens"],
];

export function AdminFirmware() {
  const t = useT();
  const res = useGetFirmwareQuery();
  const fw = res.data ?? [];
  return (
    <>
      <h1>{t("Firmware")}</h1>
      <p className="muted">
        {t("What the app can do with each firmware version.")}
      </p>
      <Loading q={res} />
      {fw.length > 0 && (
        <div className="table-wrap">
          <table className="data-table matrix">
            <thead>
              <tr>
                <th>{t("Feature")}</th>
                {fw.map((f) => (
                  <th key={f.version}>v{f.version}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t("PIN length")}</td>
                {fw.map((f) => (
                  <td key={f.version}>
                    {f.pinLength.min}–{f.pinLength.max}
                  </td>
                ))}
              </tr>
              <tr>
                <td>{t("Duress")}</td>
                {fw.map((f) => (
                  <td key={f.version}>
                    {f.duress === "reversedPin"
                      ? t("Reversed PIN")
                      : t("Checkbox")}
                  </td>
                ))}
              </tr>
              <tr>
                <td>{t("Flat call")}</td>
                {fw.map((f) => (
                  <td key={f.version} className="mono">
                    {f.flatCall}
                  </td>
                ))}
              </tr>
              {FEATURES.map(([key, label]) => (
                <tr key={key}>
                  <td>{t(label)}</td>
                  {fw.map((f) => (
                    <td
                      key={f.version}
                      aria-label={f.features[key] ? t("Yes") : t("No")}
                    >
                      {f.features[key] ? "✓" : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function AdminAudit() {
  const t = useT();
  const res = useGetAuditQuery();
  return (
    <>
      <h1>{t("Audit log")}</h1>
      <Loading q={res} />
      {res.data && <AuditTable rows={res.data} />}
    </>
  );
}
