import type { PartConfig, Template, Settings } from "./config";
export type Course = { id: number; teacher: number | null; title: string };
export type Lesson = {
  beginner_step?: number | null;
  id: number;
  course: number;
  title: string;
  body: string;
  lab: number;
  question: string;
  options_json: string;
};
export type Catalog = {
  settings?: Settings;
  components?: PartConfig[];
  templates?: Template[];
  courses: Course[];
  lessons: Lesson[];
  assignments: { id: number; course: number; instructions: string }[];
};
export type Device = {
  id: number;
  title: string;
  threshold: number;
  automation: boolean;
  manual_fan: boolean;
  layout: string;
};
type User = { id: number; display_name: string; authority: string };
export type Me = {
  user: User;
  users?: (User & { email: string; suspended: boolean; completed: number })[];
  attempts: { passed: boolean; created_at: string }[];
  progress: { lesson: number; completed_at: string }[];
  certificates: { course: number; title?: string; issued: string }[];
  ranking: { display_name: string; xp: number }[];
  roster?: { display_name: string; course: number; completed: number }[];
  projects: {
    id: number;
    owner: number;
    title: string;
    shared: boolean;
    collaborative: boolean;
    display_name: string;
    revision: number;
  }[];
  submissions: {
    id: number;
    assignment: number;
    student: number;
    score: number | null;
    feedback: string;
    display_name: string;
    snapshot: string;
  }[];
  devices: Device[];
};
export async function api<T = void>(route: string, data?: unknown): Promise<T> {
  const token = sessionStorage.getItem("iv.token");
  const r = await fetch("/api/school/" + route, {
    method: data === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
  });
  if (!r.ok) {
    if (r.status === 401 && token) sessionStorage.removeItem("iv.token");
    throw Error(
      (
        {
          400: "Check all fields and file sizes.",
          401: "Check your email and password or sign in again.",
          403: "This action requires additional permissions.",
          409: "Duplicate entry or newer revision. Refresh before saving.",
          413: "Project exceeds 256 KiB.",
        } as Record<number, string>
      )[r.status] ?? "Service unavailable. Check platform logs and retry.",
    );
  }
  const text = await r.text();
  return text ? JSON.parse(text) : (undefined as T);
}
export type Action = (
  route: string,
  data: unknown,
  note?: string,
) => Promise<void>;
export type Jump = (name: string) => void;
