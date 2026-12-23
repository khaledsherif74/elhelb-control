import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { errorMessage } from "../../app/api";
import { confirmAction, promptText } from "../../components/AskHost";
import { useGetMeQuery } from "../auth/authApi";
import { useT } from "../../i18n";
import {
  useDeleteAdminUserMutation,
  useGetAdminUserQuery,
  useRemoveUserAccessMutation,
  useResetUserPasswordMutation,
  useSignOutUserMutation,
  useUpdateAdminUserMutation,
} from "./adminApi";
import { Loading, when } from "./AdminPages";
import { PersonRole } from "./AdminGate";

export const ACCOUNT_TYPES = [
  ["USER", "Regular"],
  ["INSTALLER", "Installer"],
  ["ADMIN", "Admin"],
];

export default function AdminUser() {
  const t = useT();
  const id = Number(useParams().id);
  const q = useGetAdminUserQuery(id);
  const { data: me } = useGetMeQuery();
  const u = q.data;
  const self = u && me?.id === u.id;
  return (
    <>
      <Link to="/admin/users" className="back-text">
        {t("Users")}
      </Link>
      <Loading q={q} />
      {u && (
        <>
          <div>
            <h1>{u.name}</h1>
            <p className="muted">
              {u.email} · {t("Joined")} {when(u.createdAt)}
            </p>
          </div>
          <EditUser u={u} self={self} />
          <h2>{t("Gates")}</h2>
          <Gates u={u} />
          <h2>{t("Account actions")}</h2>
          <Actions u={u} self={self} />
        </>
      )}
    </>
  );
}

function EditUser({ u, self }) {
  const t = useT();
  const [form, setForm] = useState(u);
  const [save, state] = useUpdateAdminUserMutation();
  useEffect(() => setForm(u), [u]);
  const changes = Object.fromEntries(
    ["name", "email", "role"]
      .filter((k) => form[k] !== u[k])
      .map((k) => [k, form[k]]),
  );
  const set = (k) => (e) => {
    state.reset();
    setForm({ ...form, [k]: e.target.value });
  };
  return (
    <form
      className="group-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          changes.role === "ADMIN" &&
          !(await confirmAction(
            t(
              "Make {name} an admin? Admins see and control every gate and user.",
              { name: u.name },
            ),
            { confirmLabel: t("Make admin") },
          ))
        )
          return;
        save({ id: u.id, ...changes });
      }}
    >
      <div className="group">
        <label className="set-row">
          <span>{t("Name")}</span>
          <input
            value={form.name}
            onChange={set("name")}
            required
            maxLength={100}
          />
        </label>
        <label className="set-row">
          <span>{t("Email")}</span>
          <input
            type="email"
            value={form.email}
            onChange={set("email")}
            required
            maxLength={191}
          />
        </label>
        <label className="set-row">
          <span>{t("Account type")}</span>
          <select value={form.role} onChange={set("role")} disabled={self}>
            {ACCOUNT_TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {t(l)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="group-foot">
        {self
          ? t("You can't change your own account type.")
          : t(
              "Installers set up gates and hand them over. Admins see and control everything.",
            )}
      </p>
      {state.error && (
        <p className="error" role="alert">
          {t(errorMessage(state.error))}
        </p>
      )}
      {state.isSuccess && !Object.keys(changes).length && (
        <p className="ok-text" role="status">
          {t("Saved")}
        </p>
      )}
      <button
        className="btn btn-primary"
        disabled={!Object.keys(changes).length || state.isLoading}
      >
        {state.isLoading ? t("Saving…") : t("Save")}
      </button>
    </form>
  );
}

const GATE_ROLE = {
  OWNER: "Building manager",
  MEMBER: "Resident",
  INSTALLER: "Installer",
  GUARD: "Guard",
};

function Gates({ u }) {
  const t = useT();
  const [remove, state] = useRemoveUserAccessMutation();
  if (!u.devices.length) return <p className="muted">{t("No gates.")}</p>;
  return (
    <>
      <ul className="group" role="list">
        {u.devices.map((d) => (
          <li key={d.id} className="set-row user-gate">
            <span className="alarm-text">
              {d.gateId ? (
                <Link to={`/admin/gates/${d.gateId}`}>{d.name}</Link>
              ) : (
                <span>{d.name}</span>
              )}
              <span className="muted small">
                {t(GATE_ROLE[d.role] ?? d.role)}
                {d.endsAt &&
                  ` · ${t("until {date}", { date: when(d.endsAt) })}`}
              </span>
            </span>
            <span className="row-actions">
              {d.gateId && (
                <PersonRole g={{ id: d.gateId }} p={{ ...d, name: u.name }} />
              )}
              <button
                type="button"
                className="btn btn-sm btn-danger-outline"
                disabled={state.isLoading}
                onClick={async () => {
                  if (
                    await confirmAction(
                      t(
                        "Remove {name} from {gate}? Their Bluetooth passes for it stop working.",
                        {
                          name: u.name,
                          gate: d.name,
                        },
                      ),
                      { confirmLabel: t("Remove"), danger: true },
                    )
                  )
                    remove({ id: u.id, deviceId: d.id });
                }}
              >
                {t("Remove")}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {state.error && (
        <p className="error" role="alert">
          {t(errorMessage(state.error))}
        </p>
      )}
    </>
  );
}

function Actions({ u, self }) {
  const t = useT();
  const navigate = useNavigate();
  const [reset, resetState] = useResetUserPasswordMutation();
  const [signOut, signOutState] = useSignOutUserMutation();
  const [del, delState] = useDeleteAdminUserMutation();
  const error = resetState.error || signOutState.error || delState.error;
  return (
    <>
      <div className="action-row">
        <button
          className="btn btn-outline"
          disabled={resetState.isLoading}
          onClick={async () => {
            if (
              await confirmAction(
                t(
                  "Give {name} a new temporary password? They are signed out everywhere.",
                  { name: u.name },
                ),
                { confirmLabel: t("Reset password") },
              )
            )
              reset(u.id);
          }}
        >
          {t("Reset password")}
        </button>
        <button
          className="btn btn-outline"
          disabled={signOutState.isLoading}
          onClick={() => signOut(u.id)}
        >
          {signOutState.isSuccess ? t("Signed out") : t("Sign out everywhere")}
        </button>
        {!self && (
          <button
            className="btn btn-danger-outline"
            disabled={delState.isLoading}
            onClick={async () => {
              const typed = await promptText(
                t(
                  "Delete {name}'s account? Gates only they manage are released. Type their email to confirm.",
                  {
                    name: u.name,
                  },
                ),
                "",
                { confirmLabel: t("Delete account"), danger: true },
              );
              if (typed == null) return;
              try {
                await del({ id: u.id, confirm: typed }).unwrap();
                navigate("/admin/users");
              } catch {
                /* shown below */
              }
            }}
          >
            {t("Delete account")}
          </button>
        )}
      </div>
      {resetState.data && (
        <div className="card stack">
          <p>
            {t(
              "{email} can sign in with this temporary password. It is shown only once; ask them to change it.",
              {
                email: u.email,
              },
            )}
          </p>
          <input
            className="mono"
            readOnly
            value={resetState.data.password}
            aria-label={t("Temporary password")}
            onFocus={(e) => e.target.select()}
          />
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
    </>
  );
}
