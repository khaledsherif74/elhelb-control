import { useState } from "react";
import { useSettings } from "../features/settings/useSettings";
import { useT } from "../i18n";

export default function OpenControl({
  name,
  disabled,
  busy,
  onOpen,
  tapButton,
}) {
  const { openStyle } = useSettings();
  const t = useT();
  const [value, setValue] = useState(0);

  if (openStyle !== "SLIDE" || disabled) return tapButton;

  const release = () => {
    if (value >= 100 && !busy) onOpen();
    setValue(0);
  };
  return (
    <label className="slide">
      <span className="slide-text">
        {busy ? t("Opening…") : t("Slide to open")}
      </span>
      <input
        type="range"
        min="0"
        max="100"
        value={value}
        disabled={busy}
        aria-label={t("Slide to open {name}", { name })}
        onChange={(e) => setValue(Number(e.target.value))}
        onPointerUp={release}
        onKeyUp={() => value >= 100 && release()}
        onBlur={() => setValue(0)}
      />
    </label>
  );
}
