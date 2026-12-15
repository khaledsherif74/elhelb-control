import { useEffect, useState } from "react";
import Dialog from "./Dialog";
import { useT } from "../i18n";

let show = null;
const ask = (req) =>
  new Promise((resolve) =>
    show
      ? show({ ...req, resolve })
      : resolve(req.input == null ? false : null),
  );
export const confirmAction = (message, opts = {}) => ask({ message, ...opts });
export const promptText = (message, value = "", opts = {}) =>
  ask({ message, input: value, ...opts });

export default function AskHost() {
  const t = useT();
  const [req, setReq] = useState(null);
  const [text, setText] = useState("");
  useEffect(() => {
    show = (r) => {
      setText(r.input ?? "");
      setReq(r);
    };
    return () => {
      show = null;
    };
  }, []);

  const isPrompt = req?.input != null;
  const done = (value) => {
    if (!req) return;
    req.resolve(value);
    setReq(null);
  };
  const cancel = () => done(isPrompt ? null : false);

  return (
    <Dialog
      open={!!req}
      title={req?.title ?? (isPrompt ? req.message : t("Are you sure?"))}
      onClose={cancel}
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          done(isPrompt ? text.trim() : true);
        }}
      >
        {isPrompt ? (
          <input
            aria-label={req.message}
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoFocus
          />
        ) : (
          <p>{req?.message}</p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-outline" onClick={cancel}>
            {t("Cancel")}
          </button>
          <button
            type="submit"
            className={`btn ${req?.danger ? "btn-danger" : "btn-primary"}`}
            disabled={isPrompt && !text.trim()}
          >
            {req?.confirmLabel ?? t(isPrompt ? "Save" : "OK")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
