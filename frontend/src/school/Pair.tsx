import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { names, type Project } from "../model";
import { useLive } from "../stores/live";
import { isModule, modules } from "../simulator/catalog";
type Signal = { id: string; name: string; value: number };
type State = {
  ms: number;
  inputs: Signal[];
  readings: Signal[];
  serial: string;
};
function state(p: Project): State {
  const live = useLive.getState(),
    inputs: Signal[] = [],
    readings: Signal[] = [];
  for (const { id, data } of p.nodes) {
    const k = data.kind,
      name = (data.label || names[k]) + " · " + id;
    if (
      k === "pot" ||
      k === "lm75" ||
      (isModule(k) &&
        ["analog", "digital", "dht", "echo"].includes(modules[k][1]))
    )
      inputs.push({ id, name, value: data.value });
    if (id in live.values || id in live.parts)
      readings.push({ id, name, value: live.values[id] ?? live.parts[id] });
  }
  for (const id of live.outputs)
    readings.push({ id, name: id + " duty", value: live.values[id] });
  return { ms: live.ms, serial: live.serial.slice(-500), inputs, readings };
}
export function Pair({
  p,
  edit,
}: {
  p: Project;
  edit: (fn: (p: Project) => Project) => void;
}) {
  const [id, room] = useState(""),
    [host, own] = useState(false),
    [error, fail] = useState(""),
    [data, show] = useState<State>();
  const latest = useRef(p);
  latest.current = p;
  useEffect(() => {
    if (!id) return;
    let alive = true,
      timer = 0;
    async function poll() {
      try {
        if (host) {
          const frame = state(latest.current);
          const changes = await api<Record<string, number>>(
            "pair/" + id + "/sync",
            frame,
          );
          if (alive && Object.keys(changes).length)
            edit((project) => ({
              ...project,
              nodes: project.nodes.map((n) => {
                if (
                  !Object.hasOwn(changes, n.id) ||
                  !frame.inputs.some((x) => x.id === n.id)
                )
                  return n;
                const k = n.data.kind;
                let value = changes[n.id];
                if (k === "dht11" || k === "dht22") value = Math.min(50, value);
                if (isModule(k) && modules[k][1] === "digital")
                  value = value >= 50 ? 100 : 0;
                return { ...n, data: { ...n.data, value } };
              }),
            }));
        } else {
          const frame = await api<State>("pair/" + id);
          if (alive && frame.inputs) show(frame);
        }
        if (alive) timer = window.setTimeout(poll, 500);
      } catch {
        if (alive) {
          fail("Session unavailable or expired. Sign in and check the code.");
          room("");
        }
      }
    }
    void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
      if (host) void api("pair/" + id + "/end", {}).catch(() => {});
    };
  }, [host, id, edit]);
  if (!sessionStorage.getItem("iv.token"))
    return <>Sign in under Learn → Account before pairing.</>;
  if (!id)
    return (
      <span>
        {error}
        {"\n"}Run a circuit first. Hosting shares input names, values, output
        readings and recent serial text with signed-in code holders. They can
        adjust sensor levels. Leaving Pair ends the session.
        <button
          onClick={async () => {
            try {
              const r = await api<{ id: string }>("pair", {});
              own(true);
              room(r.id);
              fail("");
            } catch (e) {
              fail(String(e));
            }
          }}
        >
          Host live lab
        </button>
        <button
          onClick={() => {
            const key = prompt("Room code")?.trim();
            if (key && /^[a-f0-9-]{36}$/.test(key)) {
              own(false);
              show(undefined);
              room(key);
              fail("");
            } else if (key) fail("Invalid code");
          }}
        >
          Join live lab
        </button>
      </span>
    );
  return (
    <span>
      <button onClick={() => room("")}>Leave room</button>
      {host ? (
        <span>
          Room code · <code>{id}</code>
          {"\n"}Keep Pair open. Other participants can adjust{" "}
          {state(p).inputs.length} inputs.
        </span>
      ) : data ? (
        <span>
          Host at {(data.ms / 1000).toFixed(1)} s
          {data.inputs.map((x) => (
            <label key={x.id}>
              {x.name} · {x.value}
              <input
                type="range"
                aria-label={x.id}
                value={x.value}
                onChange={(e) => {
                  const value = +e.target.value;
                  show({
                    ...data,
                    inputs: data.inputs.map((i) =>
                      i.id === x.id ? { ...i, value } : i,
                    ),
                  });
                  void api("pair/" + id + "/input", {
                    part: x.id,
                    value,
                  }).catch((e) => fail(String(e)));
                }}
              />
            </label>
          ))}
          {data.readings.map((x) => (
            <span key={x.id} className="block">
              {x.name} · {x.value.toFixed(2)}
            </span>
          ))}
          {"\n"}
          {data.serial}
        </span>
      ) : (
        "Waiting for host…"
      )}
    </span>
  );
}
