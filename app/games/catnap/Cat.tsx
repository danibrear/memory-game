/** A curled-up cat, drawn as SVG. It opens its eyes when it's been disturbed. */

interface Coat {
  fur: string;
  /** Muzzle, chest and tail tip. */
  pale: string;
  /** Stripes or patches. */
  mark: string;
  pattern: "tabby" | "patches" | "plain" | "points";
}

const COATS: Coat[] = [
  { fur: "#f0a04b", pale: "#fff1dc", mark: "#c96f1f", pattern: "tabby" },
  { fur: "#4a4a57", pale: "#ffffff", mark: "#33333d", pattern: "plain" },
  { fur: "#fbf3e6", pale: "#ffffff", mark: "#e08b3c", pattern: "patches" },
  { fur: "#a3abb8", pale: "#eef1f6", mark: "#717b8c", pattern: "tabby" },
  { fur: "#f3e4cb", pale: "#fff8ec", mark: "#7a5542", pattern: "points" },
];

const INK = "#35263a";

export default function Cat({ coat, awake = false }: { coat: number; awake?: boolean }) {
  const { fur, pale, mark, pattern } = COATS[coat % COATS.length];
  const ears = pattern === "points" ? mark : fur;
  const tail = pattern === "points" ? mark : fur;
  return (
    <svg viewBox="0 0 100 100" className="cq-cat" aria-hidden focusable="false">
      <g stroke={INK} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
        {/* back */}
        <path d="M14 66C12 40 34 24 57 26C80 28 93 46 91 65C89 82 72 88 50 88C28 88 15 82 14 66Z" fill={fur} />
        {pattern === "tabby" && (
          <path d="M60 28L57 40M72 32L67 43M82 41L74 50" stroke={mark} strokeWidth="5" fill="none" />
        )}
        {pattern === "patches" && (
          <g stroke="none">
            <path d="M57 28C74 29 86 39 89 53C78 58 64 52 57 28Z" fill={mark} />
            <path d="M62 60C70 56 78 62 74 70C68 74 60 68 62 60Z" fill="#5b4a4a" />
          </g>
        )}
        {/* tail, tucked round the front */}
        <path d="M90 62C95 82 74 93 50 90" stroke={INK} strokeWidth="16" fill="none" />
        <path d="M90 62C95 82 74 93 50 90" stroke={tail} strokeWidth="9.5" fill="none" />
        <path d="M57 90.6L50 90" stroke={pale} strokeWidth="9.5" fill="none" />
        {/* ears, then head */}
        <path d="M15 47L13 22L32 33Z" fill={ears} />
        <path d="M44 33L62 24L59 49Z" fill={ears} />
        <ellipse cx="37" cy="54" rx="26" ry="22.5" fill={fur} />
      </g>
      <path d="M18.5 38L18 29L26 34Z M50 34L57 30.5L56 40Z" fill="#f2a3ad" />
      {pattern === "tabby" && (
        <path d="M37 33.5V41M29 35L30.5 41M45 35L43.5 41" stroke={mark} strokeWidth="3.6" strokeLinecap="round" />
      )}
      {pattern === "patches" && <path d="M40 33.4C52 34 60 42 61 51C52 53 42 47 40 33.4Z" fill={mark} />}
      <ellipse cx="37" cy="64" rx="13" ry="9.5" fill={pattern === "points" ? mark : pale} />
      {awake ? (
        <g>
          <circle cx="26" cy="53" r="6" fill="#ffe27a" stroke={INK} strokeWidth="2.4" />
          <circle cx="48" cy="53" r="6" fill="#ffe27a" stroke={INK} strokeWidth="2.4" />
          <circle cx="26.5" cy="53.5" r="2.6" fill={INK} />
          <circle cx="47.5" cy="53.5" r="2.6" fill={INK} />
          <path d="M19 43L30 46.5M55 43L44 46.5" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M32 70Q37 65.5 42 70" stroke={pattern === "points" ? pale : INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </g>
      ) : (
        <g stroke={pattern === "plain" ? pale : INK} strokeWidth="3.2" fill="none" strokeLinecap="round">
          <path d="M20 53Q25.5 58.5 31 53M43 53Q48.5 58.5 54 53" />
          <path
            d="M32.5 66Q35 69 37 66Q39 69 41.5 66"
            stroke={pattern === "points" ? pale : INK}
            strokeWidth="2.4"
          />
        </g>
      )}
      <path d="M34 60.5H40L37 64Z" fill="#e8798a" stroke="#e8798a" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
