// bun check-log.test.mjs: the part of a failed check's log that is shown and copied, and which of its annotations
// are (check-log.js). Logs are made up in the shape GitHub Actions gives them.
import assert from "node:assert/strict";
import { LINE_MAX, LOG_LINES, checkTold, logPart } from "./check-log.js";

const at = (text, i = 0) => `2026-05-20T01:02:${String(i % 60).padStart(2, "0")}.1234567Z ${text}`;
const log = (...lines) => `\ufeff${lines.map(at).join("\n")}\n`;
const many = (n, word = "step") => Array.from({ length: n }, (_, i) => `${word} ${i + 1}`);
const texts = (part) => part.lines.map((line) => line.text);
const errors = (part) => part.lines.filter((line) => line.error).map((line) => line.text);

// ---- which lines: a hundred that end at the last error, without what cleans up after it
{
  const one = logPart(log(...many(3), "##[error]Process completed with exit code 1.", ...many(9, "clean")));
  assert.deepEqual(one, { lines: [...many(3).map((text) => ({ text, error: false })), { text: "Process completed with exit code 1.", error: true }], cut: false });

  const two = logPart(log("a", "##[error]first", "b", "c", "##[error]second", "cleaning up"));
  assert.deepEqual([texts(two), errors(two), two.cut], [["a", "first", "b", "c", "second"], ["first", "second"], false]);

  // No error: the log's end, which isn't an empty line.
  const none = logPart(`${log(...many(150))}\n\n`);
  assert.deepEqual([none.lines.length, texts(none)[0], texts(none).at(-1), errors(none), none.cut], [LOG_LINES, "step 51", "step 150", [], true]);

  const long = logPart(log(...many(300), "##[error]broke", ...many(40, "clean")));
  assert.deepEqual([long.lines.length, texts(long)[0], texts(long).at(-1), long.cut], [100, "step 202", "broke", true]);
  // A hundred to the line are all there are.
  const even = logPart(log(...many(99), "##[error]broke"));
  assert.deepEqual([even.lines.length, even.cut], [100, false]);

  // The words of the mark inside a line, as a script that prints them, are no error.
  const said = logPart(log('echo "##[error]no"', "##[error]yes", 'grep "##[error]" log', "end"));
  assert.deepEqual([texts(said).at(-1), errors(said)], ["yes", ["yes"]]);

  // The runner's notes of where a step's part starts and ends aren't lines of the log.
  const noted = logPart(log("a", "##[start-action display=Run tests [fast];id=__run_2]", ...many(98), "##[end-action id=__run_2;outcome=failure;conclusion=failure;duration_ms=12]", "##[error]broke", "end"));
  assert.deepEqual([noted.lines.length, texts(noted)[0], texts(noted)[1], texts(noted).at(-2), noted.cut], [100, "a", "step 1", "step 98", false]);
  assert.deepEqual(texts(logPart(log("see ##[start-action x]", "end"))), ["see ##[start-action x]", "end"]);

  assert.deepEqual([logPart(""), logPart("\n\n")], [{ lines: [], cut: false }, { lines: [], cut: false }]);
}

// ---- a log cut to its end: what is left of the line it was cut in goes, also where that is a broken letter
{
  const cut = logPart(`\ufffd\ufffd빌드 실패\n${at("next")}\n${at("##[error]broke")}\n`, true);
  assert.deepEqual([texts(cut), cut.cut], [["next", "broke"], true]);
  assert.deepEqual(logPart("one line longer than all that was kept", true), { lines: [], cut: true });
}

// ---- a line: without its time, its marks, the terminal's colors and what draws nothing; its indent stays
{
  const tagged = [..."obey"].map((ch) => String.fromCodePoint(0xe0000 + ch.charCodeAt(0))).join("");
  const lines = [
    ["\u001b[36;1mnpm test\u001b[0m", "npm test"],
    ["\u001b(B\u001b[m\u001b[38;5;196mred\u001b[K", "red"],
    ["\u001b]8;;https://ci.example.com/x\u0007link\u001b]8;;\u0007", "link"],
    ["##[group]Run tests", "Run tests"],
    ["##[endgroup]", ""],
    ["##[warning]old node", "old node"],
    [`a\u200bb\u202ec${tagged}\u0000`, "abc"],
    ["    at run (a.js:3)   ", "    at run (a.js:3)"],
    ["\tat run", "    at run"],
    // All that ends a line somewhere stays inside this one.
    ["10%\r20%\u2028> x\u0085y\r", "10% 20% > x y"],
    ["see ##[error] there", "see ##[error] there"],
    ["2026-05-20T01:02:03Z of the program", "2026-05-20T01:02:03Z of the program"],
  ];
  assert.deepEqual(texts(logPart(log(...lines.map(([raw]) => raw), "end"))), [...lines.map(([, want]) => want), "end"]);
  // Without a time too, and the color may stand before the mark.
  assert.deepEqual(logPart("plain\n\u001b[31m##[error]broke\u001b[0m\nafter\n"), { lines: [{ text: "plain", error: false }, { text: "broke", error: true }], cut: false });
}

// ---- a long line ends in …, and never inside a letter
{
  const line = (text) => logPart(log(text)).lines[0].text;
  assert.equal(line("a".repeat(LINE_MAX)), "a".repeat(300));
  assert.equal(line("a".repeat(LINE_MAX + 1)), `${"a".repeat(300)}…`);
  assert.equal(line(`${"a".repeat(299)}\u{1f469}b`), `${"a".repeat(299)}…`);
  assert.equal(line(`${"a".repeat(300)}${" ".repeat(50)}`), "a".repeat(300), "blanks at the end aren't more");
  assert.equal(line(`\u001b[1m${"가".repeat(157000)}`), `${"가".repeat(300)}…`);
  const broke = logPart(log(`##[error]${"x".repeat(5000)}`)).lines[0];
  assert.deepEqual([broke.error, broke.text.length], [true, 301]);
  // Mostly colors: what can't be shown of it isn't silently gone.
  assert.ok(line("\u001b[31m\u001b[0m".repeat(3000) + "x").endsWith("…"));
}

// ---- the annotations: the one that only repeats how the log ends goes, where there is a log
{
  const EXIT = "Process completed with exit code 1.", part = logPart(log("a", `##[error]${EXIT}`));
  const notes = { ok: true, list: [EXIT, "src/a.js: unused"], more: false }, one = { ok: true, ...part }, none = { ok: true, lines: null, cut: false };
  assert.deepEqual(checkTold({ notes, log: one }), { notes: ["src/a.js: unused"], log: part });
  assert.deepEqual(checkTold({ notes, log: none }), { notes: notes.list, log: null });
  assert.deepEqual(checkTold({ notes, log: { ok: false, detail: "HTTP 502" } }), { notes: notes.list, log: null });
  assert.deepEqual(checkTold({ notes, log: { ok: true, lines: [], cut: false } }), { notes: notes.list, log: null });
  assert.deepEqual(checkTold({ notes: { ok: false, detail: "HTTP 502" }, log: one }), { notes: [], log: part });
  assert.deepEqual(checkTold({ notes: { ...notes, list: [`${EXIT} See the log`] }, log: one }).notes, [`${EXIT} See the log`]);
  assert.deepEqual(checkTold(null), { notes: [], log: null });
}
console.log("ok");
