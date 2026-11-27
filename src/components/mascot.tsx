export function Mascot({
  mood = "welcome",
  className = "",
}: {
  mood?: "welcome" | "explain" | "correct" | "error" | "complete" | "award";
  className?: string;
}) {
  const happy = ["correct", "complete", "award"].includes(mood);
  return (
    <svg
      className={`mascot ${className}`}
      viewBox="0 0 230 240"
      role="img"
      aria-label="Байт — робот-помощник"
    >
      <defs>
        <linearGradient id="body" x2=".8" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#c4defd" />
        </linearGradient>
        <linearGradient id="visor" x2="0" y2="1">
          <stop stopColor="#174fa3" />
          <stop offset="1" stopColor="#09265d" />
        </linearGradient>
      </defs>
      <ellipse cx="117" cy="220" rx="69" ry="9" fill="#a7c9f3" opacity=".3" />
      <path d="M112 46V22" stroke="#7babed" strokeWidth="7" />
      <circle cx="112" cy="18" r="9" fill="#60a5fa" />
      <path
        d="M60 169Q18 159 30 125M172 168q32 2 28-35"
        stroke="#2165ca"
        strokeWidth="19"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M77 194l-7 22m78-22 9 22"
        stroke="#1452b0"
        strokeWidth="23"
        strokeLinecap="round"
      />
      <rect
        x="66"
        y="140"
        width="99"
        height="66"
        rx="31"
        fill="url(#body)"
        stroke="#87b7f1"
        strokeWidth="3"
      />
      <path d="M104 160h23v26h-23z" fill="#337de2" />
      <path d="M110 168h11m-5-5v15" stroke="white" strokeWidth="3" />
      <rect x="28" y="66" width="22" height="54" rx="11" fill="#296bd0" />
      <rect x="181" y="66" width="22" height="54" rx="11" fill="#296bd0" />
      <rect
        x="40"
        y="42"
        width="151"
        height="110"
        rx="42"
        fill="url(#body)"
        stroke="#96c1f7"
        strokeWidth="3"
      />
      <rect x="52" y="55" width="127" height="83" rx="31" fill="url(#visor)" />
      <path
        d={
          happy
            ? "M73 89q10-17 20 0m43 0q10-17 20 0"
            : mood === "error"
              ? "M73 83l20 8m43 0 20-8"
              : "M73 88q10-13 20 0m43 0q10-13 20 0"
        }
        stroke="#d7efff"
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d={mood === "error" ? "M104 115q12-8 24 0" : "M102 108q14 17 28 0"}
        stroke="#d7efff"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
      <ellipse cx="69" cy="108" rx="9" ry="4" fill="#428beb" />
      <ellipse cx="160" cy="108" rx="9" ry="4" fill="#428beb" />
      {happy && (
        <g fill="#efbc57">
          <path d="m199 25 4 10 11 1-9 7 3 11-9-6-10 6 3-11-9-7 12-1z" />
          <path d="m22 24 3 7 8 1-6 5 2 8-7-5-7 5 2-8-6-5 8-1z" />
        </g>
      )}
    </svg>
  );
}
