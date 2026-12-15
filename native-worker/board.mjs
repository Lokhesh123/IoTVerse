// For trusted, locally reviewed IoTVerse project exports only.
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const [file, action, port] = process.argv.slice(2);
if (
  !file ||
  (action && (action !== "--upload" || !port || port.startsWith("-")))
)
  throw Error("node native-worker/board.mjs circuit.json [--upload COM3]");
const p = JSON.parse(readFileSync(file, "utf8"));
const list = p.nodes.filter((n) => /^(board_|uno$|nano$)/.test(n.data.kind));
if (list.length !== 1 || !/^board_[a-zA-Z0-9_-]+$/.test(list[0].data.kind))
  throw Error("Select one ESP32 or R4 board");
const id = list[0].data.kind.slice(6);
const target =
  (["minima", "unor4wifi", "nanor4"].includes(id)
    ? "arduino:renesas_uno:"
    : "esp32:esp32:") + id;
const dir = mkdtempSync(join(tmpdir(), "iotverse-")),
  sketch = join(dir, "sketch");
mkdirSync(sketch);
writeFileSync(
  join(sketch, "sketch.ino"),
  [
    p.code,
    ...Object.keys(p.files ?? {})
      .sort()
      .map((k) => p.files[k]),
  ].join("\n"),
);
console.log(target, dir);
const result = spawnSync(
  "arduino-cli",
  [
    "compile",
    "--jobs",
    "2",
    "--fqbn",
    target,
    "--output-dir",
    join(dir, "out"),
    ...(action ? ["--upload", "--port", port] : []),
    sketch,
  ],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
