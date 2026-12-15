#include "IoTVerse.h"

IoTVerse IoT;

static void writeClean(const char* s) {
  for (; *s; s++) {
    char c = *s;
    Serial.write(c < 0x20 || c == 0x7F ? ' ' : c);
  }
}

void IoTVerse::frame(char type, const char* a, const char* b) {
  Serial.write((uint8_t)IOTVERSE_STX);
  Serial.write(type);
  if (a) {
    Serial.write((uint8_t)IOTVERSE_SEP);
    writeClean(a);
  }
  if (b) {
    Serial.write((uint8_t)IOTVERSE_SEP);
    writeClean(b);
  }
  Serial.write((uint8_t)IOTVERSE_END);
}

void IoTVerse::begin(const char* device, unsigned long baud) {
  Serial.begin(baud);
  inTopic[0] = 0;
  inValue[0] = 0;
  frame('R', device, 0);
}

void IoTVerse::publish(const char* topic, const char* payload) {
  frame('P', topic, payload);
}

void IoTVerse::publish(const char* topic, long value) {
  char buffer[16];
  ltoa(value, buffer, 10);
  publish(topic, buffer);
}

void IoTVerse::publish(const char* topic, double value, uint8_t digits) {
  char buffer[24];
  dtostrf(value, 1, digits, buffer);
  publish(topic, buffer);
}

void IoTVerse::subscribe(const char* filter) { frame('S', filter, 0); }

bool IoTVerse::accept() {
  char type = line[0];
  if (type == 'K') {
    link = true;
    return false;
  }
  if (type != 'M' || line[1] != IOTVERSE_SEP) return false;
  char* name = line + 2;
  char* split = strchr(name, IOTVERSE_SEP);
  if (!split) return false;
  *split = 0;
  strlcpy(inTopic, name, sizeof(inTopic));
  strlcpy(inValue, split + 1, sizeof(inValue));
  link = true;
  if (listener) listener(inTopic, inValue);
  return true;
}

bool IoTVerse::loop() {
  bool arrived = false;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == IOTVERSE_STX) {
      inside = true;
      fill = 0;
    } else if (!inside) {
      continue;
    } else if (c == IOTVERSE_END) {
      inside = false;
      line[fill] = 0;
      if (accept()) arrived = true;
      fill = 0;
    } else if (fill < IOTVERSE_LIMIT - 1) {
      line[fill++] = c;
    } else {
      inside = false;
      fill = 0;
    }
  }
  return arrived;
}
