import { useId } from "react";

// The large door on the status card, drawn like the gate's own dashboard: a frame,
// and a leaf that swings toward you when open. Colour comes from the tone (currentColor).
export default function DoorPicture({ open = false, size = 120 }) {
  const id = useId();
  return (
    <svg
      width={size}
      height={(size * 160) / 120}
      viewBox="0 0 120 160"
      aria-hidden="true"
      className="door-picture"
    >
      <defs>
        <linearGradient id={`${id}leaf`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.08" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <rect x="13" y="17" width="94" height="133" fill="currentColor" opacity="0.12" />
      <path
        d="M10 150V17a3 3 0 0 1 3-3h94a3 3 0 0 1 3 3v133"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
      />
      {open ? (
        <>
          <path
            d="M13 18 64 6v152l-51-12Z"
            fill={`url(#${id}leaf)`}
            stroke="currentColor"
            strokeOpacity="0.4"
          />
          <rect x="55" y="70" width="4" height="22" rx="2" fill="#9aa0a6" />
        </>
      ) : (
        <>
          <rect x="13" y="17" width="94" height="133" fill={`url(#${id}leaf)`} />
          <rect x="92" y="72" width="4" height="22" rx="2" fill="#9aa0a6" />
        </>
      )}
    </svg>
  );
}
