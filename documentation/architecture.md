# Architecture

Phase 1 is the offline workbench. Phase 2 puts the board on a real MQTT broker. Phase 3 hangs real chips off its I2C and SPI buses.

| Directory | Responsibility |
| --- | --- |
| frontend/src | React 19, strict TypeScript, Vite, Tailwind, Lucide, application shell and local project persistence |
| frontend/src/components | Original SVG part drawings and pin geometry |
| frontend/src/editor | Local Monaco C++ editor, language worker and compiler markers |
| frontend/src/model.ts | Typed node data, examples and pin catalogue |
| frontend/src/simulator | React Flow canvas, wiring/network.ts connectivity, engine/uno.ts AVR adapter and workers/run.ts scheduler |
| frontend/src/stores | Zustand live frame store |
| backend/src/main/java/lab | Spring Boot 3 REST endpoint and constrained job launcher |
| compiler-service | Disposable Arduino CLI toolchain image |
| nginx | Static SPA and API reverse proxy |
| frontend/src/simulator/engine/devices.ts | Chip models answering the I2C and SPI protocols |
| frontend/src/net | Frame codec and a minimal MQTT 3.1.1 client, shared by the app and the tests |
| shared/arduino | The IoTVerse library the firmware compiles against |
| mqtt | Mosquitto broker with MQTT and WebSocket listeners |
| frontend/tests | Node integration suite and Playwright acceptance checks |

## Execution

The editor submits one source buffer. Spring streams the buffer over stdin into a fresh Linux container with a fixed sketch filename and Uno FQBN. No client paths, shell arguments, libraries or archives are accepted. The container has a read-only root, a 192 MiB temporary build filesystem, no network or host mounts, UID 65534, dropped capabilities, a 64-process limit, one CPU and 512 MiB RAM. The compiler has a 25 second timeout and the launcher waits up to 35 seconds. Two jobs can run concurrently. The installed Arduino AVR core is 1.8.6 and Arduino CLI is 1.3.1.

The browser decodes checksummed Intel HEX into ATmega328P flash. AVR8js advances instructions and peripheral events at 16 MHz simulated time in roughly 20 ms slices. Timers 0–2, ports B/C/D, ADC and USART0 are wired. GPIO transitions accumulate high cycles per frame to show PWM duty. Network changes feed GPIO inputs and ADC channels without recompiling. Serial output is bounded. Wall time can lag on a busy machine or background tab. A worker can be terminated even while firmware loops forever.

## HTTP contract

POST /api/compile accepts application/octet-stream containing 1 to 32768 bytes of UTF-8 sketch text. Success returns JSON with hex (Intel HEX text) and diagnostics (compiler output including size information). Failures return empty hex and diagnostics. HTTP 400 indicates invalid length, 415 wrong media type, 422 a failed container or compilation, 429 busy, 503 launcher unavailable and 504 timeout. Proxy or framework errors such as 413 may have a different body.

```sh
curl -H "Content-Type: application/octet-stream" --data-binary @sketch.ino http://127.0.0.1:5011/api/compile
```

## Cloud messaging

An Uno has no network, so the circuit needs an ESP-01 module wired to 5V, a
ground pin, TX to D0 and RX to D1, which are the pins the USART really uses.
Checks refuses any other wiring and the board stays off the air until it is
right. The sketch includes `IoTVerse.h` and calls `IoT.begin()`, `IoT.publish()`,
`IoT.subscribe()` and `IoT.loop()`. The library frames those calls over the one
UART alongside ordinary console text; `shared/protocol.md` is the contract and a
test asserts the C++ and TypeScript sides agree on it.

The browser splits the transmitted stream into console text and frames, relays
frames to Mosquitto over a WebSocket, and feeds broker messages back into the
receive register one byte at a time, respecting the single receive register and
the 64-byte ring buffer behind it. Topics become `iotverse/<device>/<topic>`.
Nothing is simulated: the firmware is compiled AVR code, the broker is a real
Mosquitto, and anything else on it sees the same traffic. The Network tab shows
both directions and can send a message by hand.

The browser reaches the broker at `/mqtt`, which nginx upgrades to the
WebSocket listener, so the lab still publishes one port. The broker also listens
on 127.0.0.1:5012 and 127.0.0.1:5013 for your own tools. It is anonymous and
unauthenticated, which is the same trust boundary as the Docker socket: a
trusted development machine only.

## Project files

A project is JSON with `name`, `code` and React Flow `nodes` and `edges`. Export writes the live draft. Import rebuilds it field by field and keeps nothing else: an unknown part kind, a duplicate id, a wire to a missing part, a pin the part does not have, a sketch over 32768 characters, more than 64 parts or malformed JSON are refused with a message and the draft is left alone. Positions are rounded and clamped, part values clamped to 0–100, a held button released, wire colours accepted only as `#rrggbb` and runtime fields such as `selected` and `measured` dropped. Hand-written files work if they satisfy those rules.

## Buses and chips

The ATmega328P has one TWI and one SPI peripheral, and both are now wired to
device models in `engine/devices.ts`. Each answers the protocol its real
counterpart answers, so a sketch drives them with the ordinary Wire, SPI and
Servo libraries and no part of the path is a stub.

| Chip | Bus | Pins | What the model does |
| --- | --- | --- | --- |
| LM75 | I2C at 0x48 | SDA A4, SCL A5 | Returns the dialled temperature as an 11-bit reading in eighths of a degree |
| SSD1306 | I2C at 0x3C | SDA A4, SCL A5 | Keeps 1024 bytes of display memory, honouring the column and page windows Adafruit_SSD1306 sets |
| MAX7219 | SPI | DIN D11, CS D10, CLK D13 | Latches register and data pairs on each chip select and lights the rows |
| SG90 servo | Timed pin | SIG any digital pin | Recovers its angle from the pulse width, 544 to 2400 microseconds |
| Piezo buzzer | Timed pin | + any digital pin | Counts the toggle rate the tone timer produces |

An address nobody answers is reported as a NACK, as the real bus would, so
`Wire.endTransmission()` returns 2 and the sketch keeps running. Timing is not
hand waved: a 1024-byte frame to the panel occupies the bus for the milliseconds
it really takes, which is why `display()` costs more than the drawing does. The
clock shares D13 with the built-in LED, so the matrix lesson makes it flicker
exactly as a real board does. Devices keep their state across rewiring, so a
panel does not forget its frame because a slider moved.

## Beginner experiments

| Experiment | Connections | Observation |
| --- | --- | --- |
| Blink an LED | D13 → 220 Ω → LED +, LED − → GND | ON and OFF alternate once per simulated second. Shorten both delays. |
| Button control | Same LED plus button between D2 and GND2 | INPUT_PULLUP reads low when pressed. Invert the condition as a challenge. |
| PWM dimmer | D9 → 220 Ω → LED +, LED − → GND, pot VCC → 5V, GND → GND2, SIG → A0 | ADC spans 0–1023. Divide by four for PWM. Try reversing the mapping. |
| Cloud messaging | Same LED plus LM75 and ESP-01 | The sensor reading reaches the broker and a reply switches the LED. |
| Temperature screen | LM75 and SSD1306 both on A4 and A5 | Two chips share one bus. The panel redraws when the dial moves. |
| Servo and buzzer | Pot on A0, servo SIG on D9, buzzer + on D8 | The arm follows the pulse width and the tone starts past halfway. |
| LED matrix | MAX7219 DIN D11, CS D10, CLK D13 | A diagonal shifts in. D13 flickers because the clock shares it. |

## Model boundaries

Use one controller per circuit. The Uno R3 and classic Nano adapters use the same 16 MHz ATmega328P core. The Nano has its own header layout and Arduino CLI target. Digital levels and ideal 0–5 V potentiometer input are behavioral. LED brightness approximates positive duty difference. On a simple series path, LED duty is scaled by 220 Ω divided by total resistance, capped at full brightness. RGB channels use this approximation independently. Parallel resistance, current and thermal calculations are unsupported. A mini breadboard joins a–e and f–j separately for each numbered column. GND and GND2 are common. Disconnected digital inputs default low except for pull-ups. Multiple drivers, floating analog noise, component damage, supply loading and general analog networks are outside the model. Checks cover board count, direct supply shorts, incomplete or reversed LED paths, missing series resistance and pot wiring. They cannot certify real hardware.

The board drawing simplifies headers. The red board switch is illustrative. Use the toolbar to reset. The browser combines Arduino tabs into one compilation unit and maps diagnostics back to each tab. The main sketch comes first, followed by additional .ino tabs sorted by name. MQTT is QoS 0 with no retain, will, session or authentication, and the link is not reconnected automatically. Bus models cover the registers the lessons use rather than every datasheet corner, one chip answers each address, and the buses carry no pull-up, capacitance or clock stretching model. The servo and buzzer are read from the pin alone. Buzzer audio is opt-in via the volume selector. No torque or load is modeled. Sketches may use the libraries baked into the compiler image and no others. The [ESP32 and Arduino R4 catalog](boards.md) uses a C++ to WebAssembly runtime for the circuit canvas. Its Firmware ZIP builds use native Arduino cores in separate worker images. The optional UART preview boots the merged flash binary in an isolated Espressif QEMU container. Arbitrary library installations and a source debugger are unsupported. See classroom.md for the account, teaching, tutor and database services. For extensions add a typed part, SVG and pin layout, net behavior, example and tests. Use a separate CPU adapter for each architecture.
