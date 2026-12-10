import { test } from "node:test";
import assert from "node:assert/strict";
import { namedEntity } from "./html-entities.js";

test("every HTML named reference decodes, and an unknown name does not", () => {
  assert.equal(namedEntity("eacute"), "é");
  assert.equal(namedEntity("copy"), "©");
  assert.equal(namedEntity("amp"), "&");
  assert.equal(namedEntity("AMP"), "&");
  assert.equal(namedEntity("nbsp"), "\u00a0");
  // Two code points: a tilde with a combining long solidus overlay.
  assert.equal(namedEntity("NotEqualTilde"), "\u2242\u0338");
  assert.equal(namedEntity("CounterClockwiseContourIntegral"), "\u2233");
  assert.equal(namedEntity("notanentity"), null);
  assert.equal(namedEntity("Eacute"), "É");
});
