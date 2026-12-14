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
  PinState,
} from "avr8js";
import type { network } from "../wiring/network";
export type Circuit = ReturnType<typeof network>;
export type Frame = {
  outputs: string[];
  values: Record<string, number>;
  ms: number;
  serial: string;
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
  let serial = "";
  uart.onByteTransmit = (x) => {
    if (serial.length < 4096) serial += String.fromCharCode(x);
  };
  const io = net.ports.map((p) => {
    const n = Number(p.slice(1));
    return { p, port: p[0] === "A" ? c : n < 8 ? d : b, bit: n % 8 };
  });
  const levels: Record<string, number> = { "5V": 1, GND: 0 };
  const last: Record<string, number> = {},
    high: Record<string, number> = {};
  function record(p: string, v: number) {
    high[p] = (high[p] || 0) + (cpu.cycles - (last[p] || 0)) * (levels[p] || 0);
    last[p] = cpu.cycles;
    levels[p] = v;
  }
  function sync() {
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
        : (net.analog[p] ?? Number(mode === PinState.InputPullUp));
      record(p, value);
      port.setPin(bit, value >= 0.5);
      if (port === c) adc.channelValues[bit] = 5 * value;
    });
  }
  for (const port of [b, c, d]) port.addListener(sync);
  sync();
  return {
    connect(next: Circuit) {
      net = next;
      sync();
    },
    step(cycles = 320000): Frame {
      const start = cpu.cycles;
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
      for (const { id, a, b } of net.leds)
        values[id] = Math.max(0, values[a] - values[b]);
      const outputs = io
        .filter(({ port, bit }) => port.pinState(bit) < PinState.Input)
        .map(({ p }) => p);
      const frame = { values, outputs, ms: cpu.cycles / 16000, serial };
      serial = "";
      return frame;
    },
  };
}
