// bun test ./asked-deletes.test.mjs: a worktree delete runs only the target its question read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { keepAsked, takeAsked, KEPT } from "./asked-deletes.js";

const repo = { root: "/r", on: null };
const target = (name, path = "/r-wt") => ({ name, path, files: 0, unmerged: 0 });

test("an answer runs the target its question read, once", () => {
  const screen = {};
  const id = keepAsked(screen, repo, target("w"));
  assert.deepEqual(takeAsked(screen, repo, { name: "w", ask: id }), { ok: true, target: target("w") });
  assert.equal(takeAsked(screen, repo, { name: "w", ask: id }).msg.key, "branches.askAgain");
});

test("a request that doesn't name what was asked deletes nothing", () => {
  const screen = {};
  const id = keepAsked(screen, repo, target("w"));
  for (const args of [{ name: "w" }, { name: "w", ask: "1" }, { name: "w", ask: id + 1 }, { name: "x", ask: id }, { name: "w", ask: null }]) {
    assert.equal(takeAsked(screen, repo, args).ok, false, JSON.stringify(args));
  }
  assert.equal(takeAsked(screen, { root: "/other", on: null }, { name: "w", ask: id }).ok, false);
  assert.equal(takeAsked(screen, { root: "/r", on: "box" }, { name: "w", ask: id }).ok, false);
  assert.equal(takeAsked(screen, repo, { name: "w", ask: id }).ok, true);
});

test("a screen keeps only its newest questions", () => {
  const screen = {};
  const first = keepAsked(screen, repo, target("a"));
  for (let i = 0; i < KEPT; i++) keepAsked(screen, repo, target(`b${i}`));
  assert.equal(takeAsked(screen, repo, { name: "a", ask: first }).ok, false);
  assert.equal(screen.asked.length, KEPT);
});
