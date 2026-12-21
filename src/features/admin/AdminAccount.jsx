import { useState } from "react";
import {
  useGetMeQuery,
  useLogoutMutation,
  useUpdateMeMutation,
} from "../auth/authApi";
import { useSettings } from "../settings/useSettings";
import { Choices } from "../settings/SettingsPage";
import { MenuRow, PasswordDialog } from "../account/AccountPage";
import { initials } from "../../components/TopNav";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

export default function AdminAccount() {
  const t = useT();
  const { data: me } = useGetMeQuery();
  const settings = useSettings();
  const [update, { error }] = useUpdateMeMutation();
  const [logout, { isLoading }] = useLogoutMutation();
  const [password, setPassword] = useState(false);
  return (
    <section className="stack-lg narrow-page">
      <h1>{t("Account")}</h1>
      <div className="profile-card">
        <span className="avatar avatar-lg" aria-hidden="true">
          {initials(me?.name)}
        </span>
        <div className="list-text">
          <span className="profile-name">{me?.name}</span>
          <span className="muted">{me?.email}</span>
          <span className="muted small">{t("Admin")}</span>
        </div>
      </div>
      <Choices
        name="language"
        legend="Language"
        variant="segmented"
        value={settings.language}
        onChange={(v) => update({ language: v })}
        options={[
          { value: "EN", raw: "English", lang: "en" },
          { value: "AR", raw: "العربية", lang: "ar" },
        ]}
      />
      <Choices
        name="theme"
        legend="Appearance"
        variant="segmented"
        value={settings.theme}
        onChange={(v) => update({ theme: v })}
        options={[
          { value: "LIGHT", label: "Light" },
          { value: "DARK", label: "Dark" },
          { value: "SYSTEM", label: "System" },
        ]}
      />
      {error && (
        <p className="error" role="alert">
          {t(errorMessage(error))}
        </p>
      )}
      <div className="settings-section">
        <h2>{t("Account")}</h2>
        <div className="menu">
          <MenuRow
            icon="password"
            label={t("Change password")}
            onClick={() => setPassword(true)}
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
      <PasswordDialog open={password} onClose={() => setPassword(false)} />
    </section>
  );
}
