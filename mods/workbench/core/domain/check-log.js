// What a failed check says of itself, as the Blockers view shows it and the copied text holds it: the part of its
// log that tells why it failed, and its annotations (check-read.js reads both). A log may be long and its lines
// longer, and all mods share one thread: only the lines shown are gone over letter by letter, and of each one
// only its start.
// Pure: tested by check-log.test.mjs.

import { drawnText } from "./blockers.js";

// How many lines of a log are shown, and how many letters of a line.
export const LOG_LINES = 100, LINE_MAX = 300;
// How much of a line is looked at for those letters: with the terminal's colors in it, and without.
const RAW_MAX = 2000, BARE_MAX = 2 * LINE_MAX;

// The time GitHub Actions puts before every line, and the mark that starts the log.
const STAMP = /^\ufeff?(?:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z(?: |$))?/;
// What a line starts with that failed, that opens a group and so on: words to the runner, not to people.
const ERROR = "##[error]", MARK = /^##\[[a-z-]+\]/;
// A terminal's escape sequences: colors and the like, titles and links, and the short ones.
// oxlint-disable-next-line no-control-regex -- the escape character is what they start with
const ESCAPES = /\u001b(?:\[[0-?]*[ -/]*(?:[@-~]|$)|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[ -/]*[0-~])/g;
// The runner's notes of where one action's part of a step starts and ends: they have no words for people.
const NOTED = /^##\[(?:start|end)-action /;
const TAB = "    ";

const unstamped = (line) => line.slice(STAMP.exec(line)[0].length);
const bareOf = (rest) => rest.slice(0, RAW_MAX).replace(ESCAPES, "");
const isNote = (line) => line.includes("-action ") && NOTED.test(bareOf(unstamped(line)));
const isError = (line) => line.includes(ERROR) && bareOf(unstamped(line)).startsWith(ERROR);

function shownLogLine(line) {
  const rest = unstamped(line).trimEnd(), bare = bareOf(rest), words = bare.replace(MARK, "");
  const text = drawnText(words.slice(0, BARE_MAX), " ").replaceAll("\t", TAB).trimEnd();
  const more = rest.length > RAW_MAX || words.length > BARE_MAX || text.length > LINE_MAX;
  // Cut between the two halves of a letter, the first one goes too.
  return { text: more ? `${text.slice(0, LINE_MAX).replace(/[\ud800-\udbff]$/, "")}…` : text, error: bare.startsWith(ERROR) };
}

// logPart(text, clipped) → { lines: [{ text, error }], cut }: the LOG_LINES lines of a log that end with its last
// error, or without one with its end. What comes after the last error only cleans up.
//   clipped: text is only the log's end, whose first line may have lost its start, which may be in the middle of
//   a letter: that line is left out. cut: the log has lines before these.
export function logPart(text, clipped = false) {
  const start = clipped ? text.indexOf("\n") + 1 || text.length : 0;
  const lines = text.slice(start).split("\n").filter((line) => !isNote(line));
  while (lines.length && !unstamped(lines.at(-1)).trim()) lines.pop();
  let last = lines.length - 1;
  while (last >= 0 && !isError(lines[last])) last--;
  const end = last < 0 ? lines.length : last + 1, from = Math.max(0, end - LOG_LINES);
  return { lines: lines.slice(from, end).map(shownLogLine), cut: clipped || from > 0 };
}

// What every failed step leaves as its annotation: a log ends with the same words.
const EXIT_ONLY = /^Process completed with exit code \d+\.$/;

// checkTold(answer) → { notes, log }, what is shown of a check's own words and copied with it: the annotations'
// texts, and the log's { lines, cut } or null without one. answer: check-read.js readCheck's, or null.
export function checkTold(answer) {
  const { notes, log } = answer ?? {}, part = log?.ok && log.lines?.length ? { lines: log.lines, cut: log.cut } : null;
  const list = notes?.ok ? notes.list : [];
  return { notes: part ? list.filter((text) => !EXIT_ONLY.test(text)) : list, log: part };
}
