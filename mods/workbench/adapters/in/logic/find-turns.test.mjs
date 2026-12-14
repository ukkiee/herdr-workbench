// node --test: find split into timer turns, the watch over a turn Herdr cuts, and what each
// search reports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findTurns, TURN_MS, WATCH_MS, SLOW_KEPT } from "./find-turns.js";
import { queryOf, matchesFrom, replacementOf, replaceAllSpan } from "../../../core/domain/find-query.js";

// What Herdr throws when a mod has too many host tasks outstanding.
const REFUSED = "cx.timer.after(ms, fn) exceeded the per-runtime outstanding host task limit of 1024";

// Herdr stopping a step: it stops where it stands, so nothing after the cut runs.
class Cut extends Error {}

// The host as the turns meet it: cx.timer.after(ms, fn) holds fn, which the host later calls
// with a new cx (one per handler), and returns a task whose cancel() keeps fn from running.
// The clock moves only while JS runs: each read of it is a millisecond of work. cut() makes
// the next read stop the step, as Herdr does to a turn caught in one exec.
function host({ refuse = () => false } = {}) {
  let time = 1000, cutting = false, calls = 0;
  const timers = [];
  const cxOf = (name) => ({
    name,
    timer: {
      after(ms, fn) {
        if (refuse(ms)) throw new Error(REFUSED);
        const timer = { ms, fn, cancelled: false, ran: false };
        timers.push(timer);
        return { cancel() { timer.cancelled = true; } };
      },
    },
  });
  const waiting = (ms) => timers.filter((timer) => timer.ms === ms && !timer.cancelled && !timer.ran);
  const run = (timer) => {
    timer.ran = true;
    timer.fn(cxOf(`timer ${++calls}`));
  };
  return {
    cx: cxOf("caller"),
    timers,
    waiting,
    now() {
      if (cutting) { cutting = false; throw new Cut(); }
      return ++time;
    },
    time: () => time,
    cut() { cutting = true; },
    // The host runs one waiting timer of `ms`, the oldest.
    ring(ms) {
      const [timer] = waiting(ms);
      assert.ok(timer, `a ${ms} ms timer waits`);
      run(timer);
    },
    // The host runs the 0 ms turns until none waits.
    drain() {
      for (let timer = waiting(0)[0]; timer; timer = waiting(0)[0]) run(timer);
    },
  };
}

const plain = (text, options = {}) => ({ text, matchCase: false, words: false, regex: false, ...options });
const regex = (text, options = {}) => plain(text, { regex: true, ...options });

// A report that keeps each event with the name of the cx it came with.
function events() {
  const seen = [];
  const report = (event, cx) => seen.push({ ...event, cx: cx.name });
  return { seen, report, kinds: () => seen.map((event) => event.kind), last: () => seen.at(-1) };
}

test("a small text is found in the first turn, in the caller's own call, with no timer left", () => {
  const h = host(), turns = findTurns({ now: h.now }), e = events();
  turns.find(h.cx, { source: "Site site", query: plain("site") }, e.report);
  assert.deepEqual(e.seen, [{ kind: "done", matches: matchesFrom("Site site", queryOf(plain("site"))).matches, capped: false, cx: "caller" }]);
  assert.equal(h.waiting(0).length, 0);
  assert.equal(h.waiting(WATCH_MS).length, 0, "the turn's watch is cancelled once it ends");
  assert.equal(h.timers.filter((timer) => timer.ms === WATCH_MS).length, 1, "the turn was watched");
});

test("a turn ends once TURN_MS has passed on the clock and leaves the rest to a 0 ms timer", () => {
  const h = host(), turns = findTurns({ now: h.now }), e = events();
  const source = "a ".repeat(5000);
  const started = h.time();
  let ended = 0;
  turns.find(h.cx, { source, query: plain("a") }, (event, cx) => { ended ||= h.time(); e.report(event, cx); });
  assert.deepEqual(e.kinds(), ["progress"]);
  assert.ok(ended - started >= TURN_MS, `the turn ran ${ended - started} ms`);
  assert.ok(ended - started <= TURN_MS + 2, `the turn stopped at its budget, not ${ended - started} ms`);
  const first = e.seen[0].count;
  assert.ok(first > 0 && first < 5000, `the first turn found ${first}`);
  assert.equal(h.waiting(0).length, 1, "one turn waits");
  h.drain();
  const counts = e.seen.filter((event) => event.kind === "progress").map((event) => event.count);
  assert.ok(counts.every((count, i) => i === 0 || count > counts[i - 1]), "each turn finds on from the last");
  assert.equal(e.last().kind, "done");
  assert.equal(e.last().matches.length, 5000);
  assert.match(e.last().cx, /^timer /, "a later turn reports with its timer's cx");
});

test("turns together find what one call over the whole text finds", () => {
  const source = "foo Foo food fooBar 가나foo foo_bar 😀foo\n".repeat(300);
  const cases = [
    [plain("foo"), Infinity],
    [plain("foo", { matchCase: true }), Infinity],
    [plain("foo", { words: true }), Infinity],
    [regex("^foo|o\\b"), Infinity],
    [regex("f(o+)"), 7],
    [regex("fo{2}"), 1000],
  ];
  for (const [query, limit] of cases) {
    const h = host(), turns = findTurns({ now: h.now }), e = events();
    turns.find(h.cx, { source, query, limit }, e.report);
    h.drain();
    const whole = matchesFrom(source, queryOf(query), { limit });
    assert.equal(e.last().kind, "done", query.text);
    assert.deepEqual(e.last().matches, whole.matches, query.text);
    assert.equal(e.last().capped, !whole.done, query.text);
    assert.ok(e.seen.length > 1 || limit === 7, `${query.text} took several turns`);
  }
});

test("the caller's limit caps the count, and with no limit replace all finds every match", () => {
  const source = "e".repeat(10005);
  const capped = host(), e = events();
  findTurns({ now: capped.now }).find(capped.cx, { source, query: plain("e"), limit: 10000 }, e.report);
  capped.drain();
  assert.equal(e.last().matches.length, 10000);
  assert.equal(e.last().capped, true);
  const all = host(), f = events();
  findTurns({ now: all.now }).find(all.cx, { source, query: plain("e") }, f.report);
  all.drain();
  assert.equal(f.last().matches.length, 10005);
  assert.equal(f.last().capped, false);
});

test("a new find drops the one going, and drop stops it: the dropped search reports nothing more", () => {
  const source = "ab ".repeat(3000);
  const h = host(), turns = findTurns({ now: h.now }), a = events(), b = events();
  turns.find(h.cx, { source, query: plain("a") }, a.report);
  assert.deepEqual(a.kinds(), ["progress"]);
  turns.find(h.cx, { source, query: plain("b") }, b.report);
  assert.equal(h.waiting(0).length, 1, "only the new search's turn waits");
  h.drain();
  assert.deepEqual(a.kinds(), ["progress"]);
  assert.equal(b.last().kind, "done");
  assert.equal(b.last().matches.length, 3000);

  const c = events();
  turns.find(h.cx, { source, query: plain("a") }, c.report);
  turns.drop();
  assert.equal(h.waiting(0).length + h.waiting(WATCH_MS).length, 0, "no timer of it is left");
  h.drain();
  assert.deepEqual(c.kinds(), ["progress"]);
});

test("queryOf's errors and an empty text are reported at once, with no turn", () => {
  for (const [query, kind] of [[regex("("), "invalid"], [regex("a*"), "vague"], [plain(""), "empty"]]) {
    const h = host(), e = events();
    findTurns({ now: h.now }).find(h.cx, { source: "aaa", query }, e.report);
    assert.deepEqual(e.seen, [{ kind, cx: "caller" }], query.text);
    assert.equal(h.timers.length, 0, query.text);
  }
});

test("a caller's mistake throws and leaves the search going", () => {
  const h = host(), turns = findTurns({ now: h.now }), e = events();
  turns.find(h.cx, { source: "a ".repeat(3000), query: plain("a") }, e.report);
  const mistakes = [
    { source: "a", query: plain("a"), limit: 0 },
    { source: "a", query: plain("a"), limit: 1.5 },
    { source: null, query: plain("a") },
    { source: "a", query: { text: "a", regex: false } },
    { source: "a", query: plain("a"), replacement: ["b"] },
    { source: "a", query: plain("a"), replacementText: "b" },
  ];
  for (const request of mistakes) assert.throws(() => turns.find(h.cx, request, () => {}), /./, JSON.stringify(request));
  assert.throws(() => turns.find(h.cx, { source: "a", query: plain("a") }, null), TypeError);
  h.drain();
  assert.equal(e.last().kind, "done");
  assert.equal(e.last().matches.length, 3000);
});

// A turn cut in its second turn, as a pattern that backtracks without end would be once it
// reached that part of the text; its watch then rings.
function cutSearch(h, turns, query, source) {
  const e = events();
  turns.find(h.cx, { source, query }, e.report);
  assert.deepEqual(e.kinds(), ["progress"]);
  h.cut();
  assert.throws(() => h.ring(0), Cut);
  assert.deepEqual(e.kinds(), ["progress"], "a cut turn reports nothing");
  assert.equal(h.waiting(WATCH_MS).length, 1, "the cut turn's watch still waits");
  return e;
}

// The pattern the host cuts here; any that takes several turns does for the test.
const SLOW = regex("a+b");
const TEXT = "aab ".repeat(2000);

test("the watch rings over a cut turn: the search stops as slow", () => {
  const h = host(), turns = findTurns({ now: h.now });
  const e = cutSearch(h, turns, SLOW, TEXT);
  h.ring(WATCH_MS);
  assert.deepEqual(e.kinds(), ["progress", "slow"]);
  assert.match(e.last().cx, /^timer /);
  assert.equal(h.waiting(0).length, 0, "nothing goes on");
});

test("a slow pattern is not run again, on an edited document too, after other patterns ran", () => {
  const h = host(), turns = findTurns({ now: h.now });
  cutSearch(h, turns, SLOW, TEXT);
  h.ring(WATCH_MS);
  const before = h.timers.length;
  for (const source of [TEXT, `${TEXT}x`]) {
    const e = events();
    turns.find(h.cx, { source, query: SLOW }, e.report);
    assert.deepEqual(e.seen, [{ kind: "slow", cx: "caller" }]);
  }
  assert.equal(h.timers.length, before, "no turn ran");

  const option = events();
  turns.find(h.cx, { source: TEXT, query: { ...SLOW, matchCase: true } }, option.report);
  h.drain();
  assert.equal(option.last().kind, "done", "another option runs");
  const other = events();
  turns.find(h.cx, { source: TEXT, query: regex("b") }, other.report);
  h.drain();
  assert.equal(other.last().kind, "done", "another text runs");

  const back = events();
  turns.find(h.cx, { source: TEXT, query: SLOW }, back.report);
  assert.deepEqual(back.seen, [{ kind: "slow", cx: "caller" }], "back to the slow text, it is still not run");
});

test("the memory keeps the last SLOW_KEPT cut patterns", () => {
  const h = host(), memory = { slow: [] }, turns = findTurns({ now: h.now, memory });
  for (let i = 0; i <= SLOW_KEPT; i++) {
    cutSearch(h, turns, regex(`a+b|x${i}`), TEXT);
    h.ring(WATCH_MS);
  }
  assert.equal(memory.slow.length, SLOW_KEPT);
  const first = events(), last = events();
  turns.find(h.cx, { source: TEXT, query: regex(`a+b|x${SLOW_KEPT}`) }, last.report);
  assert.deepEqual(last.kinds(), ["slow"], "the latest is kept");
  turns.find(h.cx, { source: TEXT, query: regex("a+b|x0") }, first.report);
  assert.notEqual(first.seen[0].kind, "slow", "the oldest is forgotten");
});

test("a find while a turn is still open after a cut takes it as slow, for a watch the host may not ring", () => {
  const h = host(), turns = findTurns({ now: h.now });
  const first = cutSearch(h, turns, SLOW, TEXT);
  const again = events();
  turns.find(h.cx, { source: TEXT, query: SLOW }, again.report);
  assert.deepEqual(again.seen, [{ kind: "slow", cx: "caller" }]);
  assert.equal(h.waiting(WATCH_MS).length, 0, "the cut search's watch is cancelled");
  assert.deepEqual(first.kinds(), ["progress"], "the cut search reports nothing more");

  const h2 = host(), other = findTurns({ now: h2.now });
  cutSearch(h2, other, SLOW, TEXT);
  other.drop();
  const after = events();
  other.find(h2.cx, { source: TEXT, query: SLOW }, after.report);
  assert.deepEqual(after.kinds(), ["slow"], "a drop over an open turn counts the same");
});

test("the memory keeps a cut pattern for the turns of a find bar opened again, whatever another bar runs", () => {
  const h = host(), memory = { slow: [] };
  cutSearch(h, findTurns({ now: h.now, memory }), SLOW, TEXT);
  h.ring(WATCH_MS);
  const elsewhere = events();
  findTurns({ now: h.now, memory }).find(h.cx, { source: TEXT, query: plain("other") }, elsewhere.report);
  h.drain();
  assert.equal(elsewhere.last().kind, "done");
  const e = events();
  findTurns({ now: h.now, memory }).find(h.cx, { source: TEXT, query: SLOW }, e.report);
  assert.deepEqual(e.kinds(), ["slow"]);
  const typed = events();
  findTurns({ now: h.now, memory }).find(h.cx, { source: TEXT, query: { ...SLOW, text: "a+c" } }, typed.report);
  h.drain();
  assert.equal(typed.last().kind, "done", "another text runs");
});

test("with a replacement, the span is made in the turns too, and a turn cut there is slow for that replacement only", () => {
  const source = "ab ".repeat(15), query = plain("a");
  const replacementText = "\\Uxy";
  const replacement = replacementOf(queryOf(query), replacementText).replacement;
  const whole = replaceAllSpan(source, matchesFrom(source, queryOf(query)).matches, replacement);
  const h = host(), memory = { slow: [] }, turns = findTurns({ now: h.now, memory }), e = events();
  turns.find(h.cx, { source, query, replacement, replacementText }, e.report);
  h.drain();
  assert.equal(e.last().kind, "done");
  assert.deepEqual(e.last().span, whole);
  assert.ok(e.seen.length > 1, "the span took turns of its own");

  // Every match is found in the first turn; the turn after it is cut while making the span.
  const cut = events();
  turns.find(h.cx, { source, query, replacement, replacementText }, cut.report);
  assert.deepEqual(cut.seen.map((event) => [event.kind, event.count]), [["progress", 15]]);
  h.cut();
  assert.throws(() => h.ring(0), Cut);
  h.ring(WATCH_MS);
  assert.deepEqual(cut.kinds(), ["progress", "slow"]);
  const again = events();
  turns.find(h.cx, { source, query, replacement, replacementText }, again.report);
  assert.deepEqual(again.kinds(), ["slow"], "the same replacement is not made again");
  const count = events();
  turns.find(h.cx, { source, query }, count.report);
  h.drain();
  assert.equal(count.last().kind, "done", "the pattern still counts");
  const other = events();
  turns.find(h.cx, { source, query, replacement: replacementOf(queryOf(query), "z").replacement, replacementText: "z" }, other.report);
  h.drain();
  assert.equal(other.last().kind, "done", "another replacement is made");
});

test("a cut replacement is kept as typed: another text that reads the same still runs", () => {
  const source = "ab ".repeat(15), query = regex("a");
  const typed = "x\\ny", same = "x\ny";
  assert.deepEqual(replacementOf(queryOf(query), typed).replacement, replacementOf(queryOf(query), same).replacement);
  const h = host(), turns = findTurns({ now: h.now, memory: { slow: [] } }), cut = events();
  turns.find(h.cx, { source, query, replacement: replacementOf(queryOf(query), typed).replacement, replacementText: typed }, cut.report);
  h.cut();
  assert.throws(() => h.ring(0), Cut);
  h.ring(WATCH_MS);
  assert.deepEqual(cut.kinds(), ["progress", "slow"]);
  const other = events();
  turns.find(h.cx, { source, query, replacement: replacementOf(queryOf(query), same).replacement, replacementText: same }, other.report);
  h.drain();
  assert.equal(other.last().kind, "done");
});

test("an array source is searched part by part, at offsets in the parts joined with a line break", () => {
  const h = host(), e = events();
  findTurns({ now: h.now }).find(h.cx, { source: ["a", "b"], query: regex("a\\s+b|b") }, e.report);
  h.drain();
  assert.deepEqual(e.last().matches.map(({ start, end }) => [start, end]), [[2, 3]]);
  const f = events();
  findTurns({ now: h.now }).find(h.cx, { source: ["ab", "", "b"], query: regex("[\\s\\S]+") }, f.report);
  h.drain();
  assert.deepEqual(f.last().matches.map(({ start, end }) => [start, end]), [[0, 2], [4, 5]]);
});

test("a refused timer: the next turn's stops the search as refused, the watch's leaves the turn unwatched", () => {
  const h = host({ refuse: (ms) => ms === 0 }), e = events();
  findTurns({ now: h.now }).find(h.cx, { source: "a ".repeat(3000), query: plain("a") }, e.report);
  assert.equal(e.seen.length, 1);
  assert.equal(e.seen[0].kind, "refused");
  assert.ok(e.seen[0].count > 0 && e.seen[0].count < 3000);

  const w = host({ refuse: (ms) => ms === WATCH_MS }), f = events();
  findTurns({ now: w.now }).find(w.cx, { source: "a ".repeat(3000), query: plain("a") }, f.report);
  w.drain();
  assert.equal(f.last().kind, "done");
  assert.equal(f.last().matches.length, 3000);
});
