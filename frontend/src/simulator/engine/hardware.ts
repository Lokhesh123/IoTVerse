import { lcd } from "./lcd";
import { lm75, ssd1306, max7219, type Bus, type Screen } from "./devices";
import { distance } from "../catalog";
import { boards, type BoardKey } from "../boards";
import type { Circuit, Frame } from "./uno";
export function hardware(
  k: BoardKey,
  circuit: () => Circuit,
  pin: (n: number) => string,
  value: (p: string) => number,
  time: () => number,
) {
  const b = boards[k],
    parts: Frame["parts"] = {},
    expires = new Map<string, number>();
  const display = new Map<string, Screen>(),
    chips = new Map<string, Bus>(),
    matrices = new Map<string, ReturnType<typeof max7219>>();
  const pixels = Array<number>(96).fill(0);
  const devices = () => circuit().devices.filter((x) => x.ok);
  const edges = new Map<number, { level: boolean; edge: number }>();
  let bus: Bus | undefined;
  function update() {
    for (const d of devices()) {
      if (d.kind === "matrix" && !matrices.has(d.id))
        matrices.set(d.id, max7219());
      if (chips.has(d.id)) continue;
      if (d.kind === "lm75")
        chips.set(
          d.id,
          lm75(
            () =>
              (devices().find((x) => x.id === d.id)?.value ?? 50) * 0.6 - 10,
          ),
        );
      if (d.kind === "lcd" || d.kind === "oled") {
        const panel = d.kind === "lcd" ? lcd() : ssd1306();
        display.set(d.id, panel);
        chips.set(d.id, panel);
      }
    }
  }
  update();
  function select(address: number, write: boolean) {
    bus = devices()
      .map((d) => chips.get(d.id))
      .find((chip) => chip?.address === address);
    bus?.start(write);
  }
  const triggers = new Map<string, number>();
  function change(p: string, high: boolean) {
    for (const d of devices()) {
      if (d.pin !== p) continue;
      if (d.kind === "matrix") matrices.get(d.id)?.select(!high);
      if (d.kind === "distance" && high) triggers.set(d.id, time());
      if (d.kind === "stepper" && high)
        parts[d.id] = (parts[d.id] ?? 0) + (value(d.echo!) ? 1.8 : -1.8);
    }
  }
  function io(op: number, a: number, x: number, y: number): number {
    switch (op) {
      case 1:
        select(a, true);
        return 0;
      case 2:
        return Number(bus?.write(a & 255) ?? false);
      case 3:
        bus?.stop();
        return bus ? 0 : 2;
      case 4:
        select(a, false);
        return bus ? Math.min(128, Math.max(0, x)) : 0;
      case 5: {
        const result = bus?.read() ?? -1;
        if (x === 0) bus?.stop();
        return result;
      }
      case 6:
        for (const d of devices())
          if (d.kind === "matrix" && d.pin && !value(d.pin))
            matrices.get(d.id)?.transfer(a & 255);
        return 0;
      case 7:
      case 8:
        for (const d of devices())
          if (d.pin === pin(a) && d.kind === (op === 7 ? "servo" : "buzzer")) {
            parts[d.id] = x;
            expires.set(d.id, y > 0 ? time() + y * 1000 : Infinity);
          }
        return 0;
      case 9: {
        const d = devices().find(
          (d) =>
            d.kind === "distance" && d.echo === pin(a) && triggers.has(d.id),
        );
        if (!d || !x) return 0;
        triggers.delete(d.id);
        return Math.round(58 * distance(d.value));
      }
      case 10:
        return Number(b.id === "unor4wifi");
      case 11:
        if (b.id !== "unor4wifi")
          throw Error("Select UNO R4 WiFi for its onboard matrix");
        if (a >= 0 && a < 96) pixels[a] = Number(!!x);
        return 0;
      case 12:
      case 13: {
        const d = devices().find(
          (d) => d.kind.startsWith("dht") && d.pin === pin(a),
        );
        if (!d) throw Error("Check DHT power and data pin");
        return op === 12 ? d.value * 10 : (d.humidity ?? 50);
      }
      case 14:
        if (x) edges.set(a, { level: value(pin(a)) >= 0.5, edge: x });
        else edges.delete(a);
        return 0;
      case 15:
        for (const [n, state] of edges) {
          const level = value(pin(n)) >= 0.5;
          if (level === state.level) continue;
          state.level = level;
          if (state.edge === 4 || state.edge === (level ? 6 : 5)) return n;
        }
        return -1;
    }
    return -1;
  }
  function frame() {
    const screens: Frame["screens"] = {},
      live: Frame["parts"] = {};
    if (b.id === "unor4wifi") screens[circuit().controllerId] = pixels.slice();
    for (const d of devices()) {
      const panel = display.get(d.id),
        matrix = matrices.get(d.id);
      if (panel?.lit()) screens[d.id] = Array.from(panel.ram);
      if (matrix?.lit()) screens[d.id] = Array.from(matrix.rows);
      if ((expires.get(d.id) ?? Infinity) > time() && d.id in parts)
        live[d.id] = parts[d.id];
    }
    return { screens, parts: live };
  }
  return { io, frame, change, update };
}
