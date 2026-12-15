// bun test ./head-watch.test.mjs: the HEAD watch a copy's file tabs share asks each
// repository's HEAD once for all its listeners, tells them only when it names another commit,
// and asks on its own only while a listener is shown (no app, no git: a fake runner and timer).
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHeadWatches, POLL } from "./head-watch.js";

const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((go) => setImmediate(go)); };

// A runner per machine whose HEAD the test sets: head(on, root) = hash | null, or an Error
// for a read that fails. hold() makes reads wait until release().
const fakeGit = () => {
  const heads = new Map(), calls = [];
  let held = null;
  const answer = (on, root) => {
    const h = heads.get(`${on}|${root}`);
    if (h instanceof Error) return { ok: false, code: 128, out: "", err: h.message };
    if (h === null || h === undefined) return { ok: false, code: 1, out: "", err: "" };
    return { ok: true, code: 0, out: `${h}\n`, err: "" };
  };
  const gitOf = (on) => ({
    read: (cwd, args, options) => {
      calls.push({ on, cwd, args, options });
      if (!held) return Promise.resolve(answer(on, cwd));
      return held.then(() => answer(on, cwd));
    },
  });
  return {
    gitOf, calls,
    set: (on, root, h) => heads.set(`${on}|${root}`, h),
    hold: () => { let go; held = new Promise((r) => { go = r; }); return () => { held = null; go(); }; },
  };
};

// The host's one-shot timer on a time the test moves.
const fakeTimer = () => {
  let now = 0, refusing = false;
  const timers = new Set();
  const arm = (ms, fire) => {
    if (refusing) throw new Error("exceeded the per-runtime outstanding host task limit of 1024");
    const t = { at: now + ms, fire };
    timers.add(t);
    return { cancel: () => { timers.delete(t); } };
  };
  const advance = async (ms) => {
    const end = now + ms;
    for (;;) {
      await settle();
      const due = [...timers].filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers.delete(due);
      now = due.at;
      due.fire();
    }
    now = end;
    await settle();
  };
  return { arm, advance, pending: () => timers.size, refuse: (on) => { refusing = on; } };
};

const setup = () => {
  const g = fakeGit(), clock = fakeTimer();
  const watches = makeHeadWatches({ gitOf: g.gitOf, arm: clock.arm });
  return { g, clock, watches };
};
const repo = { on: null, root: "/r" };

test("two listeners of one repository share one read, and hear nothing while HEAD stays", async () => {
  const { g, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["one", h]) });
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["two", h]) });
  await watches.poke(repo);
  assert.equal(g.calls.length, 1);
  assert.equal(g.calls[0].cwd, "/r");
  assert.deepEqual(told, []);
});

test("another commit is told to every listener once", async () => {
  const { g, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["one", h]) });
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["two", h]) });
  g.set(null, "/r", "bbb");
  await watches.poke(repo);
  assert.deepEqual(told, [["one", "bbb"], ["two", "bbb"]]);
  await watches.poke(repo);
  assert.deepEqual(told.length, 2);
  // A repository without commits yet names none: its first commit is a move too.
  g.set(null, "/r", null);
  await watches.poke(repo);
  assert.deepEqual(told.slice(2), [["one", null], ["two", null]]);
});

test("know() moves a listener's head: a read naming the commit it knows tells nothing, one naming another tells", async () => {
  const { g, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  const l = watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) });
  l.know("bbb");
  await watches.poke(repo);
  assert.deepEqual(told, ["aaa"]);
  l.know("aaa");
  await watches.poke(repo);
  assert.deepEqual(told, ["aaa"]);
});

test("a listener that knew no commit hears from the second read on", async () => {
  const { g, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { tell: (h) => told.push(h) });
  await watches.poke(repo);
  assert.deepEqual(told, []);
  g.set(null, "/r", "bbb");
  await watches.poke(repo);
  assert.deepEqual(told, ["bbb"]);
});

test("while a listener is shown HEAD is read every POLL; with none nothing is read", async () => {
  const { g, clock, watches } = setup();
  assert.equal(POLL, 10000);
  g.set(null, "/r", "aaa");
  await watches.poke(repo);
  await clock.advance(3 * POLL);
  assert.equal(g.calls.length, 0);
  assert.equal(clock.pending(), 0);

  const told = [];
  const a = watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) });
  await clock.advance(POLL - 1);
  assert.equal(g.calls.length, 0);
  await clock.advance(1);
  assert.equal(g.calls.length, 1);
  g.set(null, "/r", "bbb");
  await clock.advance(POLL);
  assert.equal(g.calls.length, 2);
  assert.deepEqual(told, ["bbb"]);

  a.stop();
  assert.equal(clock.pending(), 0);
  await clock.advance(3 * POLL);
  await watches.poke(repo);
  await watches.poke();
  assert.equal(g.calls.length, 2);
});

test("a hidden listener is told on a poke but starts no timer until shown", async () => {
  const { g, clock, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  const a = watches.listen(repo, { head: "aaa", tell: (h) => told.push(h), shown: false });
  await clock.advance(3 * POLL);
  assert.equal(g.calls.length, 0);
  g.set(null, "/r", "bbb");
  await watches.poke(repo);
  assert.deepEqual(told, ["bbb"]);
  a.show(true);
  await clock.advance(POLL);
  assert.equal(g.calls.length, 2);
  a.show(false);
  assert.equal(clock.pending(), 0);
  await clock.advance(3 * POLL);
  assert.equal(g.calls.length, 2);
});

test("a read that fails tells nothing, and the next one is made at the next POLL", async () => {
  const { g, clock, watches } = setup();
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) });
  g.set(null, "/r", new Error("fatal: bad object"));
  await watches.poke(repo);
  await clock.advance(POLL);
  assert.equal(g.calls.length, 2);
  assert.deepEqual(told, []);
  g.set(null, "/r", "bbb");
  await clock.advance(POLL);
  assert.equal(g.calls.length, 3);
  assert.deepEqual(told, ["bbb"]);
});

test("a poke while a read is going waits for it and reads once more after; a tick only waits", async () => {
  const { g, clock, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) });
  const release = g.hold();
  const first = watches.poke(repo);
  const second = watches.poke(repo);
  const third = watches.poke(repo);
  await settle();
  assert.equal(g.calls.length, 1);
  g.set(null, "/r", "bbb"); // a commit made after the first read started
  release();
  await Promise.all([first, second, third]);
  assert.equal(g.calls.length, 2);
  assert.deepEqual(told, ["bbb"]);

  const again = g.hold();
  const poked = watches.poke(repo);
  await clock.advance(POLL); // the timer's read finds one going
  assert.equal(g.calls.length, 3);
  again();
  await poked;
  await settle();
  assert.equal(g.calls.length, 3);
});

test("each machine's repository is its own watch, and poke() with none named reads them all", async () => {
  const { g, watches } = setup();
  g.set(null, "/r", "aaa");
  g.set("box", "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["here", h]) });
  watches.listen({ on: "box", root: "/r" }, { head: "aaa", tell: (h) => told.push(["box", h]) });
  g.set("box", "/r", "ccc");
  await watches.poke({ on: "box", root: "/r" });
  assert.deepEqual(g.calls.map((c) => c.on), ["box"]);
  assert.deepEqual(told, [["box", "ccc"]]);
  g.set(null, "/r", "bbb");
  await watches.poke();
  assert.deepEqual(g.calls.map((c) => c.on).sort(), ["box", "box", null].sort());
  assert.deepEqual(told.slice(1), [["here", "bbb"]]);
});

test("a listener that left mid-read is not told, and a refused timer is set again on the next poke", async () => {
  const { g, clock, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  clock.refuse(true);
  const a = watches.listen(repo, { head: "aaa", tell: (h) => told.push(["a", h]) });
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["b", h]) });
  assert.equal(clock.pending(), 0);
  clock.refuse(false);
  const release = g.hold();
  g.set(null, "/r", "bbb");
  const poked = watches.poke(repo);
  a.stop();
  release();
  await poked;
  assert.deepEqual(told, [["b", "bbb"]]);
  assert.equal(clock.pending(), 1);
});

test("close() cancels the timers and forgets every listener", async () => {
  const { g, clock, watches } = setup();
  g.set(null, "/r", "aaa");
  watches.listen(repo, { head: "aaa", tell: () => assert.fail("told after close") });
  assert.equal(clock.pending(), 1);
  watches.close();
  assert.equal(clock.pending(), 0);
  g.set(null, "/r", "bbb");
  await watches.poke();
  assert.equal(g.calls.length, 0);
});

test("a listener's tell that throws costs only itself", async () => {
  const { g, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: () => { throw new Error("boom"); } });
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) });
  g.set(null, "/r", "bbb");
  await watches.poke(repo);
  assert.deepEqual(told, ["bbb"]);
});

test("a listener asked to retry is told by the next read that works, though it names the same commit", async () => {
  const { g, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  const a = watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) });
  a.retry();
  g.set(null, "/r", new Error("fatal: unable to read"));
  await watches.poke(repo);
  assert.deepEqual(told, [], "a read that fails tells nothing");
  g.set(null, "/r", "aaa");
  await watches.poke(repo);
  assert.deepEqual(told, ["aaa"]);
  await watches.poke(repo);
  assert.deepEqual(told, ["aaa"], "once");
});

test("pokeRoot reads every machine's watch of that root, and no other", async () => {
  const { g, watches } = setup();
  for (const [on, root] of [[null, "/r"], ["m", "/r"], [null, "/s"]]) {
    g.set(on, root, "aaa");
    watches.listen({ on, root }, { head: "aaa", tell: () => {}, shown: false });
  }
  await watches.pokeRoot("/r");
  assert.deepEqual(g.calls.map((c) => [c.on, c.cwd]).sort(), [["m", "/r"], [null, "/r"]].sort());
  await watches.pokeRoot("/elsewhere");
  assert.equal(g.calls.length, 2, "a root no watch has reads nothing");
});
