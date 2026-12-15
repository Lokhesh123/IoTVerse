# ESP32 and Arduino R4

Open **New simulation** and search Components by model, chip family or board ID. Choose a model and use **Open Blink lab** for a wired circuit and sketch. Confirming replaces the current draft. **Replace board** keeps the existing sketch and compatible wires, with confirmation before dropping wires. Check pin assignments after changing models. Use one controller per project.

The snapshot contains 436 ESP32 profiles from [Espressif's Arduino core](https://github.com/espressif/arduino-esp32/blob/master/boards.txt) plus UNO R4 Minima, UNO R4 WiFi and Nano R4 from [Arduino's Renesas core](https://github.com/arduino/ArduinoCore-renesas/tree/main/variants). It covers profiles with a chip definition in the imported cores. Some modules share a generic development profile. Third-party boards outside these cores may be absent.

## Reading the canvas

The headers are schematic. Positions, power rails, exposed pins, reserved pins and electrical limits can differ on real hardware. Check the manufacturer's pinout before building a physical circuit. D4 means numeric pin 4 in the sketch. ESP32 uses GPIO numbers except Nano ESP32, which uses Arduino numbering. Hover over a pin for available aliases. If a vendor D label maps to another GPIO, use the prefixed alias such as BOARD_D4. Some variants have incomplete or conditional definitions. The importer only resolves simple numeric definitions and references.

The external Blink LED uses D13 on R4 and Nano ESP32, D2 on original ESP32 and D4 on other ESP32 chips. The onboard indicator follows LED_BUILTIN where mapped. Nano R4 uses internal pin 22. Addressable LEDs are simplified to a single intensity.

## Choose how to run a sketch

**Run** compiles C++17 to WebAssembly and drives the canvas in 20 ms frames. Clang and Binaryen run inside the behavior worker. Define helpers before calling them. Combined input including generated constants is limited to 32 KiB. This mode models selected Arduino APIs, with averaged PWM and approximate timing. It does not execute the vendor SDK, the RTOS or physical radio protocols.

**Firmware ZIP** compiles the sketch and its tabs with Arduino CLI, using the board's default options. The compiler container has no network or device access. The ZIP includes binary artifacts for the selected target. It does not flash a device. Native toolchains require additional disk space and the first build can take several minutes. Use the top toolbar to see the exact board before compiling. Raw numeric pins and vendor D aliases can differ between the canvas and the native core. Check the variant header before uploading. The simulated BOARD_D aliases are specific to the canvas.

Build the tool images from the repository root in this order.

```sh
docker compose build worker behavior
docker compose build native-r4 native-esp qemu
docker compose up -d --build
```

The pinned cores are Arduino Renesas UNO 1.6.0 and [Espressif 3.3.12](https://github.com/espressif/arduino-esp32/blob/3.3.12/boards.txt). The picker exposes native compilation for 406 ESP32 targets and the three R4 boards. Thirty ESP32 profiles are marked **Canvas only** because they lack matching definitions or precompiled chip libraries in this release. They include C2, C61 and S31. See esp32-canvas-only.json when upgrading. A target listing does not guarantee that every sketch or library works on it.

**Native UART** is an experimental 15-second serial preview on the generic ESP32, ESP32-C3 and ESP32-S3 targets. It selects DIO flash mode and boots the compiled merged image in a separate [Espressif QEMU](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/tools/qemu.html) container. The log can include bootloader errors. This preview does not drive the canvas. Peripheral models, RF and board-specific boot configurations are incomplete. R4 firmware runs on physical hardware.

**Physical boards** can use the local Arduino CLI with a trusted exported project. Install the matching core and required libraries first. Review the sketch before building. The second command below replaces firmware on the named device. Substitute the actual port from `arduino-cli board list`.

```sh
node native-worker/board.mjs circuit.json
node native-worker/board.mjs circuit.json --upload COM3
arduino-cli monitor --port COM3 --config baudrate=115200
```

## Wireless labs

Use **More examples** beneath the model picker. Each lab replaces the draft after confirmation. Run it, then open **Network**.

* **WiFi MQTT** joins the open virtual SSID IoTVerse. The simulated PubSubClient connects to mqtt on port 1883 via the browser's WebSocket bridge to the local broker. Send 1 or 0 to lamp. External broker clients use iotverse/demo-lamp/lamp. Virtual WiFi does not provide internet access. Real hardware needs your own network and a reachable broker address. Keep credentials out of saved or shared projects.
* **BLE lamp** advertises one byte characteristic FFE1 on service FFE0. Choose **Connect peer**, write 1 or 0, and check the notification. For a physical board running the compatible sketch, use **Choose device** in a browser supporting Web Bluetooth. It asks for a device advertising this service. Use On or Off to send a byte and read the value back. Leaving the panel disconnects the physical peer.
* **Bluetooth Serial** provides a virtual bidirectional text terminal on the original ESP32 family. Send 1 or 0 and check the echo.

Radio availability follows the simulated chip. R4 WiFi has WiFi and BLE. Minima and Nano R4 have neither. S2 has no BLE. H2 has no WiFi. P4 profiles omit external radio coprocessors. The virtual peer models one service and characteristic, without pairing, encryption or RF behavior.

## Peripheral labs

* Wire uses the profile SDA and SCL pins for LM75, SSD1306 and PCF8574 LCD transfers. SPI supports the MAX7219 through MOSI, SCK and SS. Check **Checks** for wiring diagnostics. Use the low-level Wire and SPI interfaces on the canvas.
* **LED matrix** uses the onboard 12 × 8 display on UNO R4 WiFi. **I2C thermometer** responds to the sensor slider. **Servo sweep** drives the servo via the Servo API. The simulator also supports tone, step and direction, DHT readings and ultrasonic pulseIn.
* **CAN clock** on R4 uses an RTC set by the sketch. In Network, enter an 11-bit CAN identifier and up to eight bytes in hex. Send 01 or 00 to switch the LED. The transmitted frame shows the current seconds. This virtual peer omits arbitration, bus faults and physical transceivers.
* Digital edge interrupts are sampled between loop iterations. Analog output is a normalized level. Timing, ADC, DAC, buses and sensor protocols are educational approximations. Native sketches can use the installed SDK libraries. Unsupported canvas APIs produce compiler diagnostics.

## Refresh and test

From frontend, run `node tools/boards.mjs <arduino-esp32-source> <older-core>` with extracted core directories containing boards.txt and variants. The snapshot uses upstream master followed by 3.3.11. The first occurrence of a board ID wins. Review new chip families, counts and pin definitions in src/simulator/boards.ts before rebuilding. R4 aliases follow renesas_uno 1.6.0.

With Compose running, set LAB_URL to http://127.0.0.1:5011 and run `npm test`, `node tests/boards.mjs`, `node tests/radios.mjs`, `node tests/firmware.mjs` and `npx tsx tests/native.ts` in frontend. Browser tests require Chrome. The native suite builds real firmware and can take several minutes. Run the suites sequentially so the two compilation slots stay available. The ESP worker uses executable temporary storage for the Espressif Python tool's shared libraries. It retains an isolated network, nonroot user, read-only root filesystem and resource limits.
