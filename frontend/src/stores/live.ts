import { create } from "zustand";
import type { Frame } from "../simulator/engine/uno";
export const empty: Frame = {
  wireless: undefined,
  transitions: {},
  values: {},
  outputs: [],
  serial: "",
  ms: 0,
  frames: [],
  parts: {},
  screens: {},
};
export const useLive = create<Frame>(() => empty);
// The broker link is the browser's business, not the chip's, so it is kept
// apart from the engine frame.
export type Note = {
  at: number;
  down: boolean;
  topic: string;
  payload: string;
};
export type Bridge = {
  up: boolean;
  detail: string;
  device: string;
  log: Note[];
};
export const offline: Bridge = {
  up: false,
  detail: "Not connected.",
  device: "",
  log: [],
};
export const useBridge = create<Bridge>(() => offline);
export function note(down: boolean, topic: string, payload: string) {
  useBridge.setState((s) => ({
    log: [...s.log, { at: Date.now(), down, topic, payload }].slice(-200),
  }));
}
