import test from "node:test";
import assert from "node:assert/strict";
import { extraExample } from "../src/simulator/extra";
import { network } from "../src/simulator/wiring/network";
import { uno } from "../src/simulator/engine/uno";
import { api, compile } from "./lab";
for (const kind of ["nano", "lcd", "stepper"] as const)
  test(kind + " firmware", async () => {
    const p = extraExample(kind)!;
    const net = network(p);
    assert.deepEqual(net.warnings, []);
    let hex = "";
    if (kind === "nano") {
      const r = await fetch(api + "/api/compile?board=nano", {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: "#ifndef ARDUINO_AVR_NANO\n#error wrong board\n#endif\n" + p.code,
      });
      const data = await r.json();
      assert.ok(r.ok, data.diagnostics);
      hex = data.hex;
    } else hex = await compile(p.code);
    const cpu = uno(hex, net);
    cpu.step();
    const frame = cpu.step();
    if (kind === "nano") assert.equal(frame.values.led, 1);
    if (kind === "lcd")
      assert.equal(
        String.fromCharCode(...frame.screens.lcd).trim(),
        "Hello IoTVerse  OK",
      );
    if (kind === "stepper")
      assert.ok(frame.parts.stepper > 340 && frame.parts.stepper < 360);
  });
