import { lcd } from "./lcd";
import { distance } from "../catalog";
import {
  CPU,
  avrInstruction,
  AVRIOPort,
  portBConfig,
  portCConfig,
  portDConfig,
  AVRADC,
  adcConfig,
  AVRTimer,
  timer0Config,
  timer1Config,
  timer2Config,
  AVRUSART,
  usart0Config,
  AVRTWI,
  twiConfig,
  AVRSPI,
  spiConfig,
  PinState,
} from "avr8js";
import type { network } from "../wiring/network";
import { encode, message, reader, type Frame as Wire } from "../../net/wire";
import {
  lm75,
  ssd1306,
  max7219,
  type Bus,
  type Matrix,
  type Screen,
} from "./devices";
export type Circuit = ReturnType<typeof network>;
export type Frame = {
  wireless?: import("./radio").Wireless;
  transitions?: Record<string, number[]>;
  outputs: string[];
  values: Record<string, number>;
  ms: number;
  serial: string;
  frames: Wire[];
  // Servo degrees and buzzer hertz, keyed by part. -1 means no signal.
  parts: Record<string, number>;
  // Display memory, keyed by part. Empty while the panel is blanked.
  screens: Record<string, number[]>;
};
export function flash(hex: string) {
  const bytes = new Uint8Array(32768);
  for (const line of hex.trim().split(/\r?\n/)) {
    if (!/^:(?:[\da-f]{2})+$/i.test(line)) throw Error("Invalid Intel HEX");
    const row = line
      .slice(1)
      .match(/../g)!
      .map((x) => parseInt(x, 16));
    if (row.length !== row[0] + 5 || row.reduce((a, b) => a + b) % 256)
      throw Error("HEX checksum failed");
    if (row[3] === 1) return new Uint16Array(bytes.buffer);
    if (row[3] === 0) bytes.set(row.slice(4, -1), row[1] * 256 + row[2]);
    else if (row[3] !== 3 && row[3] !== 5)
      throw Error("Unsupported address range");
  }
  throw Error("Incomplete firmware");
}
export function uno(hex: string, net: Circuit) {
  const cpu = new CPU(flash(hex));
  const b = new AVRIOPort(cpu, portBConfig),
    c = new AVRIOPort(cpu, portCConfig),
    d = new AVRIOPort(cpu, portDConfig);
  for (const cfg of [timer0Config, timer1Config, timer2Config])
    new AVRTimer(cpu, cfg);
  const adc = new AVRADC(cpu, adcConfig);
  const uart = new AVRUSART(cpu, usart0Config, 16000000);
  let serial = "",
    frames: Wire[] = [],
    outbox = "";
  const read = reader();
  // One UART carries both console text and bridge frames, exactly as an ESP-01
  // on D0/D1 would. Frames go nowhere unless the module is wired.
  uart.onByteTransmit = (x) => {
    const out = read(String.fromCharCode(x));
    if (serial.length < 4096) serial += out.text;
    if (net.radio && frames.length < 256) frames.push(...out.frames);
  };
  // The receive register holds one byte, so feed the next only once the last
  // has landed. The Arduino core buffers 64 bytes behind it.
  function pump() {
    while (outbox && uart.writeByte(outbox.charCodeAt(0)))
      outbox = outbox.slice(1);
  }
  uart.onRxComplete = pump;
  function toBoard(text: string) {
    if (net.radio && outbox.length < 1024) outbox += text;
    pump();
  }
  const io = net.ports.map((p) => {
    const n = Number(p.slice(1));
    return { p, port: p[0] === "A" ? c : n < 8 ? d : b, bit: n % 8 };
  });
  const levels: Record<string, number> = { "5V": 1, GND: 0 };
  const last: Record<string, number> = {},
    high: Record<string, number> = {};
  // Edge times let a servo pulse be measured and a tone counted, the same way
  // the real parts recover them from the wire.
  const edge: Record<string, { rise: number; width: number; period: number }> =
    {};
  function record(p: string, v: number) {
    const was = levels[p] || 0;
    high[p] = (high[p] || 0) + (cpu.cycles - (last[p] || 0)) * was;
    last[p] = cpu.cycles;
    if (was < 0.5 !== v < 0.5) {
      const e = (edge[p] ??= { rise: 0, width: 0, period: 0 });
      if (v >= 0.5) {
        e.period = cpu.cycles - e.rise;
        e.rise = cpu.cycles;
      } else e.width = cpu.cycles - e.rise;
    }
    levels[p] = v;
  }
  // Devices keep their state across rewiring, so an OLED does not forget its
  // frame because a slider moved.
  type Kit = { bus?: Bus; screen?: Screen; matrix?: Matrix };
  const kit = new Map<string, Kit>();
  const held: Record<string, number> = {};
  const celsius = (id: string) =>
    (net.devices.find((x) => x.id === id)?.value ?? 50) * 0.6 - 10;
  function build() {
    for (const dev of net.devices) {
      if (kit.has(dev.id)) continue;
      if (dev.kind === "lm75")
        kit.set(dev.id, { bus: lm75(() => celsius(dev.id)) });
      if (dev.kind === "lcd" || dev.kind === "oled") {
        const panel = dev.kind === "lcd" ? lcd() : ssd1306();
        kit.set(dev.id, { bus: panel, screen: panel });
      }
      if (dev.kind === "matrix") kit.set(dev.id, { matrix: max7219() });
    }
    for (const id of [...kit.keys()])
      if (!net.devices.some((dev) => dev.id === id)) kit.delete(id);
  }
  const chip = (address: number) => {
    for (const dev of net.devices) {
      const bus = dev.ok ? kit.get(dev.id)?.bus : undefined;
      if (bus?.address === address) return bus;
    }
  };
  const twi = new AVRTWI(cpu, twiConfig, 16000000);
  let talking: Bus | undefined;
  twi.eventHandler = {
    start: () => twi.completeStart(),
    stop: () => {
      talking?.stop();
      talking = undefined;
      twi.completeStop();
    },
    connectToSlave: (address, write) => {
      talking = chip(address);
      talking?.start(write);
      twi.completeConnect(!!talking);
    },
    writeByte: (value) =>
      twi.completeWrite(talking ? talking.write(value) : false),
    readByte: () => twi.completeRead(talking ? talking.read() : 0xff),
  };
  const spi = new AVRSPI(cpu, spiConfig, 16000000);
  spi.onByte = (value) => {
    let answer = 0;
    for (const dev of net.devices)
      if (dev.ok && dev.pin && levels[dev.pin] < 0.5)
        answer = kit.get(dev.id)?.matrix?.transfer(value) ?? answer;
    cpu.addClockEvent(() => spi.completeTransfer(answer), spi.transferCycles);
  };
  // Chip select is an ordinary pin, so the latch follows its edges.
  function selects() {
    for (const dev of net.devices) {
      const matrix = dev.ok && dev.pin ? kit.get(dev.id)?.matrix : undefined;
      if (!matrix) continue;
      const low = levels[dev.pin!] < 0.5 ? 1 : 0;
      if (held[dev.id] === low) continue;
      held[dev.id] = low;
      matrix.select(low === 1);
    }
  }
  // Signed timestamps in microseconds. Positive indicates a rising edge.
  const transitions: Record<string, number[]> = {};
  const digital: Record<string, boolean> = {};
  const signals = new Map<string, number>();
  const started = new Map<string, number>();
  const busy = new Set<string>();
  function pulses() {
    for (const d of net.devices) {
      if (
        !d.pin ||
        !["distance", "dht11", "dht22"].includes(d.kind) ||
        busy.has(d.id)
      )
        continue;
      const x = io.find((x) => x.p === d.pin)!;
      const mode = x.port.pinState(x.bit);
      const sonic = d.kind === "distance";
      const pin = sonic ? d.echo! : d.pin;
      if (mode === (sonic ? PinState.High : PinState.Low)) {
        if (!started.has(d.id)) started.set(d.id, cpu.cycles);
        continue;
      }
      const start = started.get(d.id);
      if (start === undefined) continue;
      started.delete(d.id);
      if (cpu.cycles - start < (sonic ? 160 : 16000) || (!sonic && mode < 2))
        continue;
      busy.add(d.id);
      const generation = epoch;
      const at = (us: number, level: number, done = false) =>
        cpu.addClockEvent(() => {
          if (generation !== epoch) return;
          if (done) {
            signals.delete(pin);
            busy.delete(d.id);
          } else signals.set(pin, level);
          sync();
        }, us * 16);
      if (sonic) {
        at(150, 1);
        at(150 + 58 * distance(d.value), 0, true);
        continue;
      }
      const rh = d.humidity ?? 50,
        temp = d.value;
      const bytes =
        d.kind === "dht11"
          ? [rh, 0, temp, 0]
          : [
              (rh * 10) >> 8,
              (rh * 10) & 255,
              (temp * 10) >> 8,
              (temp * 10) & 255,
            ];
      bytes.push(bytes.reduce((a, b) => a + b, 0) & 255);
      at(30, 0);
      at(110, 1);
      let t = 190;
      for (const byte of bytes)
        for (let bit = 7; bit >= 0; bit--) {
          at(t, 0);
          t += 50;
          at(t, 1);
          t += byte & (1 << bit) ? 70 : 26;
        }
      at(t, 0);
      at(t + 50, 1, true);
    }
  }
  let epoch = 0;
  const steps = new Map<string, number>();
  function sync() {
    pulses();
    for (const { p, port, bit } of io)
      record(p, Number(port.pinState(bit) === PinState.High));
    io.forEach(({ p, port, bit }, i) => {
      const mode = port.pinState(bit);
      if (mode < 2) return;
      const external = net.nets[i].find(
        (q) =>
          q === "5V" ||
          q === "GND" ||
          io.some((x) => x.p === q && x.port.pinState(x.bit) < 2),
      );
      const value = external
        ? levels[external]
        : (signals.get(p) ??
          net.analog[p] ??
          Number(mode === PinState.InputPullUp));
      record(p, value);
      port.setPin(bit, value >= 0.5);
      if (port === c) adc.channelValues[bit] = 5 * value;
    });
    for (const d of net.devices)
      if (
        d.ok &&
        d.kind === "stepper" &&
        levels[d.pin!] >= 0.5 &&
        !digital[d.pin!]
      )
        steps.set(
          d.id,
          ((steps.get(d.id) ?? 0) + (levels[d.echo!] >= 0.5 ? 1 : 199)) % 200,
        );
    for (const { p } of io) {
      const state = levels[p] >= 0.5;
      if (state !== Boolean(digital[p])) {
        digital[p] = state;
        const trace = (transitions[p] ??= []);
        trace.push(((state ? 1 : -1) * cpu.cycles) / 16);
        if (trace.length > 64) trace.splice(0, 32);
      }
    }
    selects();
  }
  for (const port of [b, c, d]) port.addListener(sync);
  build();
  sync();
  return {
    connect(next: Circuit) {
      if (JSON.stringify(next.devices) !== JSON.stringify(net.devices)) {
        epoch++;
        signals.clear();
        started.clear();
        busy.clear();
      }
      net = next;
      build();
      sync();
    },
    deliver(topic: string, payload: string) {
      toBoard(message(topic, payload));
    },
    link() {
      toBoard(encode("K"));
    },
    step(cycles = 320000): Frame {
      const start = cpu.cycles;
      pump();
      while (cpu.cycles < start + cycles) {
        avrInstruction(cpu);
        cpu.tick();
      }
      const values: Record<string, number> = { "5V": 1, GND: 0 };
      for (const { p } of io) {
        record(p, levels[p]);
        values[p] = high[p] / (cpu.cycles - start);
        high[p] = 0;
      }
      for (const { id, a, b, gain = 1 } of net.leds)
        values[id] = Math.max(0, values[a] - values[b]) * gain;
      const parts: Record<string, number> = {};
      const screens: Record<string, number[]> = {};
      for (const dev of net.devices) {
        const e = dev.pin ? edge[dev.pin] : undefined;
        const live = dev.ok && e && cpu.cycles - e.rise < 16000 * 60;
        if (dev.kind === "stepper")
          parts[dev.id] = (steps.get(dev.id) ?? 0) * 1.8;
        if (dev.kind === "servo")
          parts[dev.id] =
            live && e!.width > 6400 && e!.width < 41600
              ? Math.max(0, Math.min(180, ((e!.width / 16 - 544) / 1856) * 180))
              : -1;
        if (dev.kind === "buzzer")
          parts[dev.id] = live && e!.period > 240 ? 16000000 / e!.period : 0;
        const set = kit.get(dev.id);
        if (set?.screen)
          screens[dev.id] =
            set.screen.lit() && dev.ok ? [...set.screen.ram] : [];
        if (set?.matrix)
          screens[dev.id] =
            set.matrix.lit() && dev.ok ? [...set.matrix.rows] : [];
      }
      const outputs = io
        .filter(({ port, bit }) => port.pinState(bit) < PinState.Input)
        .map(({ p }) => p);
      const frame = {
        transitions: structuredClone(transitions),
        values,
        outputs,
        ms: cpu.cycles / 16000,
        serial,
        frames,
        parts,
        screens,
      };
      serial = "";
      frames = [];
      return frame;
    },
  };
}
