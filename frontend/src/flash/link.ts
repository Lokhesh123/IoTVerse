// A byte pipe to a board. The protocols in this folder talk to a Link, so
// they run the same against Web Serial in the browser and against simulated
// bootloaders in the tests.
export interface Link {
  write(bytes: Uint8Array | number[]): Promise<void>;
  // Resolves with exactly n bytes or rejects after timeout ms.
  read(n: number, timeout?: number): Promise<Uint8Array>;
  // Throws away anything already received.
  drain(): void;
  // DTR and RTS. Optional: an in-memory link has no wires.
  signals?(dtr: boolean, rts: boolean): Promise<void>;
}
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export class Timeout extends Error {}

// Web Serial implementation. One background reader fills a queue that read()
// takes from, so a slow consumer never loses bytes.
export class SerialLink implements Link {
  private queue: number[] = [];
  private waiters: (() => void)[] = [];
  private reader?: ReadableStreamDefaultReader<Uint8Array>;
  private pump?: Promise<void>;
  closed = false;
  constructor(public port: SerialPort) {}
  static supported() {
    return typeof navigator !== "undefined" && "serial" in navigator;
  }
  async open(baudRate: number) {
    await this.port.open({ baudRate, bufferSize: 4096 });
    this.closed = false;
    this.pump = this.loop();
  }
  private async loop() {
    while (!this.closed && this.port.readable) {
      this.reader = this.port.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await this.reader.read();
          if (done) break;
          for (const b of value) this.queue.push(b);
          this.waiters.splice(0).forEach((w) => w());
        }
      } catch {
        // A framing error or a cancel ends this reader; the loop retries
        // unless the link was closed.
      } finally {
        this.reader.releaseLock();
      }
    }
  }
  async write(bytes: Uint8Array | number[]) {
    const w = this.port.writable!.getWriter();
    try {
      await w.write(
        bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes),
      );
    } finally {
      w.releaseLock();
    }
  }
  async read(n: number, timeout = 1000) {
    const end = Date.now() + timeout;
    while (this.queue.length < n) {
      const left = end - Date.now();
      if (left <= 0) throw new Timeout("No reply from the board.");
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, left);
        this.waiters.push(() => (clearTimeout(t), resolve()));
      });
    }
    return Uint8Array.from(this.queue.splice(0, n));
  }
  drain() {
    this.queue = [];
  }
  async signals(dtr: boolean, rts: boolean) {
    await this.port.setSignals({ dataTerminalReady: dtr, requestToSend: rts });
  }
  async close() {
    this.closed = true;
    try {
      await this.reader?.cancel();
    } catch {
      /* already gone */
    }
    await this.pump?.catch(() => {});
    try {
      await this.port.close();
    } catch {
      /* already closed */
    }
  }
}
