import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Art } from "./components/Art";
import { starters, starterProject } from "./simulator/starters";
import type { Project } from "./model";
const groups = [
  "All",
  "Basics",
  "Sensors",
  "Automation",
  "Motion",
  "Displays",
  "Connected",
];
export function StarterGallery({
  open,
}: {
  open: (project: Project, guide?: string) => void;
}) {
  const [group, filter] = useState("All"),
    [query, search] = useState("");
  const visible = starters
    .map((s, i) => ({ ...s, i }))
    .filter(
      (s) =>
        (group === "All" || group === s.group) &&
        [s.name, s.tag, s.group, s.desc, s.art]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    );
  return (
    <>
      <div className="section">
        <h2>Starter experiments</h2>
        <span>
          {visible.length === starters.length
            ? starters.length
            : visible.length + " of " + starters.length}{" "}
          labs
        </span>
      </div>
      <div className="starterTools">
        {groups.map((g) => (
          <button key={g} aria-pressed={group === g} onClick={() => filter(g)}>
            {g}
          </button>
        ))}
        <input
          type="search"
          aria-label="Search experiments"
          placeholder="Search experiments"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {!visible.length && (
        <p>
          No matching experiments.{" "}
          <button
            className="choice"
            onClick={() => {
              filter("All");
              search("");
            }}
          >
            Clear filters
          </button>
        </p>
      )}
      <section aria-label="Starter experiments">
        {visible.map((s) => (
          <button
            key={s.name}
            className={"card c" + (s.i % 4)}
            onClick={() =>
              open(
                starterProject(s),
                s.challenge
                  ? [s.name, s.desc, "Try it", s.challenge].join("\n\n")
                  : undefined,
              )
            }
          >
            <div className="picture">
              <Art
                k={s.art}
                value={s.art === "pot" ? 65 : 30}
                on={
                  s.art === "servo"
                    ? 0.75
                    : ["wifi", "fan", "pump"].includes(s.art)
                      ? 1
                      : 0
                }
                screen={
                  s.art === "matrix"
                    ? [24, 60, 126, 255, 36, 36, 36, 0]
                    : s.art === "lcd"
                      ? Array.from("Hello IoTVerse  OK", (c) => c.charCodeAt(0))
                      : s.art === "seven"
                        ? Array(7).fill(1)
                        : s.art === "board_unor4wifi"
                          ? [0x3184a444, 0x44042081, 0x100a0040].flatMap((n) =>
                              Array.from(
                                { length: 32 },
                                (_, i) => (n >>> (31 - i)) & 1,
                              ),
                            )
                          : []
                }
              />
            </div>
            <article>
              <small>
                {String(s.i + 1).padStart(2, "0")} &nbsp; / &nbsp; {s.tag}
              </small>
              <h3>
                {s.name}
                <ArrowUpRight />
              </h3>
              <p>{s.desc}</p>
            </article>
          </button>
        ))}
      </section>
    </>
  );
}
