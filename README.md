# IoTVerse | Electronics classroom

IoTVerse combines a browser-based Uno R3 and classic Nano lab, [ESP32 and Arduino R4 simulation and native builds](documentation/boards.md) with a Spring classroom, a local MQTT broker, a virtual cloud dashboard and an optional tutor. Use a current Chromium browser, a mouse and keyboard, and Docker Desktop with Linux x86-64 containers. Initial setup downloads the build tools, Arduino AVR core and packages. No Arduino hardware or host Arduino CLI is needed.

## Quick start

Prepare an empty database on your own MySQL server using the [server setup guide](documentation/server.md). Install Node.js 22+ and Docker Compose. Restrict port 5011 to trusted clients before starting.

```sh
node docker/init.mjs
# Edit .env and set DB_USER and DB_PASSWORD. Check DB_URL before continuing.
docker compose config --quiet
docker compose build worker behavior
# To enable Firmware ZIP and Native UART, build these after worker.
docker compose build native-r4 native-esp qemu
docker compose up -d --build
docker compose ps
```

Open [the dashboard](http://127.0.0.1:5011). The web app listens on 0.0.0.0:5011. The initializer generates JWT_SECRET and ADMIN_CODE in .env. Keep that file private and preserve it when updating. Override LAB_PORT, MQTT_PORT and MQTT_WS_PORT in .env as needed. See [server deployment](documentation/server.md) for the port map and proxy settings. Give Spring a few seconds to start. Use `docker compose logs api web` for diagnostics and `docker compose down` to stop. Workers are launched per request, so the tools profile stays off during normal operation.

**Trust boundary.** Keep this on a trusted development machine. The API has Docker socket access, which gives it control over the Docker host, and the broker accepts anyone who can reach it with no password. Never expose this deployment publicly. For shared use, move the launcher to a dedicated isolated build host and add authentication, quotas and monitoring. No sketch runs as native host code.

## Classroom and virtual cloud

Open Learn → Account → Create account. For administrator registration, expand Administrator setup and use ADMIN_CODE from your local .env. Do not share that code with students. An administrator can promote registered users from Admin. See [classroom operations and limits](documentation/classroom.md) for the API, tutor setup, cloud devices and verification.

Cloud is a device console: register a device from a template, define datastreams (virtual pins), build a dashboard from switches, sliders, gauges, charts, LEDs and terminals in the drag-and-drop editor, and add automations such as *when temp > 35 set fan to 1 and notify*. Widgets talk to the board over the same MQTT topics the simulator uses, so the Cloud messaging lab drives a bench dashboard live. See [the cloud console](documentation/classroom.md#cloud-console).

## First circuit

1. Open **Blink an LED**, select **Run** and watch the board LED, external LED and Serial tab. The first build can take longer. The clock measures simulated seconds.
2. Edit both 1000 values to 200. Editing stops execution. Run again and compare the period. Pause freezes CPU time, Resume continues and Reset restarts the same firmware. Stop discards the CPU.
3. Select a wire and press Delete. Look under Checks. Drag from pin to pin to reconnect. To build from scratch, choose New simulation and drag components from the library. Use the bottom-left fit control if a part is outside the viewport.
4. Name the project and Save before switching examples. My projects stores named snapshots and one automatically replaced draft in browser local storage for this origin. Opening another project replaces the draft. Changing browser, hostname or port changes storage. The toolbar exports and imports JSON and the editor exports .ino. Import replaces the draft with the file, so save first. A file that is not a valid circuit is reported and nothing changes. See [the lab notes](documentation/architecture.md) for the shape.
5. Open **Button control** and hold the red switch, then try **PWM dimmer** and move the slider below the knob. The Guide tab describes each original example. See [the lab notes](documentation/architecture.md) for wiring.

## Chips on the bus

Four more lessons use the Uno's real buses and timed pins. Every chip answers
the protocol its datasheet describes, so the sketches use the ordinary Wire,
SPI and Servo libraries.

1. **Temperature screen** reads an LM75 at 0x48 and draws the result on an
   SSD1306 panel at 0x3C. Both sit on A4 and A5, which is the one TWI bus the
   chip has. Drag the sensor slider and the panel redraws. Point the sketch at
   an address nothing answers and `Wire.endTransmission()` returns 2, just as it
   would on a real bus.
2. **Servo and buzzer** turns a knob into a pulse between 544 and 2400
   microseconds on D9. The arm recovers its angle from that width alone, with
   nothing else passed to it. Past halfway `tone()` drives D8 and the buzzer
   reports the pitch it is actually being toggled at.
3. **LED matrix** shifts a diagonal into a MAX7219 over SPI. Watch D13: the
   clock shares it with the built-in LED, so it flickers here exactly as it does
   on a real board.
4. **Cloud messaging** now publishes the LM75 reading rather than a knob, so the
   value on the broker came off a sensor through the bus.

Sketches can include `Wire.h`, `SPI.h`, `EEPROM.h`, `SoftwareSerial.h`,
`Servo.h`, `Adafruit_SSD1306.h`, `Adafruit_GFX.h` and `IoTVerse.h`. These are
installed in the compiler image. Use Libraries to insert common headers into sketch.ino. Additional library installations require rebuilding the worker.

## Workbench controls

- Hover a pin to see its role. Breadboard holes are identified by row and column. LED A+ is the anode and K− is the cathode. The RGB LED shares a K cathode. Connect K to virtual GND and each R, G and B leg through its own resistor to a PWM pin such as D9, D10 and D11.
- Select a component to label, rotate or duplicate it. One Uno is supported. Select a resistor to choose its resistance or an LED to choose a color. Select a wire, press Add bend and click the grid. Repeat for more bends.
- Undo and redo circuit edits with the toolbar or Ctrl+Z and Ctrl+Y. History holds up to 60 snapshots in this workspace. Monaco maintains separate text history.
- Use the speed selector for 0.25× through 2× target wall-clock rates. Plot displays GPIO duty in 20 ms windows or one numeric serial reading per line. Expand Logic analyzer to inspect recent edge times and intervals in simulated microseconds. Pause to inspect fast signals. Edge history is bounded to 64 transitions per pin.
- Use + beside sketch.ino to create helper tabs. Upload and download .ino files individually or export a project to keep all tabs together. The combined sketch has a 32 KiB limit. Only Arduino .ino tabs are supported.
- Run node tests/pins.mjs and node tests/workbench.mjs from frontend with Chrome and Compose running to check the editor and canvas.

## Putting the board on the broker

Open **Cloud messaging**. It wires an ESP-01 module to 5V, a ground pin, TX to D0 and RX to D1, which are the pins the USART really uses, and runs a sketch that includes `IoTVerse.h`.

1. Select **Run**, then open the **Network** tab. It reports `Linked as bench` once the sketch calls `IoT.begin()`, and the module lights its lamp. Knob readings start arriving as `iotverse/bench/dial`.
2. Type `lamp` and `1` into the send boxes and select **Send**. The message goes out to the broker and comes back to the board, which switches the LED. Send `0` to turn it off. Traffic lists both directions.
3. Nothing here is faked. Point your own client at the broker on 127.0.0.1:5012 and you see the same traffic, and can drive the board yourself.

```sh
mosquitto_sub -h 127.0.0.1 -t 'iotverse/#' -v
mosquitto_pub -h 127.0.0.1 -t iotverse/bench/lamp -m 1
```

Topics are always `iotverse/<device>/<topic>`, where the device is the name passed to `IoT.begin()`. A message reaches the board only if the sketch subscribed to that topic. Delete the TX wire and the board drops off the air, because the frames leave the pin with nothing listening. The library offers `IoT.begin`, `IoT.publish`, `IoT.subscribe`, `IoT.loop`, `IoT.received`, `IoT.value`, `IoT.connected` and `IoT.onMessage`; call `IoT.loop()` every time round `loop()` or inbound messages are lost. See [the protocol](shared/protocol.md) for the frame format and its limits.

## Development

Use JDK 17+, Maven 3.9, Node 22.12+ and npm. The Maven target is Java 17. Keep Docker running. Build the worker using the first quick-start command. In one terminal from backend run the following.

```sh
mvn -B package
java -jar target/iotverse-1.jar --server.address=127.0.0.1 --server.port=18081
```

From frontend in another terminal run the following.

```sh
npm ci
npm run build
npm run dev
```

Open [Vite](http://localhost:5173). Keep the Compose stack running for classroom routes. The development proxy forwards /api/school to port 5011, other /api calls to port 18081 and /mqtt to the broker on port 5013, so leave the mqtt service running with `docker compose up -d mqtt`. Monaco and the CPU worker are bundled locally.

## Verification

From frontend with both development services running and Chrome installed, run the following.

```sh
npm test
node tests/browser.mjs
node tests/pin12.mjs
node tests/cloud.mjs
node tests/parts.mjs
```

The Node suite includes unit checks and actual compilation through port 18081. It verifies the LED before and after 1000 ms and 200 ms transitions, open circuits, pull-ups, ADC-driven PWM, serial data, breadboard connectivity, corrupt HEX, project import round-trips and rejections, a compiled sketch publishing to the real broker and being switched by it, and every bus chip: the sensor reading, an unanswered address, the panel redrawing, the servo angle recovered from its pulse, the buzzer pitch and the matrix rows. The cloud and parts tests drive the same ground through the browser. The browser test uses temporary storage, exercises the editor and canvas, imports a JSON circuit and a damaged one, and deliberately submits an invalid sketch to verify a 422 and editor markers. The pin12 test moves blink to another pin and checks that bridged pins are reported and repairable from Checks. Set LAB_URL to http://127.0.0.1:5011 to exercise the Compose app instead. No fixture HEX or simulated API is substituted.

If a build fails, check Docker is running and `docker image inspect iotverse-worker` succeeds in the same daemon used by the API. Rebuild the worker if missing. On Windows preserve LF in compile.sh.

See [architecture, API, component models and limitations](documentation/architecture.md).
