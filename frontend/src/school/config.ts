import { create } from "zustand";
import { api, type Catalog } from "./api";
import { parse } from "../model";
export type PartConfig = {
  kind: string;
  label: string;
  description: string;
  hidden: boolean;
};
export type Settings = {
  school_name: string;
  announcement: string;
  registration: boolean;
  submissions: boolean;
  flash?: string | Flash | null;
};
// Board flashing policy an administrator sets under Boards & flashing.
export type Flash = {
  uno: boolean;
  nano: boolean;
  esp32: boolean;
  r4: boolean;
  nanoBootloader: "auto" | "new" | "old";
  burn: "admins" | "everyone" | "nobody";
  espBaud: number;
  espErase: boolean;
};
export const FLASH: Flash = {
  uno: true,
  nano: true,
  esp32: true,
  r4: true,
  nanoBootloader: "auto",
  burn: "admins",
  espBaud: 460800,
  espErase: false,
};
export function flashPolicy(s?: Settings): Flash {
  try {
    const f = typeof s?.flash === "string" ? JSON.parse(s.flash) : s?.flash;
    return { ...FLASH, ...(f ?? {}) };
  } catch {
    return FLASH;
  }
}
export type Template = { id: number; title: string };
export const useConfig = create<{
  components: Record<string, PartConfig>;
  templates: Template[];
  settings?: Settings;
}>(() => ({ components: {}, templates: [] }));
export function applyCatalog(c: Catalog) {
  useConfig.setState({
    components: Object.fromEntries(
      (c.components ?? []).map((item) => [item.kind, item]),
    ),
    settings: c.settings,
    templates: c.templates ?? [],
  });
}
export async function loadTemplate(id: number) {
  const t = await api<{ title: string; snapshot: string }>("templates/" + id);
  return { ...parse(t.snapshot), name: t.title };
}
