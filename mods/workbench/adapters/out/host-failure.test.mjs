// node host-failure.test.mjs: Herdr's and hc's words for a failure of the host, read back
// into what they say; any other line is none (no app, no git).
import assert from "node:assert/strict";
import { hostFailure, unanswered } from "./host-failure.js";

const reason = "ssh: connect to host 203.0.113.7 port 22: Operation timed out";

// A machine out of reach, as Herdr's exec words it (the machine's name twice, ssh's reason
// last) and as hc 0.1.23 words its JSON error's message, with no API name in front.
{
  const out = (machine, detail) => ({ kind: "unreachable", machine, detail });
  assert.deepEqual(hostFailure(`\`herdr.exec\`: box is unreachable: cannot reach box: ${reason}`), out("box", reason));
  assert.deepEqual(hostFailure(`box is unreachable: cannot reach box: ${reason}`), out("box", reason));
  // Another API, in the quotes a busy refusal came in.
  assert.deepEqual(hostFailure(`'herdr.readTextFile': vps-2 is unreachable: cannot reach vps-2: ${reason}`), out("vps-2", reason));
  // Herdr's words with no reason, or a reason that names another machine: what is there stays.
  assert.deepEqual(hostFailure("`herdr.exec`: box is unreachable"), out("box", ""));
  assert.deepEqual(hostFailure(`\`herdr.exec\`: box is unreachable: cannot reach gate: ${reason}`), out("box", `cannot reach gate: ${reason}`));
}

// herdr-core runs too many execs and refused this one: seen in single quotes.
{
  assert.deepEqual(hostFailure("'herdr.exec': 16 execs are running already"), { kind: "busy", n: 16 });
  assert.deepEqual(hostFailure("`herdr.exec`: 4 execs are running already"), { kind: "busy", n: 4 });
}

// The runner's own words for an answer that never came (git.js), read back.
{
  assert.equal(unanswered(35), "git did not answer in 35 s.");
  assert.deepEqual(hostFailure(unanswered(35)), { kind: "unanswered", seconds: 35 });
  assert.deepEqual(hostFailure(unanswered(605)), { kind: "unanswered", seconds: 605 });
  // A timeout that isn't whole seconds.
  assert.deepEqual(hostFailure(unanswered(6.5)), { kind: "unanswered", seconds: 6.5 });
}

// exec couldn't start git, or env that runs git: no such program there, or no such folder.
{
  assert.deepEqual(hostFailure("`herdr.exec`: cannot run git: No such file or directory (os error 2)"), { kind: "noProgram", program: "git" });
  assert.deepEqual(hostFailure("`herdr.exec`: cannot run env: No such file or directory (os error 2)"), { kind: "noProgram", program: "env" });
  // Another program is not git's (remote-results.js and files-data.js read sh's).
  assert.equal(hostFailure("`herdr.exec`: cannot run sh: No such file or directory (os error 2)"), null);
  assert.equal(hostFailure("`herdr.exec`: cannot start sh: program not found"), null);
  // Another reason is neither.
  assert.equal(hostFailure("`herdr.exec`: cannot run git: Permission denied (os error 13)"), null);
}

// git's words, and a host failure's words that are not the whole line, are none.
{
  for (const line of [
    "fatal: not a git repository (or any of the parent directories): .git",
    "ssh: connect to host example.invalid port 22: Network is unreachable",
    "fatal: unable to access 'https://example.invalid/r.git/': box is unreachable: cannot reach box: x",
    "Network is unreachable",
    // hc's shape without its "cannot reach": a word and "is unreachable" alone.
    "box is unreachable",
    // A write's failure after the screen moved to another repository (ui.js fromRepo).
    `repo: \`herdr.exec\`: box is unreachable: cannot reach box: ${reason}`,
    // Two lines: whoever shows a text reads it a line at a time.
    `\`herdr.exec\`: box is unreachable: cannot reach box: ${reason}\nmore`,
    "error: 16 execs are running already",
    "git did not answer in 35 s",
    "",
  ]) assert.equal(hostFailure(line), null, line);
  assert.equal(hostFailure(undefined), null);
}

console.log("host-failure: ok");
