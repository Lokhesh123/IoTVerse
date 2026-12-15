# Board to bridge protocol

The Uno has one USART. An ESP-01 module wired to D0 and D1 carries whatever the
sketch transmits to the browser bridge, which relays it to the MQTT broker. The
same stream still carries ordinary `Serial.print` text, so the two are told
apart by framing rather than by a second wire.

Two implementations have to agree, and a test asserts they do:

| Side | Code |
| --- | --- |
| Firmware | `shared/arduino/IoTVerse` baked into the compiler image |
| Browser and tests | `frontend/src/net/wire.ts` |

## Frames

A frame is `0x02`, one type letter, then each field preceded by `0x1F`, then
`0x0A`. Anything outside a frame is console text. Control bytes inside a field
are replaced with a space before transmission, so a payload can never forge a
field or frame boundary; payloads are therefore text, and binary does not
survive. An unterminated frame longer than 192 bytes is given back to the
console rather than buffered forever.

| Type | Direction | Fields | Meaning |
| --- | --- | --- | --- |
| `R` | board to bridge | device | `IoT.begin()` ran; claims a device name |
| `P` | board to bridge | topic, payload | publish |
| `S` | board to bridge | filter | subscribe |
| `M` | bridge to board | topic, payload | a message arrived |
| `K` | bridge to board | none | the bridge is live, so `IoT.connected()` is true |

Topics on the wire are leaves. The bridge expands them to
`iotverse/<device>/<topic>` for the broker and strips the prefix on the way
back, so a sketch never spells out its own name twice and two devices cannot
collide. The device name is lowercased and reduced to letters, digits and
hyphens; an empty result becomes `board`.

## Why inbound frames are short

Bytes arriving at the board land in the single receive register, and the
Arduino core moves them into a 64-byte ring buffer that drains only when the
sketch calls `IoT.loop()`. During a `delay()` nothing drains. An inbound frame
is therefore capped to fit that buffer whole: 31 bytes of topic, 28 of payload,
plus `0x02`, the type, one `0x1F` and `0x0A`. The bridge truncates rather than
splits, so a long command is cut, never half-delivered. Outbound frames have no
such limit because the transmit side blocks until the UART drains.

## Model boundaries

QoS 0 only, no retain, no will, no sessions, no authentication. A message is
delivered at most once and nothing is replayed to a board that reconnects. The
link is not reconnected automatically: stop and run again. Serial throughput is
real, so a frame costs about one millisecond of simulated time per character at
9600 baud; `IoT.begin(name, 115200)` buys more room.
