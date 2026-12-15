import { lessons, sample, type Kind, type Project } from "../model";
import { modules } from "./catalog";
import { moduleExample } from "./modules";
import { extraExample } from "./extra";
import { boardLab } from "./boardLabs";
type Starter = {
  name: string;
  tag: string;
  group: string;
  desc: string;
  art: Kind;
  challenge?: string;
  make: () => Project;
};

function automatic(
  sensor:
    | "ldr"
    | "soil"
    | "pir"
    | "lm35"
    | "force"
    | "flex"
    | "hall"
    | "uv"
    | "reed"
    | "tilt"
    | "touch"
    | "vibration",
  output: "pump" | "bulb" | "fan" | "motor" | "relay",
  condition: string,
) {
  const p = moduleExample(sensor)!,
    device = moduleExample(output)!;
  p.nodes[1].position.x = 45;
  const digital = modules[sensor][1] === "digital";
  p.nodes[1].data.value =
    sensor === "lm35"
      ? 25
      : sensor === "hall"
        ? 50
        : sensor === "soil" || sensor === "ldr"
          ? 60
          : 0;
  p.nodes.push({ ...device.nodes[1], position: { x: 300, y: 25 } });
  p.edges.push(...device.edges.map((w) => ({ ...w, id: output + w.id })));
  const read = digital
    ? "digitalRead(2)"
    : sensor === "lm35"
      ? "(analogRead(A0) * 500L + 512) / 1024"
      : "analogRead(A0)";
  p.code = `void setup() {
  Serial.begin(9600);
  pinMode(${digital ? "2" : "A0"}, INPUT);
  pinMode(9, OUTPUT);
}

void loop() {
  int reading = ${read};
  Serial.println(reading);
  bool active = ${condition};
  digitalWrite(9, active);
  delay(100);
}`;
  return p;
}
function counter() {
  const p = moduleExample("seven")!;
  p.code = `// The lowest seven bits drive segments a through g on D2 to D8.
const byte digits[] = {63, 6, 91, 79, 102, 109, 125, 7, 127, 111};

void setup() {
  for (int pin = 2; pin <= 8; pin++) pinMode(pin, OUTPUT);
}

void loop() {
  for (int n = 0; n <= 9; n++) {
    for (int segment = 0; segment < 7; segment++) {
      digitalWrite(segment + 2, bitRead(digits[n], segment));
    }
    delay(500);
  }
}`;
  return p;
}
const art: Kind[] = ["led", "button", "pot", "wifi", "oled", "servo", "matrix"];
const groups = [
  "Basics",
  "Basics",
  "Basics",
  "Connected",
  "Displays",
  "Motion",
  "Displays",
];
export const starters: Starter[] = [
  ...lessons.map(([name, tag, desc], i) => ({
    name,
    tag,
    desc,
    group: groups[i],
    art: art[i],
    make: () => sample(i),
  })),
  {
    name: "Automatic night light",
    tag: "Light sensor",
    group: "Automation",
    art: "ldr",
    desc: "Lower the light level to switch on a virtual bulb.",
    challenge:
      "Watch Serial as you move the light slider. The bulb turns on below 400. Change the threshold to 700 and find the new switch point.",
    make: () => automatic("ldr", "bulb", "reading < 400"),
  },
  {
    name: "Motion-activated lamp",
    tag: "PIR motion",
    group: "Automation",
    art: "pir",
    desc: "Toggle motion to control a lamp on D9.",
    challenge:
      "Switch the PIR input on and off. Compare the lamp with the 1 and 0 readings in Serial. Change HIGH to LOW to invert the behavior.",
    make: () => automatic("pir", "bulb", "reading == HIGH"),
  },
  {
    name: "Plant watering",
    tag: "Soil moisture",
    group: "Automation",
    art: "pump",
    desc: "Start the virtual pump when the soil dries out.",
    challenge:
      "Lower the moisture slider until the reading falls below 300. Raise it to stop the pump. Try a threshold of 500 and compare.",
    make: () => automatic("soil", "pump", "reading < 300"),
  },
  {
    name: "Cooling fan",
    tag: "LM35 temperature",
    group: "Automation",
    art: "fan",
    desc: "Turn on a fan when the temperature reaches 30 °C.",
    challenge:
      "Test 25 °C and 35 °C. Serial shows whole degrees. Lower the threshold to 25 and check when the fan starts.",
    make: () => automatic("lm35", "fan", "reading >= 30"),
  },
  {
    name: "Ultrasonic ruler",
    tag: "HC-SR04",
    group: "Sensors",
    art: "distance",
    desc: "Move an object and measure its distance in centimeters.",
    challenge:
      "Change the distance slider. Compare the reading in Serial with the sensor label. Divide the centimeter reading by 100.0 to display meters.",
    make: () => moduleExample("distance")!,
  },
  {
    name: "Humidity station",
    tag: "DHT22",
    group: "Sensors",
    art: "dht22",
    desc: "Read temperature and humidity together in Serial.",
    challenge:
      "Change each slider separately and wait two seconds for the next sample. Which number changes? Increase the final delay to 4000 and compare.",
    make: () => moduleExample("dht22")!,
  },
  {
    name: "Digit counter",
    tag: "Seven segment",
    group: "Displays",
    art: "seven",
    desc: "Count from zero to nine using seven output pins.",
    challenge:
      "Watch the segments change every half second. Set delay to 1000 and try counting backwards by changing the loop to start at 9 and stop after 0.",
    make: counter,
  },
  {
    name: "LCD greeting",
    tag: "16 × 2 LCD",
    group: "Displays",
    art: "lcd",
    desc: "Write your own two-line message on an LCD.",
    challenge:
      "Replace Hello IoTVerse with a greeting of up to 16 characters. Change the O and K characters on the second line and run again.",
    make: () => extraExample("lcd")!,
  },
  {
    name: "Stepper sweep",
    tag: "Step and direction",
    group: "Motion",
    art: "stepper",
    desc: "Move a motor half a turn and reverse direction.",
    challenge:
      "Each pulse moves the motor 1.8 degrees. Change the step count from 100 to 50. Predict the angle before running.",
    make: () => extraExample("stepper")!,
  },
  {
    name: "ESP32 Bluetooth lamp",
    tag: "Bluetooth LE",
    group: "Connected",
    art: "board_esp32",
    desc: "Control an LED with a virtual Bluetooth peer.",
    challenge:
      "Run, open Network and select Connect peer. Write 1 to light the LED and 0 to turn it off. Watch the reply and Serial output. This lab uses simulated BLE.",
    make: () => boardLab("board_esp32", "BLE lamp"),
  },
  {
    name: "UNO R4 heartbeat",
    tag: "R4 WiFi matrix",
    group: "Displays",
    art: "board_unor4wifi",
    desc: "Flash a heart on the built-in 12 × 8 display.",
    challenge:
      "Run the sketch and watch the onboard pixels. Swap the 800 and 400 millisecond delays. How does the visible time change?",
    make: () => boardLab("board_unor4wifi", "LED matrix"),
  },
  {
    name: "Pressure mat",
    tag: "Force pad",
    group: "Automation",
    art: "force",
    desc: "Light a bulb when someone presses the mat.",
    challenge:
      "Raise pressure from 50% to 70%. Find the first reading that lights the bulb, then change 600 to 300 and compare.",
    make: () => automatic("force", "bulb", "reading >= 600"),
  },
  {
    name: "Bend to run",
    tag: "Flex sensor",
    group: "Automation",
    art: "flex",
    desc: "Run a motor only within a target bend range.",
    challenge:
      "Try 10%, 50% and 90% bend. Watch the motor stop at both extremes. Widen the range to 200 through 800.",
    make: () => automatic("flex", "motor", "reading >= 300 && reading <= 700"),
  },
  {
    name: "Magnetic field detector",
    tag: "Linear Hall",
    group: "Automation",
    art: "hall",
    desc: "Detect either magnetic polarity with one sensor.",
    challenge:
      "Start at 50% with no field. Try 20% and 80%. Both light the bulb. Increase the dead zone from 200 to 350 and repeat.",
    make: () => automatic("hall", "bulb", "abs(reading - 512) > 200"),
  },
  {
    name: "UV indicator",
    tag: "Relative UV",
    group: "Automation",
    art: "uv",
    desc: "Switch a virtual relay at high UV intensity.",
    challenge:
      "Compare 70% and 80% on the slider. Use Serial to pick a threshold near 50%. The readings are relative, without UV index calibration.",
    make: () => automatic("uv", "relay", "reading > 750"),
  },
  {
    name: "Cabinet light",
    tag: "Reed switch",
    group: "Automation",
    art: "reed",
    desc: "Switch off the light when the cabinet closes.",
    challenge:
      "Toggle on to bring the magnet near the switch. Check that the bulb turns off. Reverse the condition to indicate a closed door.",
    make: () => automatic("reed", "bulb", "reading == LOW"),
  },
  {
    name: "Tilt cutoff",
    tag: "Tilt switch",
    group: "Automation",
    art: "tilt",
    desc: "Stop a virtual motor when its platform tips.",
    challenge:
      "Toggle on to tip the platform. Compare the reading on D2 with the drive on D9. Toggle off to return the platform upright.",
    make: () => automatic("tilt", "motor", "reading == LOW"),
  },
  {
    name: "Touch-controlled fan",
    tag: "Touch pad",
    group: "Automation",
    art: "touch",
    desc: "Run the fan while the touch pad is active.",
    challenge:
      "Toggle the pad on and off. Change the sampling delay to 1500 milliseconds and observe how long the fan takes to respond.",
    make: () => automatic("touch", "fan", "reading == HIGH"),
  },
  {
    name: "Vibration beacon",
    tag: "Vibration switch",
    group: "Automation",
    art: "vibration",
    desc: "Light a beacon when the surface shakes.",
    challenge:
      "Toggle vibration on and watch Serial. Try flipping the condition to make the beacon indicate a still surface.",
    make: () => automatic("vibration", "bulb", "reading == HIGH"),
  },
];
export function starterProject(s: Starter): Project {
  return { ...s.make(), name: s.name };
}
