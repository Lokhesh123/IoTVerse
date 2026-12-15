import { sample, part } from "../model";
import { boards, type BoardKey } from "./boards";
export function boardExample(k: BoardKey) {
  const p = sample(0),
    b = boards[k];
  p.nodes[0] = part(k, 60, 210, "uno");
  p.edges[0].sourceHandle = "D" + b.example;
  p.code = p.code.replaceAll("13", String(b.example));
  p.name = b.name + " · Blink";
  return p;
}
