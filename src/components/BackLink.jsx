import { Link } from "react-router";
import { useT } from "../i18n";

export default function BackLink({ to, always = false }) {
  const t = useT();
  return (
    <Link
      to={to}
      className={`back-btn${always ? "" : " m-only"}`}
      aria-label={t("Back")}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="m15 6-6 6 6 6" />
      </svg>
    </Link>
  );
}
