import { test } from "node:test";
import assert from "node:assert/strict";
import { starters, starterProject } from "../src/simulator/starters";
import { network } from "../src/simulator/wiring/network";
import { parse } from "../src/model";
import { uno } from "../src/simulator/engine/uno";
import { compile } from "./lab";
test("Starter circuits round-trip without wiring errors", () => {
  assert.equal(starters.length, 26);
  assert.equal(new Set(starters.map((s) => s.name)).size, starters.length);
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
    const inputs: Record<string, number[]> = {
      ldr: [100, 0, 100],
      soil: [100, 0, 100],
      lm35: [25, 35, 25],
      reed: [100, 0, 100],
      tilt: [100, 0, 100],
      flex: [10, 50, 90],
      hall: [50, 20, 50, 80, 50],
      force: [50, 70, 50],
      uv: [70, 80, 70],
    };
    for (const [index, value] of (
      inputs[sensor.data.kind] ?? [0, 100, 0]
    ).entries()) {
      const expected = index % 2;
      sensor.data.value = value;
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
