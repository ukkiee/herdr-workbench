// bun failure-words.test.mjs: a failure a screen keeps (ui.js failure, failureOf, readFailure)
// shows a line that is all a host failure (host-failure.js) in the screen's language, with
// what was told of the Git console and the words as they came kept, and a tab or a panel
// words it again in its new language once that changes (reworded, from its spoke). ui.js
// imports Herdr's modules, which only the app has: bun's module plugin puts stand-ins in their
// place, as log-wait.test.mjs does. No app, no git.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (typeof Bun === "undefined") {
  console.log("skip: the stand-ins for Herdr's modules need bun");
  process.exit(0);
}

const here = dirname(fileURLToPath(import.meta.url));

// Anything: each property and each call gives it back, so a chain of calls never throws.
const ANY = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? (hint) => (hint === "number" ? 0 : "") : k === "then" ? undefined : k === Symbol.iterator ? function* () {} : ANY),
  apply: () => ANY,
  construct: () => ANY,
});
// The names ui.js takes from Herdr's modules, each a stand-in.
const imported = {};
for (const m of readFileSync(join(here, "ui.js"), "utf8").matchAll(/import \{([^}]+)\} from "(gpui-kit|gpui-base|herdr)"/g)) {
  for (const name of m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) (imported[m[2]] ??= new Set()).add(name);
}
Bun.plugin({
  setup(build) {
    for (const [spec, names] of Object.entries(imported)) {
      build.module(spec, () => ({ loader: "object", exports: Object.fromEntries([...names].map((n) => [n, ANY])) }));
    }
  },
});

const { failure, failureOf, readFailure, reworded } = await import("./ui.js");
const { translator } = await import("../../../core/i18n/i18n.js");
const en = translator("en"), ko = translator("ko");

const reason = "ssh: connect to host 203.0.113.7 port 22: Operation timed out";
const down = `\`herdr.exec\`: box is unreachable: cannot reach box: ${reason}`;
const EN = `Can't reach box.\n${reason}`, KO = `box 기계에 연결할 수 없습니다.\n${reason}`;
const parts = (said) => [said.text, said.shown, said.inConsole];

// A tab's read failed while it spoke English, then the system's Korean was read (main.js spoke).
{
  const said = readFailure(en, { ok: false, code: -1, err: down });
  assert.deepEqual(parts(said), [down, EN, false]);
  assert.deepEqual(parts(reworded(said, ko)), [down, KO, false]);
  assert.deepEqual(parts(reworded(reworded(said, ko), en)), [down, EN, false]);
}

// A write's failure on a panel's strip: the Git console's link as told where it came in.
{
  const said = failure(down, ko, true);
  assert.deepEqual(parts(said), [down, KO, true]);
  assert.deepEqual(parts(reworded(said, en)), [down, EN, true]);
  // An answer from the panel that ran git, in the dialog's language.
  const busy = failureOf(ko, { ok: false, err: "'herdr.exec': 16 execs are running already", inConsole: false });
  assert.equal(busy.shown, ko("ui.hostBusy"));
}

// The screen's sentence and git's words around it stay as they are; a URL's credentials in
// the reason are hidden in every language.
{
  const said = failure(`${en("ui.gitFailed")}\n${down}`, en, false);
  assert.equal(said.shown, `git failed.\n${EN}`);
  const secret = failure("`herdr.exec`: box is unreachable: cannot reach box: proxy https://me:SECRET@proxy.invalid refused", en, false);
  assert.equal(secret.shown, "Can't reach box.\nproxy https://***@proxy.invalid refused");
  assert.ok(!reworded(secret, ko).shown.includes("SECRET"));
  // git's words alone: nothing to word again.
  const git = readFailure(en, { ok: false, code: 128, err: "fatal: not a git repository" });
  assert.equal(reworded(git, ko), git);
}

console.log("failure-words: ok");
