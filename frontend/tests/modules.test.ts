import assert from "node:assert/strict";
import test from "node:test";
import { moduleExample } from "../src/simulator/modules";
import { moduleKeys } from "../src/simulator/catalog";
import { network } from "../src/simulator/wiring/network";
import { uno } from "../src/simulator/engine/uno";
import { compile } from "./lab";
test("all module examples have complete wiring", () => {
  for (const kind of moduleKeys)
    assert.deepEqual(network(moduleExample(kind)!).warnings, [], kind);
});
for (const k of [
  "dht11",
  "dht22",
  "distance",
  "pir",
  "ldr",
  "lm35",
  "seven",
  "motor",
] as const)
  test(k + " firmware interface", async () => {
    const p = moduleExample(k)!;
    p.nodes[1].data.value = 25;
    if (k === "pir") p.nodes[1].data.value = 100;
    const cpu = uno(await compile(p.code), network(p));
    let log = "";
    for (let i = 0; i < 6; i++) log += cpu.step().serial;
    const frame = cpu.step();
    if (k === "seven") assert.equal(frame.values["seven:a"], 1);
    else if (k === "motor") assert.equal(frame.values.motor, 1);
    else if (k === "pir") assert.equal(log.trim(), "1");
    else if (k === "lm35") assert.ok(Math.abs(Number(log.trim()) - 25) < 1);
    else if (k === "ldr") assert.ok(Math.abs(Number(log.trim()) - 256) < 2);
    else if (k === "distance")
      assert.ok(Math.abs(Number(log.trim()) - 77) < 3, "Echo " + log);
    else assert.match(log, /25(\.00)? C, 50(\.00)? %/);
  });
