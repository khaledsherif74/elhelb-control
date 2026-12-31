import { useMemo, useState } from "react";
import { useT } from "../../i18n";
import { useSettings } from "../../features/settings/useSettings";
import { COUNTRIES, joinPhone, maxDigits, splitPhone, typedPhone } from "./phoneNumber";

export default function PhoneField({ value, onChange, disabled }) {
  const t = useT();
  const { language } = useSettings();
  const [typed, setPhone] = useState(() => splitPhone(value));
  // Another person was opened: show theirs. Otherwise keep the chosen country.
  const phone = joinPhone(typed) === (value ?? "") ? typed : splitPhone(value);
  const { country, digits } = phone;
  const list = useMemo(() => {
    const nameOf = (c) => c.names[language] ?? c.names.EN;
    return COUNTRIES.map((c) => [c.iso, `${nameOf(c)} (+${c.dial})`]).sort((a, b) =>
      a[1].localeCompare(b[1]),
    );
  }, [language]);
  const change = (next) => {
    setPhone(next);
    onChange(joinPhone(next));
  };
  return (
    <div className="field">
      <span>{t("Phone (optional)")}</span>
      <div className="row-2">
        <select
          aria-label={t("Country")}
          value={country.iso}
          onChange={(e) =>
            change(typedPhone(digits, COUNTRIES.find((c) => c.iso === e.target.value)))
          }
          disabled={disabled}
        >
          {list.map(([iso, name]) => (
            <option key={iso} value={iso}>
              {name}
            </option>
          ))}
        </select>
        <input
          aria-label={t("Phone (optional)")}
          dir="ltr"
          value={digits}
          onChange={(e) => change(typedPhone(e.target.value, country))}
          inputMode="tel"
          // Room for a pasted +20 10…, until the number is complete.
          maxLength={digits.length < maxDigits(country) ? 20 : digits.length}
          autoComplete="off"
          disabled={disabled}
        />
      </div>
      {!disabled && (
        <span className="hint">
          {t("Mobile numbers: {n} digits after +{code}, like {example}", {
            n: country.digits,
            code: country.dial,
            example: country.example,
          })}
        </span>
      )}
    </div>
  );
}
