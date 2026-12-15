import test from "node:test";
import assert from "node:assert/strict";
import {
  TEMPLATES,
  clamp,
  fits,
  nextPin,
  parse,
  place,
  problems,
  sketch,
  stream,
  widget,
  COLS,
} from "../src/school/cloud/model";

test("every template is a valid dashboard with no overlapping widgets", () => {
  for (const [name, t] of Object.entries(TEMPLATES)) {
    const d = t.make();
    assert.deepEqual(problems(d), [], name);
    d.widgets.forEach((w, i) => {
      assert.ok(w.x + w.w <= COLS, name + " " + w.title + " fits the width");
      assert.ok(
        fits(
          w,
          d.widgets.filter((_, j) => j !== i),
        ),
        name + " " + w.title + " overlaps",
      );
    });
    assert.deepEqual(parse(JSON.stringify(d)), d);
  }
});

test("place finds the first free slot and never overlaps", () => {
  const taken = [
    { x: 0, y: 0, w: 6, h: 2 },
    { x: 6, y: 0, w: 3, h: 3 },
  ];
  assert.deepEqual(place(3, 2, taken), { x: 9, y: 0 });
  assert.deepEqual(place(12, 1, taken), { x: 0, y: 3 });
  assert.equal(fits({ x: 10, y: 0, w: 3, h: 1 }, []), false);
});

test("values are clamped to the datastream range and type", () => {
  const s = stream("V1", "Level", "int", 0, 255);
  assert.equal(clamp(s, 300), 255);
  assert.equal(clamp(s, 12.6), 13);
  assert.equal(clamp({ ...s, type: "double", decimals: 1 }, 3.14159), 3.1);
  assert.equal(nextPin([s, stream("V0", "x")]), "V2");
});

test("problems flags unbound widgets, bad pins and empty rules", () => {
  const d = TEMPLATES.blank.make();
  d.widgets.push(widget("gauge", "nope", { x: 0, y: 0 }));
  d.datastreams.push(stream("bad pin!", "Bad"));
  d.automations.push({
    id: "r",
    name: "Idle",
    enabled: true,
    pin: "V0",
    op: ">",
    value: "1",
    target: "",
    set: "",
    notify: "",
  });
  const out = problems(d).join("\n");
  assert.match(out, /not bound/);
  assert.match(out, /needs a pin/);
  assert.match(out, /does nothing/);
});

test("generated sketch subscribes to controls and publishes readings", () => {
  const code = sketch("bench", TEMPLATES.climate.make());
  assert.match(code, /IoT\.begin\("bench"\)/);
  assert.match(code, /IoT\.subscribe\("lamp"\)/);
  assert.match(code, /IoT\.subscribe\("fan"\)/);
  assert.match(code, /IoT\.publish\("temp"/);
  assert.doesNotMatch(code, /IoT\.publish\("lamp"/);
});
