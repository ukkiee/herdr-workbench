// bun log-path.test.mjs: Show History's request, as sent (logPathRequest) and as each copy
// takes it (logPathAction), the filter values it leaves (withPath), a Log panel started after the
// request was posted taking it, one moving to another repository keeping the Path filter it sets
// there, and one whose followed folder moved while it was hidden deciding it on the repository
// moved to (bun only).
import assert from "node:assert/strict";
import { LOG_PATH, LOG_PATH_MS, logPathRequest, logPathAction, withPath } from "./log-path.js";
import { sameRepo } from "../../out/lock.js";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const NOW = 1_000_000, SPACE = "s1";
const repo = { root: "/work/app", on: null };
// The Log panel of the window that asked, showing `repo`, its search ended.
const panel = { fixed: false, space: SPACE, now: NOW, repo, known: true, sameRepo };
let keys = 0;
const send = (o) => logPathRequest(o, { space: SPACE, now: NOW, key: `k${++keys}` });
const event = (o) => { const r = send(o); assert.ok(r.ok, JSON.stringify(r)); return r.event; };

// Sent: the repository and the file as given, the window's space, and a time limit.
assert.deepEqual(logPathRequest({ root: "/work/app", path: "/work/app/src/a.js" }, { space: SPACE, now: NOW, key: "k0" }), {
  ok: true, event: { type: LOG_PATH, key: "k0", root: "/work/app", on: null, path: "/work/app/src/a.js", space: SPACE, until: NOW + LOG_PATH_MS },
});
assert.equal(event({ root: "/work/app", on: "m2", path: "/work/app/a.js" }).on, "m2");

// Same repository: the Path filter becomes the file, from the root.
assert.deepEqual(logPathAction(event({ root: "/work/app", path: "/work/app/src/a.js" }), panel), { act: "apply", path: "src/a.js" });
// A folder, and the root itself (no Path filter).
assert.deepEqual(logPathAction(event({ root: "/work/app", path: "/work/app/src/" }), panel), { act: "apply", path: "src" });
assert.deepEqual(logPathAction(event({ root: "/work/app", path: "/work/app" }), panel), { act: "apply", path: "" });

// The Path filter is replaced; every other filter stays as it was.
{
  const values = { text: "fix", regex: true, matchCase: true, users: [{ name: "Ann" }], since: "2026-01-01", until: "2026-02-01", dateLabel: "", path: "old/dir" };
  const before = structuredClone(values);
  const next = withPath(values, "src/a.js");
  assert.deepEqual(next, { ...before, path: "src/a.js" });
  assert.deepEqual(values, before, "the values given are left as they were");
  assert.deepEqual(withPath(values, ""), { ...before, path: "" });
}

// Another repository: tell, filter nothing.
assert.deepEqual(logPathAction(event({ root: "/work/other", path: "/work/other/a.js" }), panel), { act: "other" });
// A repository nested in the one shown (a submodule) is another one.
assert.deepEqual(logPathAction(event({ root: "/work/app/vendor/lib", path: "/work/app/vendor/lib/a.js" }), panel), { act: "other" });
// Another machine, same path: another repository, both ways.
assert.deepEqual(logPathAction(event({ root: "/work/app", on: "m2", path: "/work/app/a.js" }), panel), { act: "other" });
assert.deepEqual(logPathAction(event({ root: "/work/app", path: "/work/app/a.js" }), { ...panel, repo: { root: "/work/app", on: "m2" } }), { act: "other" });
assert.deepEqual(logPathAction(event({ root: "/work/app", on: "m2", path: "/work/app/a.js" }), { ...panel, repo: { root: "/work/app", on: "m2" } }), { act: "apply", path: "a.js" });
// No repository shown once the search ended (not a repository, git unreachable): another one.
assert.deepEqual(logPathAction(event({ root: "/work/app", path: "/work/app/a.js" }), { ...panel, repo: null }), { act: "other" });
// The search still going with nothing shown: decided once it ends.
assert.deepEqual(logPathAction(event({ root: "/work/app", path: "/work/app/a.js" }), { ...panel, repo: null, known: false }), { act: "wait" });

// A path outside the repository: nothing is sent, and a request naming one is refused.
assert.deepEqual(send({ root: "/work/app", path: "/work/other/a.js" }), { ok: false, reason: "outside" });
assert.deepEqual(send({ root: "/work/app", path: "/work/appendix/a.js" }), { ok: false, reason: "outside" });
assert.deepEqual(send({ root: "/work/app", path: "src/a.js" }), { ok: false, reason: "invalid" });
assert.deepEqual(send({ root: "/work/app", path: "/work/app/../other/a.js" }), { ok: false, reason: "invalid" });
const made = { type: LOG_PATH, key: "made", root: "/work/app", on: null, path: "/work/other/a.js", space: SPACE, until: NOW + LOG_PATH_MS };
assert.deepEqual(logPathAction(made, panel), { act: "refused", reason: "outside" });

// Not this copy's: a Log tab, another window's Log panel, a request past its time, another event.
const asked = event({ root: "/work/app", path: "/work/app/a.js" });
assert.deepEqual(logPathAction(asked, { ...panel, fixed: true }), { act: "ignore" });
assert.deepEqual(logPathAction(asked, { ...panel, space: "s2" }), { act: "ignore" });
assert.deepEqual(logPathAction(asked, { ...panel, now: NOW + LOG_PATH_MS }), { act: "apply", path: "a.js" });
assert.deepEqual(logPathAction(asked, { ...panel, now: NOW + LOG_PATH_MS + 1 }), { act: "ignore" });
assert.deepEqual(logPathAction({ ...asked, until: undefined }, panel), { act: "ignore" });
assert.deepEqual(logPathAction({ type: "changed", root: "/work/app" }, panel), { act: "ignore" });
// A window with no active space told: only a Log panel with none takes it.
const spaceless = logPathRequest({ root: "/work/app", path: "/work/app/a.js" }, { space: null, now: NOW, key: "none" }).event;
assert.deepEqual(logPathAction(spaceless, { ...panel, space: null }), { act: "apply", path: "a.js" });
assert.deepEqual(logPathAction(spaceless, panel), { act: "ignore" });

// The request a copy acted on last, come again (left for it and on the bus both): ignored, and
// only that one; one with no key is never taken for it.
assert.deepEqual(logPathAction(asked, { ...panel, taken: asked.key }), { act: "ignore" });
assert.deepEqual(logPathAction(asked, { ...panel, taken: "other" }), { act: "apply", path: "a.js" });
assert.deepEqual(logPathAction({ ...asked, key: undefined }, { ...panel, taken: undefined }), { act: "apply", path: "a.js" });

// Show History brings up a Log panel shown for the first time, and that panel's Path filter
// becomes the file. Herdr starts a copy the first time it shows, so the order here is the app's:
// the request is sent (the Git panel shown, the event posted), then the Log panel's copy starts
// with its side of the bus, then its first search for the repository ends. The panel imports
// Herdr's modules, which only the app has: bun's module plugin puts stand-ins in their place, with
// a shared state the bus really goes through. Nothing runs git: the search is answered here.
if (typeof Bun === "undefined") console.log("skip: the Log panel's start needs bun's stand-ins for Herdr's modules");
else {
  const MOD = join(dirname(fileURLToPath(import.meta.url)), "../../..");

  // Anything: each property and each call gives it back, so a chain of calls never throws.
  const ANY = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? (hint) => (hint === "number" ? 0 : "") : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
    apply: () => ANY,
    construct: () => ANY,
  });
  const never = () => new Promise(() => {});
  function inputState({ value = "" } = {}) {
    const state = { value: () => value, set_value: (v) => { value = String(v); }, on: () => true };
    return new Proxy(state, { get: (t, k) => (k in t ? t[k] : k === "then" ? undefined : ANY) });
  }

  const REPO = "/work/app";
  let FOLDER = REPO; // the folder the Log panel follows (the focused pane's, in the app)
  const answer = (root) => Promise.resolve({ code: 0, stdout: `${root}\n`, stderr: "" });
  let toplevel = () => answer(REPO); // git's answer to the search in `folder`
  let STATE = new Map(); // Herdr's shared state
  let notes = 0; // notifications shown
  const FAKES = {
    "gpui-base": { InputState: { new: inputState } },
    herdr: {
      theme: () => new Proxy({}, { get: () => "#808080" }),
      props: () => ({ view: "log" }), settings: () => ({}),
      shared: (k) => STATE.get(k) ?? null, setShared: (k, v) => { STATE.set(k, JSON.parse(JSON.stringify(v))); },
      spaces: () => [{ id: "s1", active: true }], panes: () => [], focused: () => null, layout: () => null,
      // The search for the followed folder's repository is answered by toplevel; git's other reads never answer.
      exec: (_cmd, args, opts) => (args.includes("--show-toplevel") ? toplevel(args.includes("-C") ? args[args.indexOf("-C") + 1] : opts?.cwd) : never()),
      run: () => {}, readTextFile: never, writeTextFile: never, appHome: never, home: never,
      pickFolder: never, watchFolder: never, notify: () => { notes++; }, openOverlay: () => {}, closeOverlay: () => {}, nextCommand: () => null,
    },
  };
  // Every name the mod imports from each, so the stand-in modules link.
  const imported = {};
  for (const path of readdirSync(MOD, { recursive: true }).filter((p) => p.endsWith(".js") && !p.startsWith("icons/"))) {
    for (const m of readFileSync(join(MOD, path), "utf8").matchAll(/import \{([^}]+)\} from "(gpui-kit|gpui-base|herdr)"/g)) {
      for (const name of m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) (imported[m[2]] ??= new Set()).add(name);
    }
  }
  Bun.plugin({
    setup(build) {
      for (const [spec, names] of Object.entries(imported)) {
        build.module(spec, () => ({ loader: "object", exports: Object.fromEntries([...names].map((n) => [n, FAKES[spec]?.[n] ?? ANY])) }));
      }
    },
  });

  const { default: Log } = await import("../panels/view-log.js");
  const { subscribe, requestLogPath } = await import("../shared/ui.js");
  const { waitingRequest } = await import("../shared/panel-requests.js");
  const { translator } = await import("../../../core/i18n/i18n.js");
  const { filterArgs } = await import("../../../core/app/git-log-filter.js");

  // The host's context: timers are kept and run when a check calls them; tasks start at once.
  let afters = [];
  const cx = new Proxy({}, {
    get: (_t, k) => (k === "timer" ? { after: (ms, fn) => { afters.push([ms, fn]); return ANY; }, every: () => ANY }
      : k === "spawn" ? (fn) => { fn(cx); return ANY; } : k === "notify" ? () => {} : k === "then" ? undefined : ANY),
  });
  const ring = (ms) => { const due = afters.filter((a) => a[0] === ms); afters = afters.filter((a) => a[0] !== ms); for (const [, fn] of due) fn(cx); };

  // A Log panel copy starting, as main.js starts one: its side of the bus first, then the screen,
  // which follows FOLDER.
  function start() {
    const bus = subscribe(true);
    const log = new Log();
    log.bus = bus; log.locks = new Proxy({}, { get: (_t, k) => (k === "holder" ? () => null : k === "then" ? undefined : ANY) });
    log.wait = () => () => {}; log.lang = "en"; log.t = translator("en");
    log.where = () => ({ folder: FOLDER, on: null });
    log.init({ view: "log" }, cx);
    return { log, bus };
  }
  // Its first render takes what the bus holds for it; then its first search runs to its end.
  async function firstRead({ log, bus }) {
    const before = afters.length;
    bus.pump(cx);
    const pumped = afters.length > before;
    ring(0);
    for (let i = 0; i < 100 && !log.read; i++) await new Promise((go) => setTimeout(go, 1));
    assert.ok(log.read, "the first search ended");
    return pumped;
  }

  // Shown for the first time by Show History on a.txt: the copy starts after the event was posted,
  // so the bus has nothing for it; the Path filter still becomes the file once the repository is found.
  assert.deepEqual(requestLogPath({ root: REPO, on: null, path: `${REPO}/a.txt` }), { ok: true });
  const first = start();
  assert.equal(await firstRead(first), false, "the request's bus event came before the copy started");
  assert.equal(first.log.filters.values.path, "a.txt");
  assert.deepEqual(first.log.filterArgs, filterArgs({ text: "", regex: false, matchCase: false, users: [], since: "", until: "", paths: ["a.txt"] }), "the list is read with the Path filter");
  first.log.render(cx);
  ring(1);
  assert.equal(first.log.filters.values.path, "a.txt", "the first draw on the repository keeps it");
  assert.equal(notes, 0);

  // A copy started later (the layout switched away and back) doesn't take the same request again.
  first.log.filters.clear("path", cx);
  const later = start();
  await firstRead(later);
  assert.equal(later.log.filters.values.path, "", "a request taken already is not taken again");

  // Show History on a file of another repository, asked while a panel already drawn on REPO moves
  // there: the Path filter it sets stays through the first draw on that repository, and the
  // filters set on the one left go. The order is the app's: the panel takes up the move (render's
  // timer), the request comes while the search waits for the folder to stay, the search ends and
  // the request is taken, then the panel draws.
  const OTHER = "/work/other";
  const moving = start();
  await firstRead(moving);
  moving.log.render(cx);
  ring(1);
  moving.log.filters.set({ text: "fix" }, cx);
  let found = null;
  toplevel = (folder) => (folder === OTHER ? new Promise((go) => { found = () => go({ code: 0, stdout: `${OTHER}\n`, stderr: "" }); }) : answer(REPO));
  FOLDER = OTHER;
  const mark = afters.length;
  moving.log.refresh(cx);
  const stayed = afters.splice(mark); // the timer that runs the search once the folder has stayed (later.js DWELL)
  assert.deepEqual(requestLogPath({ root: OTHER, on: null, path: `${OTHER}/b.txt` }), { ok: true });
  moving.log.event(waitingRequest(LOG_PATH, SPACE), cx);
  for (const [ms, fn] of stayed) { await new Promise((go) => setTimeout(go, ms)); fn(cx); }
  for (let i = 0; i < 100 && !found; i++) await new Promise((go) => setTimeout(go, 1));
  assert.equal(typeof found, "function", "the search for the folder moved to started");
  found();
  for (let i = 0; i < 100 && !(moving.log.read && moving.log.repo?.root === OTHER); i++) await new Promise((go) => setTimeout(go, 1));
  assert.equal(moving.log.repo?.root, OTHER, "the search found the other repository");
  moving.log.render(cx);
  ring(1);
  assert.equal(moving.log.filters.values.path, "b.txt", "the first draw on the repository moved to keeps the Path filter");
  assert.equal(moving.log.filters.values.text, "", "the text filter of the repository left goes");
  assert.deepEqual(moving.log.filterArgs, filterArgs({ text: "", regex: false, matchCase: false, users: [], since: "", until: "", paths: ["b.txt"] }), "the list is read with the Path filter only");
  assert.equal(notes, 0);

  // Show History on a file whose name ends in a space: the Path filter and the list's arguments
  // keep the name as it is, so the history is that file's and not "name.txt"'s.
  assert.deepEqual(requestLogPath({ root: OTHER, on: null, path: `${OTHER}/name.txt ` }), { ok: true });
  moving.log.event(waitingRequest(LOG_PATH, SPACE), cx);
  assert.equal(moving.log.filters.values.path, "name.txt ");
  assert.deepEqual(moving.log.filterArgs.slice(-2), ["--", ":(literal)name.txt "]);

  // Show History on a file of another repository, asked of a panel drawn on REPO whose followed
  // folder moved there while it was hidden: the request comes before render's timer takes the move
  // up (the bus is pumped as the panel shows again, and the two ring in no promised order). It is
  // decided on the repository the search finds, so the Path filter becomes the file, with no
  // notification.
  const THIRD = "/work/third";
  const hidden = start();
  FOLDER = REPO; toplevel = () => answer(REPO);
  await firstRead(hidden);
  hidden.log.render(cx);
  ring(1);
  let thirdFound = null;
  toplevel = (folder) => (folder === THIRD ? new Promise((go) => { thirdFound = () => go({ code: 0, stdout: `${THIRD}\n`, stderr: "" }); }) : answer(REPO));
  FOLDER = THIRD;
  const notesBefore = notes, from = afters.length;
  assert.deepEqual(requestLogPath({ root: THIRD, on: null, path: `${THIRD}/c.txt` }), { ok: true });
  hidden.log.event(waitingRequest(LOG_PATH, SPACE), cx);
  hidden.log.render(cx);
  // render's catchUp, then the search once the folder has stayed (later.js DWELL).
  for (let round = 0; round < 5 && afters.length > from; round++) {
    for (const [ms, fn] of afters.splice(from)) { await new Promise((go) => setTimeout(go, ms)); fn(cx); }
  }
  for (let i = 0; i < 100 && !thirdFound; i++) await new Promise((go) => setTimeout(go, 1));
  assert.equal(typeof thirdFound, "function", "the search for the folder moved to started");
  thirdFound();
  for (let i = 0; i < 100 && !(hidden.log.read && hidden.log.repo?.root === THIRD); i++) await new Promise((go) => setTimeout(go, 1));
  assert.equal(hidden.log.repo?.root, THIRD, "the search found the repository moved to");
  hidden.log.render(cx);
  ring(1);
  assert.equal(hidden.log.filters.values.path, "c.txt", "a request that came before the move was taken up is decided on the repository moved to");
  assert.equal(notes, notesBefore, "no notification of another repository");
}

console.log("ok");
