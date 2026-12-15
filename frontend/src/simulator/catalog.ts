export const modules = {
  ldr: ["Light sensor", "analog"],
  soil: ["Soil moisture", "analog"],
  lm35: ["LM35", "analog"],
  gas: ["MQ gas sensor", "analog"],
  rain: ["Rain sensor", "analog"],
  water: ["Water level", "analog"],
  sound: ["Sound sensor", "analog"],
  humidity: ["Humidity sensor", "analog"],
  force: ["Force pad", "analog"],
  flex: ["Flex sensor", "analog"],
  hall: ["Linear Hall", "analog"],
  uv: ["UV sensor", "analog"],
  reed: ["Reed switch", "digital"],
  tilt: ["Tilt switch", "digital"],
  touch: ["Touch pad", "digital"],
  vibration: ["Vibration switch", "digital"],
  pir: ["PIR motion", "digital"],
  ir: ["IR detection", "digital"],
  flame: ["Flame sensor", "digital"],
  toggle: ["Toggle module", "digital"],
  relay: ["Relay module", "output"],
  fan: ["Virtual fan", "output"],
  motor: ["DC motor driver", "output"],
  pump: ["Water pump driver", "output"],
  bulb: ["Virtual bulb", "output"],
  distance: ["HC-SR04", "echo"],
  dht11: ["DHT11", "dht"],
  dht22: ["DHT22", "dht"],
  seven: ["Seven segment", "segments"],
} as const;
export type Module = keyof typeof modules;
export const moduleKeys = Object.keys(modules) as Module[];
export const isModule = (k: string): k is Module => Object.hasOwn(modules, k);
export function mapModules<T>(make: (k: Module) => T) {
  return Object.fromEntries(moduleKeys.map((k) => [k, make(k)])) as Record<
    Module,
    T
  >;
}
export const moduleNames = mapModules((k) => modules[k][0]);
export const modulePins = mapModules((k) =>
  k === "distance"
    ? ["VCC", "TRIG", "ECHO", "GND"]
    : k === "seven"
      ? ["a", "b", "c", "d", "e", "f", "g", "K"]
      : [
          "VCC",
          modules[k][1] === "dht"
            ? "DATA"
            : modules[k][1] === "output"
              ? "IN"
              : "OUT",
          "GND",
        ],
);
export const dimensions = mapModules((k) => [k === "seven" ? 208 : 144, 112]);
export const distance = (value: number) => 2 + value * 3;
const sensorNotes: Partial<Record<Module, string>> = {
  force: "Slide from released to fully pressed. OUT rises with relative pressure on the virtual pad.",
  flex: "Slide from straight to fully bent. This virtual divider produces a higher voltage as the strip bends.",
  hall: "50% represents no field. Move toward either end to simulate opposite magnetic polarities. OUT is centered at half the supply voltage.",
  uv: "Adjust relative ultraviolet intensity. OUT spans the ADC range. This is an uncalibrated signal, not a UV index.",
  reed: "Toggle on to bring a magnet near the contact. The module drives OUT high while the contact is closed.",
  tilt: "Toggle on to tip the virtual switch past its trip angle. OUT returns low when upright.",
  touch: "Toggle on to hold a finger on the pad. Toggle off to release it. OUT follows the touch state.",
  vibration: "Toggle on to simulate vibration above the detection threshold. Toggle off when the surface is still.",
};
export function moduleInfo(k: string) {
  if (!isModule(k)) return "";
  if (sensorNotes[k]) return sensorNotes[k];
  const kind = modules[k][1];
  return {
    analog:
      k === "lm35"
        ? "Virtual 10 mV per degree sensor. Adjust from 0 to 100 °C."
        : "Behavioral analog module. The slider represents a relative 0–100% reading mapped to the full ADC range.",
    digital:
      "Behavioral sensor. Toggle the simulated input to drive OUT high or low.",
    output:
      "Behavioral driver. The IN pin controls the indicated output. PWM shows average drive, without a mechanical or load model.",
    echo: "A trigger pulse produces an echo lasting 58 µs per simulated centimetre.",
    dht: "Single-wire digital temperature and humidity. The sample reads all 40 bits and validates the checksum.",
    segments:
      "Common cathode module with modeled internal current limiting. Pins a through g light the corresponding segments.",
  }[kind];
}
