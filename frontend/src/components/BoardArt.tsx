import { boards, type BoardKey } from "../simulator/boards";
export function boardPoint(k: BoardKey, i: number) {
  const {
    size: [w, h],
    columns,
  } = boards[k];
  return [
    18 + ((i % columns) * (w - 36)) / (columns - 1),
    i < columns ? 11 : h - 11,
  ];
}
export function BoardArt({
  k,
  on,
  screen,
}: {
  screen: number[];
  k: BoardKey;
  on: number;
}) {
  const b = boards[k],
    [w, h] = b.size,
    y = h / 2,
    wifi = b.id === "unor4wifi";
  return (
    <g>
      <rect
        width={w}
        height={h}
        rx="10"
        fill={b.renesas ? "#057e91" : "#15263c"}
        stroke="#43576e"
        strokeWidth="2"
      />
      {[3, h - 19].map((top) => (
        <rect
          key={top}
          x="7"
          y={top}
          width={w - 14}
          height="16"
          rx="3"
          fill="#101621"
        />
      ))}
      <rect x="-5" y={y - 16} width="36" height="32" rx="5" fill="#c6d1de" />
      <rect y={y - 10} width="24" height="20" rx="5" fill="#59667c" />
      <rect
        x="48"
        y={y - 29}
        width="65"
        height="58"
        rx="4"
        fill={b.renesas ? "#182033" : "#b2c4cc"}
      />
      <text
        x="80"
        y={y + 3}
        textAnchor="middle"
        fontSize="9"
        fill={b.renesas ? "white" : "#183348"}
        fontWeight="bold"
      >
        {b.family === "Arduino R4" ? "RA4M1" : b.family}
      </text>
      <text
        x="130"
        y={y - 7}
        fill="white"
        fontSize="12"
        fontWeight="bold"
        textLength={Math.min(w - 147, b.name.length * 7.3)}
        lengthAdjust="spacingAndGlyphs"
      >
        {b.name}
      </text>
      <text x="130" y={y + 10} fill="#a5f3fc" fontSize="10">
        GPIO · Behavioral
      </text>
      {b.led && (
        <>
          <rect
            x="130"
            y={y + 19}
            width="10"
            height="6"
            fill={on ? "#ffe853" : "#40516b"}
          />
          <text x="146" y={y + 26} fontSize="9" fill="white">
            L · {b.led}
          </text>
        </>
      )}
      {wifi &&
        Array.from({ length: 96 }, (_, i) => (
          <circle
            key={i}
            cx={235 + (i % 12) * 6}
            cy={y + 13 + Math.floor(i / 12) * 6}
            r="1.9"
            fill={screen[i] ? "#ff655c" : "#074857"}
          />
        ))}
      {b.terminals.map((pin, i) => {
        const [x, top] = boardPoint(k, i);
        return (
          <text
            key={pin}
            x={x}
            y={top + (i < b.columns ? 19 : -13)}
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="bold"
            fill="#fff"
          >
            {pin}
          </text>
        );
      })}
    </g>
  );
}
