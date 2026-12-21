import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import { useAddResidentMutation, useEditResidentMutation } from "./gateApi";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

export const flatProps = (device, t) =>
  device?.rules?.features?.flatDigits
    ? {
        maxLength: 4,
        pattern: "[0-9]{1,4}",
        inputMode: "numeric",
        title: t("1-4 digits"),
      }
    : {
        maxLength: 10,
        pattern: "[0-9A-Za-z\\-]+",
        title: t("Letters, digits or -"),
      };

export default function ResidentDialog({ device, open, resident, onClose }) {
  const [add, addState] = useAddResidentMutation();
  const [edit, editState] = useEditResidentMutation();
  const state = resident ? editState : addState;
  const [form, setForm] = useState({ flat: "", name: "", phone: "" });

  useEffect(() => {
    if (open)
      setForm({
        flat: resident?.flat ?? "",
        name: resident?.name ?? "",
        phone: resident?.phone ?? "",
      });
  }, [open, resident]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const t = useT();
  const close = () => {
    addState.reset();
    editState.reset();
    onClose();
  };
  const submit = async (e) => {
    e.preventDefault();
    const body = {
      flat: form.flat.trim(),
      name: form.name.trim(),
      phone: form.phone.trim() || undefined,
    };
    try {
      if (resident)
        await edit({
          deviceId: device.id,
          residentId: resident.id,
          ...body,
          phone: form.phone.trim(),
        }).unwrap();
      else await add({ deviceId: device.id, ...body }).unwrap();
      close();
    } catch {
      /* shown below */
    }
  };

  return (
    <Dialog
      open={open}
      title={resident ? t("Edit resident") : t("Add resident")}
      onClose={close}
    >
      <form className="stack" onSubmit={submit}>
        <label className="field">
          {t("Flat / unit number")}
          <input
            value={form.flat}
            onChange={set("flat")}
            required
            {...flatProps(device, t)}
          />
          <span className="hint">
            {t("Visitors call this flat with {code} on the keypad.", {
              code: device.rules.flatCallExample.replace(
                "14",
                form.flat || "14",
              ),
            })}
          </span>
        </label>
        <label className="field">
          {t("Full name")}
          <input
            value={form.name}
            onChange={set("name")}
            required
            maxLength={80}
            autoComplete="off"
          />
        </label>
        <label className="field">
          {t("Phone (optional)")}
          <input
            value={form.phone}
            onChange={set("phone")}
            inputMode="tel"
            maxLength={20}
            autoComplete="off"
          />
        </label>
        {state.error && (
          <p className="error" role="alert">
            {t(errorMessage(state.error))}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="btn btn-primary" disabled={state.isLoading}>
            {state.isLoading ? t("Saving…") : t("Save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
