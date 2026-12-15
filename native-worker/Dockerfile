FROM iotverse-worker:latest
USER root
ARG CORE
RUN apt-get update && apt-get install -y python3 python3-serial zip && rm -rf /var/lib/apt/lists/*
RUN arduino-cli core update-index --additional-urls https://espressif.github.io/arduino-esp32/package_esp32_index.json
RUN arduino-cli core install "$CORE" --additional-urls https://espressif.github.io/arduino-esp32/package_esp32_index.json && rm -rf /opt/data/staging
RUN arduino-cli lib install ArduinoBLE PubSubClient && if echo "$CORE" | grep -q '^esp32:'; then arduino-cli lib install ESP32Servo; fi && chmod -R a+rX /opt/user
COPY build.sh /build.sh
USER 65534:65534
ENTRYPOINT ["sh","/build.sh"]
