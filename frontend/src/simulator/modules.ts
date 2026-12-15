import { isModule, modules, modulePins, moduleInfo } from "./catalog";
import { sample, part, names, type Kind } from "../model";
export { moduleInfo };
export function moduleExample(k: Kind) {
  if (!isModule(k)) return;
  const p = sample(-1),
    kind = modules[k][1];
  p.name = names[k] + " lab";
  p.nodes = [part("uno", 30, 235), part(k, 120, 25)];
  const drive = kind === "analog" ? "A0" : kind === "output" ? "D9" : "D2";
  p.edges = modulePins[k].map((pin, i) => ({
    id: "w" + i,
    source: k,
    sourceHandle: pin,
    target: "uno",
    targetHandle:
      pin === "VCC"
        ? "5V"
        : pin === "GND" || pin === "K"
          ? "GND"
          : pin === "ECHO"
            ? "D3"
            : kind === "segments"
              ? "D" + (i + 2)
              : drive,
    style: {
      stroke: pin === "VCC" ? "#dc2626" : pin === "GND" ? "#64748b" : "#2563eb",
      strokeWidth: 3,
    },
  }));
  p.code =
    kind === "segments"
      ? `void setup(){for(int i=2;i<=8;i++)pinMode(i,OUTPUT);}
void loop(){
 for(int i=2;i<=8;i++){
  digitalWrite(i,HIGH); delay(300);
  digitalWrite(i,LOW);
 }
}`
      : kind === "echo"
        ? `void setup(){Serial.begin(9600);pinMode(2,OUTPUT);pinMode(3,INPUT);}
void loop(){
 digitalWrite(2,HIGH);delayMicroseconds(12);digitalWrite(2,LOW);
 Serial.println(pulseIn(3,HIGH,30000)/58);
 delay(150);
}`
        : kind === "dht"
          ? `void setup(){Serial.begin(9600);}
void loop(){
 byte frame[5]={};
 pinMode(2,OUTPUT);digitalWrite(2,LOW);delay(20);
 pinMode(2,INPUT_PULLUP);
 if(!pulseIn(2,HIGH,1000)){Serial.println("No reply");delay(2000);return;}
 for(int i=0;i<40;i++){
   unsigned long width=pulseIn(2,HIGH,400);
   frame[i/8]=(frame[i/8]<<1)|(width>48);
 }
 if(byte(frame[0]+frame[1]+frame[2]+frame[3])==frame[4]){
   Serial.print(${k === "dht11" ? "frame[2]" : "word(frame[2],frame[3])/10.0"});Serial.print(" C, ");
   Serial.print(${k === "dht11" ? "frame[0]" : "word(frame[0],frame[1])/10.0"});Serial.println(" %");
 }else Serial.println("Checksum error");
 delay(2000);
}`
          : kind === "output"
            ? `void setup(){pinMode(9,OUTPUT);}
void loop(){
 digitalWrite(9,HIGH);delay(700);
 digitalWrite(9,LOW);delay(700);
}`
            : `void setup(){Serial.begin(9600);pinMode(${drive === "D2" ? 2 : "A0"},INPUT);}
void loop(){
 Serial.println(${kind === "digital" ? "digitalRead(2)" : k === "lm35" ? "analogRead(A0)*500.0/1024" : "analogRead(A0)"});
 delay(150);
}`;
  return p;
}
