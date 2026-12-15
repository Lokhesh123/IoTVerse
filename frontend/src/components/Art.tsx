import { boardMap, extended } from "../simulator/boards";
import { boardPoint, BoardArt } from "./BoardArt";
import {
  isModule,
  dimensions,
  moduleNames,
  modules,
  distance,
} from "../simulator/catalog";
import { pins, type Kind } from "../model";
export const size: Record<Kind, number[]> = {
  ...boardMap((b) => b.size),
  ...dimensions,
  nano: [280, 117],
  lcd: [220, 118],
  stepper: [144, 112],
  uno: [310, 210],
  res: [110, 36],
  led: [58, 92],
  rgb: [94, 107],
  button: [76, 72],
  pot: [96, 104],
  wifi: [124, 80],
  lm75: [96, 72],
  oled: [186, 118],
  matrix: [124, 146],
  servo: [112, 98],
  buzzer: [72, 82],
  bread: [150, 250],
};
export function point(k: Kind, i: number) {
  if (extended(k)) return boardPoint(k, i);
  if (isModule(k))
    return [16 + (i * (dimensions[k][0] - 32)) / (pins[k].length - 1), 105];
  if (k === "nano")
    return i < 11 ? [48 + i * 21, 10] : [40 + (i - 11) * 17, 107];
  if (k === "lcd" || k === "stepper")
    return [30 + (i * (size[k][0] - 60)) / 3, size[k][1] - 7];
  if (k === "uno")
    return i < 15 ? [80 + i * 15, 12] : [151 + (i - 15) * 15, 198];
  if (k === "bread")
    return [
      20 + (i % 6) * 22,
      20 + Math.floor(i / 6) * 21 + (i >= 30 ? 21 : 0),
    ];
  if (k === "rgb") return [14 + i * 22, 101];
  if (k === "pot") return [17 + i * 31, 98];
  if (k === "wifi") return [22 + i * 27, 74];
  if (k === "lm75") return [18 + i * 21, 66];
  if (k === "oled") return [36 + i * 38, 112];
  if (k === "matrix") return [14 + i * 24, 140];
  if (k === "servo") return [22 + i * 28, 92];
  if (k === "buzzer") return [18 + i * 36, 76];
  if (k === "led") return [16 + 26 * i, 86];
  return [6 + i * (size[k][0] - 12), size[k][1] / 2];
}
export function Art({
  k,
  on = 0,
  value = 0,
  screen = [],
  rgb = [0, 0, 0],
  ohms = 220,
}: {
  k: Kind;
  on?: number;
  value?: number;
  screen?: number[];
  rgb?: number[];
  ohms?: number;
}) {
  const [w, h] = size[k];
  const bands = [
    "#171717",
    "#753d25",
    "#cf3939",
    "#ed781c",
    "#ffda33",
    "#2aaa64",
    "#3366ee",
    "#813bac",
  ];
  const digits = String(ohms);
  const metal = "#b6c8d7";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="art" aria-hidden>
      {extended(k) && <BoardArt screen={screen} k={k} on={on} />}
      {isModule(k) && (
        <>
          <rect x="2" y="2" width={w - 4} height="94" fill="#134864" rx="9" />
          <text
            x={w / 2}
            y="18"
            fill="#ddf7ff"
            fontSize="11"
            fontWeight="bold"
            textAnchor="middle"
          >
            {moduleNames[k]}
          </text>
          {k === "seven" ? (
            [
              "M91 25h26",
              "M120 27v18",
              "M120 51v18",
              "M91 71h26",
              "M88 51v18",
              "M88 27v18",
              "M91 48h26",
            ].map((d, i) => (
              <path
                d={d}
                key={d}
                stroke={screen[i] ? "#ff5867" : "#253547"}
                strokeWidth="5"
              />
            ))
          ) : (
            <>
              {k === "distance" ? (
                [26, 118].map((x) => (
                  <circle
                    key={x}
                    cx={x}
                    cy="49"
                    r="16"
                    fill="#1c293d"
                    stroke="#99b6ca"
                    strokeWidth="5"
                  />
                ))
              ) : (
                <circle
                  cx="24"
                  cy="46"
                  r="10"
                  fill={
                    modules[k][1] === "output"
                      ? on
                        ? "#4ade80"
                        : "#334155"
                      : "#06b6d4"
                  }
                  stroke="#d9e9fd"
                  strokeWidth="2"
                />
              )}
              <text
                x={k === "distance" ? 72 : 87}
                y="51"
                textAnchor="middle"
                fill="white"
                fontFamily="monospace"
                fontSize="13"
              >
                {k === "distance"
                  ? distance(value) + "cm"
                  : modules[k][1] === "output"
                    ? Math.round(100 * on) + "%"
                    : modules[k][1] === "digital"
                      ? value
                        ? "HIGH"
                        : "LOW"
                      : value +
                        (k === "lm35" || modules[k][1] === "dht" ? " °C" : "%")}
              </text>
            </>
          )}
        </>
      )}
      {k === "nano" && (
        <>
          <rect width="280" height="117" rx="8" fill="#1b508f" />
          <rect y="37" width="43" height="40" rx="4" fill="#c2d4e4" />
          <rect
            x="102"
            y="38"
            width="42"
            height="42"
            fill="#192133"
            transform="rotate(45 123 59)"
          />
          <rect
            x="60"
            y="53"
            width="16"
            height="10"
            fill={on ? "gold" : "#374151"}
          />
          <text x="170" y="64" fontSize="20" fontWeight="bold" fill="white">
            NANO
          </text>
          {pins.nano.map((p, i) => {
            const [x, y] = point(k, i);
            return (
              <text
                key={p}
                x={x}
                y={y + (i < 11 ? 17 : -11)}
                fontSize={8}
                textAnchor="middle"
                fill="white"
              >
                {p}
              </text>
            );
          })}
        </>
      )}
      {k === "lcd" && (
        <>
          <rect x="3" width="214" height="101" fill="#08745f" rx="6" />
          <rect x="12" y="9" width="196" height="65" rx="4" fill="#b2da68" />
          {[0, 1].map((i) => (
            <text
              key={i}
              x={20}
              y={35 + 25 * i}
              fontSize="17"
              fontFamily="monospace"
              style={{ whiteSpace: "pre" }}
            >
              {String.fromCharCode(...screen.slice(i * 16, i * 16 + 16))}
            </text>
          ))}
        </>
      )}
      {k === "stepper" && (
        <>
          <rect width="144" height="99" rx="6" fill="#236485" />
          <circle cx="72" cy="39" r="34" fill="#bfcde0" />
          <circle cx="72" cy="39" r="21" fill="#273248" />
          <path
            d="M72 39v-25"
            stroke="#fb923c"
            strokeWidth="6"
            transform={"rotate(" + value + " 72 39)"}
          />
        </>
      )}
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
      {k === "rgb" && (
        <>
          {[14, 36, 58, 80].map((x) => (
            <path
              key={x}
              d={"M" + x + " 101V48"}
              stroke={metal}
              strokeWidth="5"
            />
          ))}
          <path
            d="M10 65V39a37 37 0 0 1 74 0v26Z"
            fill="#b8c7de"
            stroke="#8194b2"
            strokeWidth="2"
          />
          <circle
            cx="47"
            cy="37"
            r="32"
            fill={"rgb(" + rgb.map((v) => Math.round(v * 255)).join(",") + ")"}
            opacity={rgb.some(Boolean) ? 1 : 0.3}
          />
          <path
            d="M23 36Q24 16 43 12"
            stroke="white"
            strokeWidth="6"
            fill="none"
            opacity=".6"
          />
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
          {[
            bands[+digits[0]],
            bands[+digits[1]],
            bands[digits.length - 2],
            "#bc912c",
          ].map((fill, i) => (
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
      {k === "wifi" && (
        <>
          <path
            d="M22 74V58M49 74V58M76 74V58M103 74V58"
            stroke={metal}
            strokeWidth="6"
          />
          <rect x="4" y="4" width="116" height="58" rx="6" fill="#1b57c4" />
          <rect x="10" y="10" width="46" height="34" rx="3" fill="#16233a" />
          <text
            x="14"
            y="31"
            fill="#9fb6d4"
            fontSize="9"
            fontFamily="monospace"
          >
            ESP
          </text>
          <text
            x="14"
            y="41"
            fill="#9fb6d4"
            fontSize="9"
            fontFamily="monospace"
          >
            8266
          </text>
          {[12, 20, 28].map((r, i) => (
            <path
              key={r}
              d={`M${70 + i * 7} ${40 - i * 4}a${r} ${r} 0 0 1 ${r * 0.72} ${r * 0.72}`}
              fill="none"
              stroke={on ? "#8ef0ff" : "#4d78c4"}
              strokeWidth="4"
              strokeLinecap="round"
              opacity={on ? 1 : 0.55}
            />
          ))}
          <circle
            cx="66"
            cy="16"
            r="5"
            fill={on ? "#4ade80" : "#30415c"}
            style={{ filter: on ? "drop-shadow(0 0 7px #4ade80)" : "" }}
          />
        </>
      )}
      {k === "lm75" && (
        <>
          <path
            d="M18 66V52M39 66V52M60 66V52M81 66V52"
            stroke={metal}
            strokeWidth="6"
          />
          <rect x="4" y="4" width="88" height="52" rx="5" fill="#15803d" />
          <rect x="30" y="16" width="34" height="26" rx="3" fill="#101a24" />
          <text
            x="34"
            y="33"
            fill="#9fd4b4"
            fontSize="9"
            fontFamily="monospace"
          >
            LM75
          </text>
          <rect x="12" y="18" width="7" height="22" rx="3.5" fill="#cbd5e1" />
          <rect
            x="12"
            y={40 - Math.max(3, value * 0.22)}
            width="7"
            height={Math.max(3, value * 0.22)}
            rx="3.5"
            fill="#e11d48"
          />
          <circle cx="15.5" cy="42" r="6" fill="#e11d48" />
        </>
      )}
      {k === "oled" && (
        <>
          <path
            d="M36 112V98M74 112V98M112 112V98M150 112V98"
            stroke={metal}
            strokeWidth="6"
          />
          <rect x="4" y="4" width="178" height="96" rx="6" fill="#152033" />
          <rect x="14" y="12" width="158" height="80" rx="3" fill="#05070c" />
          {screen.length === 0 && (
            <text
              x="58"
              y="58"
              fill="#1e293b"
              fontSize="13"
              fontFamily="monospace"
            >
              OLED
            </text>
          )}
        </>
      )}
      {k === "matrix" && (
        <>
          <path
            d="M14 140V126M38 140V126M62 140V126M86 140V126M110 140V126"
            stroke={metal}
            strokeWidth="6"
          />
          <rect x="4" y="4" width="116" height="122" rx="6" fill="#1e293b" />
          {Array.from({ length: 64 }, (_, i) => {
            const lit = ((screen[i % 8] ?? 0) >> (7 - Math.floor(i / 8))) & 1;
            return (
              <circle
                key={i}
                cx={16 + (i % 8) * 13}
                cy={17 + Math.floor(i / 8) * 13}
                r="5"
                fill={lit ? "#ef4444" : "#33415c"}
                style={{ filter: lit ? "drop-shadow(0 0 5px #ef4444)" : "" }}
              />
            );
          })}
        </>
      )}
      {k === "servo" && (
        <>
          <path
            d="M22 92V78M50 92V78M78 92V78"
            stroke={metal}
            strokeWidth="6"
          />
          <rect x="10" y="26" width="92" height="56" rx="5" fill="#1d4ed8" />
          <rect x="4" y="34" width="104" height="12" rx="3" fill="#1e40af" />
          <circle cx="38" cy="30" r="20" fill="#172554" />
          {/* The horn sweeps from straight up to straight down, and stays
              inside the drawing at either end. */}
          <g
            transform={`rotate(${on < 0 ? 90 : on * 180} 38 30)`}
            opacity={on < 0 ? 0.35 : 1}
          >
            <rect x="34" y="0" width="8" height="34" rx="4" fill="#e2e8f0" />
            <circle cx="38" cy="5" r="4" fill="#94a3b8" />
          </g>
          <circle cx="38" cy="30" r="9" fill={metal} />
          <text
            x="58"
            y="62"
            fill="#bfdbfe"
            fontSize="10"
            fontFamily="monospace"
          >
            SG90
          </text>
        </>
      )}
      {k === "buzzer" && (
        <>
          <path d="M18 76V62M54 76V62" stroke={metal} strokeWidth="6" />
          <circle cx="36" cy="34" r="30" fill="#18202e" />
          <circle cx="36" cy="34" r="24" fill="#2a3446" />
          <circle cx="36" cy="30" r="4" fill="#0b0f16" />
          {on > 0 &&
            [10, 17, 24].map((r, i) => (
              <circle
                key={r}
                cx="36"
                cy="34"
                r={r + 6}
                fill="none"
                stroke="#facc15"
                strokeWidth="2"
                opacity={0.8 - i * 0.22}
              />
            ))}
          <text
            x="36"
            y="52"
            fill="#facc15"
            fontSize="10"
            textAnchor="middle"
            fontFamily="monospace"
          >
            {on > 0 ? value + " Hz" : ""}
          </text>
          <text x="22" y="56" fill="#64748b" fontSize="9">
            +
          </text>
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
