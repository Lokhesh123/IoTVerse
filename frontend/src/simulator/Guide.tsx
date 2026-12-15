import { useEffect, useRef, useState } from "react";
import type { Circuit, Frame } from "./engine/uno";
import type { Project } from "../model";
export function Guide({
  p,
  net,
  live,
  history,
  lesson,
}: {
  p: Project;
  net: Circuit;
  live: Frame;
  history: Frame["values"][];
  lesson?: string[];
}) {
  const [target, time] = useState(200);
  const led = net.leds.find(
    (l) =>
      l.a === "D13" &&
      l.b === "GND" &&
      p.nodes.some((n) => n.id === l.id && n.data.kind === "led"),
  );
  const trace = live.transitions?.D13?.slice(-4) ?? [];
  const timing =
    trace.length === 4 &&
    trace
      .slice(1)
      .every(
        (x, i) =>
          Math.abs(Math.abs(x) - Math.abs(trace[i]) - target * 1000) < 10000,
      );
  const seen =
    led &&
    history.some((v) => v[led.id] > 0) &&
    history.some((v) => v[led.id] === 0);
  const steps = [
    [!net.blocked, "Place one Uno or Nano without a supply short."],
    [p.nodes.some((n) => n.data.kind === "led"), "Add an LED."],
    [p.nodes.some((n) => n.data.kind === "res"), "Add a series resistor."],
    [
      led &&
        led.gain !== undefined &&
        !net.warnings.some((w) => w.startsWith(led.id + " •")),
      "Connect D13 through the resistor to A+, then K− to GND.",
    ],
    [
      live.outputs.includes("D13"),
      "Run a sketch that configures D13 for output.",
    ],
    [seen, "Observe both ON and OFF on the wired LED."],
    [
      timing,
      "Measure three successive HIGH/LOW intervals within 10 ms of the target.",
    ],
  ] as const;
  return (
    <span className="block">
      {lesson && (
        <>
          {lesson.slice(2).join("\n\n")}
          {"\n\n"}
        </>
      )}
      <strong>Practical · timed blink</strong>{" "}
      <select
        aria-label="Blink target"
        value={target}
        onChange={(e) => time(+e.target.value)}
      >
        {[200, 500, 1000].map((n) => (
          <option key={n} value={n}>
            {n} ms
          </option>
        ))}
      </select>
      {steps.map(([ok, label], i) => (
        <span key={i} className="block">
          {ok ? "✓ " : i + 1 + ". "}
          {label}
        </span>
      ))}
      <strong>
        {steps.every(([ok]) => ok)
          ? "Practical passed"
          : "Complete the checks above."}
      </strong>
    </span>
  );
}
export function AudioControl({
  p,
  live,
  playing,
}: {
  p: Project;
  live: Frame;
  playing: boolean;
}) {
  const [volume, set] = useState(0);
  const audio = useRef<{
    ctx: AudioContext;
    osc: OscillatorNode;
    gain: GainNode;
  } | null>(null);
  const buzzer = p.nodes.find((n) => n.data.kind === "buzzer");
  const hz = buzzer && playing ? (live.parts[buzzer.id] ?? 0) : 0;
  useEffect(
    () => () => {
      void audio.current?.ctx.close();
    },
    [],
  );
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    a.osc.frequency.value = Math.min(16000, Math.max(0, hz));
    a.gain.gain.setTargetAtTime(
      hz ? volume / 1200 : 0,
      a.ctx.currentTime,
      0.008,
    );
  }, [volume, hz]);
  if (!buzzer) return null;
  return (
    <select
      aria-label="Buzzer volume"
      value={volume}
      onChange={(e) => {
        if (!audio.current) {
          const ctx = new AudioContext(),
            osc = ctx.createOscillator(),
            gain = ctx.createGain();
          gain.gain.value = 0;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          audio.current = { ctx, osc, gain };
        }
        void audio.current.ctx.resume();
        set(+e.target.value);
      }}
    >
      {[0, 10, 25, 50, 100].map((n) => (
        <option value={n} key={n}>
          {n ? "Sound " + n + "%" : "Muted"}
        </option>
      ))}
    </select>
  );
}
