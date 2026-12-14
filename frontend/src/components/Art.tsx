import { pins, type Kind } from "../model";
export const size: Record<Kind, number[]> = {
  uno: [310, 210],
  res: [110, 36],
  led: [58, 92],
  button: [76, 72],
  pot: [96, 104],
  bread: [150, 250],
};
export function point(k: Kind, i: number) {
  if (k === "uno")
    return i < 15 ? [80 + i * 15, 12] : [151 + (i - 15) * 15, 198];
  if (k === "bread")
    return [
      20 + (i % 6) * 22,
      20 + Math.floor(i / 6) * 21 + (i >= 30 ? 21 : 0),
    ];
  if (k === "pot") return [17 + i * 31, 98];
  if (k === "led") return [16 + 26 * i, 86];
  return [6 + i * (size[k][0] - 12), size[k][1] / 2];
}
export function Art({
  k,
  on = 0,
  value = 0,
}: {
  k: Kind;
  on?: number;
  value?: number;
}) {
  const [w, h] = size[k];
  const metal = "#b6c8d7";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="art" aria-hidden>
      {k === "uno" && (
        <>
          <path fill="#065984" d="M15 4H282L309 31V181L281 209H15Z" />
          <path fill="#078eb2" d="M15 0H282L309 27V177L281 205H15Z" />
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              d={`M${89 + i * 14} 21v${34 + i * 3}l-20 20v60`}
              stroke="#46bdcd"
              opacity=".5"
              fill="none"
            />
          ))}
          <path d="M72 3h232v18H72zM142 188h125v17H142z" fill="#182736" />
          <rect y="44" width="69" height="54" rx="5" fill={metal} />
          <path fill="#e2edf5" d="M1 49h65v33H1z" />
          <path stroke="#798b9c" strokeWidth="5" d="M20 57h8m10 0h8" />
          <rect x="6" y="144" width="60" height="39" rx="5" fill="#192432" />
          <rect x="10" y="149" width="48" height="13" rx="3" fill="#3b4551" />
          {[80, 104].map((x) => (
            <circle
              key={x}
              cx={x}
              cy="168"
              r="11"
              fill={metal}
              stroke="#26334a"
              strokeWidth="4"
            />
          ))}
          {Array.from({ length: 14 }, (_, i) => (
            <path
              key={i}
              d={`M${134 + 10 * i} 121v49`}
              stroke={metal}
              strokeWidth="5"
            />
          ))}
          <rect x="125" y="126" width="149" height="39" rx="4" fill="#152337" />
          <rect x="129" y="128" width="141" height="31" rx="4" fill="#2c3c4a" />
          <text x="147" y="148" fill="#bac8d1" fontSize="10">
            ATMEGA328P
          </text>
          <g fill="white" fontFamily="monospace">
            <text x="136" y="93" fontSize="38" fontWeight="bold">
              ∞
            </text>
            <text x="174" y="91" fontSize="25" fontWeight="bold">
              UNO
            </text>
            <text x="141" y="108" fontSize="10" letterSpacing="2">
              IoTVerse • R3
            </text>
            {pins.uno.map((p, i) => {
              const [x, y] = point(k, i);
              return (
                <text
                  key={p}
                  x={x}
                  y={y + (i < 15 ? 20 : -15)}
                  fontSize="7"
                  textAnchor="middle"
                >
                  {p}
                </text>
              );
            })}
          </g>
          <rect x="24" y="8" width="30" height="25" rx="3" fill={metal} />
          <circle cx="39" cy="20" r="9" fill="#e64a52" />
          <rect
            x="89"
            y="45"
            width="14"
            height="9"
            fill={on ? "#ffea49" : "#38404c"}
            style={{ filter: `drop-shadow(0 0 ${on * 8}px gold)` }}
          />
          {[49, 160].map((y) => (
            <circle
              key={y}
              cx="292"
              cy={y}
              r="6"
              stroke={metal}
              strokeWidth="3"
              fill="#164167"
            />
          ))}
        </>
      )}
      {k === "led" && (
        <>
          <path
            d="M16 86V44H42V86"
            fill="none"
            stroke={metal}
            strokeWidth="6"
          />
          <path d="M6 53V28a23 23 0 0 1 46 0v25" fill="#aa1536" />
          <rect x="2" y="49" width="54" height="10" rx="4" fill="#e62940" />
          <circle
            cx="29"
            cy="29"
            r="22"
            fill="#ff5647"
            opacity={0.35 + on * 0.65}
            style={{ filter: on ? `drop-shadow(0 0 ${on * 15}px red)` : "" }}
          />
          <path
            d="M14 32Q13 16 25 14"
            stroke="#fff9"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />
          <text x="1" y="75" fill="#ef4444">
            +
          </text>
        </>
      )}
      {k === "res" && (
        <>
          <path d="M6 18h98" stroke={metal} strokeWidth="5" />
          <rect x="21" y="5" width="68" height="26" rx="10" fill="#f4cd92" />
          {["#cf3939", "#cf3939", "#753d25", "#bc912c"].map((fill, i) => (
            <rect
              key={i}
              x={[32, 43, 54, 74][i]}
              y="5"
              width="6"
              height="26"
              fill={fill}
            />
          ))}
        </>
      )}
      {k === "button" && (
        <>
          <rect x="5" y="4" width="66" height="64" rx="8" fill="#485365" />
          <rect x="10" y="8" width="56" height="53" rx="5" fill="#cbd5e1" />
          <circle
            cx="38"
            cy="35"
            r={value ? 19 : 23}
            fill={value ? "#911738" : "#f34e59"}
            stroke="#233044"
            strokeWidth="4"
          />
        </>
      )}
      {k === "pot" && (
        <>
          <path
            d="M17 98V60M48 98V60M79 98V60"
            stroke={metal}
            strokeWidth="7"
          />
          <rect x="4" y="4" width="88" height="80" fill="#3267db" rx="10" />
          <circle
            cx="48"
            cy="43"
            r="34"
            fill="#24314a"
            stroke={metal}
            strokeWidth="5"
          />
          <path
            d="M48 13v24"
            stroke="white"
            strokeWidth="5"
            transform={`rotate(${value * 2.7 - 135} 48 43)`}
          />
        </>
      )}
      {k === "bread" && (
        <>
          <rect width="150" height="250" rx="9" fill="#e4e9f0" />
          <path d="M0 125h150" stroke="#b7c3d1" strokeWidth="10" />
        </>
      )}
      {pins[k].map((p, i) => {
        const [x, y] = point(k, i);
        return (
          <circle key={p} cx={x} cy={y} r="4" fill="#10192c" stroke="#8294a5" />
        );
      })}
    </svg>
  );
}
