import { useEffect, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import { Link, useParams } from "react-router";
import { errorMessage } from "../../app/api";
import { confirmAction, promptText } from "../../components/AskHost";
import { useT } from "../../i18n";
import {
  useGateActionMutation,
  useGetAdminGateQuery,
  useGetAdminSettingsQuery,
  useSetGateKeyMutation,
  useSetPersonMutation,
  useUpdateAdminSettingsMutation,
} from "./adminApi";
import { GateState, Loading, when } from "./AdminPages";
import { useGetDeviceQuery } from "../gate/gateApi";
import StatusCard, { GateWarnings } from "../gate/StatusCard";
import PeopleTab from "../gate/PeopleTab";
import GuestPins from "../gate/GuestPins";
import Residents from "../gate/Residents";
import HistoryTab from "../gate/HistoryTab";
import KeypadSettings from "../settings/KeypadSettings";

const ROLE = {
  OWNER: "Building mgmt",
  MEMBER: "Resident",
  INSTALLER: "Installer",
  GUARD: "Guard",
};

export default function AdminGate() {
  const t = useT();
  const id = Number(useParams().id);
  const q = useGetAdminGateQuery(id);
  const [tab, setTab] = useState(null);
  const g = q.data;
  // A claimed gate is controlled through one of its devices, like in the app (admin rights).
  // shortcut: polls every 5 s because live pushes go to the gate's own users, upgrade with an admin socket room.
  const ctl = useGetDeviceQuery(g?.controlId, {
    skip: !g?.controlId,
    pollingInterval: 5000,
  });
  const device = ctl.data;
  const TABS = device
    ? ["Control", "Family & users", "History", "Settings", "Details"]
    : ["Details", "Installer settings"];
  const active = TABS.includes(tab) ? tab : TABS[0];
  return (
    <>
      <Link to="/admin/gates" className="back-text">
        {t("Gates")}
      </Link>
      <Loading q={q} />
      {g && (
        <>
          <div className="section-head admin-gate-head">
            <div>
              <h1>{g.name ?? t("Unclaimed gate")}</h1>
              <p className="muted mono small">{g.uid}</p>
            </div>
            <GateState g={g} />
          </div>
          <div role="tablist" className="tabs tabs-scroll">
            {TABS.map((name) => (
              <button
                key={name}
                role="tab"
                aria-selected={active === name}
                onClick={() => setTab(name)}
              >
                {t(name)}
              </button>
            ))}
          </div>
          <div role="tabpanel" className="stack">
            {active === "Control" && (
              <>
                <GateWarnings device={device} />
                <div className="admin-control">
                  <StatusCard device={device} />
                  <Facts g={g} />
                </div>
              </>
            )}
            {active === "Family & users" && (
              <>
                <PeopleTab device={device} />
                <GuestPins device={device} />
                <Residents device={device} />
              </>
            )}
            {active === "History" && <HistoryTab device={device} />}
            {active === "Settings" && (
              <SectionNav>
                <KeypadSettings
                  key={device.id}
                  device={device}
                  targets={[device]}
                />
                <InstallerSettings g={g} adminOnly />
              </SectionNav>
            )}
            {active === "Details" && <Details g={g} />}
            {active === "Installer settings" && <InstallerSettings g={g} />}
          </div>
        </>
      )}
    </>
  );
}

// Quick facts beside the gate card (desktop) or under it (phone).
function Facts({ g }) {
  const t = useT();
  const count = (role) => g.people.filter((p) => p.role === role);
  const names = (role) => count(role).map((p) => p.name).join(", ") || "—";
  const rows = [
    ["Gate", [
      ["Firmware", g.firmware ? `v${g.firmware}` : "—"],
      ["Connected since", g.online ? when(g.connectedSince) : "—"],
      ["Public address", g.publicIp ?? "—"],
      ["Batch", g.batch ?? "—"],
    ]],
    ["People", [
      ["Building mgmt", names("OWNER")],
      ["Residents", count("MEMBER").length],
      ["Installer", names("INSTALLER")],
    ]],
  ];
  return rows.map(([title, items]) => (
    <section key={title} className="card facts">
      <h3>{t(title)}</h3>
      <dl>
        {items.map(([k, v]) => (
          <div key={k}>
            <dt>{t(k)}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  ));
}

// Desktop: a side list of the form's sections (its h3 titles) that scrolls to each one.
function SectionNav({ children }) {
  const ref = useRef(null);
  const [titles, setTitles] = useState([]);
  useEffect(() => {
    const read = () =>
      setTitles([...ref.current.querySelectorAll("h3.group-title")]);
    read();
    const obs = new MutationObserver(read);
    obs.observe(ref.current, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);
  return (
    <div className="admin-settings">
      <nav className="section-nav" aria-hidden="true">
        {titles.map((h, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            onClick={() => h.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            {h.textContent}
          </button>
        ))}
      </nav>
      <div ref={ref} className="stack">
        {children}
      </div>
    </div>
  );
}

export function PersonRole({ g, p }) {
  const t = useT();
  const [setPerson] = useSetPersonMutation();
  return (
    <span className="row-actions">
      {p.flat && (
        <span className="muted small">
          {t("Flat {flat}", { flat: p.flat })}
        </span>
      )}
      <select
        aria-label={t("Role of {name}", { name: p.name })}
        value={p.role}
        onChange={(e) =>
          setPerson({ gateId: g.id, deviceId: p.id, role: e.target.value })
        }
      >
        {Object.entries(ROLE).map(([v, l]) => (
          <option key={v} value={v}>
            {t(l)}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="btn btn-sm btn-outline"
        onClick={async () => {
          const flat = await promptText(
            t("Flat of {name} (type - to clear)", { name: p.name }),
            p.flat ?? "",
          );
          if (flat == null) return;
          const v = flat.trim();
          setPerson({
            gateId: g.id,
            deviceId: p.id,
            flat: v === "" || v === "-" ? null : v,
          });
        }}
      >
        {t("Flat")}
      </button>
    </span>
  );
}

function Details({ g }) {
  const t = useT();
  const [act, state] = useGateActionMutation();
  const run = async (action, message, opts = {}) => {
    if (!(await confirmAction(message, opts))) return;
    act({ id: g.id, action });
  };
  const factoryReset = async () => {
    const typed = await promptText(
      t(
        "Factory reset erases every resident, PIN, card and setting on the gate, and everyone loses access in the app. The gate keeps its id and claim code. Type the gate id to confirm.",
      ),
      "",
      { confirmLabel: t("Factory reset"), danger: true },
    );
    if (typed != null)
      act({
        id: g.id,
        action: "factory-reset",
        body: { confirm: typed.trim() },
      });
  };
  const info = [
    ["Firmware", g.firmware ? `v${g.firmware}` : "—"],
    ["Batch", g.batch ?? "—"],
    ["Registered", when(g.createdAt)],
    ["Claimed", g.claimed ? when(g.claimedAt) : t("Not yet")],
    ["Connected since", g.online ? when(g.connectedSince) : "—"],
    ["Public address", g.publicIp ?? "—"],
    ["Address on its network", g.lanIp ?? "—"],
  ];
  const danger = [
    g.blocked
      ? ["Unblock gate", "It can connect and be claimed again.", "Unblock", () => act({ id: g.id, action: "unblock" }), false]
      : ["Block gate", "Closes its cloud link.", "Block", () =>
          run("block", t("Block this gate? Its cloud link is closed and it can't connect or be claimed until unblocked."), { confirmLabel: t("Block"), danger: true }), false],
    ["Reset ownership", "Everyone loses access.", "Reset", () =>
      run("reset-ownership", t("Remove everyone from this gate? Residents and PINs on the gate stay. The next person with the claim code or the button claims it."), { confirmLabel: t("Reset ownership"), danger: true }), !g.people.length],
    ["Factory reset", "Erases residents, PINs, settings.", "Reset", factoryReset, !g.online],
  ];
  return (
    <>
      <div className="details-row">
        <div className="stack">
          <ul className="group" role="list">
            {info.map(([label, value]) => (
              <li key={label} className="set-row">
                <span>{t(label)}</span>
                <span className="muted">{value}</span>
              </li>
            ))}
          </ul>
          <div>
            <SetKey g={g} />
          </div>
        </div>
        <section className="card danger-zone" aria-labelledby="danger-title">
          <h3 id="danger-title">{t("Danger zone")}</h3>
          <p className="muted small">{t("These can't be undone from the app.")}</p>
          <div className="danger-items">
            {danger.map(([title, text, label, onClick, off]) => (
              <div key={title}>
                <b>{t(title)}</b>
                <span className="muted small">{t(text)}</span>
                <button
                  className={g.blocked && label === "Unblock" ? "btn btn-sm btn-outline" : "btn btn-sm btn-danger-outline"}
                  disabled={state.isLoading || off}
                  onClick={onClick}
                >
                  {t(label)}
                </button>
              </div>
            ))}
          </div>
          {state.error && (
            <p className="error" role="alert">
              {t(errorMessage(state.error))}
            </p>
          )}
        </section>
      </div>
      <h2>{t("People")}</h2>
      <ul className="group" role="list">
        {g.people.map((p) => (
          <li key={p.id} className="set-row">
            <span className="alarm-text">
              <span>{p.name}</span>
              <span className="muted small">{p.email}</span>
            </span>
            <PersonRole g={g} p={p} />
          </li>
        ))}
        {!g.people.length && (
          <li className="set-row muted">
            {t(
              "Nobody yet. The first person with the claim code or the gate's button becomes its building management.",
            )}
          </li>
        )}
      </ul>
    </>
  );
}

function SetKey({ g }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ key: "", claim: "" });
  const [save, state] = useSetGateKeyMutation();
  const close = () => {
    setOpen(false);
    setForm({ key: "", claim: "" });
    state.reset();
  };
  return (
    <>
      <button className="btn btn-outline" onClick={() => setOpen(true)}>
        {t("Set factory key")}
      </button>
      <Dialog open={open} title={t("Set factory key")} onClose={close}>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await save({
                id: g.id,
                key: form.key.trim(),
                ...(form.claim.trim() && { claim: form.claim.trim() }),
              }).unwrap();
              close();
            } catch {
              /* shown below */
            }
          }}
        >
          <p className="hint">
            {t(
              "From the gate's GET fac (dashboard admin). The current link closes; the gate connects again once it uses this key.",
            )}
          </p>
          <label className="field">
            {t("Factory key")}
            <input
              className="mono"
              value={form.key}
              onChange={(e) => setForm({ ...form, key: e.target.value })}
              required
              minLength={16}
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="field">
            {t("Claim code")}
            <input
              className="mono"
              value={form.claim}
              onChange={(e) => setForm({ ...form, claim: e.target.value })}
              maxLength={12}
              autoComplete="off"
              spellCheck={false}
            />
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
              {t("Save")}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

function Offline({ g, children }) {
  const t = useT();
  if (!g.online) return <p className="muted">{t("The gate is offline.")}</p>;
  return children;
}

// adminOnly: on a claimed gate the relay and door settings are in the main form; only Show PINs is left here.
function InstallerSettings({ g, adminOnly = false }) {
  const t = useT();
  return (
    <Offline g={g}>
      {adminOnly && <h3 className="group-title">{t("Admin only")}</h3>}
      <InstallerForm g={g} adminOnly={adminOnly} />
    </Offline>
  );
}

function InstallerForm({ g, adminOnly }) {
  const t = useT();
  const q = useGetAdminSettingsQuery(g.id);
  const [save, state] = useUpdateAdminSettingsMutation();
  const [changes, setChanges] = useState({});
  const s = q.data && { ...q.data, ...changes };
  const set = (k, v) =>
    adminOnly
      ? save({ id: g.id, [k]: v }).unwrap().then(() => q.refetch(), () => {})
      : setChanges({ ...changes, [k]: v });
  const toggle = (k, label) => (
    <label className="set-row">
      <span>{t(label)}</span>
      <input
        type="checkbox"
        className="switch"
        checked={!!s[k]}
        onChange={(e) => set(k, e.target.checked)}
      />
    </label>
  );
  return (
    <>
      <Loading q={q} />
      {s && (
        <form
          className="group-form"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await save({ id: g.id, ...changes }).unwrap();
              setChanges({});
              q.refetch();
            } catch {
              /* shown below */
            }
          }}
        >
          <div className="group">
            {!adminOnly && (
              <>
                <label className="set-row">
                  <span>{t("Pulse length (ms)")}</span>
                  <input
                    type="number"
                    min={100}
                    max={10000}
                    step={50}
                    value={s.pulseMs ?? ""}
                    onChange={(e) => set("pulseMs", Number(e.target.value))}
                  />
                </label>
                {s.latchOn !== undefined &&
                  toggle("latchOn", "Latch relay mode")}
                {s.latchOn !== undefined && (
                  <label className="set-row">
                    <span>{t("Held open for")}</span>
                    <select
                      value={s.latchS}
                      onChange={(e) => set("latchS", Number(e.target.value))}
                    >
                      {[3, 5, 8, 10].map((n) => (
                        <option key={n} value={n}>
                          {t("{n} s", { n })}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {toggle("doorSensor", "Door sensor fitted")}
                {toggle("exitOpens", "Exit button opens")}
              </>
            )}
            {toggle("showPins", "Show PINs to admins")}
          </div>
          <p className="group-foot">
            {t(
              "Changes go to the gate at once and show in its log with your name.",
            )}
          </p>
          {state.error && (
            <p className="error" role="alert">
              {t(errorMessage(state.error))}
            </p>
          )}
          {!adminOnly && (
            <button
              className="btn btn-primary"
              disabled={!Object.keys(changes).length || state.isLoading}
            >
              {state.isLoading ? t("Saving…") : t("Save")}
            </button>
          )}
        </form>
      )}
    </>
  );
}
