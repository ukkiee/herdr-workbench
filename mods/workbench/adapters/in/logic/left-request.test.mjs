// node --test: how a panel's copy started after a request was posted finds it among the events the
// bus keeps (leftFor), and how one acted on is told and known again (tookEvent, takenAlready).
import { test } from "node:test";
import assert from "node:assert/strict";
import { takenType, tookEvent, takenAlready, leftFor } from "./left-request.js";

const SPACE = "s1";
const ask = (key, space = SPACE, type = "log-path") => ({ type, key, space, until: 1 });

test("a copy that acted on a request posts <type>-taken with its key", () => {
  assert.equal(takenType("files-reveal"), "files-reveal-taken");
  assert.deepEqual(tookEvent(ask("k1")), { type: "log-path-taken", key: "k1" });
});

test("the newest request of that type and window is found, unless a copy said it took that one", () => {
  const first = ask("k1"), second = ask("k2"), there = ask("k3", "s2");
  const changed = { type: "changed", root: "/work/app" };
  assert.deepEqual(leftFor([first, changed, second, there], "log-path", SPACE), second, "the newest of its window");
  assert.deepEqual(leftFor([first, changed, second, there], "log-path", "s2"), there);
  assert.equal(leftFor([first, second], "log-path", "s3"), null, "none for another window");
  assert.equal(leftFor([first, second, tookEvent(second)], "log-path", SPACE), null, "the newest taken: none, not the older one");
  assert.deepEqual(leftFor([first, second, tookEvent(first)], "log-path", SPACE), second, "an older one taken leaves the newest");
  assert.equal(leftFor([], "log-path", SPACE), null);
  assert.equal(leftFor(undefined, "log-path", SPACE), null);
  // A window with no active space asked: only a copy with none finds it.
  assert.deepEqual(leftFor([ask("k4", null)], "log-path", null), ask("k4", null));
  assert.equal(leftFor([ask("k4", null)], "log-path", SPACE), null);
});

test("each type is its own: another type's request, or its taken event, counts for nothing", () => {
  const reveal = ask("k1", SPACE, "files-reveal"), log = ask("k2");
  assert.deepEqual(leftFor([reveal, log], "files-reveal", SPACE), reveal);
  assert.deepEqual(leftFor([reveal, log], "log-path", SPACE), log);
  assert.deepEqual(leftFor([reveal, { type: "log-path-taken", key: "k1" }], "files-reveal", SPACE), reveal);
  assert.equal(leftFor([reveal, tookEvent(reveal)], "files-reveal", SPACE), null);
});

test("a request with no key is never found nor taken for the one acted on", () => {
  assert.equal(leftFor([{ ...ask("k1"), key: undefined }], "log-path", SPACE), null);
  assert.equal(takenAlready(ask("k1"), "k1"), true);
  assert.equal(takenAlready(ask("k1"), "k2"), false);
  assert.equal(takenAlready(ask(undefined), undefined), false);
  assert.equal(takenAlready(ask(undefined), null), false);
});
