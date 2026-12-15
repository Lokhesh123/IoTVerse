import { useState } from "react";
import type { Frame } from "./engine/uno";

export function Scope({
  live,
  history,
  ports,
}: {
  ports: string[];
  live: Frame;
  history: Frame["values"][];
}) {
  const [pin, set] = useState("D13");
  const trace = live.transitions?.[pin] ?? [];
  const serial = pin === "Serial";
  const samples = serial
    ? live.serial
        .split("\n")
        .slice(0, -1)
        .map((x) => x.trim())
        .filter(Boolean)
        .map(Number)
        .filter(Number.isFinite)
        .slice(-200)
    : history.map((v) => v[pin] ?? 0);
  if (!samples.length && serial)
    return (
      <span>
        <button onClick={() => set("D13")}>Back to GPIO</button>Print one number
        per line with Serial.println().
      </span>
    );
  const min = Math.min(0, ...samples),
    max = Math.max(1, ...samples);
  return (
    <span className="block">
      <select
        aria-label="Plot signal"
        value={pin}
        onChange={(e) => set(e.target.value)}
      >
        {["Serial", ...ports].map((p) => (
          <option key={p}>{p}</option>
        ))}
      </select>{" "}
      {serial ? "Last 200 readings" : "20 ms duty samples · 4 s window"}
      {"\n"}
      {samples.length ? (
        <>
          <svg
            aria-label="Signal trace"
            viewBox="0 0 400 90"
            preserveAspectRatio="none"
            style={{
              width: "100%",
              height: 80,
              background: "#102039",
              borderRadius: 6,
            }}
          >
            {[5, 25, 45, 65, 85].map((y) => (
              <path key={y} d={"M0 " + y + "H400"} stroke="#2c435e" />
            ))}
            <polyline
              points={samples
                .map((v, i) =>
                  [
                    398 - (samples.length - 1 - i) * 2,
                    85 - (80 * (v - min)) / (max - min),
                  ].join(","),
                )
                .join(" ")}
              stroke="#22d3ee"
              fill="none"
              strokeWidth="2"
            />
          </svg>
          {serial
            ? "Latest " + samples.at(-1) + " · Range " + min + " to " + max
            : (live.outputs.includes(pin) ? "Output" : "Input") +
              " · " +
              Math.round(100 * samples.at(-1)!) +
              "% high"}
          {!serial && (
            <details>
              <summary>
                Logic analyzer · {pin} · last {trace.length} edges
              </summary>
              {trace
                .slice()
                .reverse()
                .map((edge, i) => (
                  <span className="block" key={i}>
                    {edge > 0 ? "↑ HIGH" : "↓ LOW "} {Math.abs(edge).toFixed(3)}{" "}
                    µs{" "}
                    {i + 1 < trace.length
                      ? " · Δ " +
                        (
                          Math.abs(edge) - Math.abs(trace[trace.length - i - 2])
                        ).toFixed(3) +
                        " µs"
                      : ""}
                  </span>
                ))}
            </details>
          )}
        </>
      ) : (
        "Run the sketch to collect samples."
      )}
    </span>
  );
}
