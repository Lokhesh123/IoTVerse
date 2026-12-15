import { sample, part, type Kind } from "../model";
export function extraExample(kind: Kind) {
  if (kind === "nano") {
    const p = sample(0);
    p.name = "Nano blink";
    p.nodes[0] = part("nano", 60, 210);
    p.edges = p.edges.map((e) => ({
      ...e,
      source: e.source === "uno" ? "nano" : e.source,
      target: e.target === "uno" ? "nano" : e.target,
    }));
    return p;
  }
  if (kind !== "lcd" && kind !== "stepper") return;
  const p = sample(-1);
  p.nodes = [part("uno", 50, 215), part(kind, 120, 25)];
  p.edges = [
    ["GND", "GND"],
    ["VCC", "5V"],
    ...(kind === "lcd"
      ? [
          ["SDA", "A4"],
          ["SCL", "A5"],
        ]
      : [
          ["STEP", "D3"],
          ["DIR", "D4"],
        ]),
  ].map(([sourceHandle, targetHandle], i) => ({
    id: "w" + i,
    source: kind,
    sourceHandle,
    target: "uno",
    targetHandle,
    style: {
      stroke: ["#334155", "#ef4444", "#10b981", "#2563eb"][i],
      strokeWidth: 3,
    },
  }));
  p.name = kind === "lcd" ? "LCD greeting" : "Stepper sweep";
  p.code =
    kind === "lcd"
      ? `#include <Wire.h>
void nibble(byte n, byte rs){
  byte v=(n<<4)|8|rs;
  Wire.beginTransmission(0x27);
  Wire.write(v|4);
  Wire.write(v);
  Wire.endTransmission();
}
void sendByte(byte b, byte rs){
  nibble(b>>4,rs);
  nibble(b&15,rs);
}
void setup(){
  Wire.begin();
  nibble(3,0); nibble(3,0); nibble(3,0); nibble(2,0);
  sendByte(0x28,0); sendByte(0x0C,0); sendByte(1,0);
  delay(2);
  const char* text="Hello IoTVerse";
  while(*text)sendByte(*text++,1);
  sendByte(0xC0,0);
  sendByte('O',1);sendByte('K',1);
}
void loop(){}`
      : `void setup(){
  pinMode(3,OUTPUT);
  pinMode(4,OUTPUT);
}
void loop(){
  for(int dir=0; dir<=1; dir++){
    digitalWrite(4,dir);
    for(int i=0; i<100; i++){
      digitalWrite(3,HIGH);
      delay(5);
      digitalWrite(3,LOW);
      delay(5);
    }
  }
}`;
  return p;
}
