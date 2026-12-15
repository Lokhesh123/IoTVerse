import assert from "node:assert/strict";
import { boardLab } from "../src/simulator/boardLabs";
import { boards, type BoardKey } from "../src/simulator/boards";
import { api } from "./lab";
const cases = process.argv.slice(2);
for (const arg of cases.length
  ? cases
  : [
      "minima:CAN clock",
      "unor4wifi:BLE lamp",
      "nanor4:Blink",
      "esp32:WiFi MQTT",
      "esp32:UART",
      "esp32c3:UART",
      "esp32s3:UART",
    ]) {
  const [id, lab] = arg.split(":");
  const key = ("board_" + id) as BoardKey;
  const fqbn =
    (boards[key].renesas ? "arduino:renesas_uno:" : "esp32:esp32:") + id;
  const preview = lab === "UART";
  const sketch = preview
    ? 'void setup(){Serial.begin(115200);}void loop(){Serial.println("NATIVE_OK");delay(250);}'
    : boardLab(key, lab).code;
  const res = await fetch(
    api +
      "/api/compile?board=" +
      encodeURIComponent(fqbn) +
      "&preview=" +
      preview,
    {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: sketch,
    },
  );
  const result = await res.json();
  const ok =
    res.ok &&
    (preview
      ? result.hex.includes("NATIVE_OK")
      : Buffer.from(result.hex, "base64").readUInt32LE(0) === 0x04034b50);
  console.log(
    arg,
    res.status,
    ok ? "passed" : "failed",
    result.diagnostics.slice(-950),
  );
  if (!ok) {
    process.exitCode = 1;
    if (preview) console.error(result.hex.slice(0, 1200));
  }
}
assert.ok(!process.exitCode, "Check the native build or UART logs above");
