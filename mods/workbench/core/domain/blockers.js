// What blocks a pull request, in words: which ones have it to show, and the text copied for an agent.
// The text of comments and checks is other people's and bots', and an agent acts on what it is given:
// it must hold nothing the person couldn't see on the screen. So what draws nothing is taken out where
// it is read (shownText, shownLine), and the screen and the copy use the same strings.
// Pure: tested by blockers.test.mjs.

// Characters that draw nothing, or turn the order of those around them: controls but the tab and the line
// break, and what Unicode says a program may leave undrawn (zero-width and direction marks, fillers, tags), but
// the joiner and the variation selector that emoji are made with.
const UNSEEN = /(?!\t|\n|\u200d|\ufe0f)[\p{Cc}\p{Default_Ignorable_Code_Point}\ufff9-\ufffb]/gu;
// All that some program takes for the end of a line: a quoted text must not go on outside its marks.
const BREAKS = /\r\n|[\r\v\f\u0085\u2028\u2029]/g;

// drawnText(text, br) → the text without what draws nothing, br in place of each line's end.
export const drawnText = (text, br) => String(text).replace(BREAKS, br).replace(UNSEEN, "");
// shownText(text) → the text as the screen shows it, its lines apart by \n. shownLine: on one line.
export const shownText = (text) => drawnText(text, "\n").trim();
export const shownLine = (text) => shownText(text).replace(/\s+/g, " ");

// hasBlockers(row) → whether a pull request (a row of pr-list.js prModel) is the person's own with a failed
// check or an open conversation, whatever reason its row shows.
export const hasBlockers = (row) => row.mine && (row.ci === "fail" || row.threads > 0);

// placeText({ path, line }) → where a conversation is.
export const placeText = ({ path, line }) => (line === null ? path : `${path}:${line}`);

const quoted = (text) => (text ? text.split("\n").map((line) => `> ${line}`) : []);

// What a check's own words (check-log.js checkTold) come to in the copied text: the annotations, then the log.
function toldLines({ notes, log }, t) {
  const parts = [notes.flatMap(quoted), log ? [...(log.cut ? [t("prs.logCut")] : []), ...log.lines.map(({ text }) => `> ${text}`)] : []];
  return parts.filter((part) => part.length).flatMap((part, i) => (i ? ["", ...part] : part));
}

// fixText({ pr, checks, threads }, t) → the text to hand an agent: the pull request ({ repo, number, title,
// branch, url }), the failed checks and the conversations picked (blockers-read.js), in the screen's language.
// A check's `told` is what the screen shows of its own words, null or left out for one that is shut.
export function fixText({ pr, checks, threads }, t) {
  const lines = [`${pr.repo} #${pr.number}: ${shownLine(pr.title)}`, t("prs.fixBranch", { branch: pr.branch }), pr.url];
  const named = checks.map(({ name, url, told }) => [`- ${name}${url ? `: ${url}` : ""}`, ...(told ? toldLines(told, t) : [])]);
  const telling = named.some((one) => one.length > 1);
  if (checks.length) lines.push("", t("prs.failedChecks"), ...(telling ? [t("prs.checksNotice")] : []), ...named.flatMap((one) => (telling ? ["", ...one] : one)));
  if (threads.length) lines.push("", t("prs.openThreads"), t("prs.fixNotice"));
  for (const one of threads) {
    lines.push("", `${placeText(one)}${one.outdated ? ` (${t("prs.outdated")})` : ""}`);
    for (const { author, text } of one.comments) lines.push(`@${author}`, ...quoted(text));
    if (one.url) lines.push(one.url);
  }
  return `${lines.join("\n")}\n`;
}
