// The usage index: how many tokens, and what they would cost at list prices, every Claude Code
// and Codex session on this computer used, by day, and its tokens by model, kept in one file of
// the app's Workbench folder (app-files.js usageIndexFile) so the sums outlive the records the
// agents delete. A node helper (node-helper.js) makes and grows it and prints only a small
// summary for the Agent popup's Today and Accounts tabs. Pure but for the port: tested by usage-index.test.mjs, which
// runs INDEX_SCRIPT with node on account folders made in a temporary folder.
//
// Gotchas:
// - The first index reads every record there is (tens of GB): a run stops after its budget,
//   saves how far it read each file, and the next run goes on from there. The popup runs it
//   again at once while the index is behind and shows how much is left.
// - A file is read from where the last run stopped while it keeps its inode and doesn't shrink.
//   Claude Code may move a record aside under a new name (<session>.orphaned-…, …superseded-…):
//   a new path with the inode of a file gone, whose name starts with the same session, goes on
//   from that file's place. Anything else is read from the start, and the counted-once rules
//   below keep it from counting twice.
// - Claude Code writes one response as several lines, and a forked or resumed session copies
//   lines into another file: a response counts once across every record, by message.id +
//   requestId, for the session its line names in the record read first (the newest file first).
//   The index keeps those pairs as 53-bit hashes (8 bytes each). Two pairs of one hash drop one
//   request; at a million requests the chance that any two share a hash is about 1 in 18,000.
// - A Codex rollout counts its session's tokens as running totals, and a rollout is compressed
//   to .jsonl.zst under another inode: a rollout counts what its totals grew past the highest
//   counted for its session id, so the compressed copy adds nothing.
// - A Claude session's account is the account folder holding session-env/<session id>; the
//   agent deletes that folder with the record, so the first verdict found is kept. A session
//   in none or in several is Unassigned until one holds it alone. A Codex session's account is
//   its rollout's creator_account_id, matched to a folder by its auth.json; older rollouts have
//   none and stay Unassigned.
// - Days are the computer's local days, as node gives them.
// - A Claude response names its model (message.model). A Codex rollout names it in each
//   turn_context line, so a token_count line counts for the last one before it in that rollout, and
//   for no model after one that names none; the index keeps each rollout's model at the place it
//   stopped reading, so a run that goes on from the middle knows it. Tokens with no model named
//   count for the model "" (Unknown model).
// - The sums by session and day (Today, the chart, the lists) don't know models. Models are kept
//   apart, tokens only, by agent, day and model; each agent's tokens of a day by model add up to
//   its sessions' tokens of that day.
// - The file keeps the format of the build before models (v 1) and only adds to it (m, the
//   tokens by model; lent; a Codex entry's model at its place with the place it holds for), so
//   that build reads it and counts on: what it counts after this one has no model (Unknown model).
// - An index that build made (no m) goes on as it is: its sums, places, keys and Codex totals
//   count on, and what it counted is never counted again. Each run first reads and counts the new
//   records in that build's order, by its rules and to its budget, so two builds that read the
//   same bytes in a run count the same sums. The budget is wall time: where a run stops depends on
//   the computer's speed and on the work per byte (this build also finds each rollout's model), and
//   a run that stops elsewhere can split a Codex session's running totals over its rollouts' days
//   otherwise, or miss what a record held before it was deleted, as that build itself does from
//   one computer to a slower one. Then, with
//   the budget left, its share of each agent and day (the sessions' tokens less what was counted
//   by model since) gets its models by a "lent" reading, once: every file it read, from the start
//   to where it stopped, adding to a table of its own only. A Claude response counts there only if
//   its key was among the old index's keys, once; a Codex session's running totals count up to
//   the old index's total for it, the files read by modification time, oldest first (a session's
//   rollouts can be in another order: the split between their models can then be wrong). That
//   table is cut down to the share when it holds more (a day moved by a time zone), and what it
//   doesn't cover is Unknown model: the records deleted or rewritten since, one this node can't
//   read, and what a rollout the old index stopped in grew before it was lent its model at that
//   place. Once every file is read it is written into the models and dropped.
// - The lent reading can take every run's budget for a while, and a popup with no sums to draw
//   shows its places alone until a run answers. Such a run (readUsage's lend false) reads the new
//   records alone and answers, leaving the lent state as it is and the index behind; the runs after
//   it lend with the budget left as above, while the tabs draw the sums and the progress.

import { runHelper, OUTPUT_MAX } from "./node-helper.js";
import { priceRules, nameRules } from "../domain/claude-models.js";
import { ACCOUNT_READERS, readerByKey } from "../domain/agent-readers.js";
import { readLimits, usageFile, LIMITS_MS } from "./claude-limits.js";

// The index file's name in the app's Workbench folder.
export const INDEX_FILE = "usage-index.json";
// How long one run reads before it saves and answers, ms; the helper's wait leaves room for
// node to start, load and save the index.
export const INDEX_BUDGET_MS = 10000;
export const INDEX_MS = 20000;
// While a tab shows: the index is grown again this often once it is whole, at once while it is
// behind, and soon after a run found another out on this computer, ms.
export const USAGE_MS = 60000;
export const BEHIND_MS = 500;
export const BUSY_MS = 2000;
// How many sessions and projects of today the summary lists at most.
export const TODAY_ROWS = 6;
// How many days, today the last, the summary sums a day each for the Today tab's chart.
export const USAGE_DAYS = 30;
// How many models the summary names at most, the most used in 30 days first; the rest of an
// agent's models are summed in one row that says how many it holds.
export const MODEL_ROWS = 40;
// How many of a row's ids the summary names (a model's date-stamped ids, "[1m]"), and how much of
// an id the index keeps: the id comes from a record, so a long one can't grow the index.
export const MODEL_IDS = 6;
export const MODEL_MAX = 120;
// The most account rows an answer holds: the folders and a few more found in the records.
export const ACCOUNT_ROWS = 64;

// How many times a file of the lent reading may fail to be read, a run each, before its share is
// left to Unknown model.
export const LEND_TRIES = 3;

// What the helper prices with, how it names a model (modelName's rules), how long its lists are,
// the most its answer may hold, and the order of the agent reader table's keys, in which the
// accounts of no folder are listed: one JSON argument.
export const INDEX_RULES = { ...priceRules(), families: nameRules().families, rows: TODAY_ROWS, days: USAGE_DAYS, models: MODEL_ROWS, ids: MODEL_IDS, idMax: MODEL_MAX,
  accounts: ACCOUNT_ROWS, tries: LEND_TRIES, outMax: OUTPUT_MAX - 1, kinds: ACCOUNT_READERS.map((one) => one.key) };

// Run as `node -e INDEX_SCRIPT <index file> <rules> <account folders> <budget ms> [<now ms>] [<lend>]`.
// account folders: agent-accounts.js's accounts as JSON; now: "" for the clock's; lend: LEND_LATER
// to leave the lent reading to a later run, "" or none to run it. Prints one JSON line, takeUsage's
// shape, or { ok: true, broken: true } when the index file is there but isn't one this script
// wrote (it is left as it is).
export const LEND_LATER = "later";
export const INDEX_SCRIPT = String.raw`
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const [file, rulesText, accountsText, budgetText, nowText, lendText] = process.argv.slice(1);
if (lendText !== undefined && lendText !== "" && lendText !== "${LEND_LATER}") {
  process.stderr.write("lend: " + JSON.stringify(lendText) + " is neither \"${LEND_LATER}\" nor \"\"\n");
  process.exit(1);
}
const LATER = lendText === "${LEND_LATER}";
const R = JSON.parse(rulesText);
const ACCOUNTS = JSON.parse(accountsText);
// Where an account folder's own files are read: the real folder found. The path names the account
// in the index and the answer, but can be a link that leads to another account by now.
const dirOf = (a) => a.real || a.path;
const BUDGET = Number(budgetText) > 0 ? Number(budgetText) : 10000;
const NOW = Number(nowText) > 0 ? Number(nowText) : Date.now();
const START = Date.now();
const VERSION = 1;
const CHUNK = 4 << 20, LINE_MAX = 256 << 20, DAY = 86400000;
const USAGE = Buffer.from('"usage"'), TOKENS = Buffer.from('"token_count"');
const TURN = Buffer.from('"turn_context"'), SETTINGS = Buffer.from('"thread_settings_applied"');
const MODEL = new RegExp(R.pattern);
const unzst = typeof zlib.zstdDecompressSync === "function" ? zlib.zstdDecompressSync : null;
const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const parse = (line) => { try { return JSON.parse(line); } catch { return null; } };
// A run reads at least one chunk before its budget can stop it, so each run moves on.
let moved = false;
const over = () => moved && Date.now() - START > BUDGET;
const round = (v) => Math.round(v * 1e6) / 1e6;
function key(model) {
  const f = MODEL.exec(String(model || ""));
  return f ? f[1] + "-" + Number(f[2]) + "." + (f[3] === undefined ? 0 : Number(f[3])) : null;
}
// The name a model's row goes by, as claude-models.js modelName gives it; an id it doesn't know
// is its own name.
function nameOf(model) {
  const f = MODEL.exec(model);
  if (!f) return model;
  const minor = f[3] === undefined ? 0 : Number(f[3]);
  return R.families[f[1]] + " " + Number(f[2]) + (minor ? "." + minor : "");
}
function priced(model, u) {
  const split = u.cache_creation;
  const t = { input: n(u.input_tokens), write5m: split ? n(split.ephemeral_5m_input_tokens) : n(u.cache_creation_input_tokens),
    write1h: n(split && split.ephemeral_1h_input_tokens), read: n(u.cache_read_input_tokens), output: n(u.output_tokens) };
  const tokens = t.input + t.write5m + t.write1h + t.read + t.output;
  const k = key(model);
  const rate = !k || (u.speed && u.speed !== "standard") ? null
    : (t.input + t.write5m + t.write1h + t.read > R.longPrompt && R.long[k]) || R.prices[k] || null;
  if (!rate) return { tokens, cost: null };
  const cost = (t.input * rate.input + t.write5m * rate.write5m + t.write1h * rate.write1h + t.read * rate.read + t.output * rate.output) / 1e6;
  return { tokens, cost: u.inference_geo === "us" ? cost * R.usOnly : cost };
}
function hash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
const pad = (v) => String(v).padStart(2, "0");
function dayOf(ms) { const d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function daysBack(count) {
  const out = [];
  const d = new Date(NOW);
  for (let i = 0; i < count; i++) { out.push(dayOf(d.getTime())); d.setDate(d.getDate() - 1); }
  return out;
}
// Tables keyed by text from a record (model ids): only own properties count, so an id such as
// "constructor" or "__proto__" is a key like any other, in a table read back from JSON too.
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const get = (o, k) => (own(o, k) ? o[k] : undefined);
function put(o, k, v) { Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); return v; }
const sub = (o, k) => get(o, k) || put(o, k, {});
const bump = (o, k, v) => put(o, k, (get(o, k) || 0) + v);
// A model id as the index keeps it: cut to R.idMax, as it comes from a record; "" is Unknown model.
const modelOf = (model) => (typeof model === "string" ? model.slice(0, R.idMax) : "");
// The model a Codex turn_context names, or null when it names none.
const turnModel = (payload) => (payload && typeof payload.model === "string" && payload.model ? payload.model.slice(0, R.idMax) : null);
// The model a parsed Codex turn_context names (null for none); undefined for another line.
const turnOf = (o) => (o && o.type === "turn_context" ? turnModel(o.payload) : undefined);
// The model a parsed thread_settings_applied event names; undefined for another line or one that
// names none. A sub-agent's rollout writes this event, then the running total it carries over,
// before its first turn_context. It names the model only while none is known (ctx.model null: none
// since the rollout began, or after a turn_context naming none), so in a rollout with a model known
// it costs no search.
function settingsOf(o) {
  const p = o && o.type === "event_msg" ? o.payload : null;
  return p && p.type === "thread_settings_applied" ? turnModel(p.thread_settings) || undefined : undefined;
}
// The model a parsed Codex line sets for the token counts after it, undefined for none.
function modelSet(o, ctx) {
  const turn = turnOf(o);
  return turn !== undefined ? turn : ctx.model === null ? settingsOf(o) : undefined;
}
function keysOf(text) {
  const raw = Buffer.from(text, "base64");
  const all = new Float64Array(Math.floor(raw.length / 8));
  Buffer.from(all.buffer).set(raw.subarray(0, all.length * 8));
  return new Set(all);
}
function textOf(set) {
  const all = new Float64Array(set.size);
  let i = 0;
  for (const k of set) all[i++] = k;
  return Buffer.from(all.buffer).toString("base64");
}

let index = null;
// lent: the old index's Claude keys not lent yet.
let keys = new Set(), lent = null;
const plain = (v) => v && typeof v === "object" && !Array.isArray(v);
function load() {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (e) { if (e.code === "ENOENT") return { v: VERSION, started: NOW, files: {}, keys: "", codex: {}, sessions: {}, limits: {}, m: {} }; throw e; }
  const o = parse(text);
  if (!plain(o) || o.v !== VERSION || !Number.isFinite(o.started) || typeof o.keys !== "string" || ![o.files, o.codex, o.sessions, o.limits].every(plain)) return null;
  if (o.m === undefined) {
    // An index of the build before models: its sums, places, keys and running totals go on as
    // they are. What it counted is read once more, each file up to its place, for its models alone.
    // A lent entry: [inode, place it stopped at, place lent to, Codex session id, Codex model at
    // the place lent to, 1 for a Codex rollout, runs it failed to be read].
    const files = {};
    for (const at of Object.keys(o.files)) {
      const e = o.files[at];
      if (Array.isArray(e) && n(e[2]) > 0) files[at] = [e[0], e[2], 0, null, null, e.length > 3 ? 1 : 0, 0];
    }
    o.m = {};
    o.lent = { files, keys: o.keys, codex: {}, cap: Object.assign({}, o.codex), m: {} };
  } else if (!plain(o.m) || (o.lent !== undefined && !(plain(o.lent) && typeof o.lent.keys === "string" && [o.lent.files, o.lent.codex, o.lent.cap, o.lent.m].every(plain)))) return null;
  keys = keysOf(o.keys);
  if (o.lent) {
    lent = keysOf(o.lent.keys);
    // bytes: what the lent reading had to read when it began, the progress's measure while it
    // runs; an index without it counts the files still to lend.
    if (!(Number.isFinite(o.lent.bytes) && o.lent.bytes >= 0)) o.lent.bytes = Object.values(o.lent.files).reduce((all, le) => all + (Array.isArray(le) ? n(le[1]) : 0), 0);
  }
  return o;
}
function sessionOf(id, kind, project, at) {
  let s = index.sessions[id];
  if (!s) s = index.sessions[id] = { k: kind, a: null, p: null, s: null, d: {} };
  if (!s.p && typeof project === "string" && project) s.p = project.slice(0, 400);
  if (Number.isFinite(at) && (s.s === null || at < s.s)) s.s = at;
  return s;
}
// A response's tokens: into its session's sum of the day, and into its agent's tokens of that day
// by model.
function count(s, at, model, tokens, cost) {
  const day = dayOf(at);
  const b = s.d[day] || (s.d[day] = [0, 0, 0]);
  b[0] += tokens;
  if (cost === null) b[2] += tokens; else b[1] = round(b[1] + cost);
  bump(sub(sub(index.m, s.k), day), modelOf(model), tokens);
}
const when = (stamp, ctx) => { const at = Date.parse(stamp); return Number.isFinite(at) ? at : ctx.mtime; };

// The response of a Claude line, or null for a line that isn't one that counts.
function response(line) {
  const o = parse(line);
  const msg = o && o.type === "assistant" ? o.message : null;
  return !msg || !msg.usage || msg.model === "<synthetic>" ? null : { o, msg, k: hash(msg.id + "|" + o.requestId) };
}
function claudeLine(line, ctx) {
  const r = response(line);
  if (!r || keys.has(r.k)) return;
  keys.add(r.k);
  const at = when(r.o.timestamp, ctx);
  const id = typeof r.o.sessionId === "string" && r.o.sessionId ? r.o.sessionId : ctx.session;
  const p = priced(r.msg.model, r.msg.usage);
  count(sessionOf(id, "claude", r.o.cwd, at), at, r.msg.model, p.tokens, p.cost);
}
function codexHead(line, ctx, entry) {
  const o = parse(line);
  const p = o && o.type === "session_meta" ? o.payload : null;
  ctx.id = p && typeof p.id === "string" && p.id ? p.id : null;
  entry[3] = ctx.id;
  if (!ctx.id || ctx.lent) return;
  const s = sessionOf("x:" + ctx.id, "codex", p.cwd, when(p.timestamp || o.timestamp, ctx));
  if (!s.a && typeof p.creator_account_id === "string" && p.creator_account_id) s.a = "codex:" + p.creator_account_id;
}
// The running total of a token_count line, or null for another line.
function totalOf(o) {
  const p = o && o.payload;
  const total = p && p.type === "token_count" && p.info && p.info.total_token_usage;
  return total ? n(total.total_tokens) || n(total.input_tokens) + n(total.output_tokens) : null;
}
function codexLine(line, ctx) {
  const o = parse(line);
  const set = modelSet(o, ctx);
  if (set !== undefined) { ctx.model = set; return; }
  if (!ctx.id) return;
  const p = o && o.payload;
  if (!p || p.type !== "token_count") return;
  const at = when(o.timestamp, ctx);
  const s = index.sessions["x:" + ctx.id];
  const limits = p.rate_limits;
  if (limits && typeof limits === "object" && s.a) {
    const kept = index.limits[s.a];
    if (!kept || kept.at <= at) index.limits[s.a] = { at, raw: { primary: limits.primary || null, secondary: limits.secondary || null, plan_type: limits.plan_type || null } };
  }
  const now = totalOf(o);
  const last = index.codex[ctx.id] || 0;
  if (now === null || now <= last) return;
  index.codex[ctx.id] = now;
  count(s, at, ctx.model, now - last, null);
}
// Lending a v 1 index its models: a line of what v 1 counted adds its tokens only to the lent
// table of its agent, day and model. A Claude response counts once across the lent reading (by
// its own keys); a Codex session's running totals count up to v 1's for that session (cap).
function lendTo(kind, at, model, tokens) { bump(sub(sub(index.lent.m, kind), dayOf(at)), modelOf(model), tokens); }
function lendClaude(line, ctx) {
  const r = response(line);
  if (!r || !lent.has(r.k)) return;
  lent.delete(r.k);
  lendTo("claude", when(r.o.timestamp, ctx), r.msg.model, priced(r.msg.model, r.msg.usage).tokens);
}
function lendCodex(line, ctx) {
  const o = parse(line);
  const set = modelSet(o, ctx);
  if (set !== undefined) { ctx.model = ctx.entry[4] = set; return; }
  if (!ctx.id) return;
  const total = totalOf(o);
  if (total === null) return;
  const L = index.lent;
  const now = Math.min(total, n(get(L.cap, ctx.id))), last = n(get(L.codex, ctx.id));
  if (now <= last) return;
  put(L.codex, ctx.id, now);
  lendTo("codex", when(o.timestamp, ctx), ctx.model, now - last);
}
// Every line of buf between start and stop holding marker, to take. In a Codex rollout ctx.model is
// kept the model of the last line before each line taken and before stop that sets one (modelSet):
// only that line is parsed (turnBefore), so a run of turn_context lines costs a search rather than
// a parse each, and the bytes a budget reads stay near the build before models'.
function scan(buf, start, stop, marker, take, ctx) {
  const turns = ctx.codex ? { next: [buf.indexOf(TURN, start), null], seen: start } : null;
  let at = start;
  while (at < stop) {
    const i = buf.indexOf(marker, at);
    if (i < 0 || i >= stop) break;
    const from = Math.max(start, buf.lastIndexOf(10, i) + 1);
    let to = buf.indexOf(10, i);
    if (to < 0 || to > stop) to = stop;
    if (turns) turnBefore(buf, from, turns, ctx);
    take(buf.toString("utf8", from, to), ctx);
    at = to + 1;
    if (turns) turns.seen = at;
  }
  if (turns) turnBefore(buf, stop, turns, ctx);
}
// Sets ctx.model (and a lent entry's) to what the last turn_context line between turns.seen and
// upto names; then, while no model is known, to what the last thread_settings_applied line past
// it (or past turns.seen) names (settingsOf). A mark inside another line is passed over.
// turns.next: the first "turn_context", then "thread_settings_applied", at or past turns.seen
// (null: not looked for yet). The marks are found forward, each once, and the next one past upto
// is kept for the next call: a search back would cross the bytes between a turn and its token
// counts again. A line is parsed once however many marks it holds: one line can quote
// "turn_context" thousands of times.
function turnBefore(buf, upto, turns, ctx) {
  const parsed = new Set();
  const after = lastOf(buf, upto, turns, 0, TURN, turnOf, turns.seen, parsed, ctx);
  if (ctx.model === null) lastOf(buf, upto, turns, 1, SETTINGS, settingsOf, after < 0 ? turns.seen : after, parsed, ctx);
  turns.seen = upto;
}
// The last line between turns.seen and upto holding mark, starting at or past from, that read
// gives a model for: it sets ctx.model, and the end of that line is returned; -1 for none.
function lastOf(buf, upto, turns, j, mark, read, from, parsed, ctx) {
  let at = turns.next[j];
  if (at === null || (at >= 0 && at < turns.seen)) at = buf.indexOf(mark, turns.seen);
  const marks = [];
  while (at >= 0 && at < upto) { marks.push(at); at = buf.indexOf(mark, at + mark.length); }
  turns.next[j] = at;
  for (let k = marks.length - 1; k >= 0; k--) {
    const start = Math.max(turns.seen, buf.lastIndexOf(10, marks[k]) + 1);
    if (start < from) break;
    while (k > 0 && marks[k - 1] >= start) k--;
    if (parsed.has(start)) continue;
    parsed.add(start);
    let to = buf.indexOf(10, marks[k]);
    if (to < 0 || to > upto) to = upto;
    const set = read(parse(buf.toString("utf8", start, to)));
    if (set !== undefined) {
      ctx.model = set;
      if (ctx.lent) ctx.entry[4] = set;
      return to;
    }
  }
  return -1;
}
const chunk = Buffer.allocUnsafe(CHUNK);
// A file's entry: [inode, size, place read to, Codex session id, Codex model at a place, that
// place]; the model is the one at the place read to only while the two places are the same (the
// build before models moves the place on and keeps the rest). Reads the file from its place,
// whole lines only, until size or the budget: true when it reached size. limit: where a lent
// reading stops, past which nothing is read; null reads whole chunks, as the build before did.
function readPlain(at, size, limit, entry, ctx) {
  const fd = fs.openSync(at, "r");
  try {
    let buf = chunk;
    for (;;) {
      if (entry[2] >= size) return true;
      if (over()) return false;
      const want = limit === null ? buf.length : Math.min(buf.length, limit - entry[2]);
      const got = fs.readSync(fd, buf, 0, want, entry[2]);
      if (got === 0) return true;
      if (ctx.codex && entry[2] === 0) {
        const first = buf.indexOf(10);
        if (first >= 0 && first < got) { codexHead(buf.toString("utf8", 0, first), ctx, entry); entry[2] = first + 1; continue; }
        if (got < want || want < buf.length) return true;
      }
      const end = buf.lastIndexOf(10, got - 1);
      if (end < 0) {
        if (got < want || want < buf.length) return true;
        if (buf.length < LINE_MAX) { buf = Buffer.allocUnsafe(buf.length * 2); continue; }
        entry[2] += got;
        continue;
      }
      scan(buf, 0, end, ctx.codex ? TOKENS : USAGE, ctx.take, ctx);
      entry[2] += end + 1;
      moved = true;
      buf = chunk;
    }
  } finally { fs.closeSync(fd); }
}
function readZst(at, entry, ctx) {
  const buf = unzst(fs.readFileSync(at));
  const first = buf.indexOf(10);
  codexHead(buf.toString("utf8", 0, first < 0 ? buf.length : first), ctx, entry);
  if (first >= 0) scan(buf, first + 1, buf.length, TOKENS, ctx.take, ctx);
  entry[2] = entry[1];
  moved = true;
  return true;
}
// Reads a file of a v 1 index for its models, from its lent entry's place to where v 1 stopped
// (a compressed one whole): true when done.
function lend(src, le) {
  const codex = le[5] === 1;
  const ctx = { codex, lent: true, mtime: src.mtime, session: null, id: le[2] > 0 ? le[3] : null, model: le[2] > 0 ? le[4] : null, entry: le,
    take: codex ? lendCodex : lendClaude };
  return src.zst ? readZst(src.path, le, ctx) : readPlain(src.path, le[1], le[1], le, ctx);
}

// The files and folders this run couldn't read: a path that fails in more than one reading is one.
const unreadable = new Set();
function entries(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }); }
  catch (e) { if (e.code !== "ENOENT" && e.code !== "ENOTDIR") unreadable.add(dir); return []; }
}
function stat(at) { try { return fs.statSync(at); } catch (e) { if (e.code !== "ENOENT") unreadable.add(at); return null; } }
// A path's stat, null when it isn't there, RETRY when it couldn't be looked at.
const RETRY = "retry";
function statOr(at) { try { return fs.statSync(at); } catch (e) { if (e.code === "ENOENT") return null; unreadable.add(at); return RETRY; } }
function add(found, at, codex) {
  const st = stat(at);
  if (st && st.isFile()) found.push({ path: at, codex, zst: at.endsWith(".zst"), ino: st.ino, size: st.size, mtime: st.mtimeMs });
}
const CLAUDE_NAME = /\.jsonl$|\.jsonl\.superseded-/;
const CODEX_NAME = /^rollout-.*\.jsonl(\.zst)?$/;
function walkCodex(dir, found, depth) {
  for (const e of entries(dir)) {
    const at = path.join(dir, e.name);
    if (e.isDirectory() && depth < 4) walkCodex(at, found, depth + 1);
    else if (e.isFile() && CODEX_NAME.test(e.name)) add(found, at, true);
  }
}
function realOf(at) { try { return fs.realpathSync(at); } catch { return null; } }
function list() {
  const found = [], seen = new Set();
  for (const a of ACCOUNTS) {
    if (a.kind === "claude" && a.projects && !seen.has(a.projects)) {
      seen.add(a.projects);
      for (const p of entries(a.projects)) {
        if (!p.isDirectory()) continue;
        const dir = path.join(a.projects, p.name);
        for (const e of entries(dir)) {
          if (e.isFile() && CLAUDE_NAME.test(e.name)) add(found, path.join(dir, e.name), false);
          else if (e.isDirectory()) for (const s of entries(path.join(dir, e.name, "subagents"))) if (s.isFile() && s.name.endsWith(".jsonl")) add(found, path.join(dir, e.name, "subagents", s.name), false);
        }
      }
    }
    if (a.kind === "codex") {
      for (const dir of [a.sessions, realOf(path.join(dirOf(a), "archived_sessions"))]) {
        if (!dir || seen.has(dir)) continue;
        seen.add(dir);
        walkCodex(dir, found, 0);
      }
    }
  }
  return found;
}
// The session a Claude record's file belongs to by its path: <session>.jsonl, a name moved
// aside from it, or <session>/subagents/<agent>.jsonl.
function sessionByPath(at) {
  const parts = at.split(path.sep);
  if (parts[parts.length - 2] === "subagents") return parts[parts.length - 3];
  const name = parts[parts.length - 1];
  return name.slice(0, name.indexOf("."));
}
const stem = (at) => { const name = path.basename(at); return name.slice(0, name.indexOf(".")); };
// Where a file of the old index is to be read for its models: its path while it holds its inode
// and is no shorter than where the old index stopped, else a file listed under a new name of that
// inode (moved aside), else a Codex rollout's compressed copy; null when none is there (or is
// readable here), RETRY when its path or its compressed copy's couldn't be looked at.
function lentSource(at, le, byIno) {
  const st = statOr(at);
  if (st === RETRY) return RETRY;
  if (st && st.isFile() && st.ino === le[0] && st.size >= le[1] && (!at.endsWith(".zst") || unzst)) return { path: at, zst: at.endsWith(".zst"), mtime: st.mtimeMs };
  const f = byIno.get(le[0]);
  if (f && !f.zst && stem(f.path) === stem(at) && f.size >= le[1]) return f;
  if (le[5] === 1 && unzst && !at.endsWith(".zst")) {
    const z = statOr(at + ".zst");
    if (z === RETRY) return RETRY;
    if (z && z.isFile()) return { path: at + ".zst", zst: true, mtime: z.mtimeMs };
  }
  return null;
}

function run() {
  index = load();
  if (!index) return { ok: true, broken: true };
  const found = list();
  const before = index.files, next = {};
  const present = new Set(found.map((f) => f.path));
  const gone = new Map();
  for (const at of Object.keys(before)) if (!present.has(at)) gone.set(before[at][0], at);
  const work = [];
  let total = 0, skipped = 0;
  for (const f of found) {
    if (f.zst && !unzst) { skipped++; continue; }
    let e = before[f.path];
    if (e && (e[0] !== f.ino || f.size < e[2])) e = null;
    if (!e && gone.has(f.ino)) {
      const was = gone.get(f.ino), old = before[was];
      if (stem(was) === stem(f.path) && f.zst === was.endsWith(".zst") && f.size >= old[2]) { e = old; gone.delete(f.ino); }
    }
    e = e ? e.slice() : f.codex ? [f.ino, f.size, 0, null] : [f.ino, f.size, 0];
    e[0] = f.ino; e[1] = f.size;
    next[f.path] = e;
    total += f.size;
    if (e[2] < f.size) work.push(f);
  }
  index.files = next;
  // The new records first, in the order and to the budget of the build before models, which knows
  // nothing of the lent reading: the lent reading never changes what they count. Where the clock
  // stops a run can still differ from that build's (the gotchas above).
  work.sort((a, b) => b.mtime - a.mtime);
  let behind = false, left = 0, read = 0;
  for (const f of work) {
    const e = next[f.path];
    if (behind || over()) { behind = true; left += f.size - e[2]; continue; }
    const from = e[2];
    const known = f.codex && e[2] > 0 && e.length > 5 && e[5] === e[2];
    const ctx = { codex: f.codex, lent: false, mtime: f.mtime, session: f.codex ? null : sessionByPath(f.path), id: f.codex && e[2] > 0 ? e[3] : null,
      model: known ? e[4] : null, entry: e, take: f.codex ? codexLine : claudeLine };
    try {
      const whole = f.zst ? readZst(f.path, e, ctx) : readPlain(f.path, f.size, null, e, ctx);
      read += e[2] - from;
      if (f.codex) { e[4] = ctx.model; e[5] = e[2]; }
      if (!whole) { behind = true; left += f.size - e[2]; }
    } catch (err) {
      if (err && err.code === "ENOENT") { delete next[f.path]; continue; }
      unreadable.add(f.path);
      delete next[f.path];
    }
  }
  // Then, with the budget left, the lent reading: the files the old index read, oldest first. A
  // file that fails to be read is tried again next run, R.tries runs at most; one gone is left to
  // Unknown model. A rollout lent to where its index entry still stands with no model known there
  // leaves the entry that model. The progress measures it by what it had to read when it began
  // (L.bytes), what is left by the files still to lend, so it only moves on while the records
  // don't change; a file given up or gone counts as read. The lent state, and with it that measure,
  // stays until the new records are read too: folded while they are still behind, the next run's
  // measure would lose L.bytes and the progress would go back.
  const L = index.lent;
  let lentBytes = 0;
  if (L && LATER) {
    // Left to a later run: nothing of it is looked at or changed, and the index stays behind so
    // that run comes at once.
    lentBytes = L.bytes;
    behind = true;
    for (const le of Object.values(L.files)) left += n(le[1]) - n(le[2]);
  } else if (L) {
    lentBytes = L.bytes;
    const byIno = new Map(found.map((f) => [f.ino, f]));
    const entryOf = new Map(found.filter((f) => f.codex && next[f.path]).map((f) => [f.ino, next[f.path]]));
    const failed = (at, le) => { le[6] = n(le[6]) + 1; if (le[6] >= R.tries) delete L.files[at]; };
    const lending = [];
    for (const at of Object.keys(L.files)) {
      const le = L.files[at];
      const src = lentSource(at, le, byIno);
      if (src === RETRY) { failed(at, le); if (L.files[at]) left += le[1] - le[2]; }
      else if (src) lending.push({ at, src, le });
      else delete L.files[at];
    }
    lending.sort((a, b) => a.src.mtime - b.src.mtime);
    for (const one of lending) {
      const le = one.le;
      if (behind || over()) { behind = true; left += le[1] - le[2]; continue; }
      const from = le[2];
      try {
        const whole = lend(one.src, le);
        read += le[2] - from;
        if (!whole) { behind = true; left += le[1] - le[2]; continue; }
        delete L.files[one.at];
        const e = entryOf.get(le[0]);
        if (e && e[2] === le[1] && !(e.length > 5 && e[5] === e[2])) { e[4] = le[4]; e[5] = e[2]; }
      } catch (err) {
        read += le[2] - from;
        if (err && err.code === "ENOENT") { delete L.files[one.at]; continue; }
        unreadable.add(one.src.path);
        failed(one.at, le);
        if (L.files[one.at]) left += le[1] - le[2];
      }
    }
    const lentAll = Object.keys(L.files).length === 0;
    if (lentAll && !behind) fold();
    else L.keys = lentAll ? "" : textOf(lent);
  }
  const claude = ACCOUNTS.filter((a) => a.kind === "claude");
  for (const id of Object.keys(index.sessions)) {
    const s = index.sessions[id];
    if (s.k !== "claude" || s.a) continue;
    const holders = claude.filter((a) => stat(path.join(dirOf(a), "session-env", id)) !== null);
    if (holders.length === 1) s.a = holders[0].path;
  }
  index.keys = textOf(keys);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp-" + process.pid;
  const text = JSON.stringify(index);
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
  return summary({ done: !behind, total: total + lentBytes, left, read, files: found.length, skipped, size: Buffer.byteLength(text) });
}

// Every agent's tokens by day, over every session: { kind: { day: tokens } }.
function dayTokens() {
  const out = {};
  for (const s of Object.values(index.sessions)) {
    const days = sub(out, s.k);
    for (const d of Object.keys(s.d)) bump(days, d, n(s.d[d][0]));
  }
  for (const kind of Object.keys(index.m)) for (const d of Object.keys(index.m[kind])) bump(sub(out, kind), d, 0);
  return out;
}
// An agent's tokens of a day by model, which sum to its sessions' tokens of that day (total):
// what the index counted by model, then what v 1 counted (the rest of total) by the models lent
// to it, cut down in proportion when they add up to more, and what is left of it as "".
function splitOf(kind, day, total) {
  const out = new Map();
  let counted = 0;
  const fresh = get(index.m, kind) && get(index.m[kind], day);
  if (fresh) for (const model of Object.keys(fresh)) { out.set(model, fresh[model]); counted += fresh[model]; }
  const old = Math.max(0, total - counted);
  if (old === 0) return out;
  const lentDay = index.lent && get(index.lent.m, kind) && get(index.lent.m[kind], day);
  let given = 0;
  if (lentDay) {
    let all = 0;
    for (const model of Object.keys(lentDay)) all += lentDay[model];
    for (const model of Object.keys(lentDay)) {
      const share = Math.min(old - given, all > old ? Math.floor(lentDay[model] / all * old) : lentDay[model]);
      if (share <= 0) continue;
      out.set(model, (out.get(model) || 0) + share);
      given += share;
    }
  }
  if (old > given) out.set("", (out.get("") || 0) + old - given);
  return out;
}
// Once every file v 1 read is lent its models, its share of each agent and day is written into
// the tables by model and the lent state is dropped.
function fold() {
  const totals = dayTokens();
  for (const kind of Object.keys(totals)) {
    for (const d of Object.keys(totals[kind])) {
      const split = splitOf(kind, d, totals[kind][d]);
      const into = sub(sub(index.m, kind), d);
      for (const [model, tokens] of split) put(into, model, tokens);
    }
  }
  delete index.lent;
  lent = null;
}

function codexOwners() {
  const owners = new Map();
  for (const a of ACCOUNTS) {
    if (a.kind !== "codex") continue;
    let id = null;
    try { const auth = JSON.parse(fs.readFileSync(path.join(dirOf(a), "auth.json"), "utf8")); id = auth && auth.tokens && auth.tokens.account_id; } catch { id = null; }
    if (typeof id === "string" && id && !owners.has("codex:" + id)) owners.set("codex:" + id, a.path);
  }
  return owners;
}
const sum = () => [0, 0, 0];
function plus(b, d) { b[0] += d[0]; b[1] = round(b[1] + d[1]); b[2] += d[2]; }
function summary(state) {
  const today = dayOf(NOW);
  const at = new Date(NOW);
  const ends = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1).getTime();
  const owners = codexOwners();
  const rows = new Map();
  for (const a of ACCOUNTS) if (!rows.has(a.path)) rows.set(a.path, { kind: a.kind, path: a.path, other: false, used: false, limits: null });
  const sessions = [], projects = new Map(), day = sum();
  // The days of the chart, today's sum and today's sessions and projects count the sessions of the
  // folders chosen: a Claude folder off the list adds to none of them. A Codex account no folder
  // holds is read from a folder chosen, so it counts. The models count every session.
  const byDay = new Map(), chartDays = new Set(daysBack(R.days));
  let since = null, first = null;
  for (const id of Object.keys(index.sessions)) {
    const s = index.sessions[id];
    const owner = s.k === "codex" && s.a ? owners.get(s.a) || s.a : s.a;
    const at = owner ? owner : "?" + s.k;
    let row = rows.get(at);
    // A Claude session's account is its folder's path; one not among ACCOUNTS is a folder this
    // run didn't list (unticked, or gone from disk), and keeps it. A Codex owner left here is an
    // account id no folder holds. Sessions of no account ("?" and the agent) have a row of no path.
    if (!row) rows.set(at, row = { kind: s.k, path: s.k === "claude" && owner ? owner : null, other: Boolean(owner), used: false, limits: null });
    const charted = !(row.other && row.kind === "claude");
    for (const d of Object.keys(s.d)) {
      const b = s.d[d];
      if (b[0] > 0) row.used = true;
      if (charted) {
        if (chartDays.has(d)) {
          if (!byDay.has(d)) byDay.set(d, sum());
          plus(byDay.get(d), b);
        }
        if (first === null || d < first) first = d;
      }
      if (since === null || d < since) since = d;
    }
    const t = s.d[today];
    // A response whose usage is all zeros leaves a day's sum of no tokens: that session didn't use
    // any today, so it isn't in today's lists nor in their counts.
    if (!t || !charted || !(t[0] > 0)) continue;
    plus(day, t);
    sessions.push({ kind: s.k, project: s.p, start: s.s, account: row.path, tokens: t[0], cost: t[1], unpriced: t[2] });
    const p = projects.get(s.p) || { project: s.p, sessions: 0, tokens: 0, cost: 0, unpriced: 0 };
    p.sessions++; p.tokens += t[0]; p.cost = round(p.cost + t[1]); p.unpriced += t[2];
    projects.set(s.p, p);
  }
  for (const [k, kept] of Object.entries(index.limits)) {
    const row = rows.get(owners.get(k) || k);
    if (row && (!row.limits || row.limits.at < kept.at)) row.limits = kept;
  }
  // The chart starts on the day the index began, or earlier on the first day it counts: a day it
  // watched with nothing used is a day of zero.
  const began = dayOf(index.started);
  const chartFrom = first !== null && first < began ? first : began;
  const order = (a, b) => b.tokens - a.tokens || b.cost - a.cost;
  sessions.sort(order);
  const listed = [...projects.values()].sort(order);
  // The folders, and an account of no folder for its limits' card only while it has used tokens.
  const accounts = [...rows.values()].filter((row) => row.path || (row.used && row.limits));
  const kindOrder = (one) => (one.path ? 0 : Math.max(0, R.kinds.indexOf(one.kind)));
  const seen = (one) => (one.limits ? one.limits.at : 0);
  accounts.sort((a, b) => (a.other - b.other) || kindOrder(a) - kindOrder(b) || (a.other && b.other ? seen(b) - seen(a) : 0));
  return fit({
    ok: true, done: state.done && !index.lent, started: index.started, began, since, today, ends, total: day,
    days: daysBack(R.days).reverse().filter((d) => d === today || d >= chartFrom).map((d) => byDay.get(d) || sum()),
    progress: { files: state.files, bytes: state.total, left: state.left, read: state.read }, skipped: state.skipped, unreadable: unreadable.size, size: state.size, requests: keys.size,
    sessions: sessions.slice(0, R.rows), moreSessions: Math.max(0, sessions.length - R.rows),
    projects: listed.slice(0, R.rows), moreProjects: Math.max(0, listed.length - R.rows),
    accounts: accounts.slice(0, R.accounts).map(({ kind, path, other, limits }) => ({ kind, path, other, limits })), models: modelRows(), ms: Date.now() - START,
  });
}
// The answer cut to what the helper may print (R.outMax, room left for ms to grow), what the tabs
// lose least first, each step only while it is still too long:
//   1. the rows of a Claude folder off the list go (they draw no card: no limits are read for it);
//   2. a row of a folder the helper was given names it by its place in ACCOUNTS (folder), not its
//      path, where that is shorter: readUsage gives the path back, so nothing shown is lost;
//   3. the model rows name one id each (the rest are for a tooltip);
//   4. the least used named model rows go into their agent's rest row, one at a time; every token
//      stays in some row;
//   5. the accounts no folder holds go, the last listed first (their limits' cards).
// What is left (today's sessions and projects, the days, the folders' rows with the Codex limits
// their records hold) can still be too long, and the run then fails as too long.
function fit(answer) {
  const fits = () => JSON.stringify(answer).length + 16 <= R.outMax;
  if (fits()) return answer;
  answer.accounts = answer.accounts.filter((one) => !(one.other && one.kind === "claude"));
  if (fits()) return answer;
  answer.accounts = answer.accounts.map((one) => {
    const i = one.other ? -1 : ACCOUNTS.findIndex((a) => a.path === one.path);
    if (i < 0) return one;
    const placed = { kind: one.kind, path: null, folder: i, other: false, limits: one.limits };
    return JSON.stringify(placed).length < JSON.stringify(one).length ? placed : one;
  });
  if (fits()) return answer;
  for (const row of answer.models) if (row.ids.length > 1) row.ids = row.ids.slice(0, 1);
  const rows = answer.models;
  while (!fits()) {
    let at = -1;
    for (let i = rows.length - 1; i >= 0 && at < 0; i--) if (rows[i].model !== null) at = i;
    if (at < 0) break;
    const [row] = rows.splice(at, 1);
    let rest = rows.find((one) => one.kind === row.kind && one.model === null && one.rest > 0);
    if (!rest) {
      rest = { kind: row.kind, model: null, ids: [], rest: 0, today: 0, week: 0, month: 0, all: 0 };
      const unnamed = rows.findIndex((one) => one.model === null);
      rows.splice(unnamed < 0 ? rows.length : unnamed, 0, rest);
    }
    rest.rest++;
    for (const span of ["today", "week", "month", "all"]) rest[span] += row[span];
  }
  while (!fits() && answer.accounts.length > 0 && answer.accounts[answer.accounts.length - 1].other) answer.accounts.pop();
  return answer;
}
// The models' rows. Ids of one agent of one name (nameOf: a date-stamped id, "[1m]") are one
// row, ids most used first, at most R.ids of them; the R.models rows most used in 30 days (then in all), and for each agent the rest summed in one row
// (model null, rest how many), then its tokens of no model named (model null, rest 0).
function modelRows() {
  const today = dayOf(NOW), week = new Set(daysBack(7)), month = new Set(daysBack(30));
  const totals = dayTokens();
  const groups = new Map(), unknown = new Map();
  const blank = (kind) => ({ kind, model: null, ids: new Map(), rest: 0, today: 0, week: 0, month: 0, all: 0 });
  for (const kind of Object.keys(totals)) {
    for (const d of Object.keys(totals[kind])) {
      for (const [model, tokens] of splitOf(kind, d, totals[kind][d])) {
        if (!(tokens > 0)) continue;
        const k = model === "" ? null : kind + "\n" + nameOf(model);
        const g = k === null ? unknown.get(kind) || unknown.set(kind, blank(kind)).get(kind) : groups.get(k) || groups.set(k, blank(kind)).get(k);
        if (k !== null) g.ids.set(model, (g.ids.get(model) || 0) + tokens);
        g.all += tokens;
        if (month.has(d)) g.month += tokens;
        if (week.has(d)) g.week += tokens;
        if (d === today) g.today += tokens;
      }
    }
  }
  const spans = (g) => ({ today: g.today, week: g.week, month: g.month, all: g.all });
  const named = [...groups.values()].sort((a, b) => b.month - a.month || b.all - a.all);
  const out = named.slice(0, R.models).map((g) => {
    const ids = [...g.ids.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((one) => one[0]).slice(0, R.ids);
    return { kind: g.kind, model: ids[0], ids, rest: 0, ...spans(g) };
  });
  const rest = new Map();
  for (const g of named.slice(R.models)) {
    const r = rest.get(g.kind) || rest.set(g.kind, blank(g.kind)).get(g.kind);
    r.rest++;
    for (const span of ["today", "week", "month", "all"]) r[span] += g[span];
  }
  const tail = (g) => ({ kind: g.kind, model: null, ids: [], rest: g.rest, ...spans(g) });
  return out.concat([...rest.values()].map(tail), [...unknown.values()].map(tail));
}
try { process.stdout.write(JSON.stringify(run()) + "\n"); }
catch (e) { process.stderr.write(String((e && e.message) || e) + "\n"); process.exitCode = 1; }
`;

// The messages of runHelper's failures (node-helper.js), said of the index rather than of a session.
const SAID = { "status.agent.failed": "status.usage.failed", "status.agent.slow": "status.usage.slow" };
const said = (msg) => (SAID[msg.key] ? { key: SAID[msg.key], args: msg.args } : msg);

// readUsage(port, file, accounts, kept) → what the Today and Accounts tabs keep after one run of
// the index helper on this computer:
//   { at, usage, fail, why }
//     at     when the run answered
//     usage  takeUsage's, kept from the run before when this one failed
//     fail   the msg of a run that failed, else null; why: node-helper.js's, or "broken" when the
//            file is there but isn't an index this script wrote (it is left as it is)
//   file: the index file (app-files.js usageIndexFile); accounts: agent-accounts.js's
//   lend: false when the tab has no sums to draw: the run reads the new records alone and leaves
//   the lent reading to the runs after it (LEND_LATER)
export async function readUsage(port, file, accounts, kept, { lend = true } = {}) {
  // real only where it differs: one argument carries the whole list, and Linux takes 128 KiB of it.
  const folders = accounts.map(({ kind, path, real, sessions, projects }) => ({ kind, path, ...(real === path ? {} : { real }), sessions, projects }));
  const args = [file, JSON.stringify(INDEX_RULES), JSON.stringify(folders), INDEX_BUDGET_MS, ...(lend ? [] : ["", LEND_LATER])];
  const ran = await runHelper(port, INDEX_SCRIPT, args, { ms: INDEX_MS });
  const base = { at: port.now(), usage: kept?.usage ?? null, fail: null, why: null };
  if (!ran.ok) return { ...base, fail: said(ran.msg), why: ran.why };
  if (ran.value.broken === true) return { ...base, fail: { key: "status.usage.broken", args: { file } }, why: "broken" };
  const usage = takeUsage(withPaths(ran.value, folders));
  if (!usage) return { ...base, fail: { key: "status.usage.failed", args: { machine: "", detail: "unexpected answer" } }, why: "failed" };
  return { ...base, usage };
}

// The answer with the paths of the account rows the helper named by their place in folders (fit's
// step 2): a place that is none of them leaves no path, and takeUsage then refuses the answer.
function withPaths(value, folders) {
  if (!Array.isArray(value?.accounts) || !value.accounts.some((one) => Number.isInteger(one?.folder))) return value;
  const back = (one) => (Number.isInteger(one?.folder) ? { ...one, path: one.folder >= 0 && one.folder < folders.length ? folders[one.folder].path : undefined } : one);
  return { ...value, accounts: value.accounts.map(back) };
}

// usageDue(kept, now) → whether to run the index helper now: never run, BEHIND_MS after a run
// that left the index behind, BUSY_MS after one that found another run out, else USAGE_MS.
export function usageDue(kept, now) {
  if (!kept) return true;
  const wait = kept.why === "busy" ? BUSY_MS : kept.usage && !kept.usage.done && !kept.fail ? BEHIND_MS : USAGE_MS;
  return now - kept.at >= wait;
}

const num = (v) => Number.isFinite(v) && v >= 0;
const numOrNull = (v) => v === null || num(v);
const textOrNull = (v) => v === null || typeof v === "string";
// A local date as the helper writes it (dayOf), "YYYY-MM-DD".
const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const KINDS = new Set(ACCOUNT_READERS.map((one) => one.key));
// A sum: [tokens, dollars of the priced ones, tokens without a list price].
const isSum = (v) => Array.isArray(v) && v.length === 3 && v.every(num);
const list = (v, max, each) => Array.isArray(v) && v.length <= max && v.every(each);
// The spans a model's tokens are summed over: today, the last 7 and 30 days with today, and all.
export const MODEL_SPANS = ["today", "week", "month", "all"];

// takeUsage(value) → the helper's answer when it has the shape the tabs draw, else null:
//   done       whether the index has read every record there is
//   started    when the index was first made, ms; began: node's local date of it; since: the
//              first day it counts, or null (dates are "YYYY-MM-DD")
//   today      node's local date, "YYYY-MM-DD"; total: today's sum (sums are [tokens, dollars,
//              tokens without a list price])
//   ends       when node's local day of today ends, ms: node may run in another time zone than the
//              mod, so the tabs take the sums as today's until then, not by the mod's date
//   days       a sum a day, oldest first, today last: the last USAGE_DAYS days, from the day the
//              index began (or the first day it counts, when earlier) when that is later; without
//              a Claude folder off the list, as total, sessions and projects
//   progress   { files, bytes, left, read }: the records, their bytes (with what the lent reading had
//              to read when it began), the bytes not read yet, and the bytes this run read
//   skipped    compressed Codex records this node can't read (no zstd); unreadable: files or
//              folders that couldn't be read
//   size       the index file's bytes
//   sessions   today's sessions, most tokens first (then dollars), at most TODAY_ROWS: [{ kind, project, start,
//              account, tokens, cost, unpriced }]; moreSessions how many more
//   projects   today's projects alike: [{ project, sessions, tokens, cost, unpriced }]; moreProjects
//   accounts   [{ kind, path, other, limits }], at most ACCOUNT_ROWS: the account folders, then
//              accounts not in the list (other): a Claude folder taken off it, with its path, and
//              Codex accounts no folder is signed in to that used tokens and have limits, path
//              null; limits: a Codex account's last rate limits, { at, raw }, else null
//   models     [{ kind, model, ids, rest, today, week, month, all }]: tokens by agent and model over
//              every session the index counts, whatever its account: at most MODEL_ROWS rows of a
//              model, each the ids of one name (model the most used, ids at most MODEL_IDS of them,
//              each at most MODEL_MAX long), then for each agent at most one row of its other
//              models summed (model null, rest how many) and one of its tokens of no model named
//              (model null, rest 0)
export function takeUsage(value) {
  if (!value || value.ok !== true || typeof value.done !== "boolean" || !num(value.started) || !isDay(value.began) || !(value.since === null || isDay(value.since))) return null;
  if (typeof value.today !== "string" || !num(value.ends) || !isSum(value.total)) return null;
  if (!Array.isArray(value.days) || value.days.length < 1 || value.days.length > USAGE_DAYS || !value.days.every(isSum)) return null;
  const { progress } = value;
  if (!progress || !num(progress.files) || !num(progress.bytes) || !num(progress.left) || !num(progress.read) || !num(value.skipped) || !num(value.unreadable) || !num(value.size)) return null;
  const session = (one) => KINDS.has(one?.kind) && textOrNull(one.project) && numOrNull(one.start) && textOrNull(one.account) && num(one.tokens) && num(one.cost) && num(one.unpriced);
  const project = (one) => textOrNull(one?.project) && num(one.sessions) && num(one.tokens) && num(one.cost) && num(one.unpriced);
  const limits = (v) => v === null || (num(v?.at) && v.raw && typeof v.raw === "object");
  const account = (one) => KINDS.has(one?.kind) && textOrNull(one.path) && typeof one.other === "boolean" && limits(one.limits);
  const id = (v) => typeof v === "string" && v.length > 0 && v.length <= MODEL_MAX;
  const model = (one) => KINDS.has(one?.kind) && Number.isInteger(one.rest) && one.rest >= 0 && MODEL_SPANS.every((k) => num(one[k])) && Array.isArray(one.ids)
    && (one.model === null ? one.ids.length === 0 : id(one.model) && one.rest === 0 && one.ids.length <= MODEL_IDS && one.ids[0] === one.model && one.ids.every(id));
  // At most MODEL_ROWS rows of a model, and an agent's rest and Unknown model one each.
  const fits = (models) => models.filter((one) => one.model !== null).length <= MODEL_ROWS
    && [true, false].every((rest) => { const kinds = models.filter((one) => one.model === null && one.rest > 0 === rest).map((one) => one.kind); return new Set(kinds).size === kinds.length; });
  if (!list(value.sessions, TODAY_ROWS, session) || !num(value.moreSessions) || !list(value.projects, TODAY_ROWS, project) || !num(value.moreProjects)) return null;
  if (!list(value.accounts, ACCOUNT_ROWS, account) || !list(value.models, MODEL_ROWS + 2 * KINDS.size, model) || !fits(value.models)) return null;
  const pick = (one, keys) => Object.fromEntries(keys.map((k) => [k, one[k]]));
  return {
    done: value.done, started: value.started, began: value.began, since: value.since, today: value.today, ends: value.ends, total: value.total, days: value.days,
    progress: pick(progress, ["files", "bytes", "left", "read"]), skipped: value.skipped, unreadable: value.unreadable, size: value.size,
    sessions: value.sessions.map((one) => pick(one, ["kind", "project", "start", "account", "tokens", "cost", "unpriced"])), moreSessions: value.moreSessions,
    projects: value.projects.map((one) => pick(one, ["project", "sessions", "tokens", "cost", "unpriced"])), moreProjects: value.moreProjects,
    accounts: value.accounts.map((one) => pick(one, ["kind", "path", "other", "limits"])),
    models: value.models.map((one) => ({ ...pick(one, ["kind", "model", "rest", ...MODEL_SPANS]), ids: one.ids.slice() })),
  };
}

// accountLimits(port, home, accounts, kept, now) → { [path]: { at, limits, fail } } for every
// account folder of an agent whose limits are beside it (agent-readers.js limits "account"):
// claude-limits.js's, read again LIMITS_MS after the last read; a read that failed keeps the
// limits before it, with fail its msg. Each is read in the folder found (its real path), the
// account the limits are kept for (agent-popup-model.js rememberUsage).
export async function accountLimits(port, home, accounts, kept, now) {
  const out = {};
  for (const account of accounts) {
    if (readerByKey(account.kind)?.limits !== "account") continue;
    const before = kept?.[account.path] ?? null;
    if (before && now - before.at < LIMITS_MS) { out[account.path] = before; continue; }
    const read = await readLimits(port, usageFile(home, account.path, account.real ?? account.path));
    out[account.path] = read.ok ? { at: now, limits: read.limits, fail: null } : { at: now, limits: before?.limits ?? null, fail: read.msg };
  }
  return out;
}
