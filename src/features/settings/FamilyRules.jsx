import { useState } from "react";
import {
  useGetFamilyRulesQuery,
  useSetFamilyRulesMutation,
} from "../gate/gateApi";
import { hoursText } from "../gate/pin";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

const HOURS = [4, 12, 24, 72, 168, 336, 720];

export default function FamilyRules({ device }) {
  const t = useT();
  const { data, error } = useGetFamilyRulesQuery(device.id);
  const [save, state] = useSetFamilyRulesMutation();
  const [typed, setTyped] = useState({});
  if (!data)
    return (
      <p
        className={error ? "error" : "muted"}
        role={error ? "alert" : "status"}
      >
        {t(error ? errorMessage(error) : "Loading…")}
      </p>
    );
  const set = (body) => save({ deviceId: device.id, ...body });
  const now = state.isLoading ? { ...data, ...state.originalArgs } : data;
  const toggle = (key, label) => (
    <label className="set-row">
      <span>{t(label)}</span>
      <input
        type="checkbox"
        className="switch"
        checked={now[key]}
        onChange={(e) => set({ [key]: e.target.checked })}
      />
    </label>
  );
  const number = (key, label, min) => (
    <label className="set-row">
      <span>{t(label)}</span>
      <input
        type="number"
        min={min}
        max={50}
        required
        value={typed[key] ?? data[key]}
        onChange={(e) => setTyped({ ...typed, [key]: e.target.value })}
      />
    </label>
  );
  const submit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(
      Object.entries(typed).map(([k, v]) => [k, Number(v)]),
    );
    if (!Object.keys(body).length) return;
    try {
      await set(body).unwrap();
      setTyped({});
    } catch {
      /* shown below */
    }
  };
  return (
    <form className="group-form" onSubmit={submit}>
      <h3 className="group-title">{t("Family")}</h3>
      <div className="group">
        {toggle("familyGuests", "Can invite guests")}
        {toggle("familyLog", "Can see the flat's history")}
        {number("familyMax", "Most family members per flat", 0)}
      </div>
      <p className="group-foot muted">
        {t("A renter has the same limit for their own family.")}
      </p>
      <h3 className="group-title">{t("PINs and cards")}</h3>
      <div className="group">
        {toggle("residentCodes", "Residents can add PINs and cards")}
        {toggle("renterCodes", "Renters can add PINs and cards")}
        {number("codeMax", "Most PINs and cards per person", 1)}
      </div>
      <p className="group-foot muted">
        {t("Only for their own flat. Family members can't add any, and you have no limit.")}
      </p>
      <h3 className="group-title">{t("Guests")}</h3>
      <div className="group">
        {toggle("guestsAllowed", "Guest PINs allowed")}
        {number("guestMax", "Most active PINs per person", 1)}
        <label className="set-row">
          <span>{t("Longest guest PIN")}</span>
          <select
            value={now.guestHours}
            onChange={(e) => set({ guestHours: Number(e.target.value) })}
          >
            {[...new Set([...HOURS, now.guestHours])]
              .sort((a, b) => a - b)
              .map((h) => (
                <option key={h} value={h}>
                  {hoursText(h, t)}
                </option>
              ))}
          </select>
        </label>
      </div>
      {state.error && (
        <p className="error save-note" role="alert">
          {t(errorMessage(state.error))}
        </p>
      )}
      <button
        className="btn btn-primary btn-lg save-all"
        disabled={state.isLoading}
      >
        {t("Save")}
      </button>
    </form>
  );
}
