import assert from "node:assert/strict";
export const api = process.env.LAB_URL || "http://127.0.0.1:18081";
export const broker = process.env.LAB_URL
  ? process.env.LAB_URL.replace(/^http/, "ws") + "/mqtt"
  : "ws://127.0.0.1:9001/";
// The launcher runs two jobs at a time, so a suite this size will be told it is
// busy. Retry the way the HTTP contract asks clients to rather than widening
// the limit the lab deliberately sets.
export async function compile(code: string) {
  for (let tries = 0; ; tries++) {
    const answer = await fetch(api + "/api/compile", {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: code,
    });
    const result = await answer.json();
    if (answer.status === 429 && tries < 40) {
      await new Promise((wait) => setTimeout(wait, 400));
      continue;
    }
    assert.ok(answer.ok, result.diagnostics);
    return result.hex as string;
  }
}
