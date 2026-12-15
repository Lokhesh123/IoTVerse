import { boards, type BoardKey } from "./boards";
import { part } from "../model";
import { boardExample } from "./boardExample";
export function labs(k: BoardKey) {
  const b = boards[k];
  return [
    "Blink",
    ...(b.renesas ? ["CAN clock"] : []),
    ...(b.wifi ? ["WiFi MQTT"] : []),
    ...(b.ble ? ["BLE lamp"] : []),
    ...(b.classic ? ["Bluetooth Serial"] : []),
    ...(b.id === "unor4wifi" ? ["LED matrix"] : []),
    ...(b.ports[b.aliases.SDA] && b.ports[b.aliases.SCL]
      ? ["I2C thermometer"]
      : []),
    "Servo sweep",
  ];
}
export function boardLab(k: BoardKey, lab = "Blink") {
  const p = boardExample(k),
    b = boards[k],
    n = b.example;
  if (lab === "Blink") return p;
  p.name = b.name + " · " + lab;
  if (lab === "CAN clock")
    p.code = `#include <Arduino_CAN.h>
#include <RTC.h>
void setup() {
  Serial.begin(115200);
  pinMode(13, OUTPUT);
  RTC.begin();
  RTCTime start(1797292800);
  RTC.setTime(start);
  CAN.begin(CanBitRate::BR_250k);
}
void loop() {
  if (CAN.available()) {
    CanMsg msg = CAN.read();
    if (msg.data_length) digitalWrite(13, msg.data[0] != 0);
  }
  RTCTime now;
  RTC.getTime(now);
  byte data[] = { (byte)now.getSeconds() };
  CAN.write(CanMsg(CanStandardId(0x101), 1, data));
  Serial.println(now.getUnixTime());
  delay(1000);
}`;
  if (lab === "WiFi MQTT")
    p.code = `#include <${b.renesas ? "WiFiS3" : "WiFi"}.h>
#include <PubSubClient.h>
WiFiClient wifi;
PubSubClient client(wifi);

void message(char* topic, byte* data, unsigned int len) {
  if (len) digitalWrite(${n}, data[0] == '1');
  Serial.println("Lamp updated");
}

void setup() {
  Serial.begin(115200);
  pinMode(${n}, OUTPUT);
  WiFi.begin("IoTVerse");
  client.setServer("mqtt", 1883);
  client.setCallback(message);
}

void loop() {
  if (WiFi.status() == WL_CONNECTED && !client.connected()) {
    if (client.connect("demo-lamp")) {
      client.subscribe("lamp");
      client.publish("status", "ready");
      Serial.println("Send 1 or 0 to lamp in Network");
    }
  }
  client.loop();
  delay(100);
}`;
  if (lab === "BLE lamp")
    p.code = `#include <ArduinoBLE.h>
BLEService lamp("FFE0");
BLEByteCharacteristic power("FFE1", BLERead | BLEWrite | BLENotify);

void setup() {
  Serial.begin(115200);
  pinMode(${n}, OUTPUT);
  if (!BLE.begin()) return;
  BLE.setLocalName("IoTVerse lamp");
  BLE.setAdvertisedService(lamp);
  lamp.addCharacteristic(power);
  BLE.addService(lamp);
  BLE.advertise();
  Serial.println("Connect peer in Network and write 1 or 0");
}

void loop() {
  BLE.poll();
  if (power.written()) {
    byte v = power.value();
    digitalWrite(${n}, v != 0);
    power.writeValue(v);
    Serial.println(v);
  }
  delay(10);
}`;
  if (lab === "Bluetooth Serial")
    p.code = `#include <BluetoothSerial.h>
BluetoothSerial port;
void setup() {
  pinMode(${n}, OUTPUT);
  port.begin("IoTVerse serial");
}
void loop() {
  if (port.available()) {
    int c = port.read();
    if (c == '1' || c == '0') digitalWrite(${n}, c == '1');
    port.write(c);
  }
  delay(10);
}`;
  if (["LED matrix", "Servo sweep", "I2C thermometer"].includes(lab)) {
    p.nodes = p.nodes.slice(0, 1);
    p.edges = [];
    if (lab === "LED matrix")
      p.code = `#include <Arduino_LED_Matrix.h>
ArduinoLEDMatrix matrix;
uint32_t heart[] = {0x3184a444, 0x44042081, 0x100a0040};
void setup() { matrix.begin(); }
void loop() {
  matrix.loadFrame(heart);
  delay(800);
  matrix.clear();
  delay(400);
}`;
    else {
      const temp = lab === "I2C thermometer",
        kind = temp ? "lm75" : "servo";
      p.nodes.push(part(kind, 150, 25));
      const pins: Record<string, string> = {
        VCC: b.renesas ? "5V" : "3V3",
        GND: "GND",
        ...(temp
          ? { SDA: b.ports[b.aliases.SDA], SCL: b.ports[b.aliases.SCL] }
          : { SIG: "D" + n }),
      };
      p.edges = Object.entries(pins).map(([targetHandle, sourceHandle], i) => ({
        id: "lab" + i,
        source: "uno",
        target: kind,
        sourceHandle,
        targetHandle,
        style: {
          stroke: ["#dc2626", "#64748b", "#2563eb", "#16a34a"][i],
          strokeWidth: 3,
        },
      }));
      p.code = temp
        ? `#include <Wire.h>
void setup() {
  Serial.begin(115200);
  Wire.begin();
}
void loop() {
  Wire.beginTransmission(0x48);
  Wire.write(0);
  if (!Wire.endTransmission() && Wire.requestFrom(0x48, 2) == 2) {
    int16_t raw = Wire.read() << 8;
    raw |= Wire.read();
    Serial.println(raw / 256.0);
  }
  delay(500);
}`
        : `#include <${b.renesas ? "Servo" : "ESP32Servo"}.h>
Servo arm;
void setup() { arm.attach(${n}); }
void loop() {
  for (int angle = 0; angle <= 180; angle++) {
    arm.write(angle);
    delay(15);
  }
}`;
    }
  }
  return p;
}
