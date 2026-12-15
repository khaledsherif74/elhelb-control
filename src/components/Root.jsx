import { useEffect } from "react";
import { Outlet } from "react-router";
import { useSettings, cacheSettings } from "../features/settings/useSettings";

export default function Root() {
  const settings = useSettings();
  const { language, theme } = settings;
  useEffect(() => {
    const html = document.documentElement;
    html.lang = language === "AR" ? "ar" : "en";
    html.dir = language === "AR" ? "rtl" : "ltr";
    html.dataset.theme = theme.toLowerCase();
    cacheSettings(settings);
  }, [language, theme]);
  return <Outlet />;
}
