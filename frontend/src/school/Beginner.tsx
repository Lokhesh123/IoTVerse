import { useState } from "react";
import { ArrowRight, CheckCircle2, FlaskConical } from "lucide-react";
import { lessons, sample, type Project } from "../model";
import type { Lesson } from "./api";
import { beginnerNotes } from "./beginnerNotes";

type Props = {
  steps: Lesson[];
  language: number;
  complete: (id: number) => boolean;
  signed: boolean;
  start: (p: Project, guide: string) => void;
  signIn: () => void;
  progress: () => void;
  answer: (id: number, choice: number) => Promise<boolean | undefined>;
};
export function Beginner({
  steps,
  language,
  complete,
  signed,
  start,
  signIn,
  progress,
  answer,
}: Props) {
  const [selected, choose] = useState(
    () => Number(sessionStorage.getItem("iv.beginnerStep")) || 1,
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [choice, pick] = useState<number>();
  const index = Math.max(
    0,
    steps.findIndex((s) => s.beginner_step === selected),
  );
  const lesson = steps[index],
    number = lesson.beginner_step!;
  const [concept, experiment, observation] = lesson.body.split("\n\n");
  const done = steps.filter((s) => complete(s.id)).length;
  const hint = beginnerNotes[number - 1]?.[language - 1];
  function move(step: number) {
    choose(step);
    sessionStorage.setItem("iv.beginnerStep", String(step));
    setFeedback("");
    pick(undefined);
  }
  async function attempt(i: number) {
    if (!signed) {
      signIn();
      return;
    }
    pick(i);
    setBusy(true);
    try {
      const ok = await answer(lesson.id, i);
      setFeedback(
        ok === undefined
          ? "Could not save your answer. Check the message above."
          : ok
            ? "Correct. " + observation
            : "Try again. Compare your answer with the observation above.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="firstLab">
      <div className="heading">
        <strong>Arduino &amp; IoT for beginners</strong>
        <small>
          {signed
            ? done + " of " + steps.length + " completed"
            : "No hardware needed"}
        </small>
      </div>
      {signed && (
        <progress
          aria-label="Beginner course completion"
          value={done}
          max={steps.length}
        />
      )}
      <div className="filters">
        <select
          aria-label="Beginner lesson"
          disabled={busy}
          value={number}
          onChange={(e) => move(Number(e.target.value))}
        >
          {steps.map((s) => (
            <option key={s.id} value={s.beginner_step!}>
              {complete(s.id) ? "✓ " : ""}
              {s.beginner_step}. {s.title}
            </option>
          ))}
        </select>
        {complete(lesson.id) && (
          <span className="filters">
            <CheckCircle2 size={16} />
            Completed
          </span>
        )}
      </div>
      <div key={number}>
        <h3>{lesson.title}</h3>
        <p>{concept}</p>
        {hint && <p className="announcement">{hint}</p>}
        <h4>Try it</h4>
        <p>{experiment}</p>
        <button
          className="primary"
          onClick={() => {
            if (
              !confirm(
                "Open the starter circuit and replace your current draft? Save any changes you want to keep first.",
              )
            )
              return;
            move(number);
            start(
              sample(lesson.lab),
              [
                lesson.title,
                experiment,
                hint,
                observation,
                "Return to Learn to answer the question.",
              ]
                .filter(Boolean)
                .join("\n\n"),
            );
          }}
        >
          <FlaskConical size={17} />
          Open {lessons[lesson.lab][0]}
        </button>
        <p className="labHint">
          In the simulator, open Guide to see these steps. Return to Learn for
          the quiz.
        </p>
        <details>
          <summary>View the starter sketch</summary>
          <pre>{sample(lesson.lab).code}</pre>
        </details>
        <h4>What to look for</h4>
        <p>{observation}</p>
        <hr />
        <h4>{lesson.question}</h4>
        <div className="filters">
          {(JSON.parse(lesson.options_json) as string[]).map((text, i) => (
            <button
              key={i}
              disabled={busy}
              className={choice === i ? "choice active" : "choice"}
              onClick={() => attempt(i)}
            >
              {text}
            </button>
          ))}
        </div>
        {feedback && <p role="status">{feedback}</p>}
        {!signed && (
          <p>
            Sign in to check answers and save your progress. You can explore
            every lab as a guest.
          </p>
        )}
      </div>
      <div className="heading">
        <button
          disabled={busy || !index}
          onClick={() => move(steps[index - 1].beginner_step!)}
        >
          Previous
        </button>
        {index + 1 < steps.length ? (
          <button
            disabled={busy}
            onClick={() => move(steps[index + 1].beginner_step!)}
          >
            Next lesson <ArrowRight size={16} />
          </button>
        ) : done < steps.length && signed ? (
          <button
            disabled={busy}
            onClick={() =>
              move(steps.find((s) => !complete(s.id))!.beginner_step!)
            }
          >
            First unfinished lesson
          </button>
        ) : null}
      </div>
      {signed && done === steps.length && (
        <button className="primary" onClick={progress}>
          View your certificate
        </button>
      )}
    </article>
  );
}
