// Why one failed check of a pull request failed: its annotations and the end of its log, read only when the person
// opens it, as the account that read the pull request (blockers-read.js). gh runs on this computer
// (github.js). Read only. Pure but for the exec it is handed: tested by check-read.test.mjs with a stand-in gh.
//
// readCheck({ exec }, { repo, login, as, id, actions }, before) → { notes, log }, and never rejects:
//   notes: { ok: true, list, more } | failed     list: the annotations' texts, a failure's first, each with its
//     file before it. more: a page holds no more, so there may be others.
//   log: { ok: true, lines, cut } | failed       check-log.js logPart's. lines: null when the check has no log.
//   failed: { ok: false, detail, signIn?, gone? }     as blockers-read.js has them (gone: "noGh")
//   as: the account gh runs as, null for its active one. id: the check run's number, which is its job's in
//   GitHub Actions too. actions: the check is GitHub Actions': no other has a log there.
//   before: an earlier answer; what it has isn't asked for again.

import { logPart } from "../domain/check-log.js";
import { shownLine, shownText } from "../domain/blockers.js";
import { HOST, gh, ghWords, jsonOf, refusal, repoName } from "./github.js";

// How much of a log's end is read. A whole one may be longer than what exec takes.
const LOG_BYTES = 256 * 1024;
// gh prints nothing of an answer with the terminal's colors in it unless told that they are wanted, and an older gh
// knows no such flag.
const COLORS = "--allow-escape-sequences";
const NOTES_PER_PAGE = 100;
const NOTES_JQ = "[.[] | {annotation_level, path, message}]";
// The path GitHub gives an annotation that is of no file.
const NO_FILE = ".github";
const NO_LOG = { ok: true, lines: null, cut: false };

const failed = ({ failed: detail, ...rest }) => ({ ok: false, detail, ...rest });
const failure = (r, login, answer) => failed(refusal(r, login, answer) ?? { failed: ghWords(r.stderr) || `gh exited ${r.code}` });
// The status GitHub refused with. A log's store answers in XML: then only gh's own words have it.
const statusOf = (r, answer) => String(answer?.status ?? /\bHTTP (\d{3})\b/.exec(ghWords(r.stderr))?.[1] ?? "");

async function readNotes(exec, login, as, at) {
  const r = await gh(exec, as, ["api", "--hostname", HOST, `${at}/annotations?per_page=${NOTES_PER_PAGE}`, "--jq", NOTES_JQ]);
  const answer = jsonOf(r.stdout);
  if (r.code !== 0) return failure(r, login, answer);
  if (!Array.isArray(answer)) return failed({ failed: "gh api annotations: not a list" });
  const said = answer.filter((one) => typeof one?.message === "string" && shownText(one.message));
  const text = ({ path, message }) => `${typeof path === "string" && path !== NO_FILE ? `${shownLine(path)}: ` : ""}${shownText(message)}`;
  const [bad, rest] = [true, false].map((is) => said.filter((one) => (one.annotation_level === "failure") === is));
  return { ok: true, list: [...bad, ...rest].map(text), more: answer.length >= NOTES_PER_PAGE };
}

async function readLog(exec, login, as, path) {
  const ask = (...flags) => gh(exec, as, ["api", "--hostname", HOST, path, ...flags], { tail: LOG_BYTES });
  let r = await ask(COLORS);
  if (r.code !== 0 && String(r.stderr ?? "").includes(`unknown flag: ${COLORS}`)) r = await ask();
  if (r.code !== 0) {
    const answer = jsonOf(r.stdout);
    return statusOf(r, answer) === "404" ? NO_LOG : failure(r, login, answer);
  }
  const whole = r.stdout.startsWith("\n");
  return { ok: true, ...logPart(whole ? r.stdout.slice(1) : r.stdout, !whole) };
}

export async function readCheck({ exec }, { repo, login, as, id, actions }, before = null) {
  const name = repoName(`https://${HOST}/${repo}`);
  if (!name || !Number.isSafeInteger(id) || id <= 0) {
    const odd = failed({ failed: "not a check of a repository" });
    return { notes: odd, log: odd };
  }
  const [notes, log] = await Promise.all([
    before?.notes.ok ? before.notes : readNotes(exec, login, as, `repos/${name}/check-runs/${id}`),
    before?.log.ok ? before.log : actions ? readLog(exec, login, as, `repos/${name}/actions/jobs/${id}/logs`) : NO_LOG,
  ]);
  return { notes, log };
}
