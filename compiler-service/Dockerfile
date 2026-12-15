FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y curl ca-certificates && curl -fsSL https://downloads.arduino.cc/arduino-cli/arduino-cli_1.3.1_Linux_64bit.tar.gz | tar xz -C /usr/local/bin arduino-cli
ENV ARDUINO_DIRECTORIES_DATA=/opt/data ARDUINO_DIRECTORIES_USER=/opt/user HOME=/tmp
RUN mkdir /opt/user && arduino-cli core update-index && arduino-cli core install arduino:avr@1.8.6 && arduino-cli lib install "Adafruit SSD1306"@2.5.13 "Adafruit GFX Library"@1.11.11 Servo@1.2.2 && chmod -R a+rX /opt
COPY shared/arduino /opt/libraries
COPY compiler-service/compile.sh /compile.sh
USER 65534:65534
WORKDIR /tmp
ENTRYPOINT ["sh","/compile.sh"]
