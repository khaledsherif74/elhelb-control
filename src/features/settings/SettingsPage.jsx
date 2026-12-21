import { useUpdateMeMutation } from "../auth/authApi";
import { useSettings } from "./useSettings";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";
import BackLink from "../../components/BackLink";
import NotificationPrefs from "./NotificationPrefs";
import { GateSettingsMenu } from "./GateSettingsPanel";

export function Choices({ name, legend, value, options, onChange, variant }) {
  const t = useT();
  return (
    <fieldset className="settings-section fieldset">
      <legend>
        <h2>{t(legend)}</h2>
      </legend>
      <div className={variant} style={{ "--n": options.length }}>
        {options.map((o) => (
          <label key={o.value} className={`${variant}-item`} lang={o.lang}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.art}
            <span className="choice-label">{o.raw ?? t(o.label)}</span>
            {o.hint && <span className="hint">{t(o.hint)}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const TapArt = (
  <span className="art-tap" aria-hidden="true">
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 2v10M18.4 6.6a9 9 0 1 1-12.8 0" />
    </svg>
  </span>
);
const SlideArt = (
  <span className="art-slide" aria-hidden="true">
    <span className="art-slide-knob">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </span>
  </span>
);

export default function SettingsPage() {
  const t = useT();
  const settings = useSettings();
  const [update, { error }] = useUpdateMeMutation();
  return (
    <>
    <section className="stack-lg narrow-page">
      <div className="sub-head">
        <BackLink to="/account" />
        <h1>{t("Settings")}</h1>
      </div>
      <Choices
        name="openStyle"
        legend="How the Open button works"
        variant="style-cards"
        value={settings.openStyle}
        onChange={(v) => update({ openStyle: v })}
        options={[
          {
            value: "TAP",
            label: "Tap to open",
            hint: "One tap, fastest",
            art: TapArt,
          },
          {
            value: "SLIDE",
            label: "Slide to open",
            hint: "Stops pocket taps",
            art: SlideArt,
          },
        ]}
      />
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
      <NotificationPrefs />
    </section>
    <GateSettingsMenu />
    </>
  );
}
