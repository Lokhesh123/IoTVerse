import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { parseHex, pages } from "../src/flash/hex";
import { upload, burnBootloader, ATMEGA328P } from "../src/flash/stk500";
import { dfuDownload, transferSize, type Usb } from "../src/flash/dfu";
import { unzip } from "../src/flash/zip";
import { Timeout, type Link } from "../src/flash/link";

// An in-memory link whose far end is a function from one written command to
// its reply, which is how the client frames STK500 traffic.
function fake(
  device: (cmd: number[]) => number[] | null,
): Link & { sent: number[][] } {
  let queue: number[] = [];
  const sent: number[][] = [];
  return {
    sent,
    async write(b) {
      const cmd = [...b];
      sent.push(cmd);
      const r = device(cmd);
      if (r) queue.push(...r);
    },
    async read(n) {
      if (queue.length < n) throw new Timeout("no reply");
      return Uint8Array.from(queue.splice(0, n));
    },
    drain() {
      queue = [];
    },
  };
}

// Optiboot as seen from the host: flash, a word address, the commands
// avrdude's arduino programmer uses.
function optiboot(flash = new Uint8Array(0x8000).fill(0xff)) {
  let addr = 0;
  const ok = (body: number[] = []) => [0x14, ...body, 0x10];
  return {
    flash,
    device(c: number[]) {
      switch (c[0]) {
        case 0x30:
        case 0x50:
        case 0x51:
          return ok();
        case 0x75:
          return ok(ATMEGA328P);
        case 0x55:
          addr = (c[1] | (c[2] << 8)) * 2;
          return ok();
        case 0x64: {
          const n = (c[1] << 8) | c[2];
          flash.set(c.slice(4, 4 + n), addr);
          return ok();
        }
        case 0x74: {
          const n = (c[1] << 8) | c[2];
          return ok([...flash.subarray(addr, addr + n)]);
        }
      }
      return null;
    },
  };
}

// Builds Intel HEX records with correct checksums.
function record(at: number, bytes: number[]) {
  const all = [bytes.length, at >> 8, at & 0xff, 0, ...bytes];
  const sum = -all.reduce((a, b) => a + b, 0) & 0xff;
  return (
    ":" +
    [...all, sum]
      .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
      .join("")
  );
}
const hex = (...r: string[]) => [...r, ":00000001FF"].join("\n") + "\n";
const HEX = hex(
  record(
    0,
    [
      0x0c, 0x94, 0x34, 0x00, 0x0c, 0x94, 0x46, 0x00, 0x0c, 0x94, 0x46, 0x00,
      0x0c, 0x94, 0x46, 0x00,
    ],
  ),
  record(0x10, [1, 2, 3, 4]),
);

test("Intel HEX parses data, extent and checksums", () => {
  const img = parseHex(HEX);
  assert.equal(img.start, 0);
  assert.equal(img.end, 0x14);
  assert.deepEqual([...img.data.subarray(0x10, 0x14)], [1, 2, 3, 4]);
  assert.equal(img.data[0x14], 0xff);
  assert.deepEqual(pages(img, 128), [0]);
  assert.throws(
    () => parseHex(record(0x10, [1, 2, 3, 4]).slice(0, -2) + "00\n"),
    /checksum/,
  );
  assert.throws(() => parseHex(":00000001FF\n"), /no data/);
});

test("sketch upload writes, verifies and leaves program mode", async () => {
  const chip = optiboot();
  const link = fake(chip.device);
  const steps: string[] = [];
  await upload(link, parseHex(HEX), (s) => steps.push(s));
  assert.deepEqual([...chip.flash.subarray(0, 4)], [0x0c, 0x94, 0x34, 0x00]);
  assert.deepEqual(link.sent[0], [0x30, 0x20]);
  assert.deepEqual(link.sent.at(-1), [0x51, 0x20]);
  assert.ok(steps.includes("Writing") && steps.includes("Verifying"));
});

test("upload reports a silent bootloader and a failed verify", async () => {
  await assert.rejects(
    upload(
      fake(() => null),
      parseHex(HEX),
    ),
    /did not answer/,
  );
  // Flash that ignores writes: verify must catch it.
  const chip = optiboot();
  const broken = {
    ...chip,
    device: (c: number[]) => (c[0] === 0x64 ? [0x14, 0x10] : chip.device(c)),
  };
  await assert.rejects(
    upload(fake(broken.device), parseHex(HEX)),
    /Verify failed at 0x0/,
  );
});

test("burning a bootloader sets fuses in order and locks last", async () => {
  // ArduinoISP plus an ATmega328P behind it.
  const chip = optiboot();
  const fuses: Record<string, number> = {
    lock: 0xff,
    ext: 0xff,
    high: 0xff,
    low: 0xff,
  };
  const order: string[] = [];
  const isp = (c: number[]) => {
    if (c[0] === 0x42 || c[0] === 0x45) return [0x14, 0x10];
    if (c[0] !== 0x56) return chip.device(c);
    const [, a, b, cc, d] = c;
    let r = 0;
    if (a === 0x30) r = ATMEGA328P[cc];
    if (a === 0xac && b === 0x80) order.push("erase");
    const w: Record<number, string> = {
      0xe0: "lock",
      0xa4: "ext",
      0xa8: "high",
      0xa0: "low",
    };
    if (a === 0xac && w[b]) ((fuses[w[b]] = d), order.push(w[b]));
    if (a === 0x58 && b === 0) r = fuses.lock;
    if (a === 0x50 && b === 0x08) r = fuses.ext;
    if (a === 0x58 && b === 0x08) r = fuses.high;
    if (a === 0x50 && b === 0) r = fuses.low;
    return [0x14, r, 0x10];
  };
  const img = parseHex(
    hex(record(0x7e00, [0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77])),
  );
  await burnBootloader(fake(isp), img, {
    low: 0xff,
    high: 0xde,
    extended: 0xfd,
    unlock: 0x3f,
    lock: 0x0f,
  });
  assert.deepEqual(order, ["erase", "lock", "ext", "high", "low", "lock"]);
  assert.equal(fuses.high, 0xde);
  assert.equal(fuses.lock, 0x0f);
  assert.equal(chip.flash[0x7e00], 0x00);
  assert.equal(chip.flash[0x7e01], 0x11);
});

test("burning refuses when no target chip answers", async () => {
  const chip = optiboot();
  const isp = (c: number[]) =>
    c[0] === 0x42 || c[0] === 0x45
      ? [0x14, 0x10]
      : c[0] === 0x56
        ? [0x14, 0, 0x10]
        : chip.device(c);
  await assert.rejects(
    burnBootloader(fake(isp), parseHex(HEX), {
      low: 0xff,
      high: 0xde,
      extended: 0xfd,
      unlock: 0x3f,
      lock: 0x0f,
    }),
    /No target chip/,
  );
});

test("DFU download sends blocks, polls status and finishes with an empty block", async () => {
  const blocks: number[][] = [];
  let state = 2;
  // Configuration: config(9) + interface(9, class FE/01) + DFU functional(9, wTransferSize 64)
  const config = [
    9, 2, 27, 0, 1, 1, 0, 0x80, 50, 9, 4, 0, 0, 0, 0xfe, 1, 2, 0, 9, 0x21, 0x0b,
    0xff, 0, 64, 0, 0x10, 0x01,
  ];
  const dev = {
    configuration: {
      interfaces: [
        {
          interfaceNumber: 0,
          alternates: [{ interfaceClass: 0xfe, interfaceSubclass: 1 }],
        },
      ],
    },
    async open() {},
    async close() {},
    async selectConfiguration() {},
    async claimInterface() {},
    async releaseInterface() {},
    async selectAlternateInterface() {},
    async reset() {},
    async controlTransferIn(setup: USBControlTransferParameters, n: number) {
      if (setup.request === 6)
        return {
          status: "ok",
          data: new DataView(Uint8Array.from(config.slice(0, n)).buffer),
        };
      return {
        status: "ok",
        data: new DataView(Uint8Array.from([0, 0, 0, 0, state, 0]).buffer),
      };
    },
    async controlTransferOut(
      setup: USBControlTransferParameters,
      data?: Uint8Array,
    ) {
      if (setup.request === 1) {
        blocks.push([setup.value, data?.length ?? 0]);
        state = data?.length ? 5 : 8;
      }
      return { status: "ok", bytesWritten: data?.length ?? 0 };
    },
  } as unknown as Usb;
  await dfuDownload(dev, new Uint8Array(150).fill(7));
  assert.deepEqual(blocks, [
    [0, 64],
    [1, 64],
    [2, 22],
    [3, 0],
  ]);
  assert.equal(transferSize(new DataView(Uint8Array.from(config).buffer)), 64);
});

test("unzip reads stored and deflated entries", async () => {
  const entry = (name: string, data: Uint8Array, method: number) => ({
    name: Buffer.from(name),
    data,
    packed: method ? deflateRawSync(data) : data,
    method,
  });
  const files = [
    entry("a.bin", Uint8Array.from([1, 2, 3]), 0),
    entry("sketch.ino.merged.bin", new Uint8Array(4000).fill(9), 8),
  ];
  const parts: Buffer[] = [],
    central: Buffer[] = [];
  let off = 0;
  for (const f of files) {
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(f.method, 8);
    local.writeUInt32LE(f.packed.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(f.name.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(f.method, 10);
    c.writeUInt32LE(f.packed.length, 20);
    c.writeUInt32LE(f.data.length, 24);
    c.writeUInt16LE(f.name.length, 28);
    c.writeUInt32LE(off, 42);
    central.push(c, f.name);
    parts.push(local, f.name, Buffer.from(f.packed));
    off += 30 + f.name.length + f.packed.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(off, 16);
  const out = await unzip(new Uint8Array(Buffer.concat([...parts, cd, end])));
  assert.deepEqual([...out["a.bin"]], [1, 2, 3]);
  assert.equal(out["sketch.ino.merged.bin"].length, 4000);
  assert.equal(out["sketch.ino.merged.bin"][3999], 9);
});
