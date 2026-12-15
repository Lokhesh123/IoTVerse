import { Certificate } from "../school/Certificate";
import { useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { api } from "../school/api";

const reports = {
  "Learner progress": [
    "progress",
    "Search learner or email",
    "All student accounts, including students without a completion. Counts include archived courses.",
    {
      id: "ID",
      learner: "Learner",
      email: "Email",
      completed: "Lessons completed",
      certificates: "Certificates",
      last_completion: "Last completion",
    },
  ],
  "Quiz results": [
    "quizzes",
    "Search course or lesson",
    "Each retry counts as an attempt. Pass rate is the percentage of attempts that passed.",
    {
      course: "Course",
      lesson: "Lesson",
      learners: "People",
      attempts: "Attempts",
      passed: "Passed",
      pass_percent: "Pass rate",
    },
  ],
  Certificates: [
    "certificates",
    "Search learner, email or course",
    "Current certificate records, newest first.",
    {
      learner_id: "User ID",
      learner: "Learner",
      email: "Email",
      course: "Course",
      issued: "Issued",
    },
  ],
  "Device inventory": [
    "devices",
    "Search device, owner or email",
    "Virtual devices and their latest recorded sample time. A dash means no sample has been recorded.",
    {
      id: "ID",
      device: "Device",
      owner_name: "Owner",
      email: "Email",
      threshold: "Threshold",
      automation: "Automation",
      last_sample: "Last sample",
    },
  ],
  "Audit log": [
    "audit",
    "Search administrator, action or detail",
    "Recorded administrator actions, newest first.",
    {
      id: "Event",
      actor: "Administrator",
      email: "Email",
      action_name: "Action",
      detail: "Detail",
      happened: "Recorded",
    },
  ],
} as const;
type Report = keyof typeof reports;
export function isReport(name: string): name is Report {
  return Object.hasOwn(reports, name);
}
type Row = Record<string, string | number | null>;
type Page = { rows: Row[]; more: boolean };
function display(field: string, value: Row[string]) {
  if (value == null) return "—";
  if (["last_completion", "issued", "last_sample", "happened"].includes(field))
    return new Date(value).toLocaleString();
  return String(value) + (field === "pass_percent" ? "%" : "");
}
function csvCell(value: string) {
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function Reports({ name }: { name: Report }) {
  const [route, placeholder, note, labels] = reports[name];
  const columns = Object.entries(labels);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [version, refresh] = useState(0);
  const [result, setResult] = useState<Page>();
  const [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    fail("");
    setResult(undefined);
    const timer = setTimeout(() => {
      api<Page>(
        "admin/reports/" +
          route +
          "?" +
          new URLSearchParams({ page: String(page), search }),
      )
        .then((data) => {
          if (active) setResult(data);
        })
        .catch((e) => {
          if (active) fail(e.message);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [route, page, search, version]);
  function download() {
    if (!result?.rows.length) return;
    const lines = [
      columns.map(([, label]) => label),
      ...result.rows.map((row) =>
        columns.map(([key]) => (row[key] == null ? "" : String(row[key]))),
      ),
    ];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          "\uFEFF" +
            lines.map((line) => line.map(csvCell).join(",")).join("\r\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    link.download = route + "-page-" + (page + 1) + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <section className="admReport">
      {name === "Certificates" && <Certificate />}
      <p>{note}</p>
      <div className="admTools">
        <input
          type="search"
          aria-label={placeholder}
          placeholder={placeholder}
          value={search}
          maxLength={120}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <button onClick={() => refresh((v) => v + 1)}>
          <RefreshCw size={16} /> Refresh
        </button>
        <button
          className="primary"
          disabled={!result?.rows.length}
          onClick={download}
        >
          <Download size={16} /> Export page CSV
        </button>
      </div>
      {error ? (
        <p role="alert" className="admError">
          {error}
        </p>
      ) : !result ? (
        <p role="status">Loading records…</p>
      ) : result.rows.length === 0 ? (
        <p role="status">
          {search ? "No matching records." : "No records on this page."}
        </p>
      ) : (
        <div className="reportScroll">
          <table aria-label={name}>
            <thead>
              <tr>
                {columns.map(([key, label]) => (
                  <th scope="col" key={key}>
                    {label}
                  </th>
                ))}
                {name === "Certificates" && <th scope="col">Preview</th>}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, i) => (
                <tr key={i}>
                  {columns.map(([key]) => (
                    <td key={key}>{display(key, row[key])}</td>
                  ))}
                  {name === "Certificates" && (
                    <td>
                      <Certificate
                        mode="row"
                        data={{
                          learner: String(row.learner),
                          course: String(row.course),
                          issued: String(row.issued),
                        }}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="admTools">
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <span aria-live="polite">
          Page {page + 1}
          {result ? " · " + result.rows.length + " records" : ""}
        </span>
        <button disabled={!result?.more} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </div>
    </section>
  );
}
