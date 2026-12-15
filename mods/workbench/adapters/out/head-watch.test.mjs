// bun test ./head-watch.test.mjs: the HEAD watch a copy's file tabs share asks each
// repository's HEAD once for all its listeners, tells them only when it names another commit,
// and asks on its own only while a listener is shown and the copy is drawn; every timer and task
// goes through the cx of the call that asks for it (no app, no git: a fake runner, timer and cx).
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

// The host's timers and tasks on a time the test moves. Each callback gets its own cx, which
// ends with the callback (a task's with its promise): one used after that is recorded in
// misused, and throws, as Herdr has a cx used only in its own callback. notify() draws the copy
// (draw: its render) unless it is hidden, as a copy behind another Herdr tab is not drawn.
const fakeTimer = () => {
  let now = 0, refusing = false, hidden = false, draw = null;
  const timers = new Set(), misused = [];
  const cxOf = (name) => {
    const c = {
      live: true,
      use(what) {
        if (c.live) return;
        misused.push(`${what} on the cx of ${name}`);
        throw new Error("a cx used after its callback");
      },
      timer: {
        after: (ms, fire) => {
          c.use("timer.after");
          if (refusing) throw new Error("exceeded the per-runtime outstanding host task limit of 1024");
          const t = { at: now + ms, fire };
          timers.add(t);
          return { cancel: () => { timers.delete(t); } };
        },
      },
      spawn: (fn) => {
        c.use("spawn");
        const task = cxOf("a task");
        Promise.resolve(fn(task)).finally(() => { task.live = false; });
      },
      notify: () => {
        c.use("notify");
        if (!hidden && draw) drawNow();
      },
    };
    return c;
  };
  const drawNow = () => {
    const render = cxOf("a render");
    draw(render);
    render.live = false;
  };
  const advance = async (ms) => {
    const end = now + ms;
    for (;;) {
      await settle();
      const due = [...timers].filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers.delete(due);
      now = due.at;
      const fired = cxOf("a timer");
      due.fire(fired);
      fired.live = false;
    }
    now = end;
    await settle();
  };
  return {
    advance, misused, cx: cxOf, draw: drawNow,
    pending: () => timers.size,
    refuse: (on) => { refusing = on; },
    hide: (on) => { hidden = on; },
    drawWith: (fn) => { draw = fn; },
  };
};

// cx: the cx of the test's own step, live throughout.
const setup = () => {
  const g = fakeGit(), clock = fakeTimer();
  const watches = makeHeadWatches({ gitOf: g.gitOf });
  clock.drawWith((cx) => watches.drawn(cx));
  return { g, clock, watches, cx: clock.cx("the test") };
};
const repo = { on: null, root: "/r" };

test("two listeners of one repository share one read, and hear nothing while HEAD stays", async () => {
  const { g, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["one", h]) }, cx);
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["two", h]) }, cx);
  await watches.poke(repo, cx);
  assert.equal(g.calls.length, 1);
  assert.equal(g.calls[0].cwd, "/r");
  assert.deepEqual(told, []);
});

test("another commit is told to every listener once", async () => {
  const { g, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["one", h]) }, cx);
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["two", h]) }, cx);
  g.set(null, "/r", "bbb");
  await watches.poke(repo, cx);
  assert.deepEqual(told, [["one", "bbb"], ["two", "bbb"]]);
  await watches.poke(repo, cx);
  assert.deepEqual(told.length, 2);
  // A repository without commits yet names none: its first commit is a move too.
  g.set(null, "/r", null);
  await watches.poke(repo, cx);
  assert.deepEqual(told.slice(2), [["one", null], ["two", null]]);
});

test("know() moves a listener's head: a read naming the commit it knows tells nothing, one naming another tells", async () => {
  const { g, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  const l = watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) }, cx);
  l.know("bbb");
  await watches.poke(repo, cx);
  assert.deepEqual(told, ["aaa"]);
  l.know("aaa");
  await watches.poke(repo, cx);
  assert.deepEqual(told, ["aaa"]);
});

test("a listener that knew no commit hears from the second read on", async () => {
  const { g, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { tell: (h) => told.push(h) }, cx);
  await watches.poke(repo, cx);
  assert.deepEqual(told, []);
  g.set(null, "/r", "bbb");
  await watches.poke(repo, cx);
  assert.deepEqual(told, ["bbb"]);
});

test("while a listener is shown HEAD is read every POLL; with none nothing is read", async () => {
  const { g, clock, watches, cx } = setup();
  assert.equal(POLL, 10000);
  g.set(null, "/r", "aaa");
  await watches.poke(repo, cx);
  await clock.advance(3 * POLL);
  assert.equal(g.calls.length, 0);
  assert.equal(clock.pending(), 0);

  const told = [];
  const a = watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) }, cx);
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
  await watches.poke(repo, cx);
  await watches.poke(null, cx);
  assert.equal(g.calls.length, 2);
});

test("a hidden listener is told on a poke but starts no timer until shown", async () => {
  const { g, clock, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  const a = watches.listen(repo, { head: "aaa", tell: (h) => told.push(h), shown: false }, cx);
  await clock.advance(3 * POLL);
  assert.equal(g.calls.length, 0);
  g.set(null, "/r", "bbb");
  await watches.poke(repo, cx);
  assert.deepEqual(told, ["bbb"]);
  a.show(true, cx);
  await clock.advance(POLL);
  assert.equal(g.calls.length, 2);
  a.show(false, cx);
  assert.equal(clock.pending(), 0);
  await clock.advance(3 * POLL);
  assert.equal(g.calls.length, 2);
});

test("a read that fails tells nothing, and the next one is made at the next POLL", async () => {
  const { g, clock, watches, cx } = setup();
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) }, cx);
  g.set(null, "/r", new Error("fatal: bad object"));
  await watches.poke(repo, cx);
  await clock.advance(POLL);
  assert.equal(g.calls.length, 2);
  assert.deepEqual(told, []);
  g.set(null, "/r", "bbb");
  await clock.advance(POLL);
  assert.equal(g.calls.length, 3);
  assert.deepEqual(told, ["bbb"]);
});

test("a poke while a read is going waits for it and reads once more after; a tick only waits", async () => {
  const { g, clock, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) }, cx);
  const release = g.hold();
  const first = watches.poke(repo, cx);
  const second = watches.poke(repo, cx);
  const third = watches.poke(repo, cx);
  await settle();
  assert.equal(g.calls.length, 1);
  g.set(null, "/r", "bbb"); // a commit made after the first read started
  release();
  await Promise.all([first, second, third]);
  assert.equal(g.calls.length, 2);
  assert.deepEqual(told, ["bbb"]);

  const again = g.hold();
  const poked = watches.poke(repo, cx);
  await clock.advance(POLL); // the timer's read finds one going
  assert.equal(g.calls.length, 3);
  again();
  await poked;
  await settle();
  assert.equal(g.calls.length, 3);
});

test("each machine's repository is its own watch, and poke() with none named reads them all", async () => {
  const { g, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  g.set("box", "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["here", h]) }, cx);
  watches.listen({ on: "box", root: "/r" }, { head: "aaa", tell: (h) => told.push(["box", h]) }, cx);
  g.set("box", "/r", "ccc");
  await watches.poke({ on: "box", root: "/r" }, cx);
  assert.deepEqual(g.calls.map((c) => c.on), ["box"]);
  assert.deepEqual(told, [["box", "ccc"]]);
  g.set(null, "/r", "bbb");
  await watches.poke(null, cx);
  assert.deepEqual(g.calls.map((c) => c.on).sort(), ["box", "box", null].sort());
  assert.deepEqual(told.slice(1), [["here", "bbb"]]);
});

test("a listener that left mid-read is not told, and a refused timer is set again on the next poke", async () => {
  const { g, clock, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  clock.refuse(true);
  const a = watches.listen(repo, { head: "aaa", tell: (h) => told.push(["a", h]) }, cx);
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(["b", h]) }, cx);
  assert.equal(clock.pending(), 0);
  clock.refuse(false);
  const release = g.hold();
  g.set(null, "/r", "bbb");
  const poked = watches.poke(repo, cx);
  a.stop();
  release();
  await poked;
  assert.deepEqual(told, [["b", "bbb"]]);
  assert.equal(clock.pending(), 1);
});

test("close() cancels the timers and forgets every listener", async () => {
  const { g, clock, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  watches.listen(repo, { head: "aaa", tell: () => assert.fail("told after close") }, cx);
  assert.equal(clock.pending(), 1);
  watches.close();
  assert.equal(clock.pending(), 0);
  g.set(null, "/r", "bbb");
  await watches.poke(null, cx);
  assert.equal(g.calls.length, 0);
});

test("a listener's tell that throws costs only itself", async () => {
  const { g, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: () => { throw new Error("boom"); } }, cx);
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) }, cx);
  g.set(null, "/r", "bbb");
  await watches.poke(repo, cx);
  assert.deepEqual(told, ["bbb"]);
});

test("a listener asked to retry is told by the next read that works, though it names the same commit", async () => {
  const { g, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  const a = watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) }, cx);
  a.retry();
  g.set(null, "/r", new Error("fatal: unable to read"));
  await watches.poke(repo, cx);
  assert.deepEqual(told, [], "a read that fails tells nothing");
  g.set(null, "/r", "aaa");
  await watches.poke(repo, cx);
  assert.deepEqual(told, ["aaa"]);
  await watches.poke(repo, cx);
  assert.deepEqual(told, ["aaa"], "once");
});

test("pokeRoot reads every machine's watch of that root, and no other", async () => {
  const { g, watches, cx } = setup();
  for (const [on, root] of [[null, "/r"], ["m", "/r"], [null, "/s"]]) {
    g.set(on, root, "aaa");
    watches.listen({ on, root }, { head: "aaa", tell: () => {}, shown: false }, cx);
  }
  await watches.pokeRoot("/r", cx);
  assert.deepEqual(g.calls.map((c) => [c.on, c.cwd]).sort(), [["m", "/r"], [null, "/r"]].sort());
  await watches.pokeRoot("/elsewhere", cx);
  assert.equal(g.calls.length, 2, "a root no watch has reads nothing");
});

test("a copy not drawn since the last timer reads nothing and sets no timer; drawn again, it reads once and goes on", async () => {
  const { g, clock, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) }, cx);
  // The pane's Herdr tab goes behind another: the listener stays shown in the pane.
  clock.hide(true);
  await clock.advance(POLL);
  assert.equal(g.calls.length, 1, "the copy was drawn when it listened");
  g.set(null, "/r", "bbb");
  await clock.advance(5 * POLL);
  assert.equal(g.calls.length, 1, "hidden: nothing read");
  assert.equal(clock.pending(), 0, "hidden: no timer left");
  assert.deepEqual(told, []);

  clock.hide(false);
  clock.draw();
  clock.draw();
  await clock.advance(0);
  assert.equal(g.calls.length, 2, "drawn again: one read, however often drawn");
  assert.deepEqual(told, ["bbb"]);
  await clock.advance(2 * POLL);
  assert.equal(g.calls.length, 4, "the timer goes on while drawn");
  assert.deepEqual(clock.misused, []);
});

test("a timer the host refuses after a read is asked for at the next drawing", async () => {
  const { g, clock, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) }, cx);
  clock.refuse(true);
  await clock.advance(POLL);
  assert.equal(g.calls.length, 1, "the timer's read");
  assert.equal(clock.pending(), 0, "the next timer refused");
  clock.refuse(false);
  g.set(null, "/r", "bbb");
  clock.draw();
  clock.draw();
  await clock.advance(0);
  assert.equal(g.calls.length, 2, "drawn: the owed read, once");
  assert.deepEqual(told, ["bbb"]);
  await clock.advance(POLL);
  assert.equal(g.calls.length, 3, "and the timer goes on");
  assert.deepEqual(clock.misused, []);
});

test("a poke with no cx reads at the copy's next drawing", async () => {
  const { g, clock, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h), shown: false }, cx);
  g.set(null, "/r", "bbb");
  await watches.poke(repo);
  await watches.pokeRoot("/r");
  assert.equal(g.calls.length, 0);
  clock.draw();
  await clock.advance(0);
  assert.equal(g.calls.length, 1);
  assert.deepEqual(told, ["bbb"]);
  assert.deepEqual(clock.misused, []);
});

test("no cx is used after its callback: timers, reads and what a listener is told run on their own", async () => {
  const { g, clock, watches } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  const step = clock.cx("the step that listened");
  // The listener schedules on the cx it is told with, as change-track.js headMoved does.
  const a = watches.listen(repo, { head: "aaa", tell: (h, cx) => { cx.timer.after(0, () => told.push(h)); } }, step);
  step.live = false;
  g.set(null, "/r", "bbb");
  await clock.advance(POLL);
  assert.deepEqual(told, ["bbb"]);
  g.set(null, "/r", "ccc");
  await clock.advance(POLL);
  assert.deepEqual(told, ["bbb", "ccc"]);
  const later = clock.cx("a later step");
  a.show(false, later);
  a.show(true, later);
  later.live = false;
  g.set(null, "/r", "ddd");
  await clock.advance(POLL);
  assert.deepEqual(told, ["bbb", "ccc", "ddd"]);
  assert.deepEqual(clock.misused, []);
});

test("a task the host refuses leaves the read owed until the next drawing", async () => {
  const { g, clock, watches, cx } = setup();
  g.set(null, "/r", "aaa");
  const told = [];
  watches.listen(repo, { head: "aaa", tell: (h) => told.push(h) }, cx);
  g.set(null, "/r", "bbb");
  const refused = clock.cx("a refusing step");
  refused.spawn = () => { throw new Error("exceeded the per-runtime outstanding host task limit of 1024"); };
  await watches.poke(repo, refused);
  assert.equal(g.calls.length, 0);
  clock.draw();
  await clock.advance(0);
  assert.deepEqual(told, ["bbb"]);
});
