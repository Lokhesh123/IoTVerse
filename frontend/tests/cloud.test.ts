import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sample, type Project } from "../src/model";
import { network } from "../src/simulator/wiring/network";
import { uno } from "../src/simulator/engine/uno";
import { connect, type Message } from "../src/net/mqtt";
import * as wire from "../src/net/wire";
import { broker, compile } from "./lab";

// The same relay the browser runs, without React: frames out of the UART go to
// the broker, broker messages go back into the receive register.
async function bench(p: Project, code = p.code) {
  const cpu = uno(await compile(code), network(p));
  const inbox: Message[] = [];
  let board = "";
  // Two clients on purpose. The watcher stands in for an outside tool: it sees
  // every lab topic, so assertions read what the broker really received, and
  // its sends arrive the same way a phone or a dashboard would send them. The
  // relay behaves exactly as the browser does, subscribing only to what the
  // sketch asked for and feeding replies into the receive register.
  const watch = connect(broker, { onMessage: (m) => inbox.push(m) });
  watch.subscribe(wire.ROOT + "/#");
  const client = connect(broker, {
    onMessage: ({ topic, payload }) =>
      cpu.deliver(wire.leaf(board, topic), payload),
  });
  function tick(ms = 25) {
    const frame = cpu.step(16000 * ms);
    for (const { type, fields } of frame.frames) {
      const [one = "", two = ""] = fields;
      if (type === "R") {
        board = wire.device(one);
        cpu.link();
      }
      if (type === "P" && board) client.publish(wire.full(board, one), two);
      if (type === "S" && board) client.subscribe(wire.full(board, one));
    }
    return frame;
  }
  let last = cpu.step(0);
  async function until(check: () => boolean, label: string, limit = 140) {
    for (let i = 0; i < limit; i++) {
      last = tick();
      await new Promise((r) => setTimeout(r, 4));
      if (check()) return;
    }
    assert.fail(label + " · inbox " + JSON.stringify(inbox.slice(-4)));
  }
  return {
    inbox,
    until,
    frame: () => last,
    device: () => board,
    send: (topic: string, payload: string) =>
      watch.publish(wire.full(board, topic), payload),
    close: () => {
      client.close();
      watch.close();
    },
  };
}

test("the Arduino library and the frame codec agree on the wire", () => {
  const header = readFileSync(
    new URL("../../shared/arduino/IoTVerse/src/IoTVerse.h", import.meta.url),
    "utf8",
  );
  const define = (name: string) => {
    const found = header.match(
      new RegExp("#define " + name + "[ ]+([0-9a-fA-FxX]+)"),
    );
    assert.ok(found, name + " missing from IoTVerse.h");
    return Number(found[1]);
  };
  assert.equal(define("IOTVERSE_STX"), wire.STX.charCodeAt(0));
  assert.equal(define("IOTVERSE_SEP"), wire.SEP.charCodeAt(0));
  assert.equal(define("IOTVERSE_END"), wire.END.charCodeAt(0));
  assert.equal(define("IOTVERSE_LIMIT"), wire.LIMIT);
  // The board buffers are what cap an inbound frame, so they have to leave room
  // for the terminator the codec adds.
  assert.equal(define("IOTVERSE_TOPIC"), wire.INBOUND.topic + 1);
  assert.equal(define("IOTVERSE_VALUE"), wire.INBOUND.payload + 1);
  assert.ok(
    4 + wire.INBOUND.topic + wire.INBOUND.payload <= 64,
    "an inbound frame must fit the 64-byte serial ring buffer",
  );
});

test("the codec separates console text from frames", () => {
  const read = wire.reader();
  assert.deepEqual(read("hello\n"), { text: "hello\n", frames: [] });
  // A frame split across reads, with console text either side.
  assert.deepEqual(read("a" + wire.STX + "P" + wire.SEP + "te"), {
    text: "a",
    frames: [],
  });
  assert.deepEqual(read("mp" + wire.SEP + "21.5\nb"), {
    text: "b",
    frames: [{ type: "P", fields: ["temp", "21.5"] }],
  });
  // An STX that never terminates is handed back to the console.
  const flood = read(wire.STX + "x".repeat(wire.LIMIT + 2));
  assert.ok(flood.text.startsWith(wire.STX));
  assert.deepEqual(flood.frames, []);
  assert.equal(wire.encode("K"), wire.STX + "K" + wire.END);
  // Control bytes can never forge a frame boundary.
  assert.equal(
    wire.encode("P", "a" + wire.STX + "b", "c\nd"),
    wire.STX + "P" + wire.SEP + "a b" + wire.SEP + "c d" + wire.END,
  );
  assert.equal(wire.device("Living Room 2!"), "living-room-2");
  assert.equal(wire.device("***"), "board");
  assert.equal(wire.full("bench", "dial"), "iotverse/bench/dial");
  assert.equal(wire.leaf("bench", "iotverse/bench/dial"), "dial");
  assert.equal(wire.message("t", "x".repeat(99)).length <= 64, true);
});

test("the cloud lesson publishes readings and takes commands", async () => {
  const p = sample(3);
  // The sensor is dialled to the top of its range, which is 50 degrees.
  p.nodes.find((n) => n.data.kind === "lm75")!.data.value = 100;
  const lab = await bench(p);
  try {
    await lab.until(
      () => lab.inbox.some((m) => m.topic === "iotverse/bench/temp"),
      "no reading reached the broker",
    );
    assert.equal(lab.device(), "bench");
    const temp = lab.inbox.filter((m) => m.topic === "iotverse/bench/temp");
    assert.equal(
      Number(temp.at(-1)!.payload),
      50,
      "the LM75 reading did not survive the trip, got " + temp.at(-1)!.payload,
    );
    assert.equal(lab.frame().values.led, 0);
    lab.send("lamp", "1");
    await lab.until(() => lab.frame().values.led === 1, "LED stayed dark");
    lab.send("lamp", "0");
    await lab.until(() => lab.frame().values.led === 0, "LED stayed lit");
  } finally {
    lab.close();
  }
});

test("the bridge link reaches the sketch", async () => {
  const p = sample(3);
  const lab = await bench(
    p,
    `#include <IoTVerse.h>
void setup() { IoT.begin("probe"); }
void loop() {
  IoT.loop();
  if (IoT.connected()) IoT.publish("state", "up");
  delay(100);
}`,
  );
  try {
    await lab.until(
      () => lab.inbox.some((m) => m.topic === "iotverse/probe/state"),
      "connected() never became true, so the K frame never arrived",
    );
  } finally {
    lab.close();
  }
});

test("an unwired module keeps the board off the air", async () => {
  const p = sample(3);
  p.edges = p.edges.filter((e) => e.sourceHandle !== "TX");
  const net = network(p);
  assert.ok(net.warnings.some((w) => w.includes("TX to D0")));
  assert.equal(net.radio, false);
  // The firmware still transmits. With nothing listening on D0 the frames are
  // simply lost, so none of them ever reach the bridge.
  const cpu = uno(await compile(p.code), net);
  for (let i = 0; i < 8; i++)
    assert.deepEqual(cpu.step(16000 * 100).frames, []);
});
