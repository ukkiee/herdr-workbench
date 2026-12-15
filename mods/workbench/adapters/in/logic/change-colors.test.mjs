// node --test: each kind of changed line range has its theme color, and no other kind does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changeColor } from "./change-colors.js";
import { lineChanges } from "../../../core/domain/line-changes.js";

const t = { ansi2: "green", ansi3: "yellow", ansi4: "blue", muted: "gray" };

test("the four kinds line-changes.js makes are added green, modified blue, whitespace yellow, deleted gray", () => {
  const kindOf = (base, text) => lineChanges(base, text).ranges[0].kind;
  assert.equal(changeColor(t, kindOf("a\n", "a\nb\n")), "green");
  assert.equal(changeColor(t, kindOf("a\n", "b\n")), "blue");
  assert.equal(changeColor(t, kindOf("a b\n", "a  b\n")), "yellow");
  assert.equal(changeColor(t, kindOf("a\nb\n", "a\n")), "gray");
});

test("another kind is refused", () => {
  assert.throws(() => changeColor(t, "moved"), /no change kind moved/);
  assert.throws(() => changeColor(t, "toString"), /no change kind toString/);
});
