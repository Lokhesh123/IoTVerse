import { pins, type Project } from "../../model";
export function network({ nodes, edges }: Project) {
  const board = nodes.find((n) => n.data.kind === "uno");
  const warnings: string[] = [];
  if (nodes.filter((n) => n.data.kind === "uno").length !== 1)
    warnings.push("Place exactly one Arduino Uno.");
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
  const short = net(pin("5V")).has(pin("GND"));
  if (short) warnings.push("Short circuit. Separate 5V and GND.");
  const direct = new Map([...graph.keys()].map((k) => [k, net(k)]));
  for (const { id, data } of nodes)
    if (data.kind === "res") link(id + ":1", id + ":2");
  const ports = pins.uno.filter((p) => /^[AD]/.test(p));
  for (const [i, p] of ports.entries()) {
    for (const q of ports.slice(i + 1)) {
      if (direct.get(pin(p))?.has(pin(q)))
        warnings.push(
          `${p} and ${q} share a wire path. A HIGH on one can light both. Check the Uno wires below.`,
        );
    }
  }
  const analog: Record<string, number> = {};
  const leds: { id: string; a: string; b: string }[] = [];
  const rails = ["GND", "5V", ...ports];
  for (const { id, data } of nodes) {
    const ends = (s: string) =>
      rails.find((p) => net(id + ":" + s).has(pin(p)));
    if (data.kind === "led") {
      const a = ends("+"),
        b = ends("-");
      if (!a || !b) {
        warnings.push(
          id + " • Connect both LED legs to a signal and return path.",
        );
        leds.push({ id, a: "GND", b: "GND" });
      } else {
        if (a === "GND" || b === "5V")
          warnings.push(
            id + " • Check LED polarity. Connect + toward the higher voltage.",
          );
        if (
          direct.get(id + ":+")?.has(pin(a)) &&
          direct.get(id + ":-")?.has(pin(b))
        )
          warnings.push(id + " • Add a 220 Ω series resistor.");
        leds.push({ id, a, b });
      }
    }
    if (data.kind === "pot") {
      if (
        ends("GND") !== "GND" ||
        ends("VCC") !== "5V" ||
        !ends("SIG")?.startsWith("A")
      )
        warnings.push(
          id + " • Connect GND, VCC to 5V and SIG to an analog pin.",
        );
      else
        for (const p of ports)
          if (net(pin(p)).has(id + ":SIG")) analog[p] = data.value / 100;
    }
  }
  const nets = ports.map((p) =>
    rails.filter((q) => p !== q && net(pin(p)).has(pin(q))),
  );
  return {
    warnings,
    blocked: short || nodes.filter((n) => n.data.kind === "uno").length !== 1,
    analog,
    leds,
    ports,
    nets,
  };
}
