import { useConfig } from "./config";
import { extended } from "../simulator/boards";
import { boardExample } from "../simulator/boardExample";
import { extraExample } from "../simulator/extra";
import { useState, useEffect } from "react";
import { api } from "./api";
import { languages } from "./translations";
import {
  names,
  pins,
  sample,
  source,
  part,
  type Kind,
  type Project,
} from "../model";
import { network } from "../simulator/wiring/network";
import { pinName } from "../simulator/Pins";
import { Art } from "../components/Art";
import { moduleExample, moduleInfo } from "../simulator/modules";

const descriptions: Partial<Record<Kind, string>> = {
  nano: "Classic Nano • ATmega328P, 16 MHz. A6 and A7 are analog-only. Headers are simplified.",
  lcd: "4-bit character display with a simulated I²C backpack at 0x27. Send ASCII characters via Wire. Row 2 starts at 0x40.",
  stepper:
    "A virtual 200-step driver advances on each rising STEP edge. DIR controls rotation direction.",
  uno: "The ATmega328P executes your compiled sketch. Yellow pins are driven high, cyan pins are high inputs. D13 also lights the board LED.",
  led: "An LED emits light when its anode is above its cathode. Add a series resistor and return K− to ground.",
  rgb: "Three LED channels share a cathode. Use a separate resistor for each channel and mix PWM levels.",
  res: "A series resistor reduces LED current. This model scales brightness above 220 Ω.",
  button:
    "Pressing joins contacts 1 and 2. INPUT_PULLUP makes an open button read HIGH.",
  bread:
    "Each numbered column joins rows A–E separately from F–J. A wire is needed to cross the center gap.",
  pot: "The wiper produces a fraction of the supply voltage. Read SIG on an analog input.",
  lm75: "An I²C temperature sensor at address 0x48. Each step in the temperature reading represents 0.125 °C.",
  wifi: "A behavioral UART bridge for the virtual MQTT broker. Cross TX and RX to the Uno receive and transmit pins.",
  matrix:
    "Each register stores one row of pixels. Clock data in on DIN and raise CS to latch it.",
  oled: "This 128 × 64 I²C display accepts a frame buffer at address 0x3C. Call display() to send the image.",
  servo:
    "A repeating digital pulse sets shaft position. Plot the signal and inspect the high time.",
  buzzer:
    "tone() generates pulses. The simulated piezo reports the measured frequency in Hz.",
};
function example(k: Kind) {
  if (extended(k)) return boardExample(k);
  const extra = extraExample(k) ?? moduleExample(k);
  if (extra) return extra;
  const p = sample(
    (
      {
        button: 1,
        pot: 2,
        wifi: 3,
        lm75: 4,
        oled: 4,
        servo: 5,
        buzzer: 5,
        matrix: 6,
      } as Partial<Record<Kind, number>>
    )[k] ?? 0,
  );
  if (k === "bread") {
    p.nodes.push(part("bread", 420, 60));
    p.edges[0].target = "bread";
    p.edges[0].targetHandle = "a1";
    p.edges.push({
      id: "strip",
      source: "bread",
      sourceHandle: "e1",
      target: "res",
      targetHandle: "1",
    });
  }
  if (k === "rgb") {
    p.nodes = [p.nodes[0], part("rgb", 220, 0)];
    p.edges = [
      {
        id: "ground",
        source: "rgb",
        sourceHandle: "K",
        target: "uno",
        targetHandle: "GND",
      },
    ];
    for (const [i, ch] of ["R", "G", "B"].entries()) {
      const id = "r" + i;
      p.nodes.push(part("res", 40 + i * 140, 140, id));
      p.edges.push(
        {
          id: "ch" + i,
          source: "rgb",
          sourceHandle: ch,
          target: id,
          targetHandle: "1",
        },
        {
          id: "pin" + i,
          source: id,
          sourceHandle: "2",
          target: "uno",
          targetHandle: "D" + (9 + i),
        },
      );
    }
    p.code =
      "void setup() {}\nvoid loop(){\n  for(int pin=9; pin<=11; pin++){\n    analogWrite(pin,180);\n    delay(600);\n    analogWrite(pin,0);\n  }\n}";
  }
  p.name = names[k] + " lab";
  return p;
}
export function Reference({ open }: { open: (p: Project) => void }) {
  const config = useConfig((s) => s.components);
  const visible = (Object.keys(names) as Kind[]).filter(
    (k) => !config[k]?.hidden,
  );
  const [selected, set] = useState<Kind>("uno"),
    [pin, focus] = useState("D13");
  const kind = visible.includes(selected) ? selected : visible[0];
  if (!kind) return <article>No components available.</article>;
  const p = example(kind);
  return (
    <article>
      <select
        aria-label="Component"
        value={kind}
        onChange={(e) => {
          const k = e.target.value as Kind;
          set(k);
          focus(pins[k][0]);
        }}
      >
        {visible.map((k) => (
          <option value={k} key={k}>
            {config[k]?.label || names[k]}
          </option>
        ))}
      </select>
      <div className="partArt">
        <Art k={kind} />
      </div>
      <h3>{config[kind]?.label || names[kind]}</h3>
      {config[kind]?.description && <p>{config[kind].description}</p>}
      <p>
        {extended(kind)
          ? "Schematic pin layout. Behavioral C++ supports GPIO, ADC, PWM and Serial."
          : (descriptions[kind] ?? moduleInfo(kind))}
      </p>
      <div className="filters">
        {pins[kind].map((x) => (
          <button
            key={x}
            className={pin === x ? "active" : "choice"}
            onClick={() => focus(x)}
          >
            {x}
          </button>
        ))}
      </div>
      <p>
        {pinName(kind, pin)} ·{" "}
        {p.edges
          .filter(
            (e) =>
              (e.source === kind && e.sourceHandle === pin) ||
              (e.target === kind && e.targetHandle === pin),
          )
          .map((e) =>
            e.source === kind
              ? e.target + " " + e.targetHandle
              : e.source + " " + e.sourceHandle,
          )
          .join(", ") || "No direct wire in this example"}
      </p>
      <button className="primary" onClick={() => open(p)}>
        Try in simulator
      </button>
      <pre>{p.code}</pre>
    </article>
  );
}
export function Guru({ p, signed }: { p: Project; signed: boolean }) {
  const [lang, set] = useState(0),
    [config, configure] = useState<{ enabled: boolean; provider: string }>(),
    [answer, reply] = useState(""),
    [busy, pending] = useState(false);
  useEffect(() => {
    if (signed)
      api<typeof config>("tutor")
        .then(configure)
        .catch((e) => reply(String(e)));
  }, [signed]);
  const warnings = network(p).warnings;
  const diagnostics = sessionStorage.getItem("iv.build") ?? "";
  const hint = [
    "Start by tracing the signal from a GPIO pin to the component and back to ground. Check pinMode and compare Plot with your expected output.",
    "GPIO முனையிலிருந்து சாதனம் வழியாகத் தரைக்குச் செல்லும் இணைப்பைச் சரிபார்க்கவும். pinMode மற்றும் Plot மதிப்பை ஒப்பிடவும்.",
    "GPIO pin-la irundhu component vazhiya ground varaikkum wiring paarunga. pinMode-um Plot output-um compare pannunga.",
  ][lang];
  return (
    <article>
      <h3>{p.name}</h3>
      <select value={lang} onChange={(e) => set(+e.target.value)}>
        {languages.map((x, i) => (
          <option key={x} value={i}>
            {x}
          </option>
        ))}
      </select>
      <p>{hint}</p>
      <pre>{warnings.join("\n") || "No basic wiring warnings."}</pre>
      <details>
        <summary>Most recent build in this tab</summary>
        <pre>{diagnostics || "Run a sketch first."}</pre>
      </details>
      {config?.enabled ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const question = new FormData(e.currentTarget).get("question");
            pending(true);
            try {
              reply(
                (
                  await api<{ reply: string }>("tutor", {
                    language: languages[lang],
                    question,
                    code: source(p),
                    parts: p.nodes.map((n) => ({ id: n.id, ...n.data })),
                    wires: p.edges,
                    warnings,
                    diagnostics,
                  })
                ).reply,
              );
            } catch (e) {
              reply(String(e));
            } finally {
              pending(false);
            }
          }}
        >
          <textarea
            name="question"
            required
            placeholder="Explain my sketch line by line or give me a practice question."
          />
          <p>
            Sending includes your sketch, wiring and last build diagnostics.
            Remove secrets first.
          </p>
          <button disabled={busy} className="primary">
            {busy ? "Waiting…" : "Send to " + config.provider}
          </button>
        </form>
      ) : (
        <p>
          {signed
            ? "Offline hints only. Configure a tutor provider to enable AI questions."
            : "Sign in to check for an AI provider."}
        </p>
      )}
      <pre>{answer}</pre>
    </article>
  );
}
