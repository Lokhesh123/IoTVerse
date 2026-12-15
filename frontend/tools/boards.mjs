// Run with Arduino-ESP32 source directories, newest first. Extract facts only.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const output = [];
const handled = new Set();
for (const core of process.argv.slice(2)) {
  const props = new Map(
    [
      ...readFileSync(join(core, "boards.txt"), "utf8").matchAll(
        /^([^#=\s]+)=(.*)$/gm,
      ),
    ].map(([, k, v]) => [k, v.trim()]),
  );
  for (const [k, name] of props) {
    if (!/^[^.]+\.name$/.test(k)) continue;
    const id = k.split(".")[0],
      chip = props.get(id + ".build.mcu"),
      variant = props.get(id + ".build.variant");
    if (!chip || handled.has(id)) continue;
    handled.add(id);
    const aliases = {};
    const tokens = new Map();
    function collect(path, depth) {
      if (depth > 3 || !existsSync(path)) return;
      const text = readFileSync(path, "utf8").replace(
        /\/\*[\s\S]*?\*\/|\/\/.*/g,
        "",
      );
      for (const m of text.matchAll(
        /#include\s+"(?:\.\.\/)?([\w-]+)\/pins_arduino.h"/g,
      ))
        collect(join(core, "variants", m[1], "pins_arduino.h"), depth + 1);
      for (const m of text.matchAll(
        /(?:#define\s+|(?:uint8_t|int|uint16_t)\s+)([A-Z]\w*)\s+(?:=\s*)?(?:SOC_GPIO_PIN_COUNT\s*\+\s*)?\(?(\w+)\)?\s*(?:;|$)/gm,
      )) {
        if (!tokens.has(m[1]) && m[1] !== m[2]) tokens.set(m[1], m[2]);
      }
    }
    collect(join(core, "variants", variant ?? chip, "pins_arduino.h"), 0);
    for (const key of tokens.keys()) {
      if (
        !/^(A\d+|D\d+|LED_BUILTIN|RGB_BUILTIN|SDA|SCL|SCK|MISO|MOSI|SS|TX|RX)$/.test(
          key,
        )
      )
        continue;
      let v = key;
      for (let i = 0; i < 5 && tokens.has(v); i++) v = tokens.get(v);
      if (/^\d+$/.test(v) && +v < 70) aliases[key] = +v;
    }
    output.push({ id, name, chip, aliases });
  }
}
if (output.length < 400) throw Error("Expected the full ESP32 core");
console.log(
  output.length,
  Object.fromEntries(
    [...new Set(output.map((b) => b.chip))].map((c) => [
      c,
      output.filter((b) => b.chip === c).length,
    ]),
  ),
  output.filter((b) => b.id === "esp32" || b.id === "nano_nora"),
);
writeFileSync(
  "src/simulator/esp32.json",
  JSON.stringify(output, null, 1) + "\n",
);
