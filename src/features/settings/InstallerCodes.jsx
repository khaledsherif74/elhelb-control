import { useState } from "react";
import {
  useGetInstallerCodesQuery,
  useRemoveInstallerCodeMutation,
} from "../gate/gateApi";
import { scopeOf } from "../gate/can";
import PinDialog from "../gate/PinDialog";
import CardDialog from "../gate/CardDialog";
import { confirmAction } from "../../components/AskHost";
import { errorMessage } from "../../app/api";
import { useT } from "../../i18n";

const PIN_DIGITS = { min: 6, max: 6 };

export default function InstallerCodes({ device }) {
  const t = useT();
  const { data: codes = [], error } = useGetInstallerCodesQuery(device.id, {
    skip: !device.online,
  });
  const [remove, removeState] = useRemoveInstallerCodeMutation();
  const [adding, setAdding] = useState(null);
  if (scopeOf(device, "lockSettings") !== "all" || !device.online) return null;
  const close = () => setAdding(null);
  const drop = async (c, name) => {
    if (
      await confirmAction(
        t("Remove {label}? It stops working on the keypad.", { label: name }),
        { danger: true, confirmLabel: t("Remove") },
      )
    )
      remove({ deviceId: device.id, credentialId: c.id });
  };
  const failed = error || removeState.error;
  return (
    <>
      <h3 className="group-title">{t("Installer codes and cards")}</h3>
      {failed && (
        <p className="error group-foot" role="alert">
          {t(errorMessage(failed))}
        </p>
      )}
      {codes.length > 0 && (
        <ul className="group" role="list">
          {codes.map((c) => {
            const name = t(c.type === "pin" ? "PIN {v}" : "Card {v}", {
              v: c.value,
            });
            return (
              <li key={c.id} className="set-row">
                <span className="alarm-text">
                  <span>{name}</span>
                  <span className={c.factory ? "error small" : "muted small"}>
                    {c.factory
                      ? t("Factory default: add your own, then remove it")
                      : c.label}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-danger-outline"
                  aria-label={t("Remove {label}", { label: name })}
                  disabled={removeState.isLoading}
                  onClick={() => drop(c, name)}
                >
                  {t("Remove")}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="row-actions wrap">
        <button
          type="button"
          className="btn btn-soft"
          onClick={() => setAdding("pin")}
        >
          {t("+ PIN")}
        </button>
        <button
          type="button"
          className="btn btn-soft"
          onClick={() => setAdding("card")}
        >
          {t("+ Card")}
        </button>
      </div>
      <p className="group-foot">
        {t(
          "They start installer mode at the keypad. They don't open the gate.",
        )}
      </p>
      <PinDialog
        device={{
          ...device,
          rules: { ...device.rules, pinLength: PIN_DIGITS },
        }}
        open={adding === "pin"}
        installer
        onClose={close}
      />
      <CardDialog
        device={device}
        open={adding === "card"}
        installer
        onClose={close}
      />
    </>
  );
}
