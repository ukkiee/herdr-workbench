// A Codex session's rollout and what the Agent Section shows from it. The session is found
// from its terminal: the foreground process's pid, from Herdr's terminals(), is the codex
// process, which holds its rollout open (rollout-<time>-<id>.jsonl under an account folder's
// sessions/). lsof lists the files it holds; of those under a Codex account folder, the one
// whose first line (session_meta) says source "cli" is the session's own. Pure but for the
// exec the port hands in: tested by codex-session.test.mjs against real files.
//
// Gotchas:
// - The process also holds its sub-agents' rollouts open (source { subagent: … }): only "cli"
//   counts, and two "cli" rollouts held at once tell no session, so none shows.
// - A resumed session appends to its old rollout, so neither the file's name nor its time ties
//   it to the process; the open file does.
// - An account folder can reach another's sessions/ through a link: lsof gives real paths, and
//   a rollout belongs to the first Codex account folder (agent-accounts.js) whose sessions/ is
//   that real path, so it is found once.
// - session_meta, with the CLI version, is only the first line, and turn_context, with the
//   model and effort, only starts a turn: both are read once when the rollout is found, and the
//   rest from the tail as claude-session.js reads a record.
// - token_count carries the session's running totals, so a tail read counts the whole session.
// - Codex records no prompt cache lifetime: the cache item shows how long ago the last
//   response came.

import { readRecord, utf8Length } from "./claude-session.js";

const TIMEOUT = 10000;
const firstLine = (text) => String(text ?? "").split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? "";
const failure = (detail) => ({ ok: false, msg: { key: "status.recordFailed", args: { detail: firstLine(detail) } } });

// Run as `sh -c OPEN_SCRIPT sh <pid>`: a line "@@open", then the paths of the rollouts the
// process holds open, one a line; none when the process is gone.
const OPEN_SCRIPT = [
  "command -v lsof >/dev/null 2>&1 || { echo \"lsof is not on PATH\" >&2; exit 3; }",
  "list=$(lsof -p \"$1\" -Fn 2>/dev/null)",
  "echo \"@@open\"",
  "printf '%s\\n' \"$list\" | while IFS= read -r line; do case $line in n/*/rollout-*.jsonl) printf '%s\\n' \"${line#n}\";; esac; done",
  "exit 0",
].join("\n");

// openRollouts(port, pid) → { ok: true, paths } or { ok: false, msg } (status.recordFailed), one
// exec. paths: the rollouts the process holds open, each once.
export async function openRollouts(port, pid) {
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", OPEN_SCRIPT, "sh", String(pid)], { timeout: TIMEOUT });
  } catch (error) {
    return failure(error?.message ?? error);
  }
  if (answer.code !== 0) return failure(answer.stderr || answer.stdout || `exit ${answer.code}`);
  const out = String(answer.stdout ?? "");
  if (!out.startsWith("@@open")) return failure(out);
  return { ok: true, paths: [...new Set(out.split("\n").slice(1).filter((line) => line.startsWith("/")))] };
}

// accountOf(accounts, path) → the path of the first Codex account folder whose sessions/ holds
// the rollout at path (a real path), or null.
export function accountOf(accounts, path) {
  const account = (accounts ?? []).find((one) => one.kind === "codex" && one.sessions && path.startsWith(`${one.sessions}/`));
  return account?.path ?? null;
}

// Run as `sh -c HEAD_SCRIPT sh <path>...`: per rollout a line "@@file <path>", then
// "@@unreadable", or its first line and its last turn_context line (when it has one).
const HEAD_SCRIPT = [
  "for f; do",
  "  printf '@@file %s\\n' \"$f\"",
  "  [ -r \"$f\" ] || { echo \"@@unreadable\"; continue; }",
  "  head -n 1 \"$f\"; echo",
  "  grep -F '\"type\":\"turn_context\"' \"$f\" | tail -n 1",
  "done",
  "exit 0",
].join("\n");

// readHeads(port, paths) → { ok: true, heads } or { ok: false, msg } (status.recordFailed), one
// exec. heads: per path, headOf's, or null when its first line isn't written yet.
export async function readHeads(port, paths) {
  let answer;
  try {
    answer = await port.exec("/bin/sh", ["-c", HEAD_SCRIPT, "sh", ...paths], { timeout: TIMEOUT });
  } catch (error) {
    return failure(error?.message ?? error);
  }
  if (answer.code !== 0) return failure(answer.stderr || answer.stdout || `exit ${answer.code}`);
  const heads = {};
  for (const part of String(answer.stdout ?? "").split("@@file ").slice(1)) {
    const lines = part.split("\n");
    const path = lines[0];
    if (!paths.includes(path)) continue;
    if (lines[1] === "@@unreadable") return failure(`cannot read ${path}`);
    heads[path] = headOf(lines[1], lines.slice(2).find(Boolean));
  }
  return { ok: true, heads };
}

// headOf(first, turnLine) → { cli, id, version, turn } of a rollout, or null when its first line
// is no session_meta yet. cli: whether it is a session's own (source "cli"); turn: turnOf's of
// its last turn_context line, or null.
export function headOf(first, turnLine) {
  const meta = parsed(first);
  const payload = meta?.type === "session_meta" ? meta.payload : null;
  if (!payload || payload.source === undefined) return null;
  return {
    cli: payload.source === "cli", id: typeof payload.id === "string" ? payload.id : null,
    version: typeof payload.cli_version === "string" ? payload.cli_version : null, turn: turnOf(parsed(turnLine)),
  };
}

function turnOf(one) {
  if (one?.type !== "turn_context") return null;
  const { model, effort } = one.payload ?? {};
  return { model: typeof model === "string" ? model : null, effort: typeof effort === "string" ? effort : null };
}

function parsed(text) {
  if (typeof text !== "string" || !text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

// findRollout(port, accounts, pid, heads) → { ok: true, session, heads } or { ok: false, msg }:
// lsof, then the first lines of rollouts not met before.
//   accounts: agent-accounts.js's; only rollouts under a Codex one's sessions/ count
//   heads: headOf's per path from the read before, or null; the result keeps only the open ones'
//   session: { account, path, id, version, turn } for the one "cli" rollout held open, or null
export async function findRollout(port, accounts, pid, heads) {
  const open = await openRollouts(port, pid);
  if (!open.ok) return open;
  const mine = open.paths.filter((path) => accountOf(accounts, path) !== null);
  const known = {};
  for (const path of mine) if (heads?.[path]) known[path] = heads[path];
  const unknown = mine.filter((path) => !known[path]);
  if (unknown.length) {
    const read = await readHeads(port, unknown);
    if (!read.ok) return read;
    for (const path of unknown) if (read.heads[path]) known[path] = read.heads[path];
  }
  const own = mine.filter((path) => known[path]?.cli);
  if (own.length !== 1) return { ok: true, session: null, heads: known };
  const path = own[0], head = known[path];
  return { ok: true, session: { account: accountOf(accounts, path), path, id: head.id, version: head.version, turn: head.turn }, heads: known };
}

// readRollout(port, path, record) → claude-session.js readRecord's: the rollout's new bytes.
export const readRollout = (port, path, record) => readRecord(port, path, record);

// takeRollout(record, chunk) → what the Agent Section keeps of a rollout, with chunk read into
// it (the same record when the chunk adds nothing):
//   inode, offset   the file and how far its whole lines are read
//   turn            { model, effort } of the last turn_context read, or null
//   model           the model of the last response (token_usage_record), or null
//   usage           of the last token_count: { at, tokens, context, window }: tokens the
//                   session's total, context the last response's, window the model's context
//                   window or null; null before one
//   limits          { at, raw } of the last token_count with rate_limits, or null
export function takeRollout(record, chunk) {
  if (!chunk) return record;
  const goesOn = Boolean(record) && record.inode === chunk.inode && record.offset === chunk.from;
  if (goesOn && !chunk.text) return record;
  const next = goesOn ? { ...record } : { inode: chunk.inode, offset: chunk.from, turn: null, model: null, usage: null, limits: null };
  const lines = chunk.text.split("\n");
  const cut = lines.pop();
  // A read that jumped into the middle of the file starts inside a line.
  if (!goesOn && chunk.from > 0) lines.shift();
  for (const line of lines) takeLine(next, line);
  next.offset = chunk.size - utf8Length(cut);
  return next;
}

function takeLine(record, line) {
  if (line.includes('"type":"turn_context"')) {
    const turn = turnOf(parsed(line));
    if (turn) record.turn = turn;
    return;
  }
  if (line.includes('"type":"token_usage_record"')) {
    const one = parsed(line);
    if (one?.type === "token_usage_record" && typeof one.payload?.model === "string") record.model = one.payload.model;
    return;
  }
  if (!line.includes('"type":"token_count"')) return;
  const one = parsed(line);
  if (one?.type !== "event_msg" || one.payload?.type !== "token_count") return;
  const at = Date.parse(one.timestamp);
  if (!Number.isFinite(at)) return;
  const info = one.payload.info;
  const tokens = info?.total_token_usage?.total_tokens, context = info?.last_token_usage?.total_tokens;
  if (Number.isFinite(tokens) && Number.isFinite(context)) {
    const window = info.model_context_window;
    record.usage = { at, tokens, context, window: Number.isFinite(window) && window > 0 ? window : null };
  }
  const raw = one.payload.rate_limits;
  if (raw && typeof raw === "object") record.limits = { at, raw };
}

// Codex records the plan as an id (rate_limits.plan_type); these are the names Codex shows for
// those ids on its own screens. The id stays as recorded in the usage index, so the names are
// applied when it is read.
export const CODEX_PLANS = Object.freeze({ free: "Free", go: "Go", plus: "Plus", pro: "Pro 200", prolite: "Pro 100", promax: "Pro 500" });

// planName(id) → the name Codex shows for a plan id, or the id itself when the table has none.
export const planName = (id) => (Object.hasOwn(CODEX_PLANS, id) ? CODEX_PLANS[id] : id);

// limitsOf(limits) → the limits item's value in the shape claude-limits.js gives,
// { windows: [{ id, used, resetsAt }], plan, fetchedAt }, from takeRollout's limits; null when
// it has no window in the shape read. Windows go shortest first, named by their length ("5h",
// "7d"); plan is planName's; fetchedAt is when the response that carried them was recorded.
export function limitsOf(limits) {
  const raw = limits?.raw;
  if (!raw) return null;
  const windows = [];
  for (const one of [raw.primary, raw.secondary]) {
    if (!one || !Number.isFinite(one.used_percent) || !Number.isFinite(one.window_minutes) || one.window_minutes <= 0) continue;
    windows.push({ minutes: one.window_minutes, id: windowName(one.window_minutes), used: one.used_percent / 100,
      resetsAt: Number.isFinite(one.resets_at) ? one.resets_at * 1000 : null });
  }
  if (!windows.length) return null;
  windows.sort((a, b) => a.minutes - b.minutes);
  return { windows: windows.map(({ id, used, resetsAt }) => ({ id, used, resetsAt })), plan: typeof raw.plan_type === "string" && raw.plan_type ? planName(raw.plan_type) : null, fetchedAt: limits.at };
}

const windowName = (minutes) => (minutes % 1440 === 0 ? `${minutes / 1440}d` : minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes}m`);
