import test from "node:test";
import assert from "node:assert/strict";
import { sample, part, parse, source } from "../src/model";
import { network } from "../src/simulator/wiring/network";
import { uno, flash } from "../src/simulator/engine/uno";
import { compile } from "./lab";
test("RGB channels, timing and multiple Arduino tabs", async () => {
  const p = sample(-1);
  p.nodes = [part("uno", 0, 0), part("rgb", 200, 10)];
  p.code =
    "void setup(){pinMode(9,OUTPUT);pinMode(10,OUTPUT);pinMode(11,OUTPUT);} void loop(){pulse();}";
  p.files = {
    "helpers.ino":
      "void pulse(){digitalWrite(9,HIGH);analogWrite(10,128);delay(5);digitalWrite(9,LOW);delay(5);}",
  };
  for (const [i, color] of ["R", "G", "B"].entries()) {
    const id = "r" + i;
    p.nodes.push(part("res", 0, 0, id));
    p.edges.push(
      {
        id: "a" + i,
        source: "uno",
        sourceHandle: "D" + (9 + i),
        target: id,
        targetHandle: "1",
      },
      {
        id: "b" + i,
        source: id,
        sourceHandle: "2",
        target: "rgb",
        targetHandle: color,
      },
    );
  }
  p.edges.push({
    id: "g",
    source: "uno",
    sourceHandle: "GND",
    target: "rgb",
    targetHandle: "K",
  });
  const cpu = uno(await compile(source(parse(JSON.stringify(p)))), network(p));
  cpu.step();
  const f = cpu.step();
  assert.ok(Math.abs(f.values["rgb:R"] - 0.5) < 0.04);
  assert.ok(Math.abs(f.values["rgb:G"] - 0.5) < 0.04);
  assert.equal(f.values["rgb:B"], 0);
  const edges = f.transitions!.D9;
  assert.ok(Math.abs(Math.abs(edges[2]) - Math.abs(edges[1]) - 5000) < 50);
});
test("project import round-trips and rejects damaged files", () => {
  const p = sample(2);
  // Runtime fields React Flow adds before export must not survive import.
  const exported = JSON.stringify({
    ...p,
    nodes: p.nodes.map((n) => ({ ...n, selected: true, dragging: true })),
  });
  const back = parse(exported);
  assert.deepEqual(back.nodes, p.nodes);
  assert.deepEqual(back.edges, p.edges);
  assert.equal(back.code, p.code);
  assert.equal(back.name, p.name);
  assert.deepEqual(network(back).warnings, network(p).warnings);
  // A pressed button never imports as held.
  const held = sample(1);
  held.nodes[3].data.value = 1;
  assert.equal(parse(JSON.stringify(held)).nodes[3].data.value, 0);
  // Missing name falls back; unnamed wires and parts are numbered.
  const bare = parse(
    JSON.stringify({
      code: "void setup(){}void loop(){}",
      nodes: [{ data: { kind: "uno" } }],
      edges: [],
    }),
  );
  assert.equal(bare.name, "Imported circuit");
  assert.deepEqual(bare.nodes[0].position, { x: 0, y: 0 });
  for (const [bad, message] of [
    ["{", /valid JSON/],
    ["[]", /single circuit object/],
    ['{"code":"","nodes":[],"edges":[]}', /No sketch code/],
    ['{"code":"x","nodes":{},"edges":[]}', /nodes and edges arrays/],
    [
      '{"code":"x","nodes":[{"data":{"kind":"esp32"}}],"edges":[]}',
      /unknown kind/,
    ],
    [
      '{"code":"x","nodes":[{"id":"a","data":{"kind":"led"}},{"id":"a","data":{"kind":"led"}}],"edges":[]}',
      /share the id/,
    ],
    [
      '{"code":"x","nodes":[],"edges":[{"source":"ghost","target":"ghost"}]}',
      /missing part/,
    ],
    [
      '{"code":"x","nodes":[{"id":"u","data":{"kind":"uno"}}],"edges":[{"source":"u","sourceHandle":"D99","target":"u","targetHandle":"GND"}]}',
      /does not have/,
    ],
  ] as [string, RegExp][])
    assert.throws(() => parse(bad), message, bad);
  // Scripted styles and out-of-range values are discarded, not trusted.
  const hostile = parse(
    JSON.stringify({
      name: " Trimmed ",
      code: "void setup(){}void loop(){}",
      nodes: [{ id: "pot", data: { kind: "pot", value: 9e9 } }],
      edges: [],
    }),
  );
  assert.equal(hostile.name, "Trimmed");
  assert.equal(hostile.nodes[0].data.value, 100);
});
test("HEX integrity, breadboard strips and short detection", () => {
  assert.throws(() => flash(":00000001FA"));
  const p = sample(0);
  p.nodes.push(part("bread", 0, 0));
  p.edges.push(
    {
      id: "x",
      source: "uno",
      sourceHandle: "5V",
      target: "bread",
      targetHandle: "a1",
    },
    {
      id: "y",
      source: "uno",
      sourceHandle: "GND",
      target: "bread",
      targetHandle: "e1",
    },
  );
  assert.ok(network(p).blocked);
  p.edges[4].targetHandle = "f1";
  assert.ok(!network(p).blocked);
});
test("moving Blink to D12 leaves D13 and its onboard LED off", async () => {
  const p = sample(0);
  p.edges[0].sourceHandle = "D12";
  const cpu = uno(await compile(p.code.replaceAll("13", "12")), network(p));
  for (const expected of [1, 0, 1]) {
    cpu.step(8000000);
    const { values } = cpu.step();
    assert.equal(values.D12, expected);
    assert.equal(values.led, expected);
    assert.equal(values.D13, 0);
    cpu.step(7680000);
  }
});
for (const delay of [1000, 200])
  test("blink " + delay, async () => {
    const p = sample(0);
    const cpu = uno(
      await compile(p.code.replaceAll("1000", String(delay))),
      network(p),
    );
    const first = cpu.step(16000 * (delay - 20));
    assert.match(first.serial, /ON/);
    assert.ok(first.values.led > 0.95);
    cpu.step(640000);
    assert.equal(cpu.step().values.led, 0);
    cpu.step(16000 * delay);
    assert.equal(cpu.step().values.led, 1);
    p.edges.pop();
    cpu.connect(network(p));
    assert.equal(cpu.step().values.led, 0);
  });
for (const i of [1, 2])
  test(sample(i).name, async () => {
    const p = sample(i);
    const cpu = uno(await compile(p.code), network(p));
    for (const value of i === 1 ? [0, 1, 0] : [0, 25, 75, 100]) {
      p.nodes[3].data.value = value;
      cpu.connect(network(p));
      cpu.step(1600000);
      const f = cpu.step(1600000);
      assert.ok(
        Math.abs(f.values.led - (i === 1 ? value : value / 100)) < 0.04,
        JSON.stringify(f),
      );
      assert.ok(f.serial.trim());
    }
  });
