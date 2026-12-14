# Phase 1 architecture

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
| frontend/tests | Node integration suite and Playwright acceptance checks |

## Execution

The editor submits one source buffer. Spring streams the buffer over stdin into a fresh Linux container with a fixed sketch filename and Uno FQBN. No client paths, shell arguments, libraries or archives are accepted. The container has a read-only root, a 192 MiB temporary build filesystem, no network or host mounts, UID 65534, dropped capabilities, a 64-process limit, one CPU and 512 MiB RAM. The compiler has a 25 second timeout and the launcher waits up to 35 seconds. Two jobs can run concurrently. The installed Arduino AVR core is 1.8.6 and Arduino CLI is 1.3.1.

The browser decodes checksummed Intel HEX into ATmega328P flash. AVR8js advances instructions and peripheral events at 16 MHz simulated time in roughly 20 ms slices. Timers 0–2, ports B/C/D, ADC and USART0 are wired. GPIO transitions accumulate high cycles per frame to show PWM duty. Network changes feed GPIO inputs and ADC channels without recompiling. Serial output is bounded. Wall time can lag on a busy machine or background tab. A worker can be terminated even while firmware loops forever.

## HTTP contract

POST /api/compile accepts application/octet-stream containing 1 to 32768 bytes of UTF-8 sketch text. Success returns JSON with hex (Intel HEX text) and diagnostics (compiler output including size information). Failures return empty hex and diagnostics. HTTP 400 indicates invalid length, 415 wrong media type, 422 a failed container or compilation, 429 busy, 503 launcher unavailable and 504 timeout. Proxy or framework errors such as 413 may have a different body.

```sh
curl -H "Content-Type: application/octet-stream" --data-binary @sketch.ino http://127.0.0.1:8088/api/compile
```

## Project files

A project is JSON with `name`, `code` and React Flow `nodes` and `edges`. Export writes the live draft. Import rebuilds it field by field and keeps nothing else: an unknown part kind, a duplicate id, a wire to a missing part, a pin the part does not have, a sketch over 32768 characters, more than 64 parts or malformed JSON are refused with a message and the draft is left alone. Positions are rounded and clamped, part values clamped to 0–100, a held button released, wire colours accepted only as `#rrggbb` and runtime fields such as `selected` and `measured` dropped. Hand-written files work if they satisfy those rules.

## Beginner experiments

| Experiment | Connections | Observation |
| --- | --- | --- |
| Blink an LED | D13 → 220 Ω → LED +, LED − → GND | ON and OFF alternate once per simulated second. Shorten both delays. |
| Button control | Same LED plus button between D2 and GND2 | INPUT_PULLUP reads low when pressed. Invert the condition as a challenge. |
| PWM dimmer | D9 → 220 Ω → LED +, LED − → GND, pot VCC → 5V, GND → GND2, SIG → A0 | ADC spans 0–1023. Divide by four for PWM. Try reversing the mapping. |

## Model boundaries

One Uno per circuit. Digital levels and ideal 0–5 V potentiometer input are behavioral. LED brightness approximates positive duty difference. A resistor provides continuity and a series warning check, without current or thermal calculations. A mini breadboard joins a–e and f–j separately for each numbered column. GND and GND2 are common. Disconnected digital inputs default low except for pull-ups. Multiple drivers, floating analog noise, component damage, supply loading and general analog networks are outside the model. Checks cover board count, direct supply shorts, incomplete or reversed LED paths, missing series resistance and pot wiring. They cannot certify real hardware.

The board drawing simplifies headers. The red board switch is illustrative. Use the toolbar to reset. The simulator provides single-file Arduino C++ and UART output only. No external SPI or I²C devices, other boards, library manager, debugger, circuit history, cloud, accounts, teaching records, AI, MQTT or database are included. Later phases are intentionally deferred. For extensions add a typed part, SVG and pin layout, net behavior, example and tests. Use a separate CPU adapter for each architecture.
