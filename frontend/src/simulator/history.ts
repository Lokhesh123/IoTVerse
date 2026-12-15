import { useEffect, useRef, useState } from "react";
import type { Project } from "../model";
type Circuit = Pick<Project, "nodes" | "edges">;
function snapshot(p: Project): Circuit {
  return {
    nodes: p.nodes.map(({ id, type, data, position }) => ({
      id,
      type,
      data: data.kind === "button" ? { ...data, value: 0 } : data,
      position,
    })),
    edges: p.edges.map(({ selected, ...e }) => e),
  };
}
export function useHistory(
  p: Project,
  edit: (fn: (p: Project) => Project) => void,
) {
  const steps = useRef([snapshot(p)]),
    index = useRef(0);
  const [, update] = useState(0);
  useEffect(() => {
    if (p.nodes.some((n) => n.dragging)) return;
    const next = snapshot(p);
    if (JSON.stringify(steps.current[index.current]) === JSON.stringify(next))
      return;
    steps.current.splice(index.current + 1, Infinity, next);
    if (steps.current.length > 60) steps.current.shift();
    index.current = steps.current.length - 1;
    update((i) => i + 1);
  }, [p.nodes, p.edges]);
  function move(delta: number) {
    const next = steps.current[index.current + delta];
    if (!next) return;
    index.current += delta;
    edit((p) => ({ ...p, ...next }));
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        !(e.target instanceof HTMLElement) ||
        e.target.closest(
          "input,textarea,select,.monaco-editor,[contenteditable]",
        )
      )
        return;
      if (["z", "y"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        move(e.shiftKey || e.key.toLowerCase() === "y" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [edit]);
  return {
    move,
    undo: index.current > 0,
    redo: index.current < steps.current.length - 1,
  };
}
