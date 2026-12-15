// Intel HEX as produced by avr-gcc and the Arduino bootloader files.
export type Image = { data: Uint8Array; start: number; end: number };
export function parseHex(text: string, size = 0x8000): Image {
  const data = new Uint8Array(size).fill(0xff);
  let base = 0,
    start = Infinity,
    end = 0;
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (!/^:([0-9A-Fa-f]{2})+$/.test(line))
      throw Error(`HEX line ${i + 1} is malformed.`);
    const bytes = line
      .slice(1)
      .match(/../g)!
      .map((h) => parseInt(h, 16));
    const [count, hi, lo, type] = bytes;
    if (bytes.length !== count + 5)
      throw Error(`HEX line ${i + 1} has the wrong length.`);
    if (bytes.reduce((a, b) => a + b, 0) & 0xff)
      throw Error(`HEX line ${i + 1} fails its checksum.`);
    const payload = bytes.slice(4, 4 + count);
    if (type === 0) {
      const at = base + ((hi << 8) | lo);
      if (at + count > size) throw Error("Program does not fit in flash.");
      data.set(payload, at);
      start = Math.min(start, at);
      end = Math.max(end, at + count);
    } else if (type === 1) break;
    else if (type === 2) base = ((payload[0] << 8) | payload[1]) << 4;
    else if (type === 4) base = ((payload[0] << 8) | payload[1]) << 16;
  }
  if (start === Infinity) throw Error("HEX file has no data.");
  return { data, start, end };
}
// Pages that hold at least one programmed byte, in address order.
export function pages(img: Image, size: number) {
  const out: number[] = [];
  for (let a = img.start - (img.start % size); a < img.end; a += size)
    if (img.data.subarray(a, a + size).some((b) => b !== 0xff)) out.push(a);
  return out;
}
