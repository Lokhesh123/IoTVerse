// The contract between the IoTVerse Arduino library and the browser bridge.
// Both run over the one UART the board has, so console text and framed messages
// share the stream. A frame is STX, a type letter, SEP-separated fields and LF.
// shared/protocol.md is the written contract; tests assert the C++ side agrees.
export const STX = "\x02",
  SEP = "\x1f",
  END = "\n";
export const ROOT = "iotverse";
export const LIMIT = 192;
// A frame travelling to the board has to fit the 64-byte ring buffer that the
// Arduino core drains only when the sketch calls IoT.loop(), so cap it short of
// that. Four of the 64 bytes are STX, type, one SEP and LF.
export const INBOUND = { topic: 31, payload: 28 };
export type Frame = { type: string; fields: string[] };
export const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, " ");
export const encode = (type: string, ...fields: string[]) =>
  STX + type + fields.map((f) => SEP + clean(f)).join("") + END;
export const message = (topic: string, payload: string) =>
  encode(
    "M",
    clean(topic).slice(0, INBOUND.topic),
    clean(payload).slice(0, INBOUND.payload),
  );
export function device(name: string) {
  const id = clean(name)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return id || "board";
}
export const full = (board: string, leaf: string) =>
  ROOT + "/" + board + "/" + leaf;
export const leaf = (board: string, topic: string) =>
  topic.startsWith(full(board, ""))
    ? topic.slice(full(board, "").length)
    : topic;
// Splits one UART stream into console text and frames. Stateful: a frame may
// arrive a byte at a time and straddle any number of calls.
export function reader() {
  let hold = "";
  return (chunk: string) => {
    const frames: Frame[] = [];
    let text = "";
    hold += chunk;
    for (;;) {
      const start = hold.indexOf(STX);
      if (start < 0) {
        text += hold;
        hold = "";
        break;
      }
      text += hold.slice(0, start);
      hold = hold.slice(start);
      const stop = hold.indexOf(END);
      if (stop < 0) {
        // Never let an unterminated frame grow without bound: give the STX back
        // to the console and keep scanning after it.
        if (hold.length > LIMIT) {
          text += hold[0];
          hold = hold.slice(1);
          continue;
        }
        break;
      }
      const [type, ...fields] = hold.slice(1, stop).split(SEP);
      hold = hold.slice(stop + 1);
      if (type.length === 1) frames.push({ type, fields });
    }
    return { text, frames };
  };
}
