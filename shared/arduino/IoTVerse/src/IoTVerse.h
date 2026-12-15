// IoTVerse board library. The Uno has no network of its own, so an ESP-01
// module on D0/D1 carries framed messages over the UART to the browser bridge,
// which relays them to the MQTT broker. Console text still works alongside.
// Topics are published as iotverse/<device>/<topic>.
#ifndef IOTVERSE_H
#define IOTVERSE_H
#include <Arduino.h>

#define IOTVERSE_STX 0x02
#define IOTVERSE_SEP 0x1F
#define IOTVERSE_END 0x0A
#define IOTVERSE_LIMIT 192
#define IOTVERSE_TOPIC 32
#define IOTVERSE_VALUE 29

class IoTVerse {
 public:
  // Opens the serial link and announces the device name. Call it in setup().
  void begin(const char* device, unsigned long baud = 9600);
  void publish(const char* topic, const char* payload);
  void publish(const char* topic, const String& payload) {
    publish(topic, payload.c_str());
  }
  void publish(const char* topic, long value);
  void publish(const char* topic, int value) { publish(topic, (long)value); }
  void publish(const char* topic, double value, uint8_t digits = 2);
  void subscribe(const char* filter);
  // Reads waiting bytes. Returns true when a new message arrived this call.
  // Call it every time round loop() or inbound messages will be lost.
  bool loop();
  bool connected() const { return link; }
  bool received(const char* name) const { return strcmp(inTopic, name) == 0; }
  const char* topic() const { return inTopic; }
  const char* value() const { return inValue; }
  void onMessage(void (*handler)(const char*, const char*)) {
    listener = handler;
  }

 private:
  void frame(char type, const char* a, const char* b);
  bool accept();
  char line[IOTVERSE_LIMIT];
  char inTopic[IOTVERSE_TOPIC];
  char inValue[IOTVERSE_VALUE];
  uint8_t fill = 0;
  bool inside = false;
  bool link = false;
  void (*listener)(const char*, const char*) = 0;
};

extern IoTVerse IoT;
#endif
