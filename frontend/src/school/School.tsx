import { Beginner } from "./Beginner";
import { applyCatalog, loadTemplate } from "./config";
import { useEffect, useState, type FormEvent } from "react";
import { api, type Catalog, type Me, type Action } from "./api";
import { lessons, sample, parse, type Project } from "../model";
import { notes, languages } from "./translations";
import { Cloud } from "./Cloud";
import { Guru, Reference } from "./Guru";
import "./school.css";
const message = (e: unknown) => (e instanceof Error ? e.message : "Try again.");
function fields(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
}
type Props = {
  start: string;
  p: Project;
  open: (p: Project, guide?: string) => void;
};
export function School({ start, p, open }: Props) {
  const [tab, go] = useState(start),
    [notice, say] = useState(""),
    [catalog, set] = useState<Catalog>({
      courses: [],
      lessons: [],
      assignments: [],
    }),
    [me, account] = useState<Me>(),
    [signup, join] = useState(false),
    [course, choose] = useState(
      () => Number(sessionStorage.getItem("iv.course")) || 1,
    ),
    [lang, language] = useState(
      () => Number(sessionStorage.getItem("iv.language")) || 0,
    );
  function selectClass(id: number) {
    choose(id);
    sessionStorage.setItem("iv.course", String(id));
  }
  const steps = catalog.lessons
    .filter((l) => l.beginner_step)
    .sort((a, b) => a.beginner_step! - b.beginner_step!);
  const first = steps[0]?.course;
  const [versions, view] = useState<
    { id: number; display_name: string; created_at: string; snapshot: string }[]
  >([]);
  async function refresh() {
    try {
      const next = await api<Catalog>("catalog");
      set(next);
      applyCatalog(next);
      choose((id) =>
        next.courses.some((c) => c.id === id) ? id : (next.courses[0]?.id ?? 0),
      );
      if (sessionStorage.getItem("iv.token")) account(await api<Me>("me"));
      else account(undefined);
    } catch (e) {
      say(message(e));
      if (!sessionStorage.getItem("iv.token")) account(undefined);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  function jump(name: string) {
    go(name);
    say("");
    view([]);
  }
  const act: Action = async (route, data, note) => {
    try {
      say("Saving…");
      const result = await api<
        { passed?: boolean; token?: string } | undefined
      >(route, data);
      if (result?.token) {
        sessionStorage.setItem("iv.token", result.token);
        jump("Learn");
      }
      say(
        route === "quiz"
          ? result?.passed
            ? "Correct. Lesson completed."
            : "Try again. Review the experiment first."
          : (note ?? "Saved."),
      );
      await refresh();
    } catch (e) {
      say(message(e));
    }
  };
  function restore(text: string) {
    try {
      open(parse(text));
    } catch (e) {
      say(message(e));
    }
  }
  const user = me?.user,
    admin = user?.authority === "ADMIN",
    staff = admin || user?.authority === "INSTRUCTOR";
  const current = catalog.courses.find((c) => c.id === course);
  const mine = !!current && (admin || (current.teacher === user?.id && staff));
  const complete = (id: number) => !!me?.progress.some((x) => x.lesson === id);
  const menu = [
    "Learn",
    "Assignments",
    "Projects",
    "Cloud",
    "Components",
    "IoT Guru",
    "Progress",
    ...(staff ? ["Teach"] : []),
    "Account",
  ];
  const selectCourse = (
    <select
      aria-label="Course"
      value={course}
      onChange={(e) => selectClass(+e.target.value)}
    >
      {catalog.courses.map((c) => (
        <option value={c.id} key={c.id}>
          {c.title}
        </option>
      ))}
    </select>
  );
  const privatePage = !["Learn", "Account", "IoT Guru", "Components"].includes(
    tab,
  );
  return (
    <main className="school">
      <aside>
        <small>{catalog.settings?.school_name ?? "IoTVerse classroom"}</small>
        {menu.map((name) => (
          <button
            key={name}
            className={tab === name ? "active" : ""}
            onClick={() => jump(name)}
          >
            {name}
          </button>
        ))}
        {admin && (
          <a className="adminLink" href="/admin">
            Admin console ↗
          </a>
        )}
      </aside>
      <div className="content">
        <div className="heading">
          <h2>{tab}</h2>
          <button onClick={() => jump("Account")}>
            {user ? user.display_name + " · " + user.authority : "Sign in"}
          </button>
        </div>
        {catalog.settings?.announcement && (
          <p className="announcement">{catalog.settings.announcement}</p>
        )}
        {notice && <div role="status">{notice}</div>}
        {((!me && privatePage) || tab === "Account") && (
          <article>
            {me ? (
              <>
                <h3>{me.user.display_name}</h3>
                <p>
                  Signing out ends this tab’s session. Local drafts and saved
                  projects stay in this browser.
                </p>
                <button
                  onClick={() => {
                    sessionStorage.removeItem("iv.token");
                    account(undefined);
                    jump("Account");
                  }}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <h3>
                  {signup ? "Create an account" : "Sign in to your classroom"}
                </h3>
                <form
                  onSubmit={(e) =>
                    void act(
                      signup ? "register" : "login",
                      fields(e),
                      "Signed in.",
                    )
                  }
                >
                  {signup && (
                    <input
                      name="name"
                      placeholder="Display name"
                      required
                      maxLength={60}
                    />
                  )}
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder="Email address"
                  />
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={10}
                    maxLength={72}
                    placeholder="Password · at least 10 characters"
                  />
                  {signup && catalog.settings?.registration === false && (
                    <p>
                      Student registration is closed. Administrator setup
                      requires a valid code.
                    </p>
                  )}
                  {signup && (
                    <details>
                      <summary>Administrator setup</summary>
                      <input
                        type="password"
                        name="adminCode"
                        placeholder="Local administrator code"
                      />
                    </details>
                  )}
                  <button className="primary">
                    {signup ? "Register" : "Sign in"}
                  </button>
                </form>
                <button onClick={() => join(!signup)}>
                  {signup ? "Use existing account" : "Create account"}
                </button>
              </>
            )}
          </article>
        )}
        {tab === "Learn" && (
          <>
            {first && course !== first && (
              <div className="beginnerStart">
                <div>
                  <strong>Arduino &amp; IoT for beginners</strong>
                  <span>
                    {steps.length} guided labs · Start with a blinking LED. No
                    hardware needed.
                  </span>
                </div>
                <button className="primary" onClick={() => selectClass(first)}>
                  {sessionStorage.getItem("iv.beginnerStep")
                    ? "Continue course"
                    : "Start here"}
                </button>
              </div>
            )}
            {!!catalog.templates?.length && (
              <article>
                <h3>Classroom templates</h3>
                <div className="filters">
                  {catalog.templates.map((t) => (
                    <button
                      key={t.id}
                      className="choice"
                      onClick={() => {
                        if (confirm("Replace your draft with " + t.title + "?"))
                          loadTemplate(t.id)
                            .then(open)
                            .catch((e) => say(message(e)));
                      }}
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              </article>
            )}
            {!current && <p>No published courses yet.</p>}
            <div className="filters">
              {selectCourse}
              <select
                aria-label="Lesson language"
                value={lang}
                onChange={(e) => {
                  language(+e.target.value);
                  sessionStorage.setItem("iv.language", e.target.value);
                }}
              >
                {languages.map((l, i) => (
                  <option key={l} value={i}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            {first === course && steps.length > 0 && (
              <Beginner
                steps={steps}
                language={lang}
                complete={complete}
                signed={!!me}
                start={open}
                signIn={() => jump("Account")}
                progress={() => jump("Progress")}
                answer={async (id, choice) => {
                  try {
                    say("");
                    const result = await api<{ passed: boolean }>("quiz", {
                      id,
                      choice,
                    });
                    await refresh();
                    return result.passed;
                  } catch (e) {
                    say(message(e));
                    if (!sessionStorage.getItem("iv.token")) account(undefined);
                    return undefined;
                  }
                }}
              />
            )}
            {course === 2 && (
              <article>
                <h3>Guided challenge · Timed blink</h3>
                <p>
                  Build a circuit from scratch. Open Guide in the simulator to
                  check each step. Test a 200 ms or 1 s blink with real
                  firmware.
                </p>
                <button className="primary" onClick={() => open(sample(-1))}>
                  Start challenge
                </button>
              </article>
            )}
            {catalog.lessons
              .filter((l) => l.course === course && !l.beginner_step)
              .map((l) => (
                <article key={l.id}>
                  <small>
                    {complete(l.id) ? "✓ Completed" : "Lesson " + l.id}
                  </small>
                  <h3>{l.title}</h3>
                  <p>
                    {lang && notes[l.id - 1]
                      ? notes[l.id - 1][lang - 1]
                      : l.body}
                  </p>
                  <button
                    className="primary"
                    onClick={() => open(sample(l.lab))}
                  >
                    Open {lessons[l.lab][0]} →
                  </button>
                  <details>
                    <summary>Sketch walkthrough</summary>
                    <pre>{sample(l.lab).code}</pre>
                    <p>{lessons[l.lab][3]}</p>
                  </details>
                  <h4>{l.question}</h4>
                  <div className="filters">
                    {(JSON.parse(l.options_json) as string[]).map((o, i) => (
                      <button
                        className="choice"
                        key={i}
                        onClick={() =>
                          me
                            ? void act("quiz", { id: l.id, choice: i })
                            : jump("Account")
                        }
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                  {!me && (
                    <p>Sign in to take quizzes and track your progress.</p>
                  )}
                </article>
              ))}
            {!catalog.lessons.some((l) => l.course === course) && (
              <p>No lessons here yet.</p>
            )}
          </>
        )}
        {tab === "Assignments" && me && (
          <>
            <p>
              {catalog.settings?.submissions === false && (
                <b>Submissions are paused. </b>
              )}
              Submit the current browser draft, <b>{p.name}</b>. A new
              submission replaces your previous one and clears the grade.
            </p>
            {catalog.assignments.map((a) => (
              <article key={a.id}>
                <small>
                  {catalog.courses.find((c) => c.id === a.course)?.title}
                </small>
                <h3>{a.instructions}</h3>
                <button
                  disabled={catalog.settings?.submissions === false}
                  className="primary"
                  onClick={() => {
                    if (confirm("Submit " + p.name + " for review?"))
                      void act(
                        "submit",
                        { id: a.id, circuit: p },
                        "Submitted.",
                      );
                  }}
                >
                  Submit draft
                </button>
                {me.submissions
                  .filter((s) => s.assignment === a.id)
                  .map((s) => (
                    <div className="review" key={s.id}>
                      <strong>
                        {s.display_name} ·{" "}
                        {s.score === null
                          ? "Awaiting review"
                          : s.score + "/100"}
                      </strong>
                      <p>{s.feedback}</p>
                      <button onClick={() => restore(s.snapshot)}>
                        Open submission
                      </button>
                      {staff && s.student !== user?.id && (
                        <form
                          onSubmit={(e) =>
                            void act("grade", { ...fields(e), id: s.id })
                          }
                        >
                          <input
                            type="number"
                            min="0"
                            max="100"
                            name="score"
                            required
                            placeholder="Score / 100"
                          />
                          <textarea
                            required
                            name="feedback"
                            placeholder="Feedback"
                          />
                          <button>Grade submission</button>
                        </form>
                      )}
                    </div>
                  ))}
              </article>
            ))}
          </>
        )}
        {tab === "Projects" && me && (
          <>
            <article>
              <h3>{p.name}</h3>
              <p>
                Current local draft · {p.nodes.length} parts. Opening a revision
                replaces this draft.
              </p>
              <button
                className="primary"
                onClick={() =>
                  void act("projects", { circuit: p }, "Private copy saved.")
                }
              >
                Save private copy
              </button>
            </article>
            {versions.length > 0 && (
              <article>
                <h3>Revisions</h3>
                {versions.map((v) => (
                  <button key={v.id} onClick={() => restore(v.snapshot)}>
                    Open #{v.id} · {v.display_name} ·{" "}
                    {new Date(v.created_at).toLocaleString()}
                  </button>
                ))}
              </article>
            )}
            {me.projects.map((x) => (
              <article key={x.id}>
                <small>
                  {x.display_name} · Revision {x.revision}
                </small>
                <h3>{x.title}</h3>
                <div className="filters">
                  <button
                    onClick={() =>
                      api<typeof versions>("projects/" + x.id)
                        .then((v) => {
                          view(v);
                          window.scrollTo(0, 0);
                        })
                        .catch((e) => say(message(e)))
                    }
                  >
                    Browse revisions
                  </button>
                  {(x.owner === me.user.id || x.collaborative) && (
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "Append " +
                              p.name +
                              " as a new revision of " +
                              x.title +
                              "?",
                          )
                        )
                          void act("projects", {
                            id: x.id,
                            revision: x.revision,
                            circuit: p,
                          });
                      }}
                    >
                      Publish revision
                    </button>
                  )}
                  {x.owner === me.user.id && (
                    <select
                      aria-label="Project access"
                      value={x.collaborative ? 2 : x.shared ? 1 : 0}
                      onChange={(e) => {
                        const mode = +e.target.value;
                        if (
                          !mode ||
                          confirm(
                            "Share the latest sketch and wiring with all classroom accounts?",
                          )
                        )
                          void act("share", { id: x.id, mode });
                      }}
                    >
                      <option value="0">Private</option>
                      <option value="1">Class can view</option>
                      <option value="2">Class can edit</option>
                    </select>
                  )}
                </div>
              </article>
            ))}
          </>
        )}
        {tab === "Progress" && me && <Progress me={me} catalog={catalog} />}
        {tab === "Teach" && staff && (
          <>
            <article>
              <h3>Create a course</h3>
              <form onSubmit={(e) => void act("courses", fields(e))}>
                <input name="title" placeholder="Course title" required />
                <button className="primary">Create course</button>
              </form>
            </article>
            {selectCourse}
            {mine ? (
              <>
                <article>
                  <h3>Publish a lesson</h3>
                  <form
                    onSubmit={(e) => {
                      const d = fields(e);
                      void act("lessons", {
                        ...d,
                        choices: [d.a, d.b, d.c],
                        course,
                      });
                    }}
                  >
                    <input required name="title" placeholder="Lesson title" />
                    <textarea required name="body" placeholder="Instructions" />
                    <select name="lab">
                      {lessons.map(([name], i) => (
                        <option key={name} value={i}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <input
                      name="question"
                      required
                      placeholder="Quiz question"
                    />
                    {["a", "b", "c"].map((k) => (
                      <input
                        name={k}
                        required
                        placeholder={"Option " + k}
                        key={k}
                      />
                    ))}
                    <select name="answer">
                      {["a", "b", "c"].map((k, i) => (
                        <option value={i} key={k}>
                          Correct answer {k}
                        </option>
                      ))}
                    </select>
                    <button className="primary">Publish lesson</button>
                  </form>
                </article>
                <article>
                  <h3>Assign a practical</h3>
                  <form
                    onSubmit={(e) =>
                      void act("assignments", { ...fields(e), course })
                    }
                  >
                    <textarea
                      name="instructions"
                      required
                      placeholder="Assignment instructions"
                    />
                    <button className="primary">Assign to class</button>
                  </form>
                </article>
                <article>
                  <h3>Course activity</h3>
                  {me?.roster
                    ?.filter((r) => r.course === course)
                    .map((r, i) => (
                      <p key={i}>
                        {r.display_name} · {r.completed} completed
                      </p>
                    ))}
                  <button onClick={() => jump("Assignments")}>
                    Review submissions
                  </button>
                </article>
              </>
            ) : (
              <p>Select a course you created to add lessons and assignments.</p>
            )}
          </>
        )}
        {tab === "Cloud" && me && (
          <Cloud me={me} refresh={refresh} open={open} />
        )}
        {tab === "IoT Guru" && <Guru p={p} signed={!!me} />}
        {tab === "Components" && <Reference open={open} />}
      </div>
    </main>
  );
}
function Progress({ me, catalog }: { me: Me; catalog: Catalog }) {
  const active = new Set(catalog.lessons.map((l) => l.id));
  const total = me.progress.filter((x) => active.has(x.lesson)).length;
  const days = new Set(
    me.attempts.map((a) => new Date(a.created_at).toDateString()),
  );
  let streak = 0;
  const day = new Date();
  while (days.has(day.toDateString())) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  return (
    <>
      <article>
        <small>
          {me.progress.length * 100} XP · {streak} day streak
        </small>
        <h3>
          {total} of {catalog.lessons.length} lessons completed
        </h3>
        <progress max={catalog.lessons.length || 1} value={total} />
        <p>
          {me.attempts.filter((a) => a.passed).length} correct of{" "}
          {me.attempts.length} recent attempts
        </p>
        {total > 0 && (
          <strong>
            ★ First lesson {total >= 3 && " · ★ Curious builder"}{" "}
            {me.certificates.length > 0 && " · ★ Course finisher"}
          </strong>
        )}
      </article>
      {me.certificates.map((c) => (
        <article className="certificate" key={c.course}>
          <small>IoTVerse • Certificate of completion</small>
          <h2>{me.user.display_name}</h2>
          <p>
            Completed the quizzes for{" "}
            {c.title ?? catalog.courses.find((x) => x.id === c.course)?.title} ·{" "}
            {new Date(c.issued).toLocaleDateString()}
          </p>
          <button
            onClick={(e) => {
              const el = e.currentTarget.parentElement!;
              el.classList.add("printing");
              window.print();
              el.classList.remove("printing");
            }}
          >
            Print / Save PDF
          </button>
        </article>
      ))}
      <article>
        <h3>Class leaderboard</h3>
        {me.ranking.map((r, i) => (
          <p key={i}>
            {i + 1}. {r.display_name} · {r.xp} XP
          </p>
        ))}
      </article>
    </>
  );
}
