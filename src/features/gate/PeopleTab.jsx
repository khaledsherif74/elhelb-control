import { useState } from "react";
import { flatProps } from "./ResidentDialog";
import {
  useAddMemberMutation,
  useGetMembersQuery,
  useRemoveMemberMutation,
  useUpdateMemberMutation,
} from "./gateApi";
import { errorMessage } from "../../app/api";
import { confirmAction } from "../../components/AskHost";
import { scopeOf } from "./can";
import { useT } from "../../i18n";

const label = (p) =>
  p.role === "MEMBER"
    ? p.endsAt
      ? "Renter"
      : "Resident"
    : { OWNER: "Building mgmt", INSTALLER: "Installer", GUARD: "Guard" }[
        p.role
      ];

const day = (iso) => (iso ? iso.slice(0, 10) : "");
const toIso = (d) => (d ? new Date(`${d}T23:59:59`).toISOString() : null);

export default function PeopleTab({ device }) {
  const t = useT();
  const { data: people = [], isLoading, error } = useGetMembersQuery(device.id);
  const [add, addState] = useAddMemberMutation();
  const [update, updateState] = useUpdateMemberMutation();
  const [remove, removeState] = useRemoveMemberMutation();
  const manager =
    device.role === "INSTALLER" || (device.role === "OWNER" && !device.flat);
  const kinds = [
    ...(scopeOf(device, "inviteResidents") === "all"
      ? [["resident", "Resident"]]
      : []),
    ...(scopeOf(device, "createRenter") !== "none"
      ? [["renter", "Renter"]]
      : []),
    ...(manager
      ? [
          ["guard", "Guard"],
          ["mgmt", "Building mgmt"],
        ]
      : []),
    ...(device.role === "INSTALLER" ? [["installer", "Installer"]] : []),
  ];
  const [form, setForm] = useState({
    email: "",
    kind: kinds[0]?.[0] ?? "renter",
    flat: device.flat ?? "",
    endsOn: "",
  });
  const needsFlat = ["resident", "renter"].includes(form.kind);

  const submit = async (e) => {
    e.preventDefault();
    const body = {
      email: form.email,
      role: {
        resident: "MEMBER",
        renter: "MEMBER",
        guard: "GUARD",
        mgmt: "OWNER",
        installer: "INSTALLER",
      }[form.kind],
      ...(form.flat && { flat: form.flat }),
      ...(form.kind === "renter" && { endsAt: toIso(form.endsOn) }),
    };
    try {
      await add({ deviceId: device.id, ...body }).unwrap();
      setForm({ ...form, email: "", endsOn: "" });
    } catch {
      /* shown below */
    }
  };
  const drop = async (p) =>
    (await confirmAction(
      t("Remove {name} from {gate}? They can no longer open it from the app.", {
        name: p.name,
        gate: device.name,
      }),
      { confirmLabel: t("Remove"), danger: true },
    )) && remove({ deviceId: device.id, memberId: p.id });

  if (isLoading)
    return (
      <p className="muted" role="status">
        {t("Loading…")}
      </p>
    );
  if (error)
    return (
      <p className="error" role="alert">
        {t(errorMessage(error))}
      </p>
    );
  const actionError = addState.error || updateState.error || removeState.error;
  const mayExtend = (p) =>
    scopeOf(device, "extendRenter") === "all" ||
    (scopeOf(device, "extendRenter") === "own" &&
      p.endsAt &&
      p.flat === device.flat);

  return (
    <section className="stack" aria-labelledby="app-users-title">
      <div className="section-head">
        <h2 id="app-users-title">{t("App users")}</h2>
      </div>
      <ul className="group" role="list">
        {people.map((p) => (
          <li key={p.id} className="set-row">
            <span className="alarm-text">
              <span>
                {p.you ? t("{name} (you)", { name: p.name }) : p.name}
              </span>
              <span className="muted small">
                {[p.email, p.flat && t("Flat {flat}", { flat: p.flat })]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            {p.you ? (
              <span className="muted small">{t(label(p))}</span>
            ) : (
              <span className="row-actions">
                {manager ? (
                  <select
                    aria-label={t("Role of {name}", { name: p.name })}
                    value={p.role}
                    onChange={(e) =>
                      update({
                        deviceId: device.id,
                        memberId: p.id,
                        role: e.target.value,
                      })
                    }
                  >
                    {[
                      ["MEMBER", "Resident"],
                      ["GUARD", "Guard"],
                      ["OWNER", "Building mgmt"],
                      ...(device.role === "INSTALLER"
                        ? [["INSTALLER", "Installer"]]
                        : []),
                    ].map(([v, l]) => (
                      <option key={v} value={v}>
                        {t(l)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="muted small">{t(label(p))}</span>
                )}
                {p.endsAt && mayExtend(p) && (
                  <input
                    type="date"
                    aria-label={t("End date of {name}", { name: p.name })}
                    value={day(p.endsAt)}
                    onChange={(e) =>
                      e.target.value &&
                      update({
                        deviceId: device.id,
                        memberId: p.id,
                        endsAt: toIso(e.target.value),
                      })
                    }
                  />
                )}
                {(manager || (p.endsAt && mayExtend(p))) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => drop(p)}
                  >
                    {t("Remove")}
                  </button>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {kinds.length > 0 && (
        <form
          className="card stack"
          onSubmit={submit}
          aria-label={t("Add a person")}
        >
          <div className="row-2">
            <label className="field">
              {t("Their account email")}
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                maxLength={191}
                autoComplete="off"
              />
            </label>
            <label className="field">
              {t("Role")}
              <select
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value })}
              >
                {kinds.map(([v, l]) => (
                  <option key={v} value={v}>
                    {t(l)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row-2">
            <label className="field">
              {t("Flat")}
              <input
                value={form.flat}
                onChange={(e) => setForm({ ...form, flat: e.target.value })}
                required={needsFlat}
                {...flatProps(device, t)}
                disabled={
                  scopeOf(device, "createRenter") === "own" &&
                  form.kind === "renter"
                }
              />
            </label>
            {form.kind === "renter" && (
              <label className="field">
                {t("Ends on")}
                <input
                  type="date"
                  value={form.endsOn}
                  onChange={(e) => setForm({ ...form, endsOn: e.target.value })}
                  required
                  min={day(new Date().toISOString())}
                />
              </label>
            )}
          </div>
          <p className="hint">
            {t(
              "A renter's access stops on the end date. Residents can open the gate and see its status; what else each role can do is set in the admin console.",
            )}
          </p>
          {actionError && (
            <p className="error" role="alert">
              {t(errorMessage(actionError))}
            </p>
          )}
          <div>
            <button className="btn btn-primary" disabled={addState.isLoading}>
              {addState.isLoading ? t("Adding…") : t("Add person")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
