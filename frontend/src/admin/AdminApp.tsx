import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  Users,
  BookOpen,
  Cpu,
  ChartColumn,
  GraduationCap,
  Award,
  History,
  ClipboardList,
  Settings,
  FileCode2,
  Library,
  Usb,
  ShieldCheck,
  Sun,
  Moon,
  LogOut,
  ArrowUpRight,
  Puzzle,
} from "lucide-react";
import { api, type Catalog, type Me } from "../school/api";
import { applyCatalog } from "../school/config";
import { Admin } from "../school/Admin";
import type { Project } from "../model";
import { Reports, isReport } from "./Reports";
import { Sketches } from "./Sketches";
import { Libraries } from "./Libraries";
import { FlashSettings } from "./FlashSettings";
import "../school/school.css";
import "./console.css";

// The administrator console at /admin: its own sign-in and navigation,
// separate from the classroom. Classroom panels (users, courses…) reuse the
// Admin component; sketches, libraries and flashing are console-only.
const SECTIONS = [
  ["Overview", Activity, 0],
  ["Users", Users, 1],
  ["Courses", BookOpen, 2],
  ["Assignments", ClipboardList, 5],
  ["Learner progress", GraduationCap, -1],
  ["Quiz results", ChartColumn, -1],
  ["Certificates", Award, -1],
  ["Device inventory", Cpu, -1],
  ["Audit log", History, -1],
  ["Sketches", FileCode2, -1],
  ["Libraries", Library, -1],
  ["Boards & flashing", Usb, -1],
  ["Components", Puzzle, 3],
  ["Settings", Settings, 6],
] as const;
type Section = (typeof SECTIONS)[number][0];

export function AdminApp({
  dark,
  theme,
  draft,
  open,
  leave,
}: {
  dark: boolean;
  theme: () => void;
  draft: Project;
  open: (p: Project) => void;
  leave: (tab?: string) => void;
}) {
  const [me, setMe] = useState<Me>();
  const [catalog, setCatalog] = useState<Catalog>();
  const [section, go] = useState<Section>(
    () => (sessionStorage.getItem("iv.admin.section") as Section) || "Overview",
  );
  const [checking, check] = useState(!!sessionStorage.getItem("iv.token"));
  const [error, fail] = useState("");
  async function refresh() {
    const c = await api<Catalog>("catalog");
    applyCatalog(c);
    setCatalog(c);
    if (sessionStorage.getItem("iv.token")) setMe(await api<Me>("me"));
  }
  useEffect(() => {
    refresh()
      .catch((e) => fail(String(e.message ?? e)))
      .finally(() => check(false));
  }, []);
  useEffect(
    () => sessionStorage.setItem("iv.admin.section", section),
    [section],
  );
  const admin = me?.user.authority === "ADMIN";

  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const r = await api<{ token: string }>("login", f);
      sessionStorage.setItem("iv.token", r.token);
      const who = await api<Me>("me");
      if (who.user.authority !== "ADMIN") {
        sessionStorage.removeItem("iv.token");
        fail(
          "This account is not an administrator. Use the classroom to sign in as a student or instructor.",
        );
        return;
      }
      fail("");
      setMe(who);
      await refresh();
    } catch (e) {
      fail((e as Error).message);
    }
  }
  function signOut() {
    sessionStorage.removeItem("iv.token");
    setMe(undefined);
  }

  const top = (
    <header className="admTop">
      <a className="brand" href="/admin">
        <i>
          <ShieldCheck />
        </i>
        IoTVerse <span>Admin</span>
      </a>
      <div className="row">
        <button onClick={() => leave()} title="Back to the lab">
          Open lab <ArrowUpRight />
        </button>
        <button title="Switch theme" onClick={theme}>
          {dark ? <Sun /> : <Moon />}
        </button>
        {admin && (
          <button onClick={signOut} title="Sign out">
            <LogOut /> {me!.user.display_name}
          </button>
        )}
      </div>
    </header>
  );

  if (!admin || !catalog)
    return (
      <>
        {top}
        <main className="admGate">
          <form className="admLogin" onSubmit={login}>
            <i>
              <ShieldCheck />
            </i>
            <h1>Administrator sign in</h1>
            <p>
              Manage the classroom, publish sketches, install libraries and set
              how students flash real boards.
            </p>
            {checking ? (
              <p role="status">Checking your session…</p>
            ) : (
              <>
                {me && !admin && (
                  <p className="admError">
                    Signed in as {me.user.display_name} (
                    {me.user.authority.toLowerCase()}). Sign in with an
                    administrator account.
                  </p>
                )}
                <input
                  name="email"
                  type="email"
                  placeholder="Admin email"
                  autoComplete="username"
                  required
                />
                <input
                  name="password"
                  type="password"
                  placeholder="Password"
                  autoComplete="current-password"
                  required
                />
                <button className="primary">Sign in</button>
                {error && <p className="admError">{error}</p>}
                <small>
                  First administrator? Register in the classroom under Account
                  with the ADMIN_CODE from your .env, then sign in here.
                </small>
              </>
            )}
          </form>
        </main>
      </>
    );

  const panel = SECTIONS.find((s) => s[0] === section)![2];
  return (
    <>
      {top}
      <main className="school admShell">
        <aside>
          <small>{catalog.settings?.school_name ?? "IoTVerse classroom"}</small>
          {SECTIONS.map(([name, Icon]) => (
            <button
              key={name}
              className={section === name ? "active" : ""}
              onClick={() => go(name)}
            >
              <Icon size={16} />
              {name}
            </button>
          ))}
        </aside>
        <div className="content">
          <div className="heading">
            <h2>{section}</h2>
          </div>
          {isReport(section) ? (
            <Reports key={section} name={section} />
          ) : panel >= 0 ? (
            <Admin
              key="admin"
              panel={panel}
              me={me!}
              catalog={catalog}
              draft={draft}
              open={open}
              refresh={refresh}
              review={() => leave("Assignments")}
              teach={() => leave("Teach")}
            />
          ) : section === "Sketches" ? (
            <Sketches draft={draft} open={open} dark={dark} />
          ) : section === "Libraries" ? (
            <Libraries />
          ) : (
            <FlashSettings catalog={catalog} saved={refresh} />
          )}
        </div>
      </main>
    </>
  );
}
