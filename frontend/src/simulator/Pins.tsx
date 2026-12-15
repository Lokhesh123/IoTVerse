import { extended, describe, controller } from "./boards";
import { pins, type Kind } from "../model";
import { point } from "../components/Art";
const hints: Record<string, string> = {
  R: "Red anode",
  G: "Green anode",
  B: "Blue anode",
  K: "Common cathode · GND",
  GND: "Ground",
  GND2: "Ground",
  VCC: "Supply",
  SIG: "Signal",
  SCL: "I²C clock · A5",
  SDA: "I²C data · A4",
  TX: "Transmit → D0",
  RX: "Receive ← D1",
  CLK: "SPI clock · D13",
  DIN: "Data in · D11",
  CS: "Chip select",
  D13: "Built-in LED · SCK",
  D12: "MISO",
  D11: "MOSI · PWM",
  D0: "RX",
  D1: "TX",
  A4: "SDA",
  A5: "SCL",
  "+": "Positive",
  "-": "Negative",
};
export function pinName(k: Kind, p: string) {
  if (extended(k)) return describe(k, p);
  const hint =
    k === "led"
      ? p === "+"
        ? "Anode"
        : "Cathode"
      : (hints[p] ?? (k === "uno" && /^D(3|5|6|9|10)$/.test(p) ? "PWM" : ""));
  return hint ? p + " · " + hint : p;
}
export function Pins({ kind: k, angle }: { kind: Kind; angle: number }) {
  if (controller(k)) return null;
  return (
    <>
      {pins[k].map((p, i) => {
        const [left, top] = point(k, i);
        if (k === "bread")
          return (
            <span key={p}>
              {i < 6 && (
                <b className="axis" style={{ left, top: 7 }}>
                  {p[1]}
                </b>
              )}
              {i % 6 === 0 && (
                <b className="axis" style={{ left: 7, top }}>
                  {p[0].toUpperCase()}
                </b>
              )}
            </span>
          );
        const label = k === "led" ? (i ? "K−" : "A+") : p;
        return (
          <b
            key={p}
            className="pinLabel"
            data-pin={p}
            style={{
              left,
              transform: "translate(-50%,-50%) rotate(" + -angle + "deg)",
              top:
                top +
                (k === "button" || k === "res" || k === "matrix"
                  ? 17
                  : k === "oled"
                    ? -12
                    : -16),
              color: /^(VCC|\+)$/.test(p)
                ? "#ffafaa"
                : /^(GND|-)$/.test(p)
                  ? "#bfdbfe"
                  : "white",
            }}
          >
            {label}
          </b>
        );
      })}
    </>
  );
}
