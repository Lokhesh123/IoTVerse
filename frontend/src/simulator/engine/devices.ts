// Models of the chips that hang off the Uno's buses. Each one answers the
// protocol its real counterpart answers, so a sketch drives them with the
// ordinary Wire, SPI and Servo libraries and nothing here is a stub standing in
// for a datasheet.
export interface Bus {
  address: number;
  start(write: boolean): void;
  write(byte: number): boolean;
  read(): number;
  stop(): void;
}
// LM75 temperature sensor. Register 0 returns an 11-bit reading in steps of
// 0.125 degrees, left aligned in two bytes, most significant first.
export const LM75 = 0x48;
export function lm75(celsius: () => number): Bus {
  let pointer = 0,
    half = 0;
  return {
    address: LM75,
    start() {
      half = 0;
    },
    write(byte) {
      pointer = byte & 7;
      return true;
    },
    read() {
      if (pointer !== 0) return 0;
      const word = ((Math.round(celsius() / 0.125) & 0x7ff) << 5) & 0xffff;
      return half++ === 0 ? word >> 8 : word & 0xff;
    },
    stop() {},
  };
}
// SSD1306 128x64 OLED. Adafruit_SSD1306 sets a column and page window, then
// streams the whole 1024-byte frame; page addressing is honoured too.
export const SSD1306 = 0x3c;
const argc = (c: number) =>
  c === 0x21 || c === 0x22
    ? 2
    : [0x81, 0xa8, 0xd3, 0xd5, 0xd9, 0xda, 0xdb, 0x20, 0x8d].includes(c)
      ? 1
      : 0;
export type Screen = Bus & { ram: Uint8Array; lit: () => boolean };
export function ssd1306(): Screen {
  const ram = new Uint8Array(1024);
  let stream = -1,
    command = 0,
    need = 0,
    args: number[] = [];
  let colFrom = 0,
    colTo = 127,
    pageFrom = 0,
    pageTo = 7,
    col = 0,
    page = 0,
    on = false;
  function apply(c: number, a: number[]) {
    if (c === 0x21) {
      colFrom = a[0] & 127;
      colTo = a[1] & 127;
      col = colFrom;
    } else if (c === 0x22) {
      pageFrom = a[0] & 7;
      pageTo = a[1] & 7;
      page = pageFrom;
    } else if (c >= 0xb0 && c <= 0xb7) page = c & 7;
    else if (c <= 0x0f) col = (col & 0xf0) | c;
    else if (c >= 0x10 && c <= 0x1f) col = (col & 0x0f) | ((c & 15) << 4);
    else if (c === 0xae) on = false;
    else if (c === 0xaf) on = true;
  }
  return {
    address: SSD1306,
    ram,
    lit: () => on,
    start() {
      stream = -1;
    },
    write(byte) {
      if (stream < 0) {
        stream = byte === 0x40 ? 0x40 : 0;
        return true;
      }
      if (stream === 0x40) {
        ram[(page & 7) * 128 + (col & 127)] = byte;
        if (++col > colTo) {
          col = colFrom;
          page = page >= pageTo ? pageFrom : page + 1;
        }
        return true;
      }
      if (need > 0) {
        args.push(byte);
        if (--need === 0) apply(command, args);
        return true;
      }
      command = byte;
      args = [];
      need = argc(byte);
      if (need === 0) apply(byte, []);
      return true;
    },
    read: () => 0,
    stop() {},
  };
}
// MAX7219 8x8 matrix driver. Each transfer while chip select is low is a
// register byte followed by a data byte, latched when select rises.
export type Matrix = {
  rows: Uint8Array;
  select(low: boolean): void;
  transfer(byte: number): number;
  lit: () => boolean;
};
export function max7219(): Matrix {
  const rows = new Uint8Array(8);
  let word: number[] = [],
    on = false,
    bright = 15;
  return {
    rows,
    lit: () => on && bright > 0,
    select(low) {
      if (low) word = [];
      else {
        for (let i = 0; i + 1 < word.length; i += 2) {
          const [reg, data] = [word[i] & 15, word[i + 1]];
          if (reg >= 1 && reg <= 8) rows[reg - 1] = data;
          if (reg === 0x0a) bright = data & 15;
          if (reg === 0x0c) on = (data & 1) === 1;
          if (reg === 0x0f && (data & 1) === 1) rows.fill(0xff);
        }
        word = [];
      }
    },
    transfer(byte) {
      if (word.length < 64) word.push(byte);
      return 0;
    },
  };
}
