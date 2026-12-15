import { boardMap } from "./simulator/boards";
import { moduleNames, modulePins } from "./simulator/catalog";
import type { Node, Edge } from "@xyflow/react";
export const names = Object.assign(boardMap((b) => b.name), {
  ...moduleNames,
  uno: "Arduino Uno R3",
  nano: "Arduino Nano",
  lcd: "16×2 I²C LCD",
  stepper: "Stepper driver",
  led: "Red LED",
  rgb: "RGB LED",
  res: "220 Ω resistor",
  button: "Push button",
  pot: "Potentiometer",
  wifi: "ESP-01 WiFi module",
  lm75: "LM75 temperature sensor",
  oled: "SSD1306 OLED 128x64",
  matrix: "MAX7219 LED matrix",
  servo: "SG90 servo",
  buzzer: "Piezo buzzer",
  bread: "Mini breadboard",
});
export type Kind = keyof typeof names;
export const colors = {
  Red: "none",
  Green: "hue-rotate(125deg)",
  Blue: "hue-rotate(230deg)",
  Yellow: "hue-rotate(55deg) brightness(1.55)",
  White: "grayscale(1) brightness(2)",
};
export type Part = Node<
  {
    kind: Kind;
    value: number;
    humidity?: number;
    angle?: number;
    label?: string;
    ohms?: number;
    color?: keyof typeof colors;
  },
  "part"
>;
export type Project = {
  name: string;
  code: string;
  files?: Record<string, string>;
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
  // A fresh sensor sits mid-scale, which is room temperature on the LM75.
  data: {
    kind,
    value:
      kind === "dht11" || kind === "dht22"
        ? 25
        : kind === "pot" || kind === "lm75" || kind === "hall"
          ? 50
          : 0,
  },
});
export const pins: Record<Kind, string[]> = {
  ...boardMap((b) => b.terminals),
  ...modulePins,
  nano: [
    "D13",
    "A0",
    "A1",
    "A2",
    "A3",
    "A4",
    "A5",
    "A6",
    "A7",
    "5V",
    "GND",
    "GND2",
    ...Array.from({ length: 13 }, (_, i) => "D" + (12 - i)),
  ],
  lcd: ["VCC", "GND", "SDA", "SCL"],
  stepper: ["VCC", "STEP", "DIR", "GND"],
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
  rgb: ["R", "K", "G", "B"],
  res: ["1", "2"],
  button: ["1", "2"],
  pot: ["GND", "SIG", "VCC"],
  wifi: ["VCC", "GND", "TX", "RX"],
  lm75: ["VCC", "GND", "SDA", "SCL"],
  oled: ["VCC", "GND", "SDA", "SCL"],
  matrix: ["VCC", "GND", "DIN", "CS", "CLK"],
  servo: ["GND", "VCC", "SIG"],
  buzzer: ["+", "-"],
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
  [
    "Cloud messaging",
    "MQTT",
    "Publish a real reading and switch the LED from the broker.",
    "The LM75 answers on the I2C bus at address 0x48, two bytes holding eighths of a degree. The ESP-01 carries the result over D0 and D1, the pins the UART really uses, and it lands on iotverse/bench/temp. Sending 1 or 0 to iotverse/bench/lamp switches the LED. Watch both on the Network tab.",
    "Publish the LED state back on a second topic.",
  ],
  [
    "Temperature screen",
    "I2C",
    "Read a sensor and draw the result on an OLED.",
    "Two chips share one bus. The LM75 is read at 0x48 and the SSD1306 panel is written at 0x3C, both over A4 and A5. Adafruit_SSD1306 buffers the frame in the Uno and ships all 1024 bytes when you call display().",
    "Draw a bar as well as the number using drawRect.",
  ],
  [
    "Servo and buzzer",
    "Timing",
    "Turn the knob to swing the arm and sound the tone.",
    "Servo sends a pulse between 544 and 2400 microseconds every 20 ms on D9, and the arm reads its angle from the width alone. tone() toggles D8 from a timer, so the pitch is the toggle rate. Past halfway the buzzer sounds.",
    "Swap the mapping so the arm runs backwards.",
  ],
  [
    "LED matrix",
    "SPI",
    "Shift a moving pattern into an 8x8 display.",
    "The MAX7219 takes a register byte and a data byte on each chip select, DIN on D11 and CLK on D13. Registers 1 to 8 are the rows. Note that the clock shares D13 with the built-in LED, which is why it flickers on a real board too.",
    "Shift by two rows, or slow the frame delay.",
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
  `#include <Wire.h>
#include <IoTVerse.h>

float temperature() {
  Wire.beginTransmission(0x48);
  Wire.write(0);
  Wire.endTransmission();
  Wire.requestFrom(0x48, 2);
  int raw = (Wire.read() << 8) | Wire.read();
  return (raw >> 5) * 0.125;
}

void setup() {
  pinMode(13, OUTPUT);
  Wire.begin();
  IoT.begin("bench");
  IoT.subscribe("lamp");
}

void loop() {
  IoT.publish("temp", temperature());

  if (IoT.loop() && IoT.received("lamp"))
    digitalWrite(13, IoT.value()[0] == '1');

  delay(500);
}`,
  `#include <Wire.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 screen(128, 64, &Wire, -1);

float temperature() {
  Wire.beginTransmission(0x48);
  Wire.write(0);
  Wire.endTransmission();
  Wire.requestFrom(0x48, 2);
  int raw = (Wire.read() << 8) | Wire.read();
  return (raw >> 5) * 0.125;
}

void setup() {
  Wire.begin();
  screen.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  screen.setTextColor(SSD1306_WHITE);
}

void loop() {
  screen.clearDisplay();
  screen.setTextSize(1);
  screen.setCursor(0, 2);
  screen.print("IoTVerse lab");
  screen.setTextSize(3);
  screen.setCursor(0, 26);
  screen.print(temperature(), 1);
  screen.print(" C");
  screen.display();
  delay(200);
}`,
  `#include <Servo.h>

Servo arm;

void setup() {
  arm.attach(9);
  pinMode(8, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int angle = analogRead(A0) * 180L / 1023;
  arm.write(angle);

  if (angle > 90) tone(8, 220 + angle * 4);
  else noTone(8);

  Serial.println(angle);
  delay(100);
}`,
  `#include <SPI.h>

const int CS = 10;

void send(byte reg, byte value) {
  digitalWrite(CS, LOW);
  SPI.transfer(reg);
  SPI.transfer(value);
  digitalWrite(CS, HIGH);
}

void setup() {
  pinMode(CS, OUTPUT);
  SPI.begin();
  send(0x0F, 0);
  send(0x09, 0);
  send(0x0A, 8);
  send(0x0B, 7);
  send(0x0C, 1);
}

byte frame = 0;

void loop() {
  for (byte row = 1; row <= 8; row++)
    send(row, 1 << ((row + frame) & 7));

  frame++;
  delay(150);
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
  const nodes = [part("uno", 60, 210)];
  const links: string[][] = [];
  // Each part is added where the lesson that needs it asks for it, so the pins
  // in the guide text and the pins on the canvas can never drift apart.
  const add = (kind: Kind, x: number, y: number, wires: string[][]) => {
    nodes.push(part(kind, x, y));
    links.push(...wires);
  };
  const lamp = (drive: string) => {
    nodes.push(part("res", 110, 80), part("led", 300, 30));
    links.push(
      ["uno", drive, "res", "1"],
      ["res", "2", "led", "+"],
      ["led", "-", "uno", "GND"],
    );
  };
  const i2c = (kind: Kind, x: number, y: number) =>
    add(kind, x, y, [
      [kind, "VCC", "uno", "5V"],
      [kind, "GND", "uno", "GND2"],
      [kind, "SDA", "uno", "A4"],
      [kind, "SCL", "uno", "A5"],
    ]);
  if (i <= 3) lamp(i === 2 ? "D9" : "D13");
  if (i === 1)
    add("button", 400, 130, [
      ["button", "1", "uno", "D2"],
      ["button", "2", "uno", "GND2"],
    ]);
  if (i === 2 || i === 5)
    add("pot", 400, 320, [
      ["pot", "SIG", "uno", "A0"],
      ["pot", "VCC", "uno", "5V"],
      ["pot", "GND", "uno", "GND2"],
    ]);
  if (i === 3 || i === 4) i2c("lm75", 430, 310);
  if (i === 3)
    add("wifi", 480, 140, [
      ["wifi", "VCC", "uno", "5V"],
      ["wifi", "GND", "uno", "GND2"],
      ["wifi", "TX", "uno", "D0"],
      ["wifi", "RX", "uno", "D1"],
    ]);
  if (i === 4) i2c("oled", 420, 40);
  if (i === 5) {
    add("servo", 430, 110, [
      ["servo", "VCC", "uno", "5V"],
      ["servo", "GND", "uno", "GND2"],
      ["servo", "SIG", "uno", "D9"],
    ]);
    add("buzzer", 620, 300, [
      ["buzzer", "+", "uno", "D8"],
      ["buzzer", "-", "uno", "GND"],
    ]);
  }
  if (i === 6)
    add("matrix", 450, 60, [
      ["matrix", "VCC", "uno", "5V"],
      ["matrix", "GND", "uno", "GND2"],
      ["matrix", "DIN", "uno", "D11"],
      ["matrix", "CS", "uno", "D10"],
      ["matrix", "CLK", "uno", "D13"],
    ]);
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
          "#ef4444",
          "#64748b",
          "#f59e0b",
          "#14b8a6",
          "#2563eb",
          "#0dab86",
          "#a855f7",
          "#ed6556",
          "#f59e0b",
          "#14b8a6",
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
export function validFile(name: string) {
  return (
    /^[a-zA-Z][a-zA-Z0-9_]{0,30}\.ino$/.test(name) &&
    name.toLowerCase() !== "sketch.ino"
  );
}
function tabs(p: Project): [string, string][] {
  return [
    ["sketch.ino", p.code],
    ...Object.entries(p.files ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  ];
}
export function source(p: Project) {
  return tabs(p)
    .map(([, text]) => text)
    .join("\n");
}
export function diagnostics(p: Project, log: string) {
  const lines = tabs(p).map(([name, text]) => ({
    name,
    count: text.split("\n").length,
  }));
  return log.replace(/sketch\.ino:(\d+):/g, (match, line) => {
    let n = Number(line);
    for (const { name, count } of lines) {
      if (n <= count) return name + ":" + n + ":";
      n -= count;
    }
    return match;
  });
}
export function parse(text: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    reject("The file is not valid JSON.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    reject("Expected a single circuit object.");
  const { name, code, nodes, edges, files } = raw as Record<string, unknown>;
  if (typeof code !== "string" || !code.trim()) reject("No sketch code found.");
  if (
    files !== undefined &&
    (!files ||
      typeof files !== "object" ||
      Array.isArray(files) ||
      Object.entries(files).some(
        ([name, v]) => !validFile(name) || typeof v !== "string",
      ))
  )
    reject("Invalid Arduino file.");
  if (
    files &&
    new TextEncoder().encode(
      source({
        name: "",
        nodes: [],
        edges: [],
        code,
        files: files as Record<string, string>,
      }),
    ).length > 32768
  )
    reject("Sketch exceeds 32 KiB.");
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
      data: {
        kind,
        ...(typeof n.data.label === "string"
          ? { label: n.data.label.slice(0, 32) }
          : {}),
        ...([0, 90, 180, 270].includes(n.data.angle)
          ? { angle: n.data.angle }
          : {}),
        ...(Object.hasOwn(colors, n.data.color) ? { color: n.data.color } : {}),
        ...([100, 220, 330, 470, 1000, 10000].includes(n.data.ohms)
          ? { ohms: n.data.ohms }
          : {}),
        ...(typeof n.data.humidity === "number"
          ? { humidity: clamp(n.data.humidity, 100) }
          : {}),
        value: kind === "button" ? 0 : clamp(n.data?.value, 100),
      },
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
      ...(Array.isArray(e.data?.bends)
        ? {
            data: {
              bends: e.data.bends
                .slice(0, 64)
                .filter(
                  (b: any) => Number.isFinite(b?.x) && Number.isFinite(b?.y),
                )
                .map(({ x, y }: { x: number; y: number }) => ({ x, y })),
            },
          }
        : {}),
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
    ...(files ? { files: files as Record<string, string> } : {}),
    nodes: parts,
    edges: wires,
  };
}
