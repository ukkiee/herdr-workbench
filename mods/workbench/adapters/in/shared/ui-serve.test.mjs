// bun ui-serve.test.mjs: what serveRequest (ui.js) leaves in a panel's error strip when a
// write's after step is still running and another write on the same repository fails meanwhile:
// that failure stays. Then New Worktree's after step: the order of the new space, the dialog's
// answer and the setup. ui.js imports Herdr's modules, which only the
// app has: bun's module plugin puts stand-ins in their place.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (typeof Bun === "undefined") {
  console.log("skip: the stand-ins for Herdr's modules need bun");
  process.exit(0);
}

const here = dirname(fileURLToPath(import.meta.url));
const MOD = join(here, "../../..");

// Anything: each property and each call gives it back, so a chain of calls never throws.
const ANY = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? (hint) => (hint === "number" ? 0 : "") : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
  apply: () => ANY,
  construct: () => ANY,
});
const imported = {};
for (const path of readdirSync(MOD, { recursive: true }).filter((p) => p.endsWith(".js") && !p.startsWith("icons/"))) {
  for (const m of readFileSync(join(MOD, path), "utf8").matchAll(/import \{([^}]+)\} from "(gpui-kit|gpui-base|herdr)"/g)) {
    for (const name of m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) (imported[m[2]] ??= new Set()).add(name);
  }
}
Bun.plugin({
  setup(build) {
    for (const [spec, names] of Object.entries(imported)) build.module(spec, () => ({ loader: "object", exports: Object.fromEntries([...names].map((n) => [n, ANY])) }));
  },
});

const { serveRequest } = await import("./ui.js");
const { translator } = await import("../../../core/i18n/i18n.js");

const repo = { root: "/work/app", on: null };
const answers = [];
// A panel on the repository: its write lock, its strip and the dialogs' answers.
const panel = {
  repo, busy: null, strip: undefined, t: translator("en"),
  bus: { answer: (key, value) => answers.push({ key, value }) },
  setBusy(label) { if (label && this.busy) return false; this.busy = label; return true; },
  writeFailed(text) { this.strip = text; },
};
const tasks = [];
const cx = { spawn: (body) => { const p = body(cx); tasks.push(p); return p; }, notify() {} };

// New Worktree's write works; its after step waits until `release` is called.
let release;
const gate = new Promise((resolve) => { release = resolve; });
let afterStarted = false;
serveRequest(panel, { key: "make", args: repo }, { key: "x" }, async () => ({ ok: true }), cx, undefined, async () => { afterStarted = true; await gate; });
await new Promise((resolve) => setTimeout(resolve, 0));
assert.ok(afterStarted, "the after step runs once the write is done");
assert.equal(panel.busy, null, "the lock is given back before the after step");
assert.deepEqual(answers, [], "the dialog's answer waits for the after step");

// Another write on the same repository fails while the setup runs: its failure is in the strip.
serveRequest(panel, { key: "other", args: repo }, { key: "y" }, async () => ({ ok: false, err: "fatal: boom" }), cx);
await tasks[1];
assert.ok(panel.strip, "the failure is shown");
const failed = panel.strip;

// The setup ends: the dialog gets its answer, and the other write's failure stays.
release();
await tasks[0];
assert.deepEqual(answers.map((a) => [a.key, a.value.ok]), [["other", false], ["make", true]]);
assert.equal(panel.strip, failed, "a write that worked earlier doesn't clear a later failure");

// New Worktree's after step (view-worktree.js openWorktree): the new space opens first, the
// dialog gets its answer without waiting for the setup, and the setup starts after both, as
// Herdr's terminal app sends worktree.created once the space is open. Its warnings come when
// it ends.
const { openWorktree } = await import("../dialogs/view-worktree.js");
{
  answers.length = 0;
  const seen = [];
  let finish;
  const ended = new Promise((resolve) => { finish = resolve; });
  const deps = {
    open: (folder, machine) => seen.push(["open", folder, machine, answers.length]),
    setup: (worktree, label) => { seen.push(["setup", worktree.path, label, answers.length]); return ended; },
    warn: (n) => seen.push(["warn", n.title.key]),
  };
  const made = { ok: true, path: "/work/wt/app/topic", branch: "topic", label: "app" };
  serveRequest(panel, { key: "wt", args: repo }, { key: "x" }, async () => made, cx, undefined, (_on, r) => openWorktree(panel, {}, r, deps));
  await tasks.at(-1);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(answers.map((a) => [a.key, a.value.ok]), [["wt", true]], "the dialog's answer doesn't wait for the setup");
  assert.deepEqual(seen, [["open", "/work/wt/app/topic", "", 0], ["setup", "/work/wt/app/topic", "app", 1]], "the space opens before the answer, the setup starts after it");
  finish({ ran: ["p"], notices: [{ title: { key: "worktree.setupFailed", args: { plugin: "P" } }, body: { key: "worktree.setupTimeout", args: { minutes: 5 } } }] });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(seen.at(-1), ["warn", "worktree.setupFailed"]);

  // A space on another machine opens there, with no setup.
  seen.length = 0;
  serveRequest(panel, { key: "wt2", args: repo }, { key: "x" }, async () => made, cx, undefined, (_on, r) => openWorktree(panel, { on: "box" }, r, deps));
  await tasks.at(-1);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(seen, [["open", "/work/wt/app/topic", "box", 1]]);
}

console.log("ok");
