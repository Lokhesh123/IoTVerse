import { useState } from "react";
import type { Wireless, Peer } from "./engine/radio";
export function PeerPanel({
  radio: r,
  send,
}: {
  radio?: Wireless;
  send: (p: Peer) => void;
}) {
  const [data, set] = useState("1");
  const [id, setId] = useState("123"),
    [hex, setHex] = useState("01");
  const valid =
    /^[0-7]?[a-f0-9]{1,2}$/i.test(id) && /^(?:[a-f0-9]{2} *){1,8}$/i.test(hex);
  const can = r?.bitrate ? (
    <span className="block">
      Virtual CAN · {r.bitrate} kbit/s · TX {r.lastFrame || "—"}
      <span className="sendrow">
        <input
          aria-label="CAN ID hex"
          value={id}
          onChange={(e) => setId(e.target.value)}
          maxLength={3}
        />
        <input
          aria-label="CAN bytes hex"
          value={hex}
          onChange={(e) => setHex(e.target.value)}
          maxLength={23}
        />
        <button
          disabled={!valid}
          onClick={() =>
            send({
              can: {
                id: parseInt(id, 16),
                data: hex
                  .replaceAll(" ", "")
                  .match(/../g)!
                  .map((n) => parseInt(n, 16)),
              },
            })
          }
        >
          Send CAN
        </button>
      </span>
    </span>
  ) : null;
  if (!r?.advertising && can) return can;
  if (!r?.advertising)
    return (
      <span className="netcard">
        Virtual Bluetooth · waiting for sketch to advertise
      </span>
    );
  return (
    <span className="block">
      {can}
      <b>
        {r.classic ? "Bluetooth Serial" : "Bluetooth LE"} · {r.name}
      </b>
      {"\n"}
      {!r.classic && (
        <span>
          Service {r.service} · Characteristic {r.characteristic}
          {r.flags & 2 && r.connected ? " · Value " + r.byte : ""}
          {"\n"}
        </span>
      )}
      <button onClick={() => send({ connect: !r.connected })}>
        {r.connected ? "Disconnect peer" : "Connect peer"}
      </button>
      {r.connected && (r.classic || !!(r.flags & 12)) && (
        <span className="sendrow">
          <input
            aria-label="Bluetooth data"
            value={data}
            onChange={(e) => set(e.target.value)}
            maxLength={r.classic ? 128 : 3}
          />
          <button
            disabled={!r.classic && (!/^\d+$/.test(data) || +data > 255)}
            onClick={() => send({ data })}
          >
            {r.classic ? "Send line" : "Write byte"}
          </button>
        </span>
      )}
      {"\n"}Received · {r.output || "Waiting…"}
      {"\n"}
    </span>
  );
}
