// Herdr's and hc's words for a failure of the host rather than of git, read back into what
// they say. Herdr gives an API's failure as words with no code, so the words are all there is
// to go by; every shape read here is one that was seen (docs/herdr-mod-platform.md), and any
// other line is no host failure (null), so its words show as they came.
//
//   hostFailure(line) → one of, or null:
//     { kind: "unreachable", machine, detail }  the machine can't be reached; detail: why
//       (ssh's words), "" when none was given. Herdr: "`herdr.exec`: box is unreachable:
//       cannot reach box: ssh: …". hc's JSON message has no "`herdr.<api>`: " in front, and
//       is read only with its "cannot reach <machine>: ": a line that merely starts with a
//       word and "is unreachable" is not taken for a machine.
//     { kind: "busy", n }  herdr-core runs n execs already and refused this one, running
//       nothing: "'herdr.exec': 16 execs are running already" (seen in single quotes).
//     { kind: "unanswered", seconds }  the runner gave up on an answer (git.js): the words
//       unanswered(seconds) makes.
//     { kind: "noProgram", program }  exec couldn't start git, or env that runs git: the
//       program isn't installed there or the folder it was to start in is gone, which the
//       words don't tell apart. Only git and env: `cannot start sh` is read elsewhere (remote-results.js).
//   unanswered(seconds) → the words the runner fails with when git's answer never came.
//
// A line is one line: a text of several is read a line at a time by whoever shows it
// (shared-text.js), so git's words around a host failure stay as they are.

// "`herdr.exec`: " or "'herdr.exec': ", in front of every Herdr API error.
const API = String.raw`(['\`])herdr\.[\w.]+\1: `;
// A machine's name as hc gives it: no blanks, no colon.
const MACHINE = String.raw`[^\s:]+`;
const FROM_HERDR = new RegExp(`^${API}(${MACHINE}) is unreachable(?:: (?:cannot reach \\2: )?(.*))?$`);
const FROM_HC = new RegExp(`^(${MACHINE}) is unreachable: cannot reach \\1: (.*)$`);
const BUSY = new RegExp(`^${API}(\\d+) execs are running already$`);
const NO_PROGRAM = new RegExp(`^${API}cannot run (git|env): No such file or directory \\(os error 2\\)$`);
const UNANSWERED = /^git did not answer in (\d+(?:\.\d+)?) s\.$/;

export const unanswered = (seconds) => `git did not answer in ${seconds} s.`;

export function hostFailure(line) {
  const s = String(line ?? "");
  let m = FROM_HERDR.exec(s);
  if (m) return { kind: "unreachable", machine: m[2], detail: (m[3] ?? "").trim() };
  m = FROM_HC.exec(s);
  if (m) return { kind: "unreachable", machine: m[1], detail: m[2].trim() };
  m = BUSY.exec(s);
  if (m) return { kind: "busy", n: Number(m[2]) };
  m = UNANSWERED.exec(s);
  if (m) return { kind: "unanswered", seconds: Number(m[1]) };
  m = NO_PROGRAM.exec(s);
  if (m) return { kind: "noProgram", program: m[2] };
  return null;
}
