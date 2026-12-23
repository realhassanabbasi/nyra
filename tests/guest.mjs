import assert from "node:assert/strict";
import prompts from "./prompts.json" with { type: "json" };
import { detect, safety } from "../frontend/components/detect.mjs";
import { directions } from "../frontend/components/enhance.mjs";
let failures = 0;
for (const [text, expected] of prompts) {
  const { parts } = detect({ text });
  const actual = parts.filter((x) => x.original).map((x) => x.original);
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    console.error(text, actual);
    failures++;
  }
  assert.equal(parts.map((x) => x.original || x).join(""), text);
}
assert.equal(failures, 0);
assert.ok(
  !detect({ text: "I am Sara from Bristol" }).parts[1].alias.includes("Sara"),
);
const { parts } = detect({
  text: "My name is Zoya Mir from Islamabad. Email ZOYA MIR.",
  style: "placeholder",
});
assert.equal(
  parts.map((x) => x.alias || x).join(""),
  "My name is [NAME_1] from [LOCATION_1]. Email [NAME_1].",
);
assert.equal(safety(parts).score, 55);
assert.equal(safety(parts, true).score, 100);
parts[1].keep = true;
assert.equal(safety(parts, true).score, 70);
assert.equal(
  detect({ text: "test@example.org", manual: ["test"] }).parts[0].kind,
  "Email",
);
for (const [text, expected] of [
  ["Draft an email", "Email"],
  ["Debug Python", "Code"],
  ["compare phones", "Compare"],
  ["explain trees", "Study"],
  ["prepare a plan", "Plan"],
  ["summarize this", "Summary"],
  ["write a story", "Writing"],
]) {
  const d = directions(text, {
    task: "Auto",
    target: "ChatGPT",
    tone: "Professional",
    format: "Table",
  });
  assert.equal(d.kind, expected);
  assert.match(d.suffix, /column headings/);
}
console.log(
  "PASS",
  prompts.length,
  "guest prompt fixtures, aliases, scores, overlap, enhancement and formatting",
);
