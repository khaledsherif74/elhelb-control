import { useState } from "react";
import { useT } from "../../i18n";

// v27 cloud link: the address and key the gate's admin types on the gate's Dev page.
// The key is shown once: only its hash is kept.
export default function CloudLinkKey({ link }) {
  const t = useT();
  const [copied, setCopied] = useState("");
  const copy = async (what, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      /* no clipboard: the text can still be selected */
    }
  };
  const field = (what, label, value) => (
    <div className="field">
      {t(label)}
      <div className="copy-row">
        <input value={value} readOnly aria-label={t(label)} onFocus={(e) => e.target.select()} />
        <button type="button" className="btn btn-sm btn-outline" onClick={() => copy(what, value)}>
          {copied === what ? t("Copied") : t("Copy")}
        </button>
      </div>
    </div>
  );
  return (
    <div className="stack" role="group" aria-label={t("Cloud link key")}>
      <ol className="steps">
        <li>{t("Open the gate's own dashboard, Dev page, Cloud link (admin login).")}</li>
        <li>{t("Enter this server address and key, switch the link on and save.")}</li>
        <li>{t("The gate connects within a few seconds. Its status shows here.")}</li>
      </ol>
      {field("url", "Server address", link.url)}
      {field("key", "Key", link.key)}
      <p className="hint">
        {t("This key is shown only once. If it is lost, make a new one.")}
      </p>
    </div>
  );
}
