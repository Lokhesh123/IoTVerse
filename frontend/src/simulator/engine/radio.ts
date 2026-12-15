import { boards, type BoardKey } from "../boards";
import type { Frame } from "./uno";
export type Peer = {
  can?: { id: number; data: number[] };
  connect?: boolean;
  data?: string;
};
export function radio(k: BoardKey, memory: () => WebAssembly.Memory) {
  const profile = boards[k],
    decoder = new TextDecoder(),
    encoder = new TextEncoder();
  const tx: number[] = [],
    rx: { id: number; data: number[] }[] = [];
  const state = {
    bitrate: 0,
    lastFrame: "",
    wifi: false,
    broker: false,
    advertising: false,
    connected: false,
    name: "",
    service: "",
    characteristic: "",
    flags: 0,
    classic: false,
    output: "",
    byte: 0,
  };
  const frames: Frame["frames"] = [],
    inbox: [string, string][] = [],
    stream: number[] = [];
  let host = "",
    port = 0,
    online = false,
    written = false;
  function read(address: number) {
    const bytes = new Uint8Array(
      memory().buffer,
      address,
      Math.min(512, memory().buffer.byteLength - address),
    );
    const end = bytes.indexOf(0);
    if (end < 0) throw Error("Radio strings must be shorter than 512 bytes");
    return decoder.decode(bytes.subarray(0, end));
  }
  function send_text(op: number, p: number, q: number) {
    const a = read(p),
      b = read(q);
    switch (op) {
      case 1:
        state.wifi = profile.wifi && a === "IoTVerse" && !b;
        state.broker = false;
        return state.wifi ? 3 : 6;
      case 2:
        host = a;
        break;
      case 3:
        state.broker =
          state.wifi && online && host === "mqtt" && port === 1883 && !!a;
        if (state.broker) frames.push({ type: "R", fields: [a] });
        return Number(state.broker);
      case 4:
      case 5:
        if (
          !state.broker ||
          !a ||
          frames.length >= 64 ||
          a.length > 128 ||
          b.length > 256 ||
          /[+#]/.test(a)
        )
          return 0;
        frames.push({ type: op === 4 ? "P" : "S", fields: [a, b] });
        return 1;
      case 6:
        state.name = a;
        break;
      case 7:
        state.service = a;
        state.characteristic = b;
        break;
      case 8:
        state.service = a;
        break;
      case 9:
        if (!profile.classic) return 0;
        state.classic = true;
        state.name = a;
        state.advertising = true;
        return 1;
    }
    return 0;
  }
  function io(op: number, n: number, x: number) {
    switch (op) {
      case 40:
        return Number(profile.renesas);
      case 41:
        if (!profile.renesas) return 0;
        state.bitrate = n;
        return 1;
      case 42:
        if (n >= 0 && n < 8) tx[n] = x & 255;
        return 1;
      case 43:
        if (!state.bitrate) return -1;
        state.lastFrame =
          n.toString(16).toUpperCase() +
          " · " +
          tx
            .slice(0, x)
            .map((v) => v.toString(16).padStart(2, "0").toUpperCase())
            .join(" ");
        return 1;
      case 44:
        return rx.length;
      case 45:
        return rx[0]?.id ?? 0;
      case 46:
        return rx[0]?.data.length ?? 0;
      case 47:
        return rx[0]?.data[n] ?? 0;
      case 48:
        rx.shift();
        return 1;
      case 20:
        return state.wifi ? 3 : 6;
      case 21:
        state.wifi = false;
        state.broker = false;
        return 1;
      case 22:
        port = n;
        break;
      case 23:
        return Number(state.broker);
      case 30: {
        const changed = written;
        written = false;
        return Number(changed);
      }
      case 31:
        return state.byte;
      case 32:
        state.byte = n & 255;
        if (state.connected && state.flags & 16)
          state.output = (state.output + state.byte + " ").slice(-256);
        return 1;
      case 33:
        state.flags = n;
        break;
      case 34:
        return Number(state.connected);
      case 35:
        return Number(profile.ble);
      case 36:
        state.advertising =
          profile.ble && !!state.service && !!state.characteristic;
        return Number(state.advertising);
      case 37:
        return stream.length;
      case 38:
        return stream.shift() ?? -1;
      case 39:
        if (!state.connected) return 0;
        state.output = (state.output + String.fromCharCode(n & 255)).slice(
          -256,
        );
        return 1;
    }
    return 0;
  }
  function peer({ connect, data, can }: Peer) {
    if (
      can &&
      state.bitrate &&
      rx.length < 32 &&
      can.data.length <= 8 &&
      can.id <= 2047
    )
      rx.push(can);
    if (!state.advertising) return;
    if (connect !== undefined) state.connected = connect;
    if (!state.connected || data === undefined) return;
    if (state.classic)
      stream.push(
        ...encoder
          .encode(data + "\n")
          .slice(0, Math.max(0, 512 - stream.length)),
      );
    else if (state.flags & 12 && /^\d{1,3}$/.test(data) && +data <= 255) {
      state.byte = +data;
      written = true;
    }
  }
  function receive(op: number, ptr: number, cap: number) {
    if (!inbox.length || cap <= 0) return 0;
    const bytes = encoder
      .encode(op === 1 ? inbox[0][0] : inbox.shift()![1])
      .slice(0, cap - 1);
    const out = new Uint8Array(memory().buffer, ptr, bytes.length + 1);
    out.set(bytes);
    out[bytes.length] = 0;
    return bytes.length;
  }
  return {
    io,
    send_text,
    receive,
    peer,
    link: (up = true) => {
      online = up;
      if (!up) state.broker = false;
    },
    deliver: (topic: string, payload: string) => {
      if (state.broker && inbox.length < 32) inbox.push([topic, payload]);
    },
    snapshot: () => ({ frames: frames.splice(0), wireless: { ...state } }),
  };
}
export type Wireless = ReturnType<
  ReturnType<typeof radio>["snapshot"]
>["wireless"];
