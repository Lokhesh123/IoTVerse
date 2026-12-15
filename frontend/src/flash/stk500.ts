// STK500 version 1, the protocol avrdude's "arduino" and "stk500v1"
// programmers speak. The same commands reach two different things:
//  * the bootloader on an Uno or Nano (optiboot or the old ATmegaBOOT), to
//    upload a sketch over USB serial;
//  * the ArduinoISP sketch on a second board, which forwards them over SPI to
//    a target chip, to burn the bootloader and fuses.
import { sleep, Timeout, type Link } from "./link";
import { pages, type Image } from "./hex";

const SYNC = 0x30,
  EOP = 0x20,
  INSYNC = 0x14,
  OK = 0x10,
  SET_DEVICE = 0x42,
  SET_DEVICE_EXT = 0x45,
  ENTER = 0x50,
  LEAVE = 0x51,
  ADDRESS = 0x55,
  UNIVERSAL = 0x56,
  PROGRAM = 0x64,
  READ = 0x74,
  SIGNATURE = 0x75;
export const ATMEGA328P = [0x1e, 0x95, 0x0f];
export const PAGE = 128;
export type Progress = (stage: string, done: number, total: number) => void;

export class Stk500 {
  constructor(
    private link: Link,
    private wait = 1000,
  ) {}
  // Sends a command and returns the bytes between INSYNC and OK.
  async command(bytes: number[], reply = 0) {
    await this.link.write([...bytes, EOP]);
    const head = await this.link.read(1, this.wait);
    if (head[0] !== INSYNC)
      throw Error(
        `Out of sync: got 0x${head[0].toString(16)} for command 0x${bytes[0].toString(16)}.`,
      );
    const body = reply
      ? await this.link.read(reply, this.wait)
      : new Uint8Array();
    const tail = await this.link.read(1, this.wait);
    if (tail[0] !== OK)
      throw Error(`Board refused command 0x${bytes[0].toString(16)}.`);
    return body;
  }
  async sync(tries = 10) {
    for (let i = 0; i < tries; i++) {
      this.link.drain();
      try {
        await this.link.write([SYNC, EOP]);
        const r = await this.link.read(2, 300);
        if (r[0] === INSYNC && r[1] === OK) {
          // Bootloaders answer every queued sync; let the extras arrive and go.
          await sleep(50);
          this.link.drain();
          return true;
        }
      } catch (e) {
        if (!(e instanceof Timeout)) throw e;
      }
    }
    return false;
  }
  signature() {
    return this.command([SIGNATURE], 3);
  }
  enter() {
    return this.command([ENTER]);
  }
  leave() {
    return this.command([LEAVE]);
  }
  universal(a: number, b: number, c: number, d: number) {
    return this.command([UNIVERSAL, a, b, c, d], 1).then((r) => r[0]);
  }
  // Word address, little endian.
  address(byte: number) {
    const w = byte >> 1;
    return this.command([ADDRESS, w & 0xff, (w >> 8) & 0xff]);
  }
  async program(at: number, data: Uint8Array) {
    await this.address(at);
    await this.command([
      PROGRAM,
      data.length >> 8,
      data.length & 0xff,
      0x46,
      ...data,
    ]);
  }
  async readPage(at: number, size: number) {
    await this.address(at);
    return this.command([READ, size >> 8, size & 0xff, 0x46], size);
  }
  async writeImage(img: Image, progress?: Progress, verify = true) {
    const list = pages(img, PAGE);
    for (const [i, at] of list.entries()) {
      await this.program(at, img.data.subarray(at, at + PAGE));
      progress?.("Writing", i + 1, list.length);
    }
    if (!verify) return;
    for (const [i, at] of list.entries()) {
      const got = await this.readPage(at, PAGE);
      const want = img.data.subarray(at, at + PAGE);
      const bad = got.findIndex((b, j) => b !== want[j]);
      if (bad >= 0)
        throw Error(
          `Verify failed at 0x${(at + bad).toString(16)}: wrote 0x${want[bad].toString(16)}, read 0x${got[bad].toString(16)}.`,
        );
      progress?.("Verifying", i + 1, list.length);
    }
  }
}

// Auto-reset: the Arduino's DTR line is capacitively coupled to RESET, so a
// low pulse restarts the chip into its bootloader for about a second.
export async function reset(link: Link) {
  if (!link.signals) return;
  await link.signals(false, false);
  await sleep(250);
  await link.signals(true, true);
  await sleep(50);
}

// Uploads a sketch through the serial bootloader of an Uno or Nano.
export async function upload(
  link: Link,
  img: Image,
  progress?: Progress,
  log: (s: string) => void = () => {},
) {
  if (img.end > 0x7e00) throw Error("Sketch overlaps the bootloader.");
  const p = new Stk500(link);
  await reset(link);
  if (!(await p.sync())) throw new Timeout("The bootloader did not answer.");
  log("Bootloader in sync.");
  const sig = await p.signature().catch(() => null);
  if (sig) {
    log(
      "Signature " +
        [...sig].map((b) => b.toString(16).padStart(2, "0")).join(" "),
    );
    if (sig.some((b, i) => b !== ATMEGA328P[i]))
      throw Error("This is not an ATmega328P board.");
  }
  await p.enter();
  await p.writeImage(img, progress);
  await p.leave();
  log(`Wrote and verified ${pages(img, PAGE).length * PAGE} bytes.`);
}

// ---- Arduino as ISP --------------------------------------------------------
export type Fuses = {
  low: number;
  high: number;
  extended: number;
  unlock: number;
  lock: number;
};
// SET_DEVICE parameters for the ATmega328P, as in avrdude.conf.
const DEVICE = [
  0x86,
  0,
  0,
  1,
  1,
  1,
  1,
  3,
  0xff,
  0xff,
  0xff,
  0xff,
  0x00,
  PAGE,
  0x04,
  0x00,
  0x00,
  0x00,
  0x80,
  0x00,
];

export async function burnBootloader(
  link: Link,
  img: Image,
  fuses: Fuses,
  progress?: Progress,
  log: (s: string) => void = () => {},
) {
  const p = new Stk500(link, 2000);
  // Opening the port resets the programmer board; ArduinoISP needs to boot.
  await reset(link);
  await sleep(1800);
  if (!(await p.sync(15)))
    throw new Timeout(
      "The ArduinoISP programmer did not answer. Upload File → Examples → ArduinoISP to it first.",
    );
  log("Programmer in sync.");
  await p.command([SET_DEVICE, ...DEVICE]);
  await p.command([SET_DEVICE_EXT, 5, 4, 0xd7, 0xc2, 0]);
  await p.enter();
  const sig = [0, 1, 2].map(() => 0);
  for (let i = 0; i < 3; i++) sig[i] = await p.universal(0x30, 0, i, 0);
  log(
    "Target signature " +
      sig.map((b) => b.toString(16).padStart(2, "0")).join(" "),
  );
  if (sig.every((b) => b === 0) || sig.every((b) => b === 0xff))
    throw Error(
      "No target chip answered. Check the wiring: D13→SCK, D12→MISO, D11→MOSI, D10→RESET, 5V and GND.",
    );
  if (sig.some((b, i) => b !== ATMEGA328P[i]))
    throw Error("Target is not an ATmega328P.");
  progress?.("Erasing", 0, 1);
  await p.universal(0xac, 0x80, 0, 0);
  await sleep(20);
  // Same order as the IDE: unlock, fuses, bootloader, lock.
  const steps: [string, number[], number[], number][] = [
    ["lock", [0xac, 0xe0, 0, fuses.unlock], [0x58, 0, 0, 0], 0x3f],
    ["extended", [0xac, 0xa4, 0, fuses.extended], [0x50, 0x08, 0, 0], 0x07],
    ["high", [0xac, 0xa8, 0, fuses.high], [0x58, 0x08, 0, 0], 0xff],
    ["low", [0xac, 0xa0, 0, fuses.low], [0x50, 0, 0, 0], 0xff],
  ];
  for (const [name, write, read, mask] of steps) {
    await p.universal(...(write as [number, number, number, number]));
    await sleep(10);
    const got = await p.universal(
      ...(read as [number, number, number, number]),
    );
    if ((got & mask) !== (write[3] & mask))
      throw Error(
        `The ${name} fuse reads 0x${got.toString(16)} after writing 0x${write[3].toString(16)}.`,
      );
    log(`${name} fuse 0x${write[3].toString(16)} OK`);
  }
  await p.writeImage(img, progress);
  await p.universal(0xac, 0xe0, 0, fuses.lock);
  await sleep(10);
  log(`Lock 0x${fuses.lock.toString(16)} set.`);
  await p.leave();
}
