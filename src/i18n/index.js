import { useCallback } from "react";
import ar from "./ar";
import { useSettings } from "../features/settings/useSettings";

export function translate(language, text, vars) {
  const s = language === "AR" ? (ar[text] ?? text) : text;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "") : s;
}

export function useT() {
  const { language } = useSettings();
  return useCallback(
    (text, vars) => translate(language, text, vars),
    [language],
  );
}
