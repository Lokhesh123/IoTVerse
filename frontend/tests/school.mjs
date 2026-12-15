import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = (process.env.LAB_URL || "http://127.0.0.1:8088") + "/api/school/";
const run = randomUUID(),
  password = randomUUID();
console.log("Test account prefix", run);
async function call(path, data, token, status = 200, key) {
  const res = await fetch(base + path, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(key ? { "X-Device-Key": key } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const out = await res.text();
  assert.equal(res.status, status, path + " " + res.status);
  return out ? JSON.parse(out) : null;
}
const cat = await call("catalog");
assert.ok(cat.courses.length >= 6);
await call("me", null, null, 401);
const signup = async (name, adminCode) =>
  (
    await call("register", {
      email: run + name + "@example.test",
      name,
      password,
      adminCode,
    })
  ).token;
const a = await signup("student"),
  b = await signup("peer");
const user = (await call("me", null, a)).user;
await call("role", { id: user.id, role: "ADMIN" }, a, 403);
await call("courses", { title: "Test" }, a, 403);
assert.ok((await call("quiz", { id: 1, choice: 1 }, a)).passed);
assert.equal((await call("me", null, a)).certificates.length, 1);
const circuit = {
  nodes: [],
  edges: [],
  code: "void setup(){} void loop(){}",
  name: "Example",
};
const project = await call("projects", { circuit }, a);
assert.deepEqual(await call("projects/" + project.id, null, b), []);
await call("share", { ...project, mode: 2 }, a);
const revision = (await call("projects/" + project.id, null, b))[0].id;
await call("projects", { ...project, circuit, revision }, b);
await call("projects", { ...project, circuit, revision }, a, 409);
await call("share", { ...project, mode: 0 }, a);
const device = await call("devices", { title: "Test" }, a);
const id = (await call("me", null, a)).devices[0].id;
await call("readings/" + id, null, b, 403);
for (const value of [35, 36]) {
  const r = await call("send", { value }, null, 200, device.key);
  assert.equal(!!r.fan, value > 35);
}
await call("submit", { id: 1, circuit }, a);
assert.equal((await call("me", null, b)).submissions.length, 0);
if (process.env.ADMIN_CODE) {
  const admin = await signup("teacher", process.env.ADMIN_CODE);
  const submission = (await call("me", null, admin)).submissions.find(
    (s) => s.student === user.id,
  );
  await call(
    "grade",
    { id: submission.id, score: 90, feedback: "Pass" },
    admin,
  );
  assert.equal((await call("me", null, a)).submissions[0].score, 90);
  const peer = (await call("me", null, b)).user;
  await call("role", { id: peer.id, role: "INSTRUCTOR" }, admin);
  await call("courses", { title: "Test" }, b);
  const course = (await call("catalog")).courses.find(
    (c) => c.teacher === peer.id,
  ).id;
  await call(
    "lessons",
    {
      title: "Test",
      course,
      body: "Test",
      lab: 1,
      question: "Test",
      choices: ["a", "b", "c"],
      answer: 0,
    },
    b,
  );
  await call("assignments", { course, instructions: "Test" }, b);
}
console.log("School API passed");
