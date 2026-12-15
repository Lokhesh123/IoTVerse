import { useEffect, useRef, useState } from "react";
import { Minus, Plus, SendHorizontal } from "lucide-react";
import { clamp, show, truthy, type Stream, type Widget } from "./model";

export type Point = { t: number; v: number };
type Props = {
  w: Widget;
  s?: Stream;
  value?: string;
  history: Point[];
  lines: { t: number; text: string; out: boolean }[];
  write: (value: string) => void;
  editing: boolean;
};

export function WidgetBody(props: Props) {
  const { w } = props;
  const Body = {
    switch: Toggle,
    button: Push,
    slider: Slide,
    stepper: Step,
    segment: Segment,
    gauge: Gauge,
    value: Big,
    led: Led,
    chart: Chart,
    terminal: Term,
  }[w.type];
  return (
    <div className={"wbody w-" + w.type}>
      <Body {...props} />
    </div>
  );
}

function Toggle({ w, value, write, editing }: Props) {
  const on = truthy(value, w.on ?? "1");
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={w.title}
      disabled={editing}
      className={"toggle" + (on ? " on" : "")}
      style={{ ["--c" as string]: w.color }}
      onClick={() => write(on ? (w.off ?? "0") : (w.on ?? "1"))}
    >
      <span />
      <b>{on ? "ON" : "OFF"}</b>
    </button>
  );
}

function Push({ w, value, write, editing }: Props) {
  const on = truthy(value, w.on ?? "1");
  return (
    <button
      aria-label={w.title}
      disabled={editing}
      className={"push" + (on ? " on" : "")}
      style={{ ["--c" as string]: w.color }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        write(w.on ?? "1");
      }}
      onLostPointerCapture={() => write(w.off ?? "0")}
    >
      {on ? "Pressed" : "Hold"}
    </button>
  );
}

function Slide({ w, s, value, write, editing }: Props) {
  const min = s?.min ?? 0,
    max = s?.max ?? 100;
  const [local, set] = useState<number | null>(null);
  const shown = local ?? (Number.isFinite(+(value ?? "x")) ? +value! : min);
  // Send while dragging, at most every 150 ms, and always on release.
  const last = useRef(0);
  return (
    <div className="slide" style={{ ["--c" as string]: w.color }}>
      <output>
        {show(s, String(shown))}
        <small>{s?.unit}</small>
      </output>
      <input
        type="range"
        aria-label={w.title}
        disabled={editing}
        min={min}
        max={max}
        step={s?.type === "int" ? 1 : Math.pow(10, -(s?.decimals ?? 1))}
        value={shown}
        style={{
          ["--p" as string]: ((shown - min) / (max - min || 1)) * 100 + "%",
        }}
        onChange={(e) => {
          const n = clamp(s, +e.target.value);
          set(n);
          if (Date.now() - last.current > 150) {
            last.current = Date.now();
            write(String(n));
          }
        }}
        onPointerUp={() => {
          if (local !== null) write(String(local));
          set(null);
        }}
        onKeyUp={() => {
          if (local !== null) write(String(local));
          set(null);
        }}
      />
      <span className="ends">
        <span>{min}</span>
        <span>{max}</span>
      </span>
    </div>
  );
}

function Step({ w, s, value, write, editing }: Props) {
  const n = Number.isFinite(+(value ?? "x")) ? +value! : (s?.min ?? 0);
  const step = w.step || 1;
  return (
    <div className="stepper" style={{ ["--c" as string]: w.color }}>
      <button
        aria-label={"Decrease " + w.title}
        disabled={editing}
        onClick={() => write(String(clamp(s, n - step)))}
      >
        <Minus />
      </button>
      <output>
        {show(s, value)}
        <small>{s?.unit}</small>
      </output>
      <button
        aria-label={"Increase " + w.title}
        disabled={editing}
        onClick={() => write(String(clamp(s, n + step)))}
      >
        <Plus />
      </button>
    </div>
  );
}

function Segment({ w, value, write, editing }: Props) {
  const options = (w.options || "Off,On")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  return (
    <div
      className="segment"
      role="radiogroup"
      aria-label={w.title}
      style={{ ["--c" as string]: w.color }}
    >
      {options.map((o, i) => (
        <button
          key={i}
          role="radio"
          aria-checked={value === String(i)}
          disabled={editing}
          className={value === String(i) ? "on" : ""}
          onClick={() => write(String(i))}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function Gauge({ w, s, value }: Props) {
  const min = s?.min ?? 0,
    max = s?.max ?? 100;
  const n = Number.isFinite(+(value ?? "x")) ? +value! : min;
  const f = Math.max(0, Math.min(1, (n - min) / (max - min || 1)));
  // 240° arc opening downwards.
  const arc = (to: number) => {
    const a0 = (150 * Math.PI) / 180,
      a1 = a0 + ((240 * Math.PI) / 180) * to;
    const p = (a: number) =>
      [50 + 40 * Math.cos(a), 52 + 40 * Math.sin(a)]
        .map((x) => x.toFixed(2))
        .join(" ");
    return `M ${p(a0)} A 40 40 0 ${to > 0.75 ? 1 : 0} 1 ${p(a1)}`;
  };
  return (
    <svg
      viewBox="0 0 100 92"
      className="gauge"
      role="img"
      aria-label={w.title + " " + show(s, value)}
    >
      <path d={arc(1)} className="track" />
      {f > 0.002 && <path d={arc(f)} stroke={w.color} className="fill" />}
      <text x="50" y="54" className="big">
        {show(s, value)}
      </text>
      <text x="50" y="67" className="unit">
        {s?.unit}
      </text>
      <text x="20" y="88" className="unit">
        {min}
      </text>
      <text x="80" y="88" className="unit">
        {max}
      </text>
    </svg>
  );
}

function Big({ w, s, value }: Props) {
  return (
    <div className="big" style={{ color: w.color }}>
      {show(s, value)}
      <small>{s?.unit}</small>
    </div>
  );
}

function Led({ w, value }: Props) {
  const on = truthy(value);
  return (
    <span
      className={"led" + (on ? " on" : "")}
      style={{ ["--c" as string]: w.color }}
      aria-label={w.title + (on ? " on" : " off")}
    />
  );
}

function Chart({ w, s, history }: Props) {
  const pts = history.slice(-(w.points || 120));
  const [hover, aim] = useState<number | null>(null);
  if (pts.length < 2)
    return <p className="empty">Waiting for data on {w.pin}…</p>;
  const vs = pts.map((p) => p.v);
  let lo = Math.min(...vs),
    hi = Math.max(...vs);
  if (s && s.type !== "string") {
    lo = Math.min(lo, s.min);
    hi = Math.max(hi, s.max);
  }
  if (hi === lo) hi = lo + 1;
  const t0 = pts[0].t,
    t1 = pts[pts.length - 1].t || t0 + 1;
  const X = (t: number) => (t1 === t0 ? 400 : ((t - t0) / (t1 - t0)) * 400);
  const Y = (v: number) => 112 - ((v - lo) / (hi - lo)) * 104;
  const line = pts
    .map((p) => X(p.t).toFixed(1) + "," + Y(p.v).toFixed(1))
    .join(" ");
  const h = hover === null ? null : pts[hover];
  return (
    <div className="chart">
      <svg
        viewBox="0 0 400 120"
        preserveAspectRatio="none"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const t = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0);
          let best = 0;
          pts.forEach(
            (p, i) =>
              Math.abs(p.t - t) < Math.abs(pts[best].t - t) && (best = i),
          );
          aim(best);
        }}
        onPointerLeave={() => aim(null)}
      >
        <defs>
          <linearGradient id={"g" + w.id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={w.color} stopOpacity="0.35" />
            <stop offset="1" stopColor={w.color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <path key={f} d={`M0 ${8 + 104 * f}H400`} className="gline" />
        ))}
        <polygon points={`0,120 ${line} 400,120`} fill={`url(#g${w.id})`} />
        <polyline
          points={line}
          fill="none"
          stroke={w.color}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
        {h && <path d={`M${X(h.t)} 0V120`} className="cursor" />}
      </svg>
      <div className="caxis">
        <span>
          {show(s, String(lo))}–{show(s, String(hi))} {s?.unit}
        </span>
        <span>
          {h
            ? `${show(s, String(h.v))} ${s?.unit ?? ""} · ${new Date(h.t).toLocaleTimeString()}`
            : `${pts.length} points · ${Math.round((t1 - t0) / 1000)} s`}
        </span>
      </div>
    </div>
  );
}

function Term({ w, lines, write, editing }: Props) {
  const [text, type] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [lines.length]);
  return (
    <div className="term">
      <div ref={box} className="lines">
        {lines.length ? (
          lines.map((l, i) => (
            <div key={i} className={l.out ? "out" : ""}>
              <time>{new Date(l.t).toLocaleTimeString()}</time>{" "}
              {l.out ? "› " : ""}
              {l.text}
            </div>
          ))
        ) : (
          <div className="dim">No messages on {w.pin} yet.</div>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          write(text.trim().slice(0, 64));
          type("");
        }}
      >
        <input
          aria-label={w.title + " input"}
          disabled={editing}
          value={text}
          onChange={(e) => type(e.target.value)}
          placeholder="Type and press Enter"
        />
        <button aria-label="Send" disabled={editing}>
          <SendHorizontal />
        </button>
      </form>
    </div>
  );
}
