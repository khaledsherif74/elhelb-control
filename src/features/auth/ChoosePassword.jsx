import { useState } from "react";
import { useDispatch } from "react-redux";
import { useChangePasswordMutation, useLogoutMutation } from "./authApi";
import { refreshSession } from "./refreshSession";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

export default function ChoosePassword() {
  const t = useT();
  const dispatch = useDispatch();
  const [change, { isLoading, error }] = useChangePasswordMutation();
  const [logout] = useLogoutMutation();
  const [form, setForm] = useState({ next: "", again: "" });
  const [differ, setDiffer] = useState(false);
  const set = (k) => (e) => {
    setDiffer(false);
    setForm({ ...form, [k]: e.target.value });
  };
  const submit = async (e) => {
    e.preventDefault();
    if (form.next !== form.again) return setDiffer(true);
    try {
      await change({ newPassword: form.next }).unwrap();
      await refreshSession(dispatch);
    } catch {
      /* shown below */
    }
  };
  const field = (k, label) => (
    <label className="field">
      {t(label)}
      <input
        type="password"
        value={form[k]}
        onChange={set(k)}
        required
        minLength={8}
        maxLength={72}
        autoComplete="new-password"
      />
    </label>
  );
  return (
    <main className="auth">
      <form className="card auth-card" onSubmit={submit}>
        <h1>{t("Choose your password")}</h1>
        <p className="muted">
          {t(
            "You signed in with a one-time password. Choose your own to continue.",
          )}
        </p>
        {field("next", "New password")}
        {field("again", "Repeat password")}
        <span className="hint">{t("At least 8 characters")}</span>
        {(differ || error) && (
          <p className="error" role="alert">
            {t(differ ? "The passwords are not the same" : errorMessage(error))}
          </p>
        )}
        <button className="btn btn-primary btn-lg" disabled={isLoading}>
          {isLoading ? t("Please wait…") : t("Save and continue")}
        </button>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => logout()}
        >
          {t("Sign out")}
        </button>
      </form>
    </main>
  );
}
