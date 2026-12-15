import { useSelector } from "react-redux";
import { useGetMeQuery } from "../auth/authApi";

const KEY = "gate-settings";

export const cachedSettings = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
};
export const cacheSettings = (s) =>
  localStorage.setItem(
    KEY,
    JSON.stringify({ language: s.language, theme: s.theme }),
  );

export function useSettings() {
  const signedIn = useSelector((s) => s.auth.status === "in");
  const { data: me } = useGetMeQuery(undefined, { skip: !signedIn });
  const cached = cachedSettings();
  return {
    language: me?.language ?? cached.language ?? "EN",
    theme: me?.theme ?? cached.theme ?? "SYSTEM",
    openStyle: me?.openStyle ?? "TAP",
  };
}
