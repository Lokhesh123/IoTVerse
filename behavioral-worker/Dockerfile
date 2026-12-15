FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends clang lld binaryen && rm -rf /var/lib/apt/lists/*
COPY . /lab
RUN for name in WiFi WiFiS3 PubSubClient BluetoothSerial ArduinoBLE Arduino_LED_Matrix Wire SPI RTC Arduino_CAN Servo ESP32Servo DHT; do touch /lab/$name.h; done
WORKDIR /tmp
USER 65534:65534
ENTRYPOINT ["sh","/lab/build.sh"]
