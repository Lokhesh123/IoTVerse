import test from "node:test";
import assert from "node:assert/strict";
import { sample, type Project, type Kind } from "../src/model";
import { network } from "../src/simulator/wiring/network";
import { uno } from "../src/simulator/engine/uno";
import { compile } from "./lab";

const find = (p: Project, kind: Kind) =>
  p.nodes.find((n) => n.data.kind === kind)!;
// The slider maps 0-100 onto -10 to 50 degrees, the same way the engine does.
const degrees = (dial: number) => dial * 0.6 - 10;

async function run(p: Project) {
  const cpu = uno(await compile(p.code), network(p));
  return {
    cpu,
    // Runs simulated milliseconds in the slices the worker uses, handing back
    // the last frame with the console text of the whole run joined on.
    go(ms: number) {
      let frame = cpu.step(0);
      let serial = frame.serial;
      for (let left = ms; left > 0; left -= 20) {
        frame = cpu.step(16000 * Math.min(20, left));
        serial += frame.serial;
      }
      return { ...frame, serial };
    },
    set(kind: Kind, value: number) {
      find(p, kind).data.value = value;
      cpu.connect(network(p));
    },
  };
}

test("the LM75 answers the I2C bus with the temperature it is set to", async () => {
  const p = sample(4);
  p.code = `#include <Wire.h>
float temperature() {
  Wire.beginTransmission(0x48);
  Wire.write(0);
  Wire.endTransmission();
  Wire.requestFrom(0x48, 2);
  int raw = (Wire.read() << 8) | Wire.read();
  return (raw >> 5) * 0.125;
}
void setup() { Wire.begin(); Serial.begin(9600); }
void loop() { Serial.println(temperature(), 2); delay(100); }`;
  const lab = await run(p);
  for (const dial of [100, 50, 0]) {
    lab.set("lm75", dial);
    lab.go(120);
    const said = lab.go(260).serial.trim().split(/\s+/).at(-1);
    assert.equal(
      Number(said),
      degrees(dial),
      `dial ${dial} should read ${degrees(dial)}, got ${said}`,
    );
  }
});

test("an unanswered address does not hang the bus", async () => {
  const p = sample(4);
  // No device lives at 0x20, so endTransmission must report the missing chip
  // and the sketch has to keep running.
  p.code = `#include <Wire.h>
void setup() { Wire.begin(); Serial.begin(9600); }
void loop() {
  Wire.beginTransmission(0x20);
  Wire.write(1);
  Serial.println(Wire.endTransmission());
  delay(50);
}`;
  const lab = await run(p);
  const said = lab.go(400).serial.trim().split(/\s+/);
  assert.ok(said.length > 2, "the sketch stopped talking: " + said.join(" "));
  assert.ok(
    said.every((x) => x === "2"),
    "expected address NACK (2) throughout, got " + said.join(" "),
  );
});

test("the OLED lesson draws the reading and redraws when it changes", async () => {
  const p = sample(4);
  const panel = find(p, "oled").id;
  const lab = await run(p);
  lab.set("lm75", 100);
  const count = (f: { screens: Record<string, number[]> }) =>
    f.screens[panel].reduce(
      (n, byte) => n + byte.toString(2).replace(/0/g, "").length,
      0,
    );
  const hot = lab.go(1400);
  assert.equal(hot.screens[panel].length, 1024, "the panel never came on");
  assert.ok(count(hot) > 150, "almost nothing was drawn: " + count(hot));
  lab.set("lm75", 0);
  const cold = lab.go(1400);
  assert.notDeepEqual(
    cold.screens[panel],
    hot.screens[panel],
    "the panel did not redraw when the temperature changed",
  );
});

test("the servo reads its angle from the pulse width alone", async () => {
  const p = sample(5);
  const arm = find(p, "servo").id;
  const lab = await run(p);
  for (const [dial, want] of [
    [100, 180],
    [0, 0],
    [50, 90],
  ]) {
    lab.set("pot", dial);
    lab.go(260);
    const got = lab.go(120).parts[arm];
    assert.ok(
      Math.abs(got - want) < 6,
      `dial ${dial} should swing to ${want} degrees, got ${got}`,
    );
  }
});

test("the buzzer sounds only past halfway, at the pitch the sketch asks for", async () => {
  const p = sample(5);
  const horn = find(p, "buzzer").id;
  const lab = await run(p);
  lab.set("pot", 100);
  lab.go(260);
  const loud = lab.go(120).parts[horn];
  assert.ok(
    Math.abs(loud - (220 + 180 * 4)) < 25,
    "expected about 940 Hz, got " + loud,
  );
  lab.set("pot", 0);
  lab.go(260);
  assert.equal(lab.go(120).parts[horn], 0, "the tone should have stopped");
});

test("the matrix shifts a diagonal in over SPI", async () => {
  const p = sample(6);
  const panel = find(p, "matrix").id;
  const lab = await run(p);
  const rows = lab.go(900).screens[panel];
  assert.equal(rows.length, 8, "the matrix never woke up");
  const bit = (byte: number) => Math.log2(byte);
  for (const [i, byte] of rows.entries()) {
    assert.equal(
      byte.toString(2).replace(/0/g, "").length,
      1,
      `row ${i} should light exactly one lamp, got ${byte}`,
    );
    if (i)
      assert.equal(
        (bit(byte) - bit(rows[i - 1]) + 8) % 8,
        1,
        "the diagonal is broken: " + rows.join(","),
      );
  }
});
