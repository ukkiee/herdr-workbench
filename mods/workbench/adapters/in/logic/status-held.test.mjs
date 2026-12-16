// bun test ./status-held.test.mjs: the faces the Status bar keeps per target and draws while the
// focus is new on one (status-held.js).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { keepFaces, heldFaces, forgetHeld, HELD_MAX } from "./status-held.js";

const ALL = ["model", "context", "cache", "tokens", "limits", "version", "branch", "sync", "operation", "pr"];
const face = (id, text) => ({ id, icon: `/icons/${id}.svg`, text, cells: 2, tone: "warn", dim: true, tip: "read 3 minutes ago" });

beforeEach(() => forgetHeld());

test("a target kept draws its faces at full strength, inert, without the tooltip", () => {
  keepFaces("agent", "a", [face("model", "Opus 5.5"), face("context", "121K")]);
  assert.deepEqual(heldFaces("agent", "a", ALL), [
    { id: "model", icon: "/icons/model.svg", text: "Opus 5.5", cells: 2, tone: "warn", dim: false, tip: null, inert: true },
    { id: "context", icon: "/icons/context.svg", text: "121K", cells: 2, tone: "warn", dim: false, tip: null, inert: true },
  ]);
});

test("a target never kept draws a dash for each item that gets a place and is on", () => {
  assert.deepEqual(heldFaces("agent", "new", ["model", "tokens", "branch"]).map((one) => [one.id, one.text, one.inert, one.dim]), [["model", "—", true, false], ["tokens", "—", true, false]]);
  assert.deepEqual(heldFaces("git", "new", ALL).map((one) => [one.id, one.text]), [["branch", "—"]]);
});

test("a folder kept with no faces (no repository) draws no place", () => {
  keepFaces("git", "plain", []);
  assert.deepEqual(heldFaces("git", "plain", ALL), []);
});

test("an item turned off since is left out", () => {
  keepFaces("git", "r", [face("branch", "main"), face("pr", "#12")]);
  assert.deepEqual(heldFaces("git", "r", ["branch"]).map((one) => one.id), ["branch"]);
});

test("past the cap the target used longest ago goes, per kind", () => {
  for (let i = 0; i < HELD_MAX; i++) keepFaces("agent", `a${i}`, [face("model", `m${i}`)]);
  keepFaces("git", "g", [face("branch", "main")]);
  heldFaces("agent", "a0", ALL); // a0 drawn again: now the newest
  keepFaces("agent", "extra", [face("model", "x")]);
  assert.equal(heldFaces("agent", "a0", ALL)[0].text, "m0");
  assert.equal(heldFaces("agent", "a1", ALL)[0].text, "—", "a1 was used longest ago");
  assert.equal(heldFaces("agent", "a2", ALL)[0].text, "m2");
  assert.equal(heldFaces("git", "g", ALL)[0].text, "main", "another kind is counted apart");
});

test("a kept face is a copy: changing the face drawn changes nothing kept", () => {
  const drawn = { ...face("sync", ""), parts: [{ icon: "/up.svg", text: "1" }] };
  keepFaces("git", "r", [drawn]);
  drawn.parts[0].text = "9";
  assert.equal(heldFaces("git", "r", ALL)[0].parts[0].text, "1");
});

test("a kind not known is refused", () => {
  assert.throws(() => keepFaces("system", "x", []), /no held kind/);
  assert.throws(() => heldFaces("pr", "x", ALL), /no held kind/);
});
