# IoTVerse | Uno lab

Phase 1 is a local, single-user electronics workbench. Use a current Chromium browser, a mouse and keyboard, and Docker Desktop with Linux x86-64 containers. Initial setup downloads the build tools, Arduino AVR core and packages. No Arduino hardware or host Arduino CLI is needed.

## Quick start

From the iotverse directory with Docker running, run these commands in order.

```sh
docker compose build worker
docker compose up -d --build
docker compose ps
```

Open [the dashboard](http://127.0.0.1:8088). If the port is taken, copy .env.example to .env and change LAB_PORT. Give Spring a few seconds to start. Use `docker compose logs api web` for diagnostics and `docker compose down` to stop. Workers are launched per request, so the tools profile stays off during normal operation.

**Trust boundary.** Keep this on a trusted development machine. The API has Docker socket access, which gives it control over the Docker host. Never expose this deployment publicly. For shared use, move the launcher to a dedicated isolated build host and add authentication, quotas and monitoring. No sketch runs as native host code.

## First circuit

1. Open **Blink an LED**, select **Run** and watch the board LED, external LED and Serial tab. The first build can take longer. The clock measures simulated seconds.
2. Edit both 1000 values to 200. Editing stops execution. Run again and compare the period. Pause freezes CPU time, Resume continues and Reset restarts the same firmware. Stop discards the CPU.
3. Select a wire and press Delete. Look under Checks. Drag from pin to pin to reconnect. To build from scratch, choose New simulation and drag components from the library. Use the bottom-left fit control if a part is outside the viewport.
4. Name the project and Save before switching examples. My projects stores named snapshots and one automatically replaced draft in browser local storage for this origin. Opening another project replaces the draft. Changing browser, hostname or port changes storage. The toolbar exports and imports JSON and the editor exports .ino. Import replaces the draft with the file, so save first. A file that is not a valid circuit is reported and nothing changes. See [the lab notes](documentation/architecture.md) for the shape.
5. Open **Button control** and hold the red switch, then try **PWM dimmer** and move the slider below the knob. The Guide tab describes each original example. See [the lab notes](documentation/architecture.md) for wiring.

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

Open [Vite](http://localhost:5173). The development proxy forwards /api to port 18081. Monaco and the CPU worker are bundled locally.

## Verification

From frontend with both development services running and Chrome installed, run the following.

```sh
npm test
node tests/browser.mjs
node tests/pin12.mjs
```

The Node suite includes unit checks and actual compilation through port 18081. It verifies the LED before and after 1000 ms and 200 ms transitions, open circuits, pull-ups, ADC-driven PWM, serial data, breadboard connectivity, corrupt HEX, and project import round-trips and rejections. The browser test uses temporary storage, exercises the editor and canvas, imports a JSON circuit and a damaged one, and deliberately submits an invalid sketch to verify a 422 and editor markers. The pin12 test moves blink to another pin and checks that bridged pins are reported and repairable from Checks. Set LAB_URL to http://127.0.0.1:8088 to exercise the Compose app instead. No fixture HEX or simulated API is substituted.

If a build fails, check Docker is running and `docker image inspect iotverse-worker` succeeds in the same daemon used by the API. Rebuild the worker if missing. On Windows preserve LF in compile.sh.

See [architecture, API, component models and limitations](documentation/architecture.md).
