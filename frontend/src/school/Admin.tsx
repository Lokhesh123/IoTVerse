import { Certificate } from "../school/Certificate";
import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import {
  Activity,
  Users,
  BookOpen,
  Cpu,
  LayoutTemplate,
  ClipboardList,
  Settings,
  RefreshCw,
} from "lucide-react";
import { api, type Me, type Catalog } from "./api";
import { loadTemplate } from "./config";
import { names, parse, pins, type Project, type Kind } from "../model";
import "./admin.css";

type Dashboard = {
  courses: {
    id: number;
    title: string;
    teacher: number | null;
    archived: boolean;
    lessons: number;
    learners: number;
    certificates: number;
  }[];
  assignments: {
    id: number;
    course: number;
    instructions: string;
    submitted: number;
    graded: number;
    average: number | null;
    archived: boolean;
  }[];
  templates: {
    id: number;
    title: string;
    published: boolean;
    updated_at: string;
  }[];
  metrics: {
    projects: number;
    devices: number;
    certificates: number;
    completions: number;
    attempts: number;
    passed: number;
    signups: number;
    pending: number;
  };
  events: {
    display_name: string;
    action_name: string;
    detail: string;
    happened: string;
  }[];
};
const panels = [
  "Overview",
  "Users",
  "Courses",
  "Components",
  "Templates",
  "Assignments",
  "Settings",
];
const icons = [
  Activity,
  Users,
  BookOpen,
  Cpu,
  LayoutTemplate,
  ClipboardList,
  Settings,
];
const date = (s: string) => new Date(s).toLocaleString();
const error = (e: unknown) =>
  e instanceof Error ? e.message : "Unable to finish the request.";
type Props = {
  me: Me;
  catalog: Catalog;
  draft: Project;
  open: (p: Project) => void;
  refresh: () => Promise<void>;
  review: () => void;
  teach: (id: number) => void;
  // Set by the admin console, which draws its own navigation.
  panel?: number;
};
function Directory<T>({
  items,
  search,
  row,
  action,
}: {
  items: T[];
  search: (t: T) => string;
  row: (t: T) => ReactNode;
  action?: ReactNode;
}) {
  const [query, set] = useState(""),
    [page, go] = useState(0);
  const found = items.filter((t) =>
    search(t).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const max = Math.max(0, Math.ceil(found.length / 10) - 1),
    i = Math.min(max, page);
  return (
    <>
      <div className="admBar">
        <input
          type="search"
          aria-label="Search records"
          placeholder="Search records"
          value={query}
          onChange={(e) => {
            set(e.target.value);
            go(0);
          }}
        />
        <small>
          {found.length} of {items.length}
        </small>
        {action}
      </div>
      {found.length ? (
        found.slice(i * 10, i * 10 + 10).map(row)
      ) : (
        <p>
          {items.length ? "No matches. Try another search." : "No records yet."}
        </p>
      )}
      {max > 0 && (
        <div className="admBar">
          <button disabled={!i} onClick={() => go(i - 1)}>
            Previous
          </button>
          {i + 1} / {max + 1}
          <button disabled={i >= max} onClick={() => go(i + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  );
}
function Line({
  title,
  detail,
  state,
  children,
}: {
  title: string;
  detail: string;
  state?: string;
  children?: ReactNode;
}) {
  return (
    <div className="admLine">
      <div>
        <strong>{title}</strong>
        <small>{detail}</small>
      </div>
      {state && <span className="admTag">{state}</span>}
      {children}
    </div>
  );
}
function Field({
  label,
  name,
  value = "",
  limit = 120,
  multiline = false,
  optional = false,
}: {
  label: string;
  name: string;
  value?: string;
  limit?: number;
  multiline?: boolean;
  optional?: boolean;
}) {
  const attrs = {
    name,
    defaultValue: value,
    maxLength: limit,
    required: !optional,
  };
  return (
    <label>
      {label}
      {multiline ? <textarea rows={4} {...attrs} /> : <input {...attrs} />}
    </label>
  );
}
function Toggle({
  label,
  name,
  on,
}: {
  label: string;
  name: string;
  on?: boolean;
}) {
  return (
    <label className="admCheck">
      <input name={name} type="checkbox" defaultChecked={!!on} />
      {label}
    </label>
  );
}
export function Admin({
  me,
  catalog,
  draft,
  open,
  refresh,
  review,
  teach,
  panel,
}: Props) {
  const [data, set] = useState<Dashboard>(),
    [own, go] = useState(0),
    [editing, edit] = useState<string>(),
    [notice, say] = useState(""),
    [busy, wait] = useState(false);
  const [issuer, setIssuer] = useState<string>();
  const tab = panel ?? own;
  useEffect(() => {
    edit(undefined);
    setIssuer(undefined);
    say("");
  }, [panel]);
  const users = me.users ?? [],
    settings = catalog.settings;
  async function reload() {
    set(await api<Dashboard>("admin"));
  }
  useEffect(() => {
    reload().catch((e) => say(error(e)));
  }, []);
  async function perform(task: () => Promise<void>) {
    wait(true);
    say("");
    try {
      await task();
    } catch (e) {
      say(error(e));
    } finally {
      wait(false);
    }
  }
  function change(index: number) {
    go(index);
    edit(undefined);
    say("");
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const values: Record<string, unknown> = Object.fromEntries(fields);
    for (const k of [
      "suspended",
      "archived",
      "hidden",
      "published",
      "registration",
      "submissions",
    ])
      values[k] = fields.has(k);
    if (tab === 4 && (!Number(editing) || fields.has("replace"))) {
      try {
        values.circuit = parse(JSON.stringify(draft));
      } catch (e) {
        say(error(e));
        return;
      }
      if (
        !confirm(
          "Include this draft’s full circuit, code and tabs? Remove private credentials before sharing.",
        )
      )
        return;
    }
    if (
      tab === 1 &&
      !confirm("Save account permissions and access for this user?")
    )
      return;
    if (tab !== 3) values.id = Number(editing) || 0;
    else values.kind = editing;
    const route = [
      "",
      "user",
      "course",
      "component",
      "template",
      "assignment",
      "settings",
    ][tab];
    await perform(async () => {
      await api("admin/" + route, values);
      edit(undefined);
      await Promise.all([refresh(), reload()]);
      say("Changes saved.");
    });
  }
  const header = (
    <div className="admBar">
      <nav aria-label="Administration" hidden={panel !== undefined}>
        {panels.map((label, i) => {
          const Icon = icons[i];
          return (
            <button
              key={label}
              aria-pressed={tab === i}
              className={tab === i ? "active" : ""}
              disabled={busy}
              onClick={() => change(i)}
            >
              <Icon size={15} />
              {label}
            </button>
          );
        })}
      </nav>
      <button
        disabled={busy}
        aria-label="Refresh administration"
        onClick={() =>
          perform(async () => {
            edit(undefined);
            await Promise.all([refresh(), reload()]);
          })
        }
      >
        <RefreshCw size={16} />
      </button>
    </div>
  );
  if (!data || !settings)
    return (
      <div className="adminPanel">
        {header}
        <p role="status">{notice || "Loading administration…"}</p>
      </div>
    );
  const { metrics: m, courses, assignments, templates } = data;
  const id = Number(editing),
    person = users.find((x) => x.id === id),
    course = courses.find((x) => x.id === id),
    task = assignments.find((x) => x.id === id),
    template = templates.find((x) => x.id === id);
  const config = catalog.components ?? [],
    part = config.find((x) => x.kind === editing);
  const start = (key: string | number) => {
    edit(String(key));
    say("");
  };
  const create = (label: string) => (
    <button className="primary" onClick={() => start(0)}>
      {label}
    </button>
  );
  const modify = (key: string | number) => (
    <button className="choice" onClick={() => start(key)}>
      Edit
    </button>
  );
  const courseName = (id: number) =>
    courses.find((x) => x.id === id)?.title ?? "Unknown course";
  const staff = users.filter((u) => !u.suspended && u.authority !== "STUDENT");
  const stats = [
    ["Accounts", users.length],
    ["New in 7 days", m.signups],
    ["Active courses", catalog.courses.length],
    ["Awaiting grades", m.pending],
    ["Projects", m.projects],
    ["Cloud devices", m.devices],
    ["Completed lessons", m.completions],
    ["Certificates", m.certificates],
  ];
  const editor = editing !== undefined || tab === 6;
  return (
    <div className="adminPanel">
      {header}
      {notice && <div role="status">{notice}</div>}
      {tab === 0 ? (
        <>
          <div className="admStats">
            {stats.map(([label, n]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <article>
            <div className="heading">
              <h3>Learning activity</h3>
              <button className="choice" onClick={review}>
                Review submissions
              </button>
            </div>
            {m.attempts ? (
              <>
                <strong>
                  {Math.round((100 * m.passed) / m.attempts)}% quiz pass rate
                </strong>{" "}
                · {m.passed} of {m.attempts} attempts
                <progress value={m.passed} max={m.attempts} />
              </>
            ) : (
              <p>No quiz attempts yet.</p>
            )}
            {courses
              .filter((c) => !c.archived)
              .map((c) => (
                <Line
                  key={c.id}
                  title={c.title}
                  detail={
                    c.lessons +
                    " lessons · " +
                    c.learners +
                    " learners with progress"
                  }
                  state={c.certificates + " certificates"}
                />
              ))}
          </article>
          <article>
            <h3>Recent admin activity</h3>
            {!data.events.length && (
              <p>Changes made here will appear in this history.</p>
            )}
            {data.events.map((x, i) => (
              <Line
                key={i}
                title={x.action_name + " · " + x.detail}
                detail={x.display_name + " · " + date(x.happened)}
              />
            ))}
          </article>
        </>
      ) : (
        <article className={tab === 6 ? "settingsPanel" : undefined}>
          {tab !== 6 && (
            <h3>
              {editor ? (editing === "0" ? "Create · " : "Edit · ") : ""}
              {panels[tab]}
            </h3>
          )}
          {editor ? (
            <form
              key={tab + "-" + editing + "-" + data.events[0]?.happened}
              onInput={
                tab === 6
                  ? (e) =>
                      setIssuer(
                        String(
                          new FormData(e.currentTarget).get("school_name") ??
                            "",
                        ),
                      )
                  : undefined
              }
              onSubmit={save}
            >
              {tab === 1 && (
                <>
                  {person ? (
                    <small>{person.email}</small>
                  ) : (
                    <>
                      <label>
                        Email address
                        <input
                          type="email"
                          name="email"
                          autoComplete="off"
                          maxLength={160}
                          required
                        />
                      </label>
                      <label>
                        Password
                        <input
                          type="password"
                          name="password"
                          autoComplete="new-password"
                          minLength={10}
                          maxLength={72}
                          required
                        />
                      </label>
                    </>
                  )}
                  <Field
                    label="Display name"
                    name="name"
                    value={person?.display_name}
                    limit={60}
                  />
                  <label>
                    Role
                    <select
                      name="role"
                      defaultValue={person?.authority ?? "STUDENT"}
                    >
                      {["STUDENT", "INSTRUCTOR", "ADMIN"].map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                  <Toggle
                    name="suspended"
                    label="Suspend account and invalidate sessions"
                    on={person?.suspended}
                  />
                </>
              )}
              {tab === 2 && (
                <>
                  <Field
                    label="Course title"
                    name="title"
                    value={course?.title}
                  />
                  <label>
                    Instructor
                    <select
                      name="teacher"
                      defaultValue={course ? (course.teacher ?? 0) : me.user.id}
                    >
                      <option value="0">Unassigned</option>
                      {staff.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.display_name} · {u.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Toggle
                    name="archived"
                    label="Archive course and hide its lessons and assignments"
                    on={course?.archived}
                  />
                </>
              )}
              {tab === 3 && (
                <>
                  <strong>{names[editing as Kind]}</strong>
                  <small>{pins[editing as Kind].join(" · ")}</small>
                  <Field
                    label="Catalog label"
                    optional
                    name="label"
                    limit={100}
                    value={part?.label}
                  />
                  <Field
                    label="Teaching note"
                    optional
                    multiline
                    name="description"
                    limit={1000}
                    value={part?.description}
                  />
                  <Toggle
                    name="hidden"
                    label="Hide in the picker and component reference"
                    on={part?.hidden}
                  />
                  <small>
                    Clear both fields and uncheck Hide to restore defaults.
                    Existing circuits retain their wiring and behavior.
                  </small>
                </>
              )}
              {tab === 4 && (
                <>
                  <Field
                    name="title"
                    label="Template name"
                    value={template?.title ?? draft.name}
                  />
                  <small>
                    Current draft · {draft.name} · {draft.nodes.length} parts
                  </small>
                  {template && (
                    <Toggle
                      name="replace"
                      label="Replace saved circuit with the current draft"
                    />
                  )}
                  <Toggle
                    name="published"
                    label="Publish to the home page and Learn, including guests"
                    on={template?.published}
                  />
                </>
              )}
              {tab === 5 && (
                <>
                  {task ? (
                    <>
                      <input type="hidden" name="course" value={task.course} />
                      <small>{courseName(task.course)}</small>
                    </>
                  ) : (
                    <label>
                      Course
                      <select name="course" required>
                        {catalog.courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <Field
                    label="Instructions"
                    name="instructions"
                    multiline
                    limit={4000}
                    value={task?.instructions}
                  />
                  <Toggle
                    name="archived"
                    label="Archive assignment and preserve submissions"
                    on={task?.archived}
                  />
                </>
              )}
              {tab === 6 && (
                <>
                  <h3>Classroom details</h3>
                  <Field
                    name="school_name"
                    label="Classroom name"
                    limit={80}
                    value={settings.school_name}
                  />
                  <Field
                    name="announcement"
                    label="Classroom announcement"
                    optional
                    multiline
                    limit={500}
                    value={settings.announcement}
                  />
                  <h3>Student access</h3>
                  <Toggle
                    label="Allow student registration"
                    name="registration"
                    on={settings.registration}
                  />
                  <Toggle
                    name="submissions"
                    label="Accept assignment submissions"
                    on={settings.submissions}
                  />
                </>
              )}
              <div className="filters">
                <button disabled={busy} className="primary">
                  {busy ? "Saving…" : "Save changes"}
                </button>
                {tab !== 6 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => edit(undefined)}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          ) : tab === 1 ? (
            <Directory
              items={users}
              action={create("New account")}
              search={(u) =>
                [
                  u.email,
                  u.authority,
                  u.display_name,
                  u.suspended ? "suspended" : "active",
                ].join(" ")
              }
              row={(u) => (
                <Line
                  key={u.id}
                  title={u.display_name}
                  detail={u.email + " · " + u.completed + " lessons"}
                  state={u.suspended ? "Suspended" : u.authority}
                >
                  {u.id === me.user.id ? <small>You</small> : modify(u.id)}
                </Line>
              )}
            />
          ) : tab === 2 ? (
            <Directory
              items={courses}
              action={create("New course")}
              search={(c) => c.title}
              row={(c) => (
                <Line
                  key={c.id}
                  title={c.title}
                  detail={
                    (staff.find((u) => u.id === c.teacher)?.display_name ??
                      "Unassigned") +
                    " · " +
                    c.lessons +
                    " lessons"
                  }
                  state={c.archived ? "Archived" : "Active"}
                >
                  {!c.archived && (
                    <button onClick={() => teach(c.id)}>Lessons</button>
                  )}
                  {modify(c.id)}
                </Line>
              )}
            />
          ) : tab === 3 ? (
            <Directory
              items={(Object.keys(names) as Kind[]).sort((a, b) =>
                names[a].localeCompare(names[b]),
              )}
              search={(k) =>
                k +
                " " +
                names[k] +
                " " +
                (config.find((x) => x.kind === k)?.label ?? "")
              }
              row={(k) => {
                const c = config.find((x) => x.kind === k);
                return (
                  <Line
                    key={k}
                    title={c?.label || names[k]}
                    detail={k + " · " + pins[k].length + " pins"}
                    state={c?.hidden ? "Hidden" : "Visible"}
                  >
                    {modify(k)}
                  </Line>
                );
              }}
            />
          ) : tab === 4 ? (
            <Directory
              items={templates}
              action={create("New from draft")}
              search={(t) => t.title}
              row={(t) => (
                <Line
                  key={t.id}
                  title={t.title}
                  detail={date(t.updated_at)}
                  state={t.published ? "Published" : "Draft"}
                >
                  <button
                    onClick={() => {
                      if (
                        confirm("Replace the current draft with this template?")
                      )
                        void perform(async () =>
                          open(await loadTemplate(t.id)),
                        );
                    }}
                  >
                    Open
                  </button>
                  {modify(t.id)}
                </Line>
              )}
            />
          ) : (
            <Directory
              items={assignments}
              action={
                <>
                  <button onClick={review}>Review submissions</button>
                  {!!catalog.courses.length && create("New assignment")}
                </>
              }
              search={(a) => courseName(a.course) + " " + a.instructions}
              row={(a) => (
                <Line
                  key={a.id}
                  title={a.instructions}
                  detail={
                    courseName(a.course) +
                    " · " +
                    a.graded +
                    "/" +
                    a.submitted +
                    " graded" +
                    (a.average == null ? "" : " · Average " + a.average)
                  }
                  state={
                    a.archived ||
                    courses.find((c) => c.id === a.course)?.archived
                      ? "Archived"
                      : "Active"
                  }
                >
                  {modify(a.id)}
                </Line>
              )}
            />
          )}
          {tab === 6 && <Certificate school={issuer ?? settings.school_name} />}
        </article>
      )}
    </div>
  );
}
