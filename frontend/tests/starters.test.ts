import { test } from "node:test";
import assert from "node:assert/strict";
import { starters, starterProject } from "../src/simulator/starters";
import { network } from "../src/simulator/wiring/network";
import { parse } from "../src/model";
import { uno } from "../src/simulator/engine/uno";
import { compile } from "./lab";
test("Starter circuits round-trip without wiring errors", () => {
  assert.equal(starters.length, 18);
  assert.equal(new Set(starters.map((s) => s.name)).size, 18);
  for (const s of starters) {
    const p = parse(JSON.stringify(starterProject(s)));
    assert.equal(p.name, s.name);
    assert.deepEqual(network(p).warnings, [], s.name);
  }
});
for (const starter of starters.filter((s) => s.group === "Automation")) {
  test(starter.name + " responds to sensor input", async () => {
    const p = starterProject(starter);
    const sensor = p.nodes[1],
      output = p.nodes[2].id;
    const device = uno(await compile(p.code), network(p));
    for (const expected of [0, 1, 0]) {
      const high = ["pir", "lm35"].includes(sensor.data.kind);
      sensor.data.value =
        expected === Number(high)
          ? sensor.data.kind === "lm35"
            ? 35
            : 100
          : 0;
      device.connect(network(p));
      for (let i = 0; i < 7; i++) device.step();
      assert.equal(device.step().values[output], expected);
    }
  });
}
test("Seven segment counter changes from zero to one", async () => {
  const p = starterProject(starters.find((s) => s.art === "seven")!);
  const cpu = uno(await compile(p.code), network(p));
  cpu.step();
  const zero = cpu.step().values;
  assert.equal(zero["seven:a"], 1);
  assert.equal(zero["seven:g"], 0);
  for (let i = 0; i < 25; i++) cpu.step();
  const one = cpu.step().values;
  assert.equal(one["seven:a"], 0);
  assert.equal(one["seven:b"], 1);
});
