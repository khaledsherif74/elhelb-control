import { useT } from "../../i18n";

export default function LabelField({ value, onChange, ...input }) {
  const t = useT();
  return (
    <label className="field">
      {t("Label (optional)")}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t("Blue card, car, office")}
        maxLength={40}
        {...input}
      />
      <span className="hint">{t("It can't be changed later.")}</span>
    </label>
  );
}
