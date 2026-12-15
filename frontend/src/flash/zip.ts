// Reads the firmware archive the native ESP32 and R4 builds return: a plain
// zip with stored or deflated entries.
export async function unzip(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
    if (v.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) throw Error("Firmware archive is not a zip file.");
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  const files: Record<string, Uint8Array> = {};
  for (let i = 0; i < count; i++) {
    if (v.getUint32(at, true) !== 0x02014b50)
      throw Error("Damaged firmware archive.");
    const method = v.getUint16(at + 10, true),
      packed = v.getUint32(at + 20, true),
      nameLen = v.getUint16(at + 28, true),
      extra = v.getUint16(at + 30, true),
      note = v.getUint16(at + 32, true),
      local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(
      bytes.subarray(at + 46, at + 46 + nameLen),
    );
    const start =
      local +
      30 +
      v.getUint16(local + 26, true) +
      v.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + packed);
    if (method === 0) files[name] = raw.slice();
    else if (method === 8) {
      const stream = new Blob([raw.slice() as Uint8Array<ArrayBuffer>])
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
      files[name] = new Uint8Array(await new Response(stream).arrayBuffer());
    } else throw Error(`Unsupported compression in ${name}.`);
    at += 46 + nameLen + extra + note;
  }
  return files;
}
