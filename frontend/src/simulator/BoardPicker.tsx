import { useConfig } from "../school/config";
import { labs } from "./boardLabs";
import { useEffect, useMemo, useState } from "react";
import { boards, keys, matchBoard, type BoardKey } from "./boards";
const families = [...new Set(keys.map((k) => boards[k].family))];
export function BoardPicker({
  active,
  query,
  replace,
  choose,
  blink,
}: {
  active?: BoardKey;
  query: string;
  replace: boolean;
  choose: (k: BoardKey) => void;
  blink: (k: BoardKey, lab?: string) => void;
}) {
  const config = useConfig((s) => s.components);
  const [family, setFamily] = useState("");
  const [selected, setSelected] = useState<BoardKey>(active ?? "board_esp32");
  useEffect(() => {
    if (active) setSelected(active);
  }, [active]);
  const matches = useMemo(
    () =>
      keys.filter(
        (k) =>
          !config[k]?.hidden &&
          (!family || boards[k].family === family) &&
          (matchBoard(k, query) ||
            config[k]?.label.toLowerCase().includes(query.toLowerCase())),
      ),
    [family, query, config],
  );
  const k = matches.includes(selected) ? selected : matches[0];
  const options = useMemo(
    () =>
      matches.map((id) => (
        <option key={id} value={id}>
          {config[id]?.label || boards[id].name}
        </option>
      )),
    [matches, config],
  );
  return (
    <section className="boardPicker">
      <strong>ESP32 &amp; R4 · {matches.length}</strong>
      <select
        aria-label="Board family"
        value={family}
        onChange={(e) => {
          const f = e.target.value;
          setFamily(f);
          const generic = keys.find(
            (k) => boards[k].family === f && boards[k].id === boards[k].chip,
          );
          if (generic) setSelected(generic);
        }}
      >
        <option value="">All families</option>
        {families.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
      {k ? (
        <>
          <select
            aria-label="Board model"
            value={k}
            onChange={(e) => setSelected(e.target.value as BoardKey)}
          >
            {options}
          </select>
          <small>
            {boards[k].name} · Schematic GPIO
            <br />
            {[
              boards[k].native ? "Native build" : "Canvas only",
              boards[k].wifi && "WiFi",
              boards[k].ble && "BLE",
              boards[k].classic && "Classic BT",
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
          <button className="primary" onClick={() => choose(k)}>
            {replace ? "Replace board" : "Add board"}
          </button>
          <button onClick={() => blink(k)}>Open Blink lab</button>
          <select
            aria-label="Open board lab"
            value=""
            onChange={(e) => {
              if (e.target.value) blink(k, e.target.value);
            }}
          >
            <option value="">More examples…</option>
            {labs(k)
              .slice(1)
              .map((name) => (
                <option key={name}>{name}</option>
              ))}
          </select>
        </>
      ) : (
        <small>No models match</small>
      )}
    </section>
  );
}
