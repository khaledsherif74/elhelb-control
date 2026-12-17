import { useState } from "react";
import {
  useAddMemberMutation,
  useGetMembersQuery,
  useRemoveMemberMutation,
  useUpdateMemberMutation,
} from "./gateApi";
import { errorMessage } from "../../app/api";
import { confirmAction } from "../../components/AskHost";
import { useT } from "../../i18n";

const ROLE = { OWNER: "Building mgmt", MEMBER: "Resident" };

export default function PeopleTab({ device }) {
  const t = useT();
  const { data: people = [], isLoading, error } = useGetMembersQuery(device.id);
  const [add, addState] = useAddMemberMutation();
  const [update, updateState] = useUpdateMemberMutation();
  const [remove, removeState] = useRemoveMemberMutation();
  const [form, setForm] = useState({ email: "", role: "MEMBER" });

  const submit = async (e) => {
    e.preventDefault();
    try {
      await add({ deviceId: device.id, ...form }).unwrap();
      setForm({ email: "", role: "MEMBER" });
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
      {
        confirmLabel: t("Remove"),
        danger: true,
      },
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

  return (
    <section className="stack" aria-label={t("People")}>
      <ul className="group" role="list">
        {people.map((p) => (
          <li key={p.id} className="set-row">
            <span className="alarm-text">
              <span>
                {p.you ? t("{name} (you)", { name: p.name }) : p.name}
              </span>
              <span className="muted small">{p.email}</span>
            </span>
            {p.you ? (
              <span className="muted small">{t(ROLE[p.role])}</span>
            ) : (
              <span className="row-actions">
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
                  {Object.entries(ROLE).map(([v, label]) => (
                    <option key={v} value={v}>
                      {t(label)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => drop(p)}
                >
                  {t("Remove")}
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <form className="stack" onSubmit={submit} aria-label={t("Add a person")}>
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
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              {Object.entries(ROLE).map(([v, label]) => (
                <option key={v} value={v}>
                  {t(label)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="hint">
          {t(
            "Residents can open the gate and see its status. Building management can also manage residents, PINs, settings and people.",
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
    </section>
  );
}
