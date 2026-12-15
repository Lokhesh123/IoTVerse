import canvasOnly from "./esp32-canvas-only.json";
import esp from "./esp32.json";
export type BoardKey = `board_${string}`;
type Definition = {
  name: string;
  id: string;
  chip: string;
  aliases: Record<string, number>;
};
const r4 = (id: string, name: string): Definition => ({
  id,
  name: "Arduino " + name,
  chip: "RA4M1",
  aliases: {
    LED_BUILTIN: id === "nanor4" ? 22 : 13,
    TX: 1,
    RX: 0,
    SDA: 18,
    SCL: 19,
    SS: 10,
    MOSI: 11,
    MISO: 12,
    SCK: 13,
    ...Object.fromEntries(
      Array.from({ length: id === "nanor4" ? 8 : 6 }, (_, i) => [
        "A" + i,
        14 + i,
      ]),
    ),
  },
});
const defs: Definition[] = [
  r4("minima", "UNO R4 Minima"),
  r4("unor4wifi", "UNO R4 WiFi"),
  r4("nanor4", "Nano R4"),
  ...(esp as Definition[]).sort((a, b) => a.name.localeCompare(b.name)),
];
const counts: Record<string, number> = {
  esp32: 40,
  esp32c2: 21,
  esp32c3: 22,
  esp32c5: 29,
  esp32c6: 31,
  esp32c61: 30,
  esp32h2: 28,
  esp32s2: 47,
  esp32s3: 49,
  esp32s31: 62,
  esp32p4: 55,
};
function profile(d: Definition) {
  const renesas = d.chip === "RA4M1",
    nano = d.id === "nano_nora";
  const family = renesas
    ? "Arduino R4"
    : d.chip.toUpperCase().replace(/^ESP32(?=.)/, "ESP32-");
  const digital = Array.from(
    { length: renesas || nano ? 14 : counts[d.chip] },
    (_, i) => i,
  ).filter((i) => {
    if (d.chip === "esp32")
      return ![6, 7, 8, 9, 10, 11, 20, 24, 28, 29, 30, 31].includes(i);
    if (["esp32s2", "esp32s3"].includes(d.chip)) return i <= 21 || i >= 33;
    return true;
  });
  const aliases = { ...d.aliases };
  // Canvas D numbers always match numeric writes. Preserve alternate silk labels with a prefix.
  for (const [key, n] of Object.entries(aliases))
    if (/^D\d+$/.test(key) && key !== "D" + n) {
      aliases["BOARD_" + key] = n;
      delete aliases[key];
    }
  const ports: Record<number, string> = {};
  for (const n of digital) ports[n] = "D" + n;
  for (const [key, n] of Object.entries(aliases)) {
    if ((renesas || nano) && /^A\d+$/.test(key)) ports[n] = key;
    else if (!renesas && !nano && n < counts[d.chip]) ports[n] = "D" + n;
  }
  const analog = Object.keys(aliases)
    .filter((x) => /^A\d+$/.test(x))
    .map((a) => ports[aliases[a]])
    .filter(Boolean);
  const led = d.id === "nanor4" ? "LED_BUILTIN" : ports[aliases.LED_BUILTIN];
  const example = renesas || nano ? 13 : d.chip === "esp32" ? 2 : 4;
  const terminals = ["GND", "3V3", "5V", ...Object.values(ports), "GND2"];
  const columns = Math.ceil(terminals.length / 2);
  const size =
    renesas && d.id !== "nanor4"
      ? [330, 212]
      : [Math.max(302, columns * 19 + 30), 146];
  const labels = Object.fromEntries(
    terminals.map((p) => [
      p,
      Object.keys(aliases).filter((a) => ports[aliases[a]] === p && a !== p),
    ]),
  );
  return {
    ...d,
    aliases,
    led,
    analog,
    ports,
    terminals,
    columns,
    size,
    labels,
    example,
    renesas,
    native: renesas || !canvasOnly.includes(d.id),
    wifi: renesas
      ? d.id === "unor4wifi"
      : !["esp32h2", "esp32p4"].includes(d.chip),
    ble: renesas
      ? d.id === "unor4wifi"
      : !["esp32s2", "esp32p4"].includes(d.chip),
    classic: d.chip === "esp32",
    family,
    nano,
  };
}
export const boards = Object.fromEntries(
  defs.map((d) => ["board_" + d.id, profile(d)]),
) as Record<BoardKey, ReturnType<typeof profile>>;
export const keys = Object.keys(boards) as BoardKey[];
export const extended = (kind: string): kind is BoardKey =>
  Object.hasOwn(boards, kind);
export const controller = (kind: string) =>
  kind === "uno" || kind === "nano" || extended(kind);
export function boardMap<T>(fn: (d: ReturnType<typeof profile>) => T) {
  return Object.fromEntries(keys.map((k) => [k, fn(boards[k])])) as Record<
    BoardKey,
    T
  >;
}
export const describe = (k: BoardKey, p: string) =>
  [p, ...(boards[k].labels[p] ?? [])].join(" · ");
export function program(k: BoardKey, source: string) {
  const b = boards[k];
  const constants: Record<string, number> = { ...b.aliases };
  for (const [num, p] of Object.entries(b.ports))
    if (!(p in constants)) constants[p] = +num;
  const macros = Object.entries(constants).map(
    ([key, n]) => "#define " + key + " " + n,
  );
  if (b.renesas) macros.push("#define ARDUINO_ARCH_RENESAS_UNO 1");
  else
    macros.push(
      "#define ESP32 1",
      "#define ARDUINO_ARCH_ESP32 1",
      "#define CONFIG_IDF_TARGET_" + b.chip.toUpperCase() + " 1",
      "static int iv_adc_default=(adcBits=12);",
    );
  return macros.join("\n") + '\n#line 1 "sketch.ino"\n' + source;
}
export function matchBoard(k: BoardKey, query: string) {
  const b = boards[k],
    clean = (s: string) => s.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return query
    .trim()
    .split(/\s+/)
    .every((q) => clean([b.name, b.id, b.family].join(" ")).includes(clean(q)));
}
