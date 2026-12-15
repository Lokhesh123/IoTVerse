import { radio } from "./radio";
import { hardware } from "./hardware";
import { boards, extended } from "../boards";
import type { Circuit, Frame } from "./uno";
type Exports = {
  memory: WebAssembly.Memory;
  startSketch: () => void;
  asyncify_start_unwind: (p: number) => void;
  asyncify_stop_unwind: () => void;
  asyncify_start_rewind: (p: number) => void;
  asyncify_stop_rewind: () => void;
  asyncify_get_state: () => number;
};
// Cooperative C++ execution. Asyncify saves the Wasm stack at each virtual delay.
export function behavior(binary: string, net: Circuit) {
  if (!extended(net.board)) throw Error("Missing board profile");
  const profile = boards[net.board];
  const bytes = Uint8Array.from(atob(binary), (c) => c.charCodeAt(0));
  let time = 0,
    wake = 0,
    serial = "",
    started = false;
  const modes: Record<string, number> = {},
    drive: Record<string, number> = {};
  const transitions: Record<string, number[]> = {};
  const area: Record<string, number> = {},
    last: Record<string, number> = {};
  const stack = 196608;
  function pin(n: number) {
    if (profile.id === "nanor4" && n === profile.aliases.LED_BUILTIN)
      return "LED_BUILTIN";
    const p = profile.ports[n];
    if (!p) throw Error("Pin " + n + " is unavailable on " + profile.name);
    return p;
  }
  function value(p: string): number {
    if (p === "GND") return 0;
    if (p === "5V" || p === "3V3") return 1;
    if (modes[p] === 1) return drive[p] ?? 0;
    const external = net.nets[net.ports.indexOf(p)]?.find(
      (q) => q === "5V" || q === "3V3" || q === "GND" || modes[q] === 1,
    );
    if (external) return value(external);
    return net.analog[p] ?? Number(modes[p] === 2);
  }
  function accumulate(p: string) {
    area[p] = (area[p] ?? 0) + (time - (last[p] ?? time)) * value(p);
    last[p] = time;
  }
  function set(n: number, mode: number, v?: number) {
    const p = pin(n),
      old = value(p);
    accumulate(p);
    modes[p] = mode;
    if (v !== undefined) drive[p] = Math.min(1, Math.max(0, v));
    const next = value(p);
    if (Boolean(old >= 0.5) !== Boolean(next >= 0.5)) {
      hw.change(p, next >= 0.5);
      const trace = (transitions[p] ??= []);
      trace.push((next >= 0.5 ? 1 : -1) * time);
      if (trace.length > 64) trace.shift();
    }
  }
  function sleep_us(us: number) {
    if (wasm.asyncify_get_state() === 2) {
      wasm.asyncify_stop_rewind();
      return;
    }
    wake = time + Math.max(1, us >>> 0);
    const header = new Uint32Array(wasm.memory.buffer, stack, 2);
    header.set([stack + 8, wasm.memory.buffer.byteLength]);
    wasm.asyncify_start_unwind(stack);
  }
  const hw = hardware(
    net.board,
    () => net,
    pin,
    value,
    () => time,
  );
  let wasm: Exports;
  const rf = radio(net.board, () => wasm.memory);
  const env = {
    send_text: rf.send_text,
    receive: rf.receive,
    io: (o: number, a: number, b: number, c: number) =>
      o >= 20 ? rf.io(o, a, b) : hw.io(o, a, b, c),
    sleep_us,
    mode: (n: number, m: number) => set(n, m),
    read_pin: (n: number) => value(pin(n)),
    write_pin: (n: number, v: number) => set(n, 1, v),
    now_us: () => time,
    serial: (c: number) => {
      if (serial.length < 4096) serial += String.fromCharCode(c & 255);
    },
  };
  wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env })
    .exports as unknown as Exports;
  return {
    peer: rf.peer,
    link: rf.link,
    deliver: rf.deliver,
    connect(next: Circuit) {
      net = next;
      hw.update();
    },
    step(): Frame {
      const end = time + 20000;
      for (const p of net.ports) {
        area[p] = 0;
        last[p] = time;
      }
      while (wake < end) {
        time = wake;
        if (started) wasm.asyncify_start_rewind(stack);
        wasm.startSketch();
        if (wasm.asyncify_get_state() !== 1)
          throw Error("Sketch terminated without yielding");
        wasm.asyncify_stop_unwind();
        started = true;
      }
      time = end;
      const values: Record<string, number> = { "5V": 1, "3V3": 1, GND: 0 };
      for (const p of net.ports) {
        accumulate(p);
        values[p] = area[p] / 20000;
      }
      if (profile.led === "LED_BUILTIN")
        values.LED_BUILTIN = value("LED_BUILTIN");
      for (const { id, a, b, gain = 1 } of net.leds)
        values[id] = Math.max(0, values[a] - values[b]) * gain;
      const out: Frame = {
        values,
        ms: time / 1000,
        outputs: net.ports.filter((p) => modes[p] === 1),
        serial,
        transitions: structuredClone(transitions),
        ...rf.snapshot(),
        ...hw.frame(),
      };
      serial = "";
      return out;
    },
  };
}
