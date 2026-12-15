// The cloud console's data model. A device owns one dashboard document:
// datastreams (virtual pins, each an MQTT leaf topic under iotverse/<device>/),
// widgets placed on a 12-column grid and bound to a datastream, and
// automations the platform evaluates whenever a datastream is written.
// Everything here is pure so it can be unit tested without a browser.
export type StreamType = "int" | "double" | "string";
export type Stream = {
  pin: string;
  name: string;
  type: StreamType;
  min: number;
  max: number;
  unit: string;
  decimals: number;
};
export type WidgetType =
  | "switch"
  | "button"
  | "slider"
  | "stepper"
  | "segment"
  | "gauge"
  | "value"
  | "led"
  | "chart"
  | "terminal";
export type Widget = {
  id: string;
  type: WidgetType;
  title: string;
  pin: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  on?: string;
  off?: string;
  step?: number;
  options?: string;
  points?: number;
};
export type Rule = {
  id: string;
  name: string;
  enabled: boolean;
  pin: string;
  op: ">" | "<" | ">=" | "<=" | "==" | "!=";
  value: string;
  target: string;
  set: string;
  notify: string;
};
export type Dashboard = {
  datastreams: Stream[];
  widgets: Widget[];
  automations: Rule[];
};
export const COLS = 12;
export const OPS: Rule["op"][] = [">", "<", ">=", "<=", "==", "!="];
export const PIN = /^[A-Za-z0-9_-]{1,16}$/;
export const COLORS = [
  "#2563eb",
  "#06b6d4",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#64748b",
];
// Widget box: label, group, default size, minimum size, and whether it writes.
export const BOX: Record<
  WidgetType,
  {
    label: string;
    group: "Controls" | "Displays";
    w: number;
    h: number;
    mw: number;
    mh: number;
    control: boolean;
    hint: string;
  }
> = {
  switch: {
    label: "Switch",
    group: "Controls",
    w: 3,
    h: 2,
    mw: 2,
    mh: 2,
    control: true,
    hint: "Toggles between two values",
  },
  button: {
    label: "Push button",
    group: "Controls",
    w: 3,
    h: 2,
    mw: 2,
    mh: 2,
    control: true,
    hint: "Sends on while held, off on release",
  },
  slider: {
    label: "Slider",
    group: "Controls",
    w: 6,
    h: 2,
    mw: 3,
    mh: 2,
    control: true,
    hint: "Picks a number in the datastream range",
  },
  stepper: {
    label: "Step control",
    group: "Controls",
    w: 3,
    h: 2,
    mw: 3,
    mh: 2,
    control: true,
    hint: "Plus and minus by a fixed step",
  },
  segment: {
    label: "Segmented switch",
    group: "Controls",
    w: 6,
    h: 2,
    mw: 3,
    mh: 2,
    control: true,
    hint: "Chooses one of several options",
  },
  gauge: {
    label: "Gauge",
    group: "Displays",
    w: 3,
    h: 3,
    mw: 2,
    mh: 3,
    control: false,
    hint: "Arc between min and max",
  },
  value: {
    label: "Value display",
    group: "Displays",
    w: 3,
    h: 2,
    mw: 2,
    mh: 2,
    control: false,
    hint: "Big number with its unit",
  },
  led: {
    label: "LED",
    group: "Displays",
    w: 2,
    h: 2,
    mw: 2,
    mh: 2,
    control: false,
    hint: "Glows when the value is non-zero",
  },
  chart: {
    label: "SuperChart",
    group: "Displays",
    w: 6,
    h: 4,
    mw: 4,
    mh: 3,
    control: false,
    hint: "History of one datastream",
  },
  terminal: {
    label: "Terminal",
    group: "Displays",
    w: 6,
    h: 4,
    mw: 4,
    mh: 3,
    control: true,
    hint: "Text log, and sends what you type",
  },
};
export const uid = () => Math.random().toString(36).slice(2, 9);

export function stream(
  pin: string,
  name: string,
  type: StreamType = "double",
  min = 0,
  max = 100,
  unit = "",
): Stream {
  return {
    pin,
    name,
    type,
    min,
    max,
    unit,
    decimals: type === "double" ? 1 : 0,
  };
}
export function widget(
  type: WidgetType,
  pin: string,
  at: Pick<Widget, "x" | "y">,
  title = BOX[type].label,
  color = COLORS[0],
): Widget {
  const b = BOX[type];
  return {
    id: uid(),
    type,
    title,
    pin,
    ...at,
    w: b.w,
    h: b.h,
    color,
    ...(type === "switch" || type === "button" ? { on: "1", off: "0" } : {}),
    ...(type === "stepper" ? { step: 1 } : {}),
    ...(type === "segment" ? { options: "Off,Low,High" } : {}),
    ...(type === "chart" ? { points: 120 } : {}),
  };
}
export function rule(pin: string, target = ""): Rule {
  return {
    id: uid(),
    name: "New rule",
    enabled: true,
    pin,
    op: ">",
    value: "0",
    target,
    set: "1",
    notify: "",
  };
}

// Templates offered when registering a device. Climate matches the bench
// sketch in the Cloud messaging lab: it publishes temp and listens on lamp.
export const TEMPLATES: Record<
  string,
  { label: string; hint: string; make: () => Dashboard }
> = {
  climate: {
    label: "Climate monitor",
    hint: "Temperature, lamp and fan. Matches the Cloud messaging lab.",
    make: () => ({
      datastreams: [
        stream("temp", "Temperature", "double", -10, 60, "°C"),
        stream("lamp", "Lamp", "int", 0, 1),
        stream("fan", "Fan", "int", 0, 1),
      ],
      widgets: [
        {
          ...widget("gauge", "temp", { x: 0, y: 0 }, "Temperature", COLORS[3]),
          w: 3,
          h: 4,
        },
        {
          ...widget(
            "chart",
            "temp",
            { x: 3, y: 0 },
            "Temperature history",
            COLORS[1],
          ),
          w: 9,
          h: 4,
        },
        {
          ...widget("switch", "lamp", { x: 0, y: 4 }, "Lamp", COLORS[3]),
          w: 4,
        },
        { ...widget("led", "fan", { x: 4, y: 4 }, "Fan", COLORS[2]), w: 4 },
        { ...widget("value", "temp", { x: 8, y: 4 }, "Now", COLORS[3]), w: 4 },
      ],
      automations: [
        {
          ...rule("temp", "fan"),
          name: "Fan on when hot",
          op: ">",
          value: "35",
          set: "1",
          notify: "Too hot: {value} °C",
        },
        {
          ...rule("temp", "fan"),
          name: "Fan off when cool",
          op: "<=",
          value: "35",
          set: "0",
        },
      ],
    }),
  },
  light: {
    label: "Smart light",
    hint: "Power, brightness and mode on virtual pins V0 to V2.",
    make: () => ({
      datastreams: [
        stream("V0", "Power", "int", 0, 1),
        stream("V1", "Brightness", "int", 0, 255),
        stream("V2", "Mode", "int", 0, 2),
      ],
      widgets: [
        widget("switch", "V0", { x: 0, y: 0 }, "Power", COLORS[3]),
        {
          ...widget("slider", "V1", { x: 3, y: 0 }, "Brightness", COLORS[3]),
          w: 9,
        },
        {
          ...widget("segment", "V2", { x: 0, y: 2 }, "Mode", COLORS[5]),
          w: 6,
          options: "Warm,Cool,Party",
        },
        { ...widget("gauge", "V1", { x: 6, y: 2 }, "Output", COLORS[3]), h: 3 },
        widget("led", "V0", { x: 9, y: 2 }, "Lit", COLORS[3]),
      ],
      automations: [],
    }),
  },
  blank: {
    label: "Blank",
    hint: "Start with one datastream and an empty dashboard.",
    make: () => ({
      datastreams: [stream("V0", "Value", "double")],
      widgets: [],
      automations: [],
    }),
  },
};

export function parse(text: string | null | undefined): Dashboard | null {
  if (!text) return null;
  try {
    const d = JSON.parse(text);
    if (!Array.isArray(d?.datastreams) || !Array.isArray(d?.widgets))
      return null;
    return {
      datastreams: d.datastreams,
      widgets: d.widgets,
      automations: d.automations ?? [],
    };
  } catch {
    return null;
  }
}

// ---- grid layout -------------------------------------------------------
type Box = Pick<Widget, "x" | "y" | "w" | "h">;
export const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export function fits(box: Box, others: Box[]) {
  return (
    box.x >= 0 &&
    box.y >= 0 &&
    box.x + box.w <= COLS &&
    others.every((o) => !overlaps(box, o))
  );
}
// First free slot scanning left to right, top to bottom.
export function place(w: number, h: number, others: Box[]) {
  for (let y = 0; y < 200; y++)
    for (let x = 0; x + w <= COLS; x++)
      if (fits({ x, y, w, h }, others)) return { x, y };
  return { x: 0, y: Math.max(0, ...others.map((o) => o.y + o.h)) };
}
export const rows = (ws: Box[]) => Math.max(4, ...ws.map((w) => w.y + w.h));

// ---- values ------------------------------------------------------------
export function clamp(s: Stream | undefined, n: number) {
  if (!s || s.type === "string") return n;
  const v = Math.min(s.max, Math.max(s.min, n));
  return s.type === "int"
    ? Math.round(v)
    : +v.toFixed(Math.max(0, Math.min(6, s.decimals)));
}
export function show(s: Stream | undefined, raw: string | undefined) {
  if (raw === undefined || raw === "") return "—";
  if (!s || s.type === "string" || !Number.isFinite(+raw)) return raw;
  return (+raw).toFixed(s.type === "int" ? 0 : s.decimals);
}
export function nextPin(streams: Stream[]) {
  for (let i = 0; i < 64; i++)
    if (!streams.some((s) => s.pin === "V" + i)) return "V" + i;
  return "V" + streams.length;
}
export const truthy = (v: string | undefined, on = "1") =>
  v !== undefined &&
  (v === on || (Number.isFinite(+v) && +v !== 0 && on === "1"));

// Plain-language check of a dashboard; the editor shows these as hints.
export function problems(d: Dashboard) {
  const pins = new Set(d.datastreams.map((s) => s.pin));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of d.datastreams) {
    if (!PIN.test(s.pin))
      out.push(
        `Datastream "${s.name}" needs a pin of letters, digits, _ or - (max 16).`,
      );
    if (seen.has(s.pin)) out.push(`Pin ${s.pin} is used by two datastreams.`);
    seen.add(s.pin);
    if (s.type !== "string" && !(s.min < s.max))
      out.push(`Datastream ${s.pin} needs min below max.`);
  }
  for (const w of d.widgets)
    if (!pins.has(w.pin))
      out.push(`Widget "${w.title}" is not bound to a datastream.`);
  for (const r of d.automations) {
    if (!pins.has(r.pin))
      out.push(`Rule "${r.name}" watches an unknown datastream.`);
    if (r.target && !pins.has(r.target))
      out.push(`Rule "${r.name}" sets an unknown datastream.`);
    if (!r.target && !r.notify.trim())
      out.push(`Rule "${r.name}" does nothing yet.`);
  }
  return out;
}

// ---- generated firmware ------------------------------------------------
// Pins bound to a control widget are commands for the board; the rest are
// readings it should publish.
export function sketch(device: string, d: Dashboard) {
  const control = new Set(
    d.widgets
      .filter((w) => BOX[w.type].control && w.type !== "terminal")
      .map((w) => w.pin),
  );
  const auto = new Set(d.automations.map((r) => r.target).filter(Boolean));
  const inbound = d.datastreams.filter(
    (s) => control.has(s.pin) || auto.has(s.pin),
  );
  const outbound = d.datastreams.filter((s) => !inbound.includes(s));
  const name = (s: Stream) => s.name.replace(/\*\//g, "");
  return `#include <IoTVerse.h>

// Wire an ESP-01 to 5V, GND, TX to D0 and RX to D1, then Run.
// Datastreams live under iotverse/${device}/<pin>.

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  IoT.begin("${device}");
${inbound.map((s) => `  IoT.subscribe("${s.pin}");   // ${name(s)}`).join("\n") || "  // No control widgets yet."}
}

unsigned long last = 0;

void loop() {
  if (IoT.loop()) {
${
  inbound
    .map(
      (s, i) => `    ${i ? "else if" : "if"} (IoT.received("${s.pin}")) {
      ${s.type === "string" ? `Serial.println(IoT.value());` : `${s.type === "int" ? "long" : "float"} v = ${s.type === "int" ? "atol" : "atof"}(IoT.value());`}   // ${name(s)}
      ${i === 0 && s.type !== "string" ? "digitalWrite(LED_BUILTIN, v != 0);" : "// Act on the new value here."}
    }`,
    )
    .join("\n") || "    // Nothing subscribed."
}
  }
  if (millis() - last > 1000) {
    last = millis();
${outbound.map((s) => `    IoT.publish("${s.pin}", ${s.type === "string" ? '"hello"' : `analogRead(A0)${s.type === "double" ? ` * ${((s.max - s.min) / 1023).toFixed(4)} + ${s.min}` : ""}`});   // ${name(s)}${s.unit ? " (" + s.unit + ")" : ""}`).join("\n") || "    // No readings to publish yet."}
  }
}
`;
}
