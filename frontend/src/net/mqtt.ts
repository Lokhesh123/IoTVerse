// Minimal MQTT 3.1.1 client, QoS 0 only, over WebSocket. Runs unchanged in the
// browser and in Node 22, so the app and the tests speak to the broker the same
// way. QoS, retain, wills and sessions are outside Phase 2.
export type Message = { topic: string; payload: string };
export type Client = {
  publish(topic: string, payload: string): void;
  subscribe(filter: string): void;
  close(): void;
};
const encoder = new TextEncoder(),
  decoder = new TextDecoder();
function varint(n: number) {
  const out: number[] = [];
  do {
    const b = n % 128;
    n = Math.floor(n / 128);
    out.push(n > 0 ? b | 128 : b);
  } while (n > 0);
  return out;
}
function text(s: string) {
  const b = encoder.encode(s);
  if (b.length > 65535) throw Error("MQTT string exceeds 65535 bytes.");
  return [b.length >> 8, b.length & 255, ...b];
}
function packet(type: number, flags: number, body: number[]) {
  return new Uint8Array([(type << 4) | flags, ...varint(body.length), ...body]);
}
export function url(path = "/mqtt") {
  const base = new URL(path, location.href);
  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  return base.href;
}
export function connect(
  address: string,
  {
    id = "iotverse-" + Math.random().toString(36).slice(2, 10),
    onMessage,
    onStatus,
  }: {
    id?: string;
    onMessage?: (m: Message) => void;
    onStatus?: (up: boolean, detail: string) => void;
  } = {},
): Client {
  const socket = new WebSocket(address, "mqtt");
  socket.binaryType = "arraybuffer";
  let live = false,
    closed = false,
    ping = 0,
    rest = new Uint8Array(0),
    nextId = 1;
  const queue: Uint8Array[] = [];
  function send(data: Uint8Array) {
    if (closed) return;
    if (live && socket.readyState === WebSocket.OPEN) socket.send(data);
    else if (queue.length < 256) queue.push(data);
  }
  function down(detail: string) {
    const was = live || !closed;
    live = false;
    clearInterval(ping);
    if (was) onStatus?.(false, detail);
  }
  function handle(type: number, flags: number, body: Uint8Array) {
    if (type === 2) {
      if (body[1] !== 0) {
        down("Broker refused the connection, code " + body[1] + ".");
        socket.close();
        return;
      }
      live = true;
      onStatus?.(true, "Connected to the broker.");
      for (const data of queue.splice(0)) socket.send(data);
      ping = setInterval(
        () =>
          socket.readyState === WebSocket.OPEN &&
          socket.send(packet(12, 0, [])),
        30000,
      ) as unknown as number;
    }
    if (type === 3) {
      const size = (body[0] << 8) | body[1];
      let at = 2 + size;
      const topic = decoder.decode(body.subarray(2, at));
      if (((flags >> 1) & 3) > 0) at += 2;
      onMessage?.({ topic, payload: decoder.decode(body.subarray(at)) });
    }
  }
  socket.onmessage = (event) => {
    const chunk = new Uint8Array(event.data as ArrayBuffer);
    const merged = new Uint8Array(rest.length + chunk.length);
    merged.set(rest);
    merged.set(chunk, rest.length);
    rest = merged;
    for (;;) {
      let size = 0,
        shift = 1,
        at = 1;
      for (;;) {
        if (at >= rest.length || at > 4) return;
        const b = rest[at++];
        size += (b & 127) * shift;
        shift *= 128;
        if (!(b & 128)) break;
      }
      if (rest.length < at + size) return;
      handle(rest[0] >> 4, rest[0] & 15, rest.subarray(at, at + size));
      rest = rest.slice(at + size);
    }
  };
  socket.onopen = () =>
    socket.send(
      packet(1, 0, [...text("MQTT"), 4, 2, 0, 60, ...text(id.slice(0, 23))]),
    );
  socket.onclose = () => down("Broker connection closed.");
  socket.onerror = () => down("Broker unreachable. Check the mqtt service.");
  return {
    publish: (topic, payload) =>
      send(packet(3, 0, [...text(topic), ...encoder.encode(payload)])),
    subscribe: (filter) =>
      send(
        packet(8, 2, [(nextId >> 8) & 255, nextId++ & 255, ...text(filter), 0]),
      ),
    close() {
      if (closed) return;
      closed = true;
      clearInterval(ping);
      if (socket.readyState === WebSocket.OPEN) socket.send(packet(14, 0, []));
      socket.close();
      live = false;
    },
  };
}
