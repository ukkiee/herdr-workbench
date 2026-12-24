// bun check-read.test.mjs: the read of one failed check's annotations and log (check-read.js), and gh run for the
// end of a long answer (github.js gh's tail). gh is a stand-in on PATH that serves answers in GitHub's shapes and
// writes down every call's arguments and the token it was given; the shell that runs it is a real one. Accounts,
// tokens, repositories and logs are made up.
import "../../../../tools/test-env.mjs";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { execFile } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { gh } from "./github.js";
import { readCheck } from "./check-read.js";

const tmp = tempDir("check-read-");
const bin = join(tmp, "bin"), fake = join(tmp, "fake-gh.mjs"), file = join(tmp, "scenario.json"), calls = join(tmp, "gh.log");
mkdirSync(bin);
writeFileSync(fake, `
import { readFileSync, appendFileSync } from "node:fs";
const { tokens, logs, notes, old, kill } = JSON.parse(readFileSync(process.env.FAKE_GH, "utf8"));
const args = process.argv.slice(2);
appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify({ args, token: process.env.GH_TOKEN || null }) + "\\n");
const answer = ({ code = 0, stdout = "", stderr = "" }) => { process.stdout.write(stdout); process.stderr.write(stderr); process.exitCode = code; };
const FLAG = "--allow-escape-sequences";
if (args[1] === "token") {
  const token = tokens[args[args.indexOf("--user") + 1]];
  answer(token ? { stdout: token + "\\n" } : { code: 1, stderr: "no oauth token found\\n" });
} else if (args.some((arg) => arg.endsWith("/logs"))) {
  if (kill) process.kill(process.pid, "SIGKILL");
  // A gh that has the flag gives nothing of a log with colors without it; an older one doesn't know it.
  if (old && args.includes(FLAG)) answer({ code: 1, stderr: "unknown flag: " + FLAG + "\\n\\nUsage:  gh api <endpoint> [flags]\\n" });
  else if (!old && !args.includes(FLAG) && logs.stdout?.includes("\\u001b")) answer({ code: 1, stderr: "the answer has escape sequences\\n" });
  else answer(logs);
} else answer(notes);
`);
writeFileSync(join(bin, "gh"), `#!/bin/sh\nexec "${process.execPath}" "${fake}" "$@"\n`);
chmodSync(join(bin, "gh"), 0o755);

const KEPT = 256 * 1024;
const NOTICE = "! This token will expire on 2026-06-01 09:00:00 +0000 UTC\n";
const CHECK = { repo: "octo-org/demo", login: "octo-work", as: "octo-work", id: 7001, actions: true };
const asked = () => readFileSync(calls, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
const apiCalls = () => asked().filter((one) => one.args[0] === "api");
const isLog = ({ args }) => args.some((arg) => arg.endsWith("/logs"));
let sizes = [];
const execAs = (shell, path = `${bin}:/usr/bin:/bin`) => (command, args) => new Promise((done) => {
  assert.equal(command, "sh");
  execFile(shell, args, { env: { PATH: path, FAKE_GH: file, FAKE_GH_LOG: calls }, maxBuffer: 8 << 20 }, (error, stdout, stderr) => { sizes.push(Buffer.byteLength(stdout)); done({ code: error?.code ?? 0, stdout, stderr }); });
});
const scenario = (given = {}) => {
  writeFileSync(file, JSON.stringify({ tokens: { "octo-work": "tok-work" }, logs: { stdout: "" }, notes: { stdout: "[]" }, ...given }));
  writeFileSync(calls, "");
  sizes = [];
};
const read = (given, { check = CHECK, before = null, shell = "sh", path } = {}) => { scenario(given); return readCheck({ exec: execAs(shell, path) }, check, before); };
const at = (text) => `2026-05-20T01:02:03.1234567Z ${text}\n`;
const note = (message, path = ".github", annotation_level = "failure") => ({ annotation_level, path, message });
const notesOf = (...list) => ({ stdout: JSON.stringify(list) });
const texts = ({ log }) => log.lines.map((line) => line.text);
const JSON_404 = { code: 1, stdout: '{"message":"Not Found","documentation_url":"https://docs.github.com/rest","status":"404"}', stderr: "gh: Not Found (HTTP 404)\n" };
const XML_404 = { code: 1, stdout: '\ufeff<?xml version="1.0" encoding="utf-8"?><Error><Code>BlobNotFound</Code></Error>', stderr: "gh: HTTP 404\n" };
const BAD = { code: 1, stdout: '{"message":"Bad credentials","status":"401"}', stderr: "gh: Bad credentials (HTTP 401)\n" };
const DOWN = { code: 1, stdout: '{"message":"Server Error","status":"502"}', stderr: "gh: Server Error (HTTP 502)\n" };
const NO_LOG = { ok: true, lines: null, cut: false };

// Every sh the script may meet: macOS' and Debian's.
const SHELLS = ["/bin/sh", ...["/bin/dash", "/usr/bin/dash"].filter(existsSync).slice(0, 1)];

// ---- both, each in a request of its own as the account that read the pull request; no token is an argument
{
  const got = await read({ logs: { stdout: `\ufeff${at("npm test")}${at("##[error]broke")}${at("clean")}` }, notes: notesOf(note("unused\u200b value", "src/a.js", "warning"), note("The job\r\nstopped"), note("")) });
  assert.deepEqual(got, {
    notes: { ok: true, list: ["The job\nstopped", "src/a.js: unused value"], more: false },
    log: { ok: true, lines: [{ text: "npm test", error: false }, { text: "broke", error: true }], cut: false },
  });
  const api = apiCalls().sort((a, b) => Number(isLog(a)) - Number(isLog(b)));
  assert.deepEqual(api.map((one) => one.args), [
    ["api", "--hostname", "github.com", "repos/octo-org/demo/check-runs/7001/annotations?per_page=100", "--jq", "[.[] | {annotation_level, path, message}]"],
    ["api", "--hostname", "github.com", "repos/octo-org/demo/actions/jobs/7001/logs", "--allow-escape-sequences"],
  ]);
  assert.deepEqual(api.map((one) => one.token), ["tok-work", "tok-work"]);
  for (const { args } of asked()) assert.equal(args.some((arg) => arg.includes("tok-")), false);
  // As gh's active account where its token is only in the environment.
  await read({ tokens: {} }, { check: { ...CHECK, as: null } });
  assert.deepEqual([apiCalls().length, asked().length], [2, 2]);
}

// ---- a hundred annotations are a page: there may be more
assert.equal((await read({ notes: notesOf(...Array.from({ length: 100 }, (_, i) => note(`n${i}`))) })).notes.more, true);

// ---- the shell keeps the end of a long log and the exit code of gh, not that of what cuts it
for (const shell of SHELLS) {
  // Korean letters of three bytes, so the cut may fall inside one, whatever the length before it.
  for (const pad of ["", "a", "ab"]) {
    const whole = Array.from({ length: 9000 }, (_, i) => at(`${pad}빌드 단계 ${i}`)).join("") + at("##[error]broke");
    assert.ok(Buffer.byteLength(whole) > KEPT);
    const got = await read({ logs: { stdout: whole } }, { shell });
    assert.deepEqual([Math.max(...sizes), got.log.lines.length, got.log.cut, texts(got).at(-1), texts(got)[0]], [KEPT, 100, true, "broke", `${pad}빌드 단계 8901`], shell);
  }
  // The line it was cut in isn't shown, though few lines are left.
  const lines = await read({ logs: { stdout: at("first") + at("y".repeat(KEPT)) + at("##[error]broke") } }, { shell });
  assert.deepEqual([texts(lines), lines.log.cut], [["broke"], true]);
  // A short one is whole, its first line too.
  const short = await read({ logs: { stdout: at("one") + at("two") } }, { shell });
  assert.deepEqual([texts(short), short.log.cut], [["one", "two"], false]);
  for (const code of [1, 4, 77]) {
    scenario({ logs: { code, stdout: "x".repeat(300000), stderr: "why\n" } });
    const r = await gh(execAs(shell), "octo-work", ["api", "a/logs", "--allow-escape-sequences"], { tail: 1000 });
    assert.deepEqual([r.code, r.stdout.length, r.stderr], [code, 1000, "why\n"], shell);
  }
  scenario({ kill: true });
  assert.equal((await gh(execAs(shell), "octo-work", ["api", "a/logs"], { tail: 1000 })).code, 137, `${shell}: gh was killed`);
  // Before gh runs, the reasons are the same as without a tail.
  assert.equal((await gh(execAs(shell), "octo-gone", ["api"], { tail: 10 })).code, 97);
  assert.equal((await gh(execAs(shell, "/usr/bin:/bin"), null, ["api"], { tail: 10 })).code, 127);
}

// ---- no log: the answer that says so, JSON or XML, isn't shown as one
for (const logs of [JSON_404, XML_404, { ...XML_404, stderr: NOTICE + XML_404.stderr }]) {
  assert.deepEqual(await read({ logs, notes: notesOf(note("The job was not acquired by a runner")) }), { notes: { ok: true, list: ["The job was not acquired by a runner"], more: false }, log: NO_LOG });
}

// ---- a gh that doesn't know the flag is asked once more, without it
{
  const got = await read({ old: true, logs: { stdout: at("\u001b[31mred\u001b[0m") } });
  assert.deepEqual(texts(got), ["red"]);
  assert.deepEqual(apiCalls().filter(isLog).map((one) => one.args.includes("--allow-escape-sequences")), [true, false]);
  assert.deepEqual((await read({ old: true, logs: DOWN })).log, { ok: false, detail: "gh: Server Error (HTTP 502)" });
  assert.equal(apiCalls().filter(isLog).length, 2, "and no more");
  await read({ logs: DOWN });
  assert.equal(apiCalls().filter(isLog).length, 1, "another failure isn't asked again");
}

// ---- not read, and why; one of the two is there without the other
{
  const refused = { ok: false, detail: "gh: Bad credentials (HTTP 401)", signIn: true };
  assert.deepEqual(await read({ logs: BAD, notes: BAD }), { notes: refused, log: refused });
  const half = await read({ logs: { stdout: at("a") }, notes: { ...DOWN, stderr: NOTICE + DOWN.stderr } });
  assert.deepEqual([half.notes, texts(half)], [{ ok: false, detail: "gh: Server Error (HTTP 502)" }, ["a"]]);
  const other = await read({ logs: DOWN, notes: notesOf(note("why")) });
  assert.deepEqual([other.notes.list, other.log], [["why"], { ok: false, detail: "gh: Server Error (HTTP 502)" }]);
  // Annotations that aren't there are no empty list.
  assert.deepEqual((await read({ notes: JSON_404 })).notes, { ok: false, detail: "gh: Not Found (HTTP 404)" });
  assert.equal((await read({ notes: { stdout: "<html>" } })).notes.ok, false);
  const gone = { ok: false, detail: "gh isn't on PATH", gone: "noGh" };
  assert.deepEqual(await read({}, { path: "/usr/bin:/bin" }), { notes: gone, log: gone });
  const without = { ok: false, detail: "no oauth token found", signIn: true };
  assert.deepEqual(await read({ tokens: {} }), { notes: without, log: without });
  const unstarted = { ok: false, detail: "no shell" };
  assert.deepEqual(await readCheck({ exec: async () => { throw new Error("no shell"); } }, CHECK), { notes: unstarted, log: unstarted });
}

// ---- read again, only what is missing is asked for
{
  const before = await read({ logs: DOWN, notes: notesOf(note("why")) });
  const got = await read({ logs: { stdout: at("a") }, notes: DOWN }, { before });
  assert.deepEqual([got.notes, texts(got), apiCalls().map(isLog)], [before.notes, ["a"], [true]]);
  const other = await read({ logs: DOWN, notes: notesOf(note("why")) }, { before: { ...got, notes: before.log } });
  assert.deepEqual([other, apiCalls().map(isLog)], [{ notes: before.notes, log: got.log }, [false]]);
}

// ---- a check that isn't of GitHub Actions has no log to ask for
{
  const got = await read({ notes: notesOf(note("Coverage fell", "README.md")) }, { check: { ...CHECK, actions: false } });
  assert.deepEqual(got, { notes: { ok: true, list: ["README.md: Coverage fell"], more: false }, log: NO_LOG });
  assert.deepEqual(apiCalls().map(isLog), [false]);
}

// ---- nothing but a repository's name and a whole number goes into an address
for (const odd of [{ id: "7001/../8" }, { id: 1.5 }, { id: -1 }, { id: null }, { repo: "octo-org/demo/../x" }, { repo: "octo-org/.." }, { repo: "octo org/demo" }, { repo: "octo-org/demo?x=1" }]) {
  const got = await read({}, { check: { ...CHECK, ...odd } });
  assert.deepEqual([got.notes.ok, got.log.ok, asked().length], [false, false, 0], JSON.stringify(odd));
}
console.log("ok");
