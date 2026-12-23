import { useState } from "react";
import { Link } from "react-router";
import {
  useChangePasswordMutation,
  useDeleteAccountMutation,
  useGetMeQuery,
  useLogoutMutation,
} from "../auth/authApi";
import {
  useAddLocationMutation,
  useDeleteLocationMutation,
  useGetLocationsQuery,
  useRenameLocationMutation,
} from "../devices/devicesApi";
import Dialog from "../../components/Dialog";
import BackLink from "../../components/BackLink";
import { confirmAction, promptText } from "../../components/AskHost";
import { initials } from "../../components/TopNav";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

function Locations() {
  const t = useT();
  const { data: locations = [] } = useGetLocationsQuery();
  const [add, addState] = useAddLocationMutation();
  const [rename, renameState] = useRenameLocationMutation();
  const [remove, removeState] = useDeleteLocationMutation();
  const [name, setName] = useState("");
  const error = addState.error || renameState.error || removeState.error;

  const submit = async (e) => {
    e.preventDefault();
    try {
      await add({ name }).unwrap();
      setName("");
    } catch {
      /* shown below */
    }
  };
  const onRename = async (l) => {
    const next = await promptText(
      t("New name for {name}", { name: l.name }),
      l.name,
      { title: t("Rename location") },
    );
    if (next && next !== l.name) rename({ id: l.id, name: next });
  };

  return (
    <div className="stack">
      <ul className="list" role="list">
        {locations.map((l) => (
          <li key={l.id} className="list-row">
            <div className="list-text">
              <span className="list-title">{l.name}</span>
              <span className="muted small">
                {t("{n} devices", { n: l._count?.devices ?? 0 })}
              </span>
            </div>
            <div className="row-actions">
              <button
                className="btn btn-sm btn-outline"
                onClick={() => onRename(l)}
              >
                {t("Rename")}
              </button>
              <button
                className="btn btn-sm btn-danger-outline"
                disabled={removeState.isLoading}
                onClick={async () =>
                  (await confirmAction(
                    t("Delete location {name}?", { name: l.name }),
                    { danger: true, confirmLabel: t("Delete") },
                  )) && remove(l.id)
                }
              >
                {t("Delete")}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <form className="input-row" onSubmit={submit}>
        <input
          className="text-input"
          aria-label={t("New location name")}
          placeholder={t("New location name")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={60}
        />
        <button className="btn btn-primary" disabled={addState.isLoading}>
          {t("Add")}
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
    </div>
  );
}

export function PasswordDialog({ open, onClose }) {
  const t = useT();
  const [change, { isLoading, error, isSuccess, reset }] =
    useChangePasswordMutation();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "" });
  const close = () => {
    setForm({ currentPassword: "", newPassword: "" });
    reset();
    onClose();
  };
  const submit = (e) => {
    e.preventDefault();
    change(form);
  };
  return (
    <Dialog open={open} title={t("Change password")} onClose={close}>
      {isSuccess ? (
        <div className="stack">
          <p role="status">
            {t("Password changed. Other devices are signed out.")}
          </p>
          <div className="dialog-actions">
            <button className="btn btn-primary" onClick={close}>
              {t("Done")}
            </button>
          </div>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <label className="field">
            {t("Current password")}
            <input
              type="password"
              autoComplete="current-password"
              required
              value={form.currentPassword}
              onChange={(e) =>
                setForm({ ...form, currentPassword: e.target.value })
              }
            />
          </label>
          <label className="field">
            {t("New password")}
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={form.newPassword}
              onChange={(e) =>
                setForm({ ...form, newPassword: e.target.value })
              }
            />
            <span className="hint">{t("At least 8 characters")}</span>
          </label>
          {error && (
            <p className="error" role="alert">
              {t(errorMessage(error))}
            </p>
          )}
          <div className="dialog-actions">
            <button type="button" className="btn btn-outline" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="btn btn-primary" disabled={isLoading}>
              {isLoading ? t("Saving…") : t("Change password")}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function DeleteDialog({ open, onClose }) {
  const t = useT();
  const [remove, { isLoading, error, reset }] = useDeleteAccountMutation();
  const [password, setPassword] = useState("");
  const close = () => {
    setPassword("");
    reset();
    onClose();
  };
  return (
    <Dialog open={open} title={t("Delete account")} onClose={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          remove({ password });
        }}
      >
        <p>
          {t(
            "This removes your account, locations and devices from the app. Residents, PINs and cards stay on the devices.",
          )}
        </p>
        <label className="field">
          {t("Password")}
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {t(errorMessage(error))}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="btn btn-danger" disabled={isLoading}>
            {isLoading ? t("Deleting…") : t("Delete account")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const ICON = {
  family:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  settings: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4",
  locations:
    "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
  password: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  network: "M3 9a14 14 0 0 1 18 0M6 12.5a9 9 0 0 1 12 0M9 16a4.5 4.5 0 0 1 6 0M12 19.5h.01",
  bluetooth: "m7 7 10 10-5 4V3l5 4L7 17",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  alarms: "M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12",
  device: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4",
  delete: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
};

export function MenuRow({ icon, label, hint, value, to, onClick }) {
  const body = (
    <>
      <span className="menu-icon" aria-hidden="true">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={ICON[icon]} />
        </svg>
      </span>
      <span className="menu-label">
        {label}
        {hint && <span className="muted small block">{hint}</span>}
      </span>
      {value != null && <span className="menu-value">{value}</span>}
      <svg
        className="chevron"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="m9 6 6 6-6 6" />
      </svg>
    </>
  );
  return to ? (
    <Link to={to} className="menu-row">
      {body}
    </Link>
  ) : (
    <button type="button" className="menu-row" onClick={onClick}>
      {body}
    </button>
  );
}

export default function AccountPage() {
  const t = useT();
  const { data: me } = useGetMeQuery();
  const { data: locations = [] } = useGetLocationsQuery();
  const [logout, { isLoading }] = useLogoutMutation();
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  return (
    <section className="stack-lg narrow-page">
      <div className="sub-head">
        <BackLink to="/" />
        <h1>{t("Account")}</h1>
      </div>
      <div className="profile-card">
        <span className="avatar avatar-lg" aria-hidden="true">
          {initials(me?.name)}
        </span>
        <div className="list-text">
          <span className="profile-name">{me?.name}</span>
          <span className="muted">{me?.email}</span>
        </div>
      </div>
      <div className="settings-section">
        <h2>{t("App")}</h2>
        <div className="menu">
          <MenuRow
            icon="settings"
            label={t("Settings")}
            value={t("Language, open style")}
            to="/settings"
          />
          <MenuRow
            icon="locations"
            label={t("Locations")}
            value={locations.length}
            onClick={() => setDialog("locations")}
          />
        </div>
      </div>
      <div className="settings-section">
        <h2>{t("Account")}</h2>
        <div className="menu">
          <MenuRow
            icon="password"
            label={t("Change password")}
            onClick={() => setDialog("password")}
          />
          <MenuRow
            icon="delete"
            label={t("Delete account")}
            onClick={() => setDialog("delete")}
          />
        </div>
      </div>
      <button
        className="signout-btn"
        onClick={() => logout()}
        disabled={isLoading}
      >
        {t("Sign out")}
      </button>
      <Dialog
        open={dialog === "locations"}
        title={t("Locations")}
        onClose={close}
      >
        <Locations />
      </Dialog>
      <PasswordDialog open={dialog === "password"} onClose={close} />
      <DeleteDialog open={dialog === "delete"} onClose={close} />
    </section>
  );
}
