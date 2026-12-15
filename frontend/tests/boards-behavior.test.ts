import { boardLab } from "../src/simulator/boardLabs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { api } from "./lab";
import { parse } from "../src/model";
import { boardExample } from "../src/simulator/boardExample";
import { keys, boards, program, type BoardKey } from "../src/simulator/boards";
import { network } from "../src/simulator/wiring/network";
import { behavior } from "../src/simulator/engine/behavior";
test("Catalog circuits round trip", () => {
  assert.equal(keys.length, 439);
  assert.equal(keys.filter((k) => boards[k].native).length, 409);
  for (const k of keys) {
    const p = parse(JSON.stringify(boardExample(k)));
    const net = network(p);
    assert.equal(net.board, k);
    assert.equal(net.leds[0]?.a, "D" + boards[k].example, k);
  }
});
async function build(k: BoardKey, code: string) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(api + "/api/compile?board=behavior", {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: program(k, code),
    });
    const result = await res.json();
    if (res.status === 429 && attempt < 40) {
      await new Promise((r) => setTimeout(r, 400));
      continue;
    }
    assert.ok(res.ok, result.diagnostics);
    return result.hex;
  }
}
const seen = new Set();
for (const k of keys
  .filter((k) => boards[k].renesas || boards[k].id === boards[k].chip)
  .concat(keys)) {
  const b = boards[k],
    key = b.renesas ? k : b.family;
  if (seen.has(key)) continue;
  seen.add(key);
  test(b.name + " blink", async () => {
    const p = boardExample(k);
    const d = behavior(await build(k, p.code), network(p));
    const first = d.step();
    assert.match(first.serial, /ON/);
    assert.ok(first.values.led > 0);
    for (let n = 0; n < 49; n++) d.step();
    const off = d.step();
    assert.match(off.serial, /OFF/);
    assert.equal(off.values.led, 0);
  });
}

test("Nano R4 onboard LED is independent of D13", async () => {
  const k = "board_nanor4",
    net = network(boardExample(k));
  const d = behavior(
    await build(
      k,
      "void setup(){digitalWrite(LED_BUILTIN,HIGH);}void loop(){delay(100);}",
    ),
    net,
  );
  const frame = d.step();
  assert.equal(frame.values.LED_BUILTIN, 1);
  assert.equal(frame.values.led, 0);
});
test("ESP32 ADC and PWM", async () => {
  const k = "board_esp32",
    net = network(boardExample(k));
  net.analog.D36 = 0.5;
  const d = behavior(
    await build(
      k,
      "void setup(){Serial.println(analogRead(A0));ledcAttach(2,5000,8);ledcWrite(2,128);}void loop(){delay(100);}",
    ),
    net,
  );
  const frame = d.step();
  assert.equal(frame.serial.trim(), "2048");
  assert.ok(Math.abs(frame.values.led - 128 / 255) < 0.001);
});

for (const [k, lab] of [
  ["board_unor4wifi", "LED matrix"],
  ["board_esp32", "WiFi MQTT"],
  ["board_unor4wifi", "BLE lamp"],
  ["board_esp32", "Bluetooth Serial"],
  ["board_esp32", "I2C thermometer"],
  ["board_nanor4", "Servo sweep"],
] as const) {
  test(lab, async () => {
    const p = boardLab(k, lab),
      net = network(parse(JSON.stringify(p)));
    assert.deepEqual(net.warnings, []);
    const d = behavior(await build(k, p.code), net);
    d.link();
    const frame = d.step();
    if (lab === "LED matrix") assert.ok(frame.screens.uno.some(Boolean));
    if (lab === "I2C thermometer") assert.match(frame.serial, /20.00/);
    if (lab === "Servo sweep") assert.equal(frame.parts.servo, 1);
    if (lab === "WiFi MQTT") {
      assert.deepEqual(
        frame.frames.map((f) => f.type),
        ["R", "S", "P"],
      );
      d.deliver("lamp", "1");
      for (let i = 0; i < 6; i++) d.step();
      assert.equal(d.step().values.led, 1);
    }
    if (lab === "BLE lamp" || lab === "Bluetooth Serial") {
      assert.ok(frame.wireless?.advertising);
      d.peer({ connect: true, data: "1" });
      d.step();
      const next = d.step();
      assert.equal(next.values.led, 1);
      assert.match(next.wireless!.output, /1/);
    }
  });
}
test("SPI and interrupts", async () => {
  const k = "board_minima";
  const net = network(boardExample(k));
  net.devices.push({
    kind: "matrix",
    pin: "D10",
    id: "panel",
    ok: true,
    value: 0,
  });
  const d = behavior(
    await build(
      k,
      `#include <SPI.h>
 void irq(){Serial.println("edge");}
 void setup(){attachInterrupt(2,irq,RISING);pinMode(10,OUTPUT);digitalWrite(10,HIGH);digitalWrite(10,LOW);SPI.transfer(12);SPI.transfer(1);SPI.transfer(1);SPI.transfer(42);digitalWrite(10,HIGH);}
 void loop(){delay(5);}`,
    ),
    net,
  );
  assert.equal(d.step().screens.panel[0], 42);
  net.analog.D2 = 1;
  d.connect(net);
  assert.match(d.step().serial, /edge/);
});

test("R4 CAN Rx, Tx and RTC", async () => {
  const k = "board_minima",
    p = boardLab(k, "CAN clock");
  const d = behavior(await build(k, p.code), network(p));
  const f = d.step();
  assert.equal(f.wireless?.bitrate, 250);
  assert.equal(f.wireless?.lastFrame, "101 · 00");
  d.peer({ can: { id: 0x123, data: [1] } });
  for (let i = 0; i < 49; i++) d.step();
  const next = d.step();
  assert.match(next.serial, /1797292801/);
  assert.equal(next.wireless?.lastFrame, "101 · 01");
  assert.ok(next.values.led > 0.99);
  assert.equal(d.step().values.led, 1);
});
test("Unsupported radios stay unavailable", async () => {
  const k = "board_minima";
  const d = behavior(
    await build(
      k,
      'void setup(){Serial.println(WiFi.begin("IoTVerse"));Serial.println(BLE.begin());}void loop(){delay(100);}',
    ),
    network(boardExample(k)),
  );
  assert.equal(d.step().serial, "6\n0\n");
});
