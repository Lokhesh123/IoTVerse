import { extended, controller, boards } from "../boards";
import { isModule, modules } from "../catalog";
import { pins, type Kind, type Project } from "../../model";
export function network({ nodes, edges }: Project) {
  const board = nodes.find((n) => controller(n.data.kind));
  const kind = board?.data.kind ?? "uno";
  const profile = extended(kind) ? boards[kind] : undefined;
  const canRead = (p: string) =>
    profile ? profile.analog.includes(p) : p.startsWith("A");
  const warnings: string[] = [];
  if (nodes.filter((n) => controller(n.data.kind)).length !== 1)
    warnings.push("Place exactly one microcontroller.");
  const alias = (name: string, avr: string) =>
    profile ? (profile.ports[profile.aliases[name]] ?? "unmapped") : avr;
  const sda = alias("SDA", "A4"),
    scl = alias("SCL", "A5"),
    mosi = alias("MOSI", "D11"),
    cs = alias("SS", "D10"),
    clk = alias("SCK", "D13");
  const graph = new Map<string, Set<string>>();
  function link(a: string, b: string) {
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      if (!graph.has(x)) graph.set(x, new Set());
      graph.get(x)!.add(y);
    }
  }
  for (const e of edges)
    link(e.source + ":" + e.sourceHandle, e.target + ":" + e.targetHandle);
  const pin = (p: string) => board?.id + ":" + p;
  link(pin("GND"), pin("GND2"));
  for (const { id, data } of nodes) {
    if (data.kind === "button" && data.value) link(id + ":1", id + ":2");
    if (data.kind === "bread")
      pins.bread.forEach((p, i) =>
        link(id + ":" + p, id + ":" + (i < 30 ? "a" : "f") + p[1]),
      );
  }
  function net(p: string) {
    const set = new Set([p]);
    for (const a of set) graph.get(a)?.forEach((b) => set.add(b));
    return set;
  }
  const short =
    net(pin("5V")).has(pin("GND")) ||
    net(pin("3V3")).has(pin("GND")) ||
    net(pin("3V3")).has(pin("5V"));
  if (short) warnings.push("Short circuit. Separate the supply rails and GND.");
  const direct = new Map([...graph.keys()].map((k) => [k, net(k)]));
  for (const { id, data } of nodes)
    if (data.kind === "res") link(id + ":1", id + ":2");
  const ports = pins[kind].filter((p) => /^[AD]/.test(p));
  for (const [i, p] of ports.entries()) {
    for (const q of ports.slice(i + 1)) {
      if (direct.get(pin(p))?.has(pin(q)))
        warnings.push(
          `${p} and ${q} share a wire path. A HIGH on one can light both. Check the Uno wires below.`,
        );
    }
  }
  const analog: Record<string, number> = {};
  const leds: { id: string; a: string; b: string; gain?: number }[] = [];
  const radios = nodes.filter((n) => n.data.kind === "wifi");
  let radio = false;
  // What the buses and the timed pins should find once the sketch runs.
  const devices: {
    id: string;
    kind: Kind;
    ok: boolean;
    pin?: string;
    echo?: string;
    humidity?: number;
    value: number;
  }[] = [];
  if (radios.length > 1) warnings.push("Place at most one WiFi module.");
  const rails = ["GND", "5V", "3V3", ...ports];
  for (const { id, data } of nodes) {
    const ends = (s: string) =>
      rails.find((p) => net(id + ":" + s).has(pin(p)));
    if (data.kind === "led" || data.kind === "rgb")
      for (const positive of data.kind === "led" ? ["+"] : ["R", "G", "B"]) {
        const negative = data.kind === "rgb" ? "K" : "-";
        const output = data.kind === "rgb" ? id + ":" + positive : id;
        const a = ends(positive),
          b = ends(negative);
        if (!a || !b) {
          warnings.push(
            output + " • Connect both LED legs to a signal and return path.",
          );
          leds.push({ id: output, a: "GND", b: "GND" });
        } else {
          if (a === "GND" || b === "5V")
            warnings.push(
              id +
                " • Check LED polarity. Connect + toward the higher voltage.",
            );
          if (
            direct.get(id + ":" + positive)?.has(pin(a)) &&
            direct.get(id + ":" + negative)?.has(pin(b))
          )
            warnings.push(output + " • Add a 220 Ω series resistor.");
          // Trace a simple series path from each LED leg. Parallel networks are outside this model.
          function resistance(leg: string, rail: string) {
            let current = id + ":" + leg,
              total = 0;
            const seen = new Set<string>();
            while (!direct.get(current)?.has(pin(rail))) {
              const r = nodes.find(
                (n) =>
                  n.data.kind === "res" &&
                  !seen.has(n.id) &&
                  [1, 2].some((i) => direct.get(current)?.has(n.id + ":" + i)),
              );
              if (!r) return 0;
              seen.add(r.id);
              total += r.data.ohms ?? 220;
              current =
                r.id + (direct.get(current)?.has(r.id + ":1") ? ":2" : ":1");
            }
            return total;
          }
          const ohms = resistance(positive, a) + resistance(negative, b);
          if (ohms && ohms < 220)
            warnings.push(id + " • Low resistance. Try 220 Ω or higher.");
          leds.push({ id: output, a, b, gain: 220 / Math.max(220, ohms) });
        }
      }
    if (isModule(data.kind)) {
      const type = modules[data.kind][1];
      if (type === "segments") {
        if (ends("K") !== "GND") warnings.push(id + " • Connect K to ground.");
        else
          for (const ch of "abcdefg") {
            const a = ends(ch);
            if (a) leds.push({ id: id + ":" + ch, a, b: "GND" });
          }
      } else {
        const signal = ends(
            type === "dht"
              ? "DATA"
              : type === "echo"
                ? "TRIG"
                : type === "output"
                  ? "IN"
                  : "OUT",
          ),
          echo = ends("ECHO");
        const valid =
          ["5V", "3V3"].includes(ends("VCC") ?? "") &&
          ends("GND") === "GND" &&
          signal &&
          (type === "analog" ? canRead(signal) : signal.startsWith("D")) &&
          (type !== "echo" || (echo?.startsWith("D") && echo !== signal));
        if (!valid || !signal)
          warnings.push(
            id +
              " • Connect VCC and GND, then wire " +
              (type === "analog"
                ? "OUT to an analog input."
                : type === "echo"
                  ? "TRIG and ECHO to separate digital pins."
                  : "the signal to a digital pin."),
          );
        else if (type === "digital" || type === "analog")
          analog[signal] = data.value / (data.kind === "lm35" ? 500 : 100);
        else if (type === "output") leds.push({ id, a: signal, b: "GND" });
        else
          devices.push({
            id,
            kind: data.kind,
            ok: true,
            pin: signal,
            echo,
            value: data.value,
            humidity: data.humidity,
          });
      }
    }
    if (data.kind === "wifi") {
      // TX crosses to the Uno receive pin and RX to the transmit pin, so the
      // module sits on the one real USART the ATmega328P has.
      if (
        !["5V", "3V3"].includes(ends("VCC") ?? "") ||
        ends("GND") !== "GND" ||
        ends("TX") !== "D0" ||
        ends("RX") !== "D1"
      )
        warnings.push(
          id + " • Wire VCC to 5V, GND to a ground pin, TX to D0 and RX to D1.",
        );
      else if (radios.length === 1) radio = true;
    }
    if (data.kind === "stepper") {
      const drive = ends("STEP"),
        dir = ends("DIR");
      const ok = !!(
        drive?.startsWith("D") &&
        dir?.startsWith("D") &&
        drive !== dir &&
        ends("GND") === "GND" &&
        ["5V", "3V3"].includes(ends("VCC") ?? "")
      );
      if (!ok) warnings.push(id + " • Connect power, ground, STEP and DIR.");
      devices.push({
        id,
        kind: data.kind,
        ok,
        pin: drive,
        echo: dir,
        value: 0,
      });
    }
    if (data.kind === "lcd" || data.kind === "lm75" || data.kind === "oled") {
      // One TWI bus, so every I2C part lands on the same two pins.
      const ok =
        ["5V", "3V3"].includes(ends("VCC") ?? "") &&
        ends("GND") === "GND" &&
        ends("SDA") === sda &&
        ends("SCL") === scl;
      if (!ok)
        warnings.push(
          id +
            " • Wire VCC to 5V, GND to a ground pin, SDA to " +
            sda +
            " and SCL to " +
            scl +
            ".",
        );
      devices.push({ id, kind: data.kind, ok, value: data.value });
    }
    if (data.kind === "matrix") {
      const ok =
        ["5V", "3V3"].includes(ends("VCC") ?? "") &&
        ends("GND") === "GND" &&
        ends("DIN") === mosi &&
        ends("CS") === cs &&
        ends("CLK") === clk;
      if (!ok)
        warnings.push(
          id +
            " • Wire VCC to 5V, GND to a ground pin, DIN to " +
            mosi +
            ", CS to " +
            cs +
            " and CLK to " +
            clk +
            ".",
        );
      devices.push({ id, kind: data.kind, ok, pin: cs, value: data.value });
    }
    if (data.kind === "servo") {
      const signal = ends("SIG");
      const ok =
        ["5V", "3V3"].includes(ends("VCC") ?? "") &&
        ends("GND") === "GND" &&
        !!signal &&
        signal[0] === "D";
      if (!ok)
        warnings.push(
          id +
            " • Wire VCC to 5V, GND to a ground pin and SIG to a digital pin.",
        );
      devices.push({
        id,
        kind: data.kind,
        ok,
        pin: signal,
        value: data.value,
      });
    }
    if (data.kind === "buzzer") {
      const drive = ends("+");
      const ok = !!drive && drive[0] === "D" && ends("-") === "GND";
      if (!ok)
        warnings.push(
          id + " • Wire + to a digital pin and the other leg to a ground pin.",
        );
      devices.push({ id, kind: data.kind, ok, pin: drive, value: data.value });
    }
    if (data.kind === "pot") {
      if (
        ends("GND") !== "GND" ||
        !["5V", "3V3"].includes(ends("VCC") ?? "") ||
        !canRead(ends("SIG") ?? "")
      )
        warnings.push(
          id + " • Connect GND, VCC to 5V and SIG to an analog pin.",
        );
      else
        for (const p of ports)
          if (net(pin(p)).has(id + ":SIG")) analog[p] = data.value / 100;
    }
  }
  if (profile && radios.length)
    warnings.push(
      "ESP-01 requires an AVR board. Use integrated WiFi on supported profiles.",
    );
  const nets = ports.map((p) =>
    rails.filter((q) => p !== q && net(pin(p)).has(pin(q))),
  );
  return {
    board: kind,
    warnings,
    controllerId: board?.id ?? "",
    radio: profile ? profile.wifi : radio,
    devices,
    blocked: short || nodes.filter((n) => controller(n.data.kind)).length !== 1,
    analog,
    leds,
    ports,
    nets,
  };
}
