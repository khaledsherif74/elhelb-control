const SHUT = "M3 21h18M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M14.5 12.5v.01";
const OPEN =
  "M3 21h18M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M6 3.2l7 2.3v15.3L6 21M10.8 12.8v.01";

export default function GateIcon({
  open = false,
  size = 24,
  strokeWidth = 1.7,
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={open ? OPEN : SHUT} />
    </svg>
  );
}
