import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import Dialog from "../../components/Dialog";
import {
  useAddCardMutation,
  useCancelLearnMutation,
  useLearnCardMutation,
} from "./gateApi";
import { api, errorMessage } from "../../app/api";
import { useT } from "../../i18n";
import LabelField from "./LabelField";

const LEARN_SECONDS = 30;

function useEnrolment(device, resident) {
  const [phase, setPhase] = useState("idle");
  const lastAtStart = useRef(null);
  const startedAt = useRef(0);
  const enroll = device.enroll;
  const mine = (enroll?.residentId ?? 0) === resident?.id;

  useEffect(() => {
    if (phase === "starting" && enroll?.active && mine) setPhase("waiting");
    else if (
      (phase === "waiting" || phase === "starting") &&
      !enroll?.active &&
      enroll?.last &&
      enroll.last !== lastAtStart.current
    )
      setPhase("done");
    else if (phase === "waiting" && !enroll?.active) setPhase("done");
  }, [phase, enroll, mine]);

  useEffect(() => {
    if (phase !== "starting") return;
    const timer = setTimeout(
      () => setPhase("done"),
      (LEARN_SECONDS + 5) * 1000 - (Date.now() - startedAt.current),
    );
    return () => clearTimeout(timer);
  }, [phase]);

  const begin = () => {
    lastAtStart.current = enroll?.last ?? null;
    startedAt.current = Date.now();
    setPhase("starting");
  };
  const last =
    phase === "done" && enroll?.last !== lastAtStart.current
      ? enroll?.last
      : null;
  const result =
    phase !== "done"
      ? null
      : !last
        ? "none"
        : (/^(exists|full|failed):/.exec(last)?.[1] ?? "added");
  return {
    phase,
    setPhase,
    begin,
    left: mine && enroll?.active ? enroll.left : LEARN_SECONDS,
    result,
    card: last?.replace(/^\w+:\s*/, ""),
  };
}

export default function CardDialog({
  device,
  open,
  resident,
  installer = false,
  onClose,
}) {
  const [add, addState] = useAddCardMutation();
  const [learn, learnState] = useLearnCardMutation();
  const [cancelLearn] = useCancelLearnMutation();
  const [card, setCard] = useState("");
  const [label, setLabel] = useState("");
  const named = label.trim() ? { label: label.trim() } : {};
  const dispatch = useDispatch();
  const t = useT();
  const en = useEnrolment(device, installer ? { id: 0 } : resident);
  const waiting = en.phase === "starting" || en.phase === "waiting";

  useEffect(() => {
    if (open) {
      setCard("");
      setLabel("");
      en.setPhase("idle");
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (en.result === "added")
      dispatch(api.util.invalidateTags([{ type: "Residents", id: device.id }]));
  }, [en.result, dispatch, device.id]);

  const startLearn = async () => {
    try {
      await learn({
        deviceId: device.id,
        residentId: installer ? "installer" : resident.id,
        ...named,
      }).unwrap();
      en.begin();
    } catch {
      /* shown below */
    }
  };
  const close = () => {
    if (waiting) cancelLearn({ deviceId: device.id });
    addState.reset();
    learnState.reset();
    onClose();
  };
  const submit = async (e) => {
    e.preventDefault();
    try {
      await add({
        deviceId: device.id,
        residentId: installer ? "installer" : resident.id,
        card,
        ...named,
      }).unwrap();
      close();
    } catch {
      /* shown below */
    }
  };
  const error = addState.error || learnState.error;
  const added = en.result === "added";

  return (
    <Dialog
      open={open}
      title={
        installer
          ? t("Add an installer card")
          : t("Add card for {name}", { name: resident?.name ?? "" })
      }
      onClose={close}
    >
      <form className="stack" onSubmit={submit}>
        {device.rules?.features?.codeLabels && !added && (
          <LabelField value={label} onChange={setLabel} disabled={waiting} />
        )}
        <div className="soft-box">
          <span className="strong">{t("Tap it on the keypad")}</span>
          <span className="hint">
            {t(
              "Press start, then hold the card or fob on the keypad. The keypad adds it by itself.",
            )}
          </span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={startLearn}
            disabled={waiting || learnState.isLoading}
          >
            {waiting
              ? t("Waiting for card… {s} s", { s: en.left })
              : t("Start ({s} s)", { s: LEARN_SECONDS })}
          </button>
          {en.result === "added" && (
            <span className="ok-text" role="status">
              {t("Card added: {card}", { card: en.card })}
            </span>
          )}
          {en.result === "exists" && (
            <span className="error" role="alert">
              {t("This card is already used: {card}", { card: en.card })}
            </span>
          )}
          {(en.result === "full" || en.result === "failed") && (
            <span className="error" role="alert">
              {t(
                en.result === "full"
                  ? "The gate has no room for more codes."
                  : "The gate couldn't save this card. Try again.",
              )}
            </span>
          )}
          {en.result === "none" && (
            <span className="hint" role="status">
              {t("No card was read. Try again.")}
            </span>
          )}
        </div>
        {!added && !waiting && (
          <label className="field">
            {t("Or type the card number")}
            <input
              value={card}
              onChange={(e) => setCard(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              placeholder={t("Card number")}
              maxLength={20}
            />
            <span className="hint">
              {t(
                "Use the serial from a phone NFC app, or the number shown in History.",
              )}
            </span>
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {t(errorMessage(error))}
          </p>
        )}
        <div className="dialog-actions">
          {added ? (
            <button type="button" className="btn btn-primary" onClick={close}>
              {t("Done")}
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-outline" onClick={close}>
                {t("Cancel")}
              </button>
              {!waiting && (
                <button
                  className="btn btn-primary"
                  disabled={addState.isLoading || !card}
                >
                  {addState.isLoading ? t("Saving…") : t("Save card")}
                </button>
              )}
            </>
          )}
        </div>
      </form>
    </Dialog>
  );
}
