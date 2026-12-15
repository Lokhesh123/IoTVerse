import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Award, Cpu, Expand, Printer, X } from "lucide-react";
import { useConfig } from "./config";
import "./certificate.css";

type RecordData = { learner: string; course: string; issued: string };
const example = {
  learner: "Ananya Rao",
  course: "Arduino & IoT for beginners",
  issued: "2026-12-15T12:00:00",
};
function Paper({ data, school }: { data?: RecordData; school: string }) {
  const { learner, course, issued } = data ?? example;
  return (
    <div className="certFrame">
      <div className="certPaper">
        {[false, true].map((reverse) => (
          <svg
            aria-hidden="true"
            key={String(reverse)}
            className={reverse ? "certTrace reverse" : "certTrace"}
            viewBox="0 0 200 120"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M0 28H68L100 60H146M0 44H60L97 81H120M0 60H54L90 96M0 76H45L76 107" />
            {[
              [146, 60],
              [120, 81],
              [90, 96],
              [76, 107],
            ].map(([x, y]) => (
              <circle key={x} cx={x} cy={y} r="4" />
            ))}
          </svg>
        ))}
        <div className="certBrand">
          <Cpu />
          {school}
        </div>
        <div className="certTitle">Certificate</div>
        <div className="certCaps">of completion</div>
        <div className="certCopy">Presented to</div>
        <div
          className="certName"
          style={{ fontSize: learner.length > 32 ? "4cqw" : "5.6cqw" }}
        >
          {learner}
        </div>
        <div className="certCopy">
          for successfully completing the course quizzes in
        </div>
        <div
          className="certCourse"
          style={{ fontSize: course.length > 65 ? "2.2cqw" : "3cqw" }}
        >
          {course}
        </div>
        <div className="certFoot">
          <div>
            {new Date(issued).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
            <span>Issue date</span>
          </div>
          <div className="certSeal">
            <Award />
          </div>
          <div>
            IoTVerse<span>{data ? "Learning platform" : "Sample only"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
export function Certificate({
  data,
  school,
  mode = "sample",
}: {
  data?: RecordData;
  school?: string;
  mode?: "sample" | "row" | "student";
}) {
  const saved = useConfig((s) => s.settings?.school_name);
  const issuer = school?.trim() || saved || "IoTVerse classroom";
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(false);
  const paper = <Paper school={issuer} data={data} />;
  function show() {
    setActive(true);
    dialog.current?.showModal();
  }
  const preview = (
    <button
      type="button"
      className={mode === "sample" ? "primary" : "choice"}
      onClick={show}
    >
      <Expand size={16} />
      {mode === "row" ? "View certificate" : "Preview design"}
    </button>
  );
  return (
    <>
      {mode === "row" ? (
        preview
      ) : mode === "student" ? (
        <div className="certificate">
          {paper}
          <button type="button" onClick={show}>
            <Printer size={16} />
            Print / Save PDF
          </button>
        </div>
      ) : (
        <div className="certSample">
          <div>{paper}</div>
          <div>
            <strong>Certificate design</strong>
            <p>
              Preview a sample with your classroom name. Students earn a
              certificate by passing every quiz in a course.
            </p>
            {preview}
          </div>
        </div>
      )}
      <dialog
        className="certDialog"
        ref={dialog}
        aria-label="Certificate preview"
        onClose={() => setActive(false)}
      >
        {active && (
          <>
            <div className="certActions">
              <strong>
                {data ? "Course certificate" : "Sample certificate"}
              </strong>
              <button
                type="button"
                className="primary"
                onClick={() => window.print()}
              >
                <Printer size={16} />
                Print / Save PDF
              </button>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </div>
            {paper}
          </>
        )}
      </dialog>
      {active &&
        createPortal(
          <div className="certPrint" aria-hidden="true">
            <style>{"@page { size: A4 landscape; margin: 10mm; }"}</style>
            {paper}
          </div>,
          document.body,
        )}
    </>
  );
}
