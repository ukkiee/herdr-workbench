// A Claude Code account's subscription limits: the share of its 5-hour and 7-day limits used,
// as Claude Code keeps them in the account's .claude.json (cachedUsageUtilization, with when
// it fetched them, fetchedAtMs) and the plan's name (oauthAccount). The Agent Section's limits
// item shows them for the Active session's account folder. Pure but for the exec the port hands
// in: tested by claude-limits.test.mjs against real files.
//
// Gotchas:
// - These are Claude Code's own undocumented caches: a key gone or in another shape is a
//   failure to show, not a guess.
// - The default account folder, ~/.claude, keeps its file beside it as ~/.claude.json; another
//   account folder (CLAUDE_CONFIG_DIR) keeps it inside. A ~/.claude/.claude.json can be left from
//   a run with CLAUDE_CONFIG_DIR=~/.claude and is not read.
// - The file holds every project's history and grows past the 1 MiB Herdr's readTextFile
//   reads, so awk in sh prints only the two keys' lines. Claude Code writes the file indented by
//   two spaces, which is what tells a top-level key from a nested one.

// The limits read again this often while the account stays the same, so a value Claude Code
// has just fetched shows within a minute.
export const LIMITS_MS = 60 * 1000;
// A value fetched longer ago than this shows dim with its age: a tenth of the 5-hour window.
// Claude Code fetches the limits at no steady pace (not on each request, not at each start,
// though it writes the file every minute), so its pace can't set this, and an old value is
// usually what there is.
export const LIMITS_STALE_MS = 30 * 60 * 1000;
const TIMEOUT = 10000;

// The windows shown, in order: the id on screen and the key in cachedUsageUtilization.utilization.
const WINDOWS = [["5h", "five_hour"], ["7d", "seven_day"]];
// The ids of the windows shown, shortest first ("5h", "7d").
export const WINDOW_IDS = WINDOWS.map(([id]) => id);
const KEYS = ["cachedUsageUtilization", "oauthAccount"];

// usageFile(home, account, real) → the .claude.json of the account folder at the path account:
// the default folder's sits beside it in home, another's inside it, taken in real when given (the
// folder's real path when it was found), as a link may lead to another account by now.
export const usageFile = (home, account, real = account) => (account === `${home}/.claude` ? `${home}/.claude.json` : `${real}/.claude.json`);

// Run as `sh -c LIMITS_SCRIPT sh <file>`: "@@missing", or a line "@@usage" and then the lines of
// KEYS' values at the top level.
const LIMITS_SCRIPT = [
  "f=$1",
  "[ -e \"$f\" ] || { echo \"@@missing\"; exit 0; }",
  "[ -r \"$f\" ] || { echo \"cannot read $f\" >&2; exit 3; }",
  "echo \"@@usage\"",
  `exec awk '/^  "(${KEYS.join("|")})": /{ print; on = /[[{]$/; next } on { print; if (/^  []}],?$/) on = 0 }' "$f"`,
].join("\n");

const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const failure = (key, args) => ({ ok: false, msg: { key, args } });

// readLimits(port, file) → { ok: true, limits } or { ok: false, msg } (messages-status.js), one exec.
//   limits: limitsOf's
//   msg: status.limitsNoFile (no file), status.limitsFailed (the read failed), or limitsOf's
export async function readLimits(port, file) {
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", LIMITS_SCRIPT, "sh", file], { timeout: TIMEOUT });
  } catch (error) {
    return failure("status.limitsFailed", { detail: firstLine(error?.message ?? error) });
  }
  if (answer.code !== 0) return failure("status.limitsFailed", { detail: firstLine(answer.stderr || answer.stdout || `exit ${answer.code}`) });
  const out = String(answer.stdout ?? "");
  if (out.startsWith("@@missing")) return failure("status.limitsNoFile", { file });
  if (!out.startsWith("@@usage")) return failure("status.limitsFailed", { detail: firstLine(out) });
  return limitsOf(topKeys(out.slice(out.indexOf("\n") + 1)), file);
}

// topKeys(text) → { key: value } of the top-level "  \"key\": value" entries LIMITS_SCRIPT printed;
// a value that doesn't parse is left out.
function topKeys(text) {
  const found = {};
  let key = null, lines = [];
  const take = () => {
    if (key === null) return;
    try { found[key] = JSON.parse(lines.join("\n").replace(/,\s*$/, "")); } catch { /* left out */ }
  };
  for (const line of text.split("\n")) {
    const start = /^ {2}"(\w+)": (.*)$/.exec(line);
    if (start) {
      take();
      key = start[1];
      lines = [start[2]];
    } else if (key !== null) lines.push(line);
  }
  take();
  return found;
}

// limitsOf(found, file) → { ok: true, limits } or { ok: false, msg }:
//   limits  { windows: [{ id: "5h" | "7d", used, resetsAt }], scoped: [{ id: "7d", model, used,
//           resetsAt }], plan, fetchedAt }: used a share (1 = all of the limit), resetsAt ms or
//           null; plan the plan's name or null; a window Claude Code gives none for is left out.
//           scoped the 7-day limits of one model (scopedOf), apart from windows so the Status
//           bar's limits item, which reads windows, stays as it is
//   msg     status.limitsNoKey without cachedUsageUtilization, status.limitsShape when it has
//           no fetch time or no window in the shape read
export function limitsOf(found, file) {
  const cache = found?.cachedUsageUtilization;
  if (cache === undefined || cache === null) return failure("status.limitsNoKey", { file });
  const fetchedAt = cache.fetchedAtMs, utilization = cache.utilization;
  if (!Number.isFinite(fetchedAt) || typeof utilization !== "object" || utilization === null) return failure("status.limitsShape", { file });
  const windows = [];
  for (const [id, key] of WINDOWS) {
    const one = utilization[key];
    if (one === null || one === undefined) continue;
    if (!Number.isFinite(one.utilization)) return failure("status.limitsShape", { file });
    windows.push({ id, used: one.utilization / 100, resetsAt: resetOf(one.resets_at) });
  }
  if (windows.length === 0) return failure("status.limitsShape", { file });
  const plan = found.oauthAccount?.planDisplayName;
  return { ok: true, limits: { windows, scoped: scopedOf(utilization.limits), plan: typeof plan === "string" && plan ? plan : null, fetchedAt } };
}

const resetOf = (text) => {
  const at = typeof text === "string" ? Date.parse(text) : NaN;
  return Number.isFinite(at) ? at : null;
};

// scopedOf(list) → [{ id: "7d", model, used, resetsAt }]: the entries of utilization.limits whose
// kind is "weekly_scoped", with the model's name in scope.model.display_name and a percent, in
// their order. The list is newer than the windows and optional: without it, or for an entry of
// another shape, that limit is left out rather than the whole read failing.
function scopedOf(list) {
  if (!Array.isArray(list)) return [];
  const scoped = [];
  for (const one of list) {
    const model = one?.scope?.model?.display_name;
    if (one?.kind !== "weekly_scoped" || typeof model !== "string" || !model || !Number.isFinite(one.percent)) continue;
    scoped.push({ id: "7d", model, used: one.percent / 100, resetsAt: resetOf(one.resets_at) });
  }
  return scoped;
}
