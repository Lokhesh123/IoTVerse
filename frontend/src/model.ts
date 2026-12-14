import type { Node, Edge } from "@xyflow/react";
export const names = {
  uno: "Arduino Uno R3",
  led: "Red LED",
  res: "220 Ω resistor",
  button: "Push button",
  pot: "Potentiometer",
  bread: "Mini breadboard",
};
export type Kind = keyof typeof names;
export type Part = Node<{ kind: Kind; value: number }, "part">;
export type Project = {
  name: string;
  code: string;
  nodes: Part[];
  edges: Edge[];
};
export const part = (
  kind: Kind,
  x: number,
  y: number,
  id: string = kind,
): Part => ({
  id,
  type: "part",
  position: { x, y },
  data: { kind, value: kind === "pot" ? 50 : 0 },
});
export const pins: Record<Kind, string[]> = {
  uno: [
    "GND",
    ...Array.from({ length: 14 }, (_, i) => "D" + (13 - i)),
    "5V",
    "GND2",
    "A0",
    "A1",
    "A2",
    "A3",
    "A4",
    "A5",
  ],
  led: ["+", "-"],
  res: ["1", "2"],
  button: ["1", "2"],
  pot: ["GND", "SIG", "VCC"],
  bread: Array.from(
    { length: 60 },
    (_, i) => "abcdefghij"[Math.floor(i / 6)] + (1 + (i % 6)),
  ),
};
export const lessons = [
  [
    "Blink an LED",
    "Digital output",
    "Make the LED flash once per second.",
    "D13 drives the anode through 220 Ω. The cathode returns to ground.",
    "Change both delays to 200 ms.",
  ],
  [
    "Button control",
    "Digital input",
    "Hold the button to light the LED.",
    "The internal pull-up holds D2 high until the switch connects it to ground.",
    "Invert the condition to light it on release.",
  ],
  [
    "PWM dimmer",
    "Analog input",
    "Turn the knob to vary brightness.",
    "A0 samples the wiper voltage. Dividing by four maps 10-bit readings to 8-bit PWM on D9.",
    "Reverse the brightness using 255 - value / 4.",
  ],
];
const programs = [
  `void setup() {
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(13, HIGH);
  Serial.println("ON");
  delay(1000);

  digitalWrite(13, LOW);
  Serial.println("OFF");
  delay(1000);
}`,
  `void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  bool down = digitalRead(2) == LOW;
  digitalWrite(13, down);
  Serial.println(down);
  delay(50);
}`,
  `void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(A0);
  analogWrite(9, value / 4);
  Serial.println(value);
  delay(50);
}`,
];
export function sample(i: number): Project {
  if (i < 0)
    return {
      name: "Untitled circuit",
      code: "void setup() {\n}\n\nvoid loop() {\n}",
      nodes: [],
      edges: [],
    };
  const nodes = [
    part("uno", 60, 210),
    part("res", 110, 80),
    part("led", 300, 30),
  ];
  const links = [
    ["uno", i === 2 ? "D9" : "D13", "res", "1"],
    ["res", "2", "led", "+"],
    ["led", "-", "uno", "GND"],
  ];
  if (i === 1) {
    nodes.push(part("button", 400, 130));
    links.push(["button", "1", "uno", "D2"], ["button", "2", "uno", "GND2"]);
  }
  if (i === 2) {
    nodes.push(part("pot", 400, 320));
    links.push(
      ["pot", "SIG", "uno", "A0"],
      ["pot", "VCC", "uno", "5V"],
      ["pot", "GND", "uno", "GND2"],
    );
  }
  return {
    name: lessons[i][0],
    code: programs[i],
    nodes,
    edges: links.map(([source, sourceHandle, target, targetHandle], i) => ({
      id: "w" + i,
      source,
      sourceHandle,
      target,
      targetHandle,
      style: {
        stroke: [
          "#2563eb",
          "#0dab86",
          "#64748b",
          "#a855f7",
          "#ed6556",
          "#64748b",
        ][i],
        strokeWidth: 3,
      },
    })),
  };
}
const kinds = Object.keys(names) as Kind[];
function reject(message: string): never {
  throw Error(message);
}
const clamp = (v: unknown, hi: number) =>
  Math.min(hi, Math.max(0, Math.round(Number(v)) || 0));
export function parse(text: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    reject("The file is not valid JSON.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    reject("Expected a single circuit object.");
  const { name, code, nodes, edges } = raw as Record<string, unknown>;
  if (typeof code !== "string" || !code.trim()) reject("No sketch code found.");
  if (code.length > 32768) reject("The sketch exceeds 32768 characters.");
  if (!Array.isArray(nodes) || !Array.isArray(edges))
    reject("Expected nodes and edges arrays.");
  if (nodes.length > 64) reject("A circuit holds at most 64 parts.");
  const used = new Set<string>();
  const parts = nodes.map((raw, i): Part => {
    const n = (raw ?? {}) as Record<string, any>;
    const kind = n.data?.kind as Kind;
    if (!kinds.includes(kind)) reject(`Part ${i + 1} has an unknown kind.`);
    const id = typeof n.id === "string" && n.id ? n.id : kind + "-" + i;
    if (used.has(id)) reject(`Two parts share the id ${id}.`);
    used.add(id);
    return {
      id,
      type: "part",
      position: {
        x: clamp(n.position?.x, 4000),
        y: clamp(n.position?.y, 4000),
      },
      data: { kind, value: kind === "button" ? 0 : clamp(n.data?.value, 100) },
    };
  });
  const kindOf = new Map(parts.map((n) => [n.id, n.data.kind]));
  const wires = edges.map((raw, i): Edge => {
    const e = (raw ?? {}) as Record<string, any>;
    const end = (side: "source" | "target") => {
      const kind = kindOf.get(e[side]);
      if (!kind) reject(`Wire ${i + 1} connects to a missing part.`);
      const handle = e[side + "Handle"];
      if (!pins[kind].includes(handle))
        reject(`Wire ${i + 1} uses a pin that ${names[kind]} does not have.`);
      return handle as string;
    };
    const sourceHandle = end("source"),
      targetHandle = end("target");
    const id = typeof e.id === "string" && e.id ? e.id : "w" + i;
    if (used.has(id)) reject(`Two items share the id ${id}.`);
    used.add(id);
    const stroke = e.style?.stroke;
    return {
      id,
      source: e.source,
      sourceHandle,
      target: e.target,
      targetHandle,
      style: {
        stroke: /^#[\da-f]{6}$/i.test(stroke) ? stroke : "#64748b",
        strokeWidth: 3,
      },
    };
  });
  return {
    name:
      (typeof name === "string" ? name : "").trim().slice(0, 80) ||
      "Imported circuit",
    code,
    nodes: parts,
    edges: wires,
  };
}
