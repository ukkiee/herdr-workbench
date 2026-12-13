// node --test: Select File in Files Panel's request, as sent (revealRequest) and as each Files
// panel takes it (revealAction), a Files panel started after the request was posted taking it, and
// one that follows another folder by then judging it by that folder (bun only).
import "../../../../../tools/test-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { FILES_REVEAL, FILES_REVEAL_MS, revealRequest, revealAction } from "./files-reveal.js";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const NOW = 1_000_000, SPACE = "s1";
// The Files panel of the window that asked, showing /work/app on this computer.
const panel = { space: SPACE, now: NOW, root: "/work/app", on: null, loading: false };
let keys = 0;
const event = (o) => {
  const r = revealRequest(o, { space: SPACE, now: NOW, key: `k${++keys}` });
  assert.ok(r.ok, JSON.stringify(r));
  return r.event;
};

test("the request carries the file, its machine, the window's space and a time limit", () => {
  assert.deepEqual(revealRequest({ path: "/work/app/src/a.js" }, { space: SPACE, now: NOW, key: "k0" }), {
    ok: true, event: { type: FILES_REVEAL, key: "k0", on: null, path: "/work/app/src/a.js", space: SPACE, until: NOW + FILES_REVEAL_MS },
  });
  assert.equal(event({ on: "devbox", path: "/w/a.js" }).on, "devbox");
  for (const path of [undefined, "", 7]) assert.deepEqual(revealRequest({ path }, { space: SPACE, now: NOW }), { ok: false, reason: "invalid" });
});

test("a file under the panel's folder is selected, with the folders down to it opened, outermost first", () => {
  assert.deepEqual(revealAction(event({ path: "/work/app/src/ui/a.js" }), panel), { act: "apply", path: "src/ui/a.js", open: ["src", "src/ui"] });
  assert.deepEqual(revealAction(event({ path: "/work/app/a.js" }), panel), { act: "apply", path: "a.js", open: [] });
  // The same on another machine, when the panel shows that machine's folder.
  assert.deepEqual(revealAction(event({ on: "devbox", path: "/work/app/b/c.js" }), { ...panel, on: "devbox" }), { act: "apply", path: "b/c.js", open: ["b"] });
  // A Windows folder: the path's own case and separators are read the Windows way.
  assert.deepEqual(revealAction(event({ on: "win", path: "C:\\Work\\App\\src\\a.js" }), { ...panel, root: "C:\\work\\app", on: "win" }), { act: "apply", path: "src/a.js", open: ["src"] });
});

test("a file outside the panel's folder, or on another machine than it shows, is told and not selected", () => {
  assert.deepEqual(revealAction(event({ path: "/work/other/a.js" }), panel), { act: "outside" });
  assert.deepEqual(revealAction(event({ path: "/work/application/a.js" }), panel), { act: "outside" }, "a folder whose name starts the same is another");
  assert.deepEqual(revealAction(event({ path: "/work/app" }), panel), { act: "outside" }, "the folder itself is no row");
  assert.deepEqual(revealAction(event({ on: "devbox", path: "/work/app/a.js" }), panel), { act: "outside" });
  assert.deepEqual(revealAction(event({ path: "/work/app/a.js" }), { ...panel, on: "devbox" }), { act: "outside" });
});

test("a panel still finding its folder waits; one with none tells", () => {
  assert.deepEqual(revealAction(event({ path: "/work/app/a.js" }), { ...panel, root: null, loading: true }), { act: "wait" });
  assert.deepEqual(revealAction(event({ path: "/work/app/a.js" }), { ...panel, root: null }), { act: "outside" });
});

test("another window's request, one past its time and another event are not this panel's", () => {
  const e = event({ path: "/work/app/a.js" });
  assert.deepEqual(revealAction(e, { ...panel, space: "s2" }), { act: "ignore" });
  assert.deepEqual(revealAction(e, { ...panel, now: NOW + FILES_REVEAL_MS }), { act: "apply", path: "a.js", open: [] });
  assert.deepEqual(revealAction(e, { ...panel, now: NOW + FILES_REVEAL_MS + 1 }), { act: "ignore" });
  assert.deepEqual(revealAction({ ...e, type: "files-changed" }, panel), { act: "ignore" });
  assert.deepEqual(revealAction(null, panel), { act: "ignore" });
});

test("the request a panel acted on last, come again, is ignored, and only that one", () => {
  const e = event({ path: "/work/app/a.js" });
  assert.deepEqual(revealAction(e, { ...panel, taken: e.key }), { act: "ignore" });
  assert.deepEqual(revealAction(e, { ...panel, taken: "other" }), { act: "apply", path: "a.js", open: [] });
  assert.deepEqual(revealAction({ ...e, key: undefined }, { ...panel, taken: undefined }), { act: "apply", path: "a.js", open: [] });
});

// Select File in Files Panel brings up a Files panel shown for the first time, and that panel
// selects the file. Herdr starts a copy the first time it shows, so the order here is the app's:
// the request is sent (the Files panel brought forward, the event posted), then the panel's copy
// starts with its side of the bus, then its first read of the folder ends. The panel imports
// Herdr's modules, which only the app has: bun's module plugin puts stand-ins in their place, with
// a shared state the bus really goes through. The folder is a real one, read by sh.
test("a Files panel shown for the first time by the request selects the file, a later copy doesn't again, and one that moved selects it in its new folder", { skip: typeof Bun === "undefined" && "the Files panel's start needs bun's stand-ins for Herdr's modules" }, async () => {
  const MOD = join(dirname(fileURLToPath(import.meta.url)), "../../..");
  const ANY = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? (hint) => (hint === "number" ? 0 : "") : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
    apply: () => ANY,
    construct: () => ANY,
  });
  const never = () => new Promise(() => {});
  const inputState = ({ value = "" } = {}) => new Proxy({ value: () => value, set_value: (v) => { value = String(v); }, on: () => true }, { get: (t, k) => (k in t ? t[k] : k === "then" ? undefined : ANY) });

  const ROOT = mkdtempSync(join(tmpdir(), "files-reveal-"));
  mkdirSync(join(ROOT, "src/ui"), { recursive: true });
  writeFileSync(join(ROOT, "src/ui/a.js"), "");
  writeFileSync(join(ROOT, "b.js"), "");
  const OTHER = mkdtempSync(join(tmpdir(), "files-reveal-other-"));
  writeFileSync(join(OTHER, "c.js"), "");
  const STATE = new Map(); // Herdr's shared state
  let notes = 0; // notifications shown
  const run = (cmd, args, opts) => {
    const r = Bun.spawnSync([cmd, ...(args ?? [])], { cwd: opts?.cwd });
    return Promise.resolve({ code: r.exitCode, stdout: r.stdout.toString(), stderr: r.stderr.toString() });
  };
  const FAKES = {
    "gpui-base": { InputState: { new: inputState } },
    herdr: {
      theme: () => new Proxy({}, { get: () => "#808080" }),
      props: () => ({ view: "files" }), settings: () => ({}),
      shared: (k) => STATE.get(k) ?? null, setShared: (k, v) => { STATE.set(k, JSON.parse(JSON.stringify(v))); },
      spaces: () => [{ id: SPACE, active: true }], panes: () => [], focused: () => null, layout: () => null,
      window: () => ({ platform: "macos" }), exec: run, run: () => {}, watchFolder: never,
      readTextFile: never, writeTextFile: never, appHome: never, home: never, pickFolder: never,
      notify: () => { notes++; }, openOverlay: () => {}, closeOverlay: () => {}, nextCommand: () => null,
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

  const { default: Files } = await import("../panels/view-files.js");
  const { subscribe, requestFilesReveal } = await import("../shared/ui.js");
  const { waitingRequest } = await import("../shared/panel-requests.js");
  const { translator } = await import("../../../core/i18n/i18n.js");

  // The host's context: timers are kept and run when a check calls them; tasks start at once.
  let afters = [];
  const cx = new Proxy({}, {
    get: (_t, k) => (k === "timer" ? { after: (ms, fn) => { afters.push([ms, fn]); return ANY; }, every: () => ANY }
      : k === "spawn" ? (fn) => { fn(cx); return ANY; } : k === "notify" ? () => {} : k === "then" ? undefined : ANY),
  });
  const ring = (ms) => { const due = afters.filter((a) => a[0] === ms); afters = afters.filter((a) => a[0] !== ms); for (const [, fn] of due) fn(cx); };

  // A Files panel copy starting, as main.js starts one: its side of the bus first, then the
  // screen, which follows FOLDER (the focused pane's folder, in the app).
  let FOLDER = ROOT;
  function start() {
    const bus = subscribe(true);
    const files = new Files();
    files.bus = bus; files.wait = () => () => {}; files.lang = "en"; files.t = translator("en");
    files.where = () => ({ folder: FOLDER, on: null, space: SPACE, loading: false });
    files.init({ view: "files" }, cx);
    return { files, bus };
  }
  // Its first render takes what the bus holds for it; then its first read runs to its end.
  async function firstRead({ files, bus }) {
    const before = afters.length;
    bus.pump(cx);
    const pumped = afters.length > before;
    ring(0);
    await readEnd(files, "the first read ended");
    return pumped;
  }
  async function readEnd(files, what) {
    for (let i = 0; i < 200 && (!files.read || files.loading); i++) await new Promise((go) => setTimeout(go, 2));
    assert.ok(files.read && !files.loading, what);
  }
  // The request, come to a panel that already follows `folder`: the panel takes the event
  // before any timer took the move up (render's and the bus's timers ring in no promised order),
  // then the folder stays and is read.
  async function revealAfterMove(files, folder, path) {
    FOLDER = folder;
    assert.deepEqual(requestFilesReveal({ on: null, path }), { ok: true });
    const mark = afters.length;
    files.event(waitingRequest(FILES_REVEAL, SPACE), cx);
    // The folder moved to is read once it has stayed (later.js DWELL).
    for (const [ms, fn] of afters.splice(mark)) { await new Promise((go) => setTimeout(go, ms)); fn(cx); }
    await readEnd(files, "the folder moved to was read");
  }

  try {
    assert.deepEqual(requestFilesReveal({ on: null, path: join(ROOT, "src/ui/a.js") }), { ok: true });
    const first = start();
    assert.equal(await firstRead(first), false, "the request's bus event came before the copy started");
    assert.equal(first.files.current, "src/ui/a.js", "the file is selected");
    assert.deepEqual([...first.files.open].sort(), ["src", "src/ui"], "the folders down to it are open");
    assert.equal(notes, 0);

    // A copy started later (the layout switched away and back) doesn't take the same request again.
    const later = start();
    await firstRead(later);
    assert.equal(later.files.current, null, "a request taken already is not taken again");
    assert.deepEqual([...later.files.open], []);
    assert.equal(notes, 0);

    // The panel follows another folder by the time the request comes: the request is judged by
    // that folder and its file is selected there, below the folder left and beside it.
    const moving = start();
    await firstRead(moving);
    await revealAfterMove(moving.files, join(ROOT, "src"), join(ROOT, "src/ui/a.js"));
    assert.equal(moving.files.current, "ui/a.js", "a file below the folder left is selected in the folder moved to");
    assert.equal(notes, 0);
    await revealAfterMove(moving.files, OTHER, join(OTHER, "c.js"));
    assert.equal(moving.files.current, "c.js", "a file beside the folder left is selected, not told outside");
    assert.equal(notes, 0);
  } finally {
    rmSync(ROOT, { recursive: true, force: true });
    rmSync(OTHER, { recursive: true, force: true });
  }
});
