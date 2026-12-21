// The usage index: how many tokens, and what they would cost at list prices, every Claude Code
// and Codex session on this computer used, by day and model, kept in one file of the app's Workbench
// folder (app-files.js usageIndexFile) so the sums outlive the records the agents delete. A node
// helper (node-helper.js) makes and grows it and prints only a small summary for the Agent
// popup's Today and Accounts tabs. Pure but for the port: tested by usage-index.test.mjs, which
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
//   turn_context line, so a token_count line counts for the last one before it in that rollout;
//   the index keeps each rollout's model at the place it stopped reading, so a run that goes on
//   from the middle knows it. Tokens with no model named count for the model "" (Unknown model).
// - An index of the format before models (v 1) is read again from the start, every record, as
//   a new one that keeps v 1's start day, its sessions' accounts and its Codex limits. Each
//   session's v 1 sums of a day stay beside the new ones until the reading is whole: what the
//   new sums of that session and day fall short of them counts as Unknown model, so the sums of
//   records deleted since keep counting and a day not read yet isn't empty meanwhile. Once a run
//   reads everything, that shortfall is written into the sums and the v 1 sums are dropped.

import { runHelper } from "./node-helper.js";
import { priceRules } from "../domain/claude-models.js";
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

// What the helper prices with, how long its lists are, and the order of the agent reader table's
// keys, in which the accounts of no folder are listed: one JSON argument.
export const INDEX_RULES = { ...priceRules(), rows: TODAY_ROWS, days: USAGE_DAYS, models: MODEL_ROWS, kinds: ACCOUNT_READERS.map((one) => one.key) };

// Run as `node -e INDEX_SCRIPT <index file> <rules> <account folders> <budget ms> [<now ms>]`.
// account folders: agent-accounts.js's accounts as JSON. Prints one JSON line, takeUsage's
// shape, or { ok: true, broken: true } when the index file is there but isn't one this script
// wrote (it is left as it is).
export const INDEX_SCRIPT = String.raw`
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const [file, rulesText, accountsText, budgetText, nowText] = process.argv.slice(1);
const R = JSON.parse(rulesText);
const ACCOUNTS = JSON.parse(accountsText);
const BUDGET = Number(budgetText) > 0 ? Number(budgetText) : 10000;
const NOW = Number(nowText) > 0 ? Number(nowText) : Date.now();
const START = Date.now();
const VERSION = 2;
// How much of a model's id is kept: the id comes from a record, so a long one can't grow the index.
const MODEL_MAX = 120;
const CHUNK = 4 << 20, LINE_MAX = 256 << 20, DAY = 86400000;
const USAGE = Buffer.from('"usage"'), TOKENS = Buffer.from('"token_count"'), TURN = Buffer.from('"turn_context"');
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

let index = null;
const keys = new Set();
function load() {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (e) { if (e.code === "ENOENT") return { v: VERSION, started: NOW, files: {}, keys: "", codex: {}, sessions: {}, limits: {} }; throw e; }
  const o = parse(text);
  const plain = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (!plain(o) || (o.v !== VERSION && o.v !== 1) || !Number.isFinite(o.started) || typeof o.keys !== "string" || ![o.files, o.codex, o.sessions, o.limits].every(plain)) return null;
  if (o.v === 1) {
    const sessions = {};
    for (const [id, s] of Object.entries(o.sessions)) {
      if (plain(s) && plain(s.d)) sessions[id] = { k: s.k, a: s.a || null, p: s.p || null, s: Number.isFinite(s.s) ? s.s : null, d: {}, o: s.d };
    }
    return { v: VERSION, started: o.started, files: {}, keys: "", codex: {}, sessions, limits: o.limits };
  }
  const raw = Buffer.from(o.keys, "base64");
  const all = new Float64Array(Math.floor(raw.length / 8));
  Buffer.from(all.buffer).set(raw.subarray(0, all.length * 8));
  for (const one of all) keys.add(one);
  return o;
}
function sessionOf(id, kind, project, at) {
  let s = index.sessions[id];
  if (!s) s = index.sessions[id] = { k: kind, a: null, p: null, s: null, d: {} };
  if (!s.p && typeof project === "string" && project) s.p = project.slice(0, 400);
  if (Number.isFinite(at) && (s.s === null || at < s.s)) s.s = at;
  return s;
}
const modelOf = (model) => (typeof model === "string" ? model.slice(0, MODEL_MAX) : "");
function count(s, at, model, tokens, cost) {
  const day = dayOf(at);
  const models = s.d[day] || (s.d[day] = {});
  const id = modelOf(model);
  const b = models[id] || (models[id] = [0, 0, 0]);
  b[0] += tokens;
  if (cost === null) b[2] += tokens; else b[1] = round(b[1] + cost);
}
// What a session's sums of a day (by model) fall short of its v 1 sum of that day (old): as a
// sum, or null when they don't. Only tokens decide: a price changed since v 1 moves no tokens.
function shortOf(old, models) {
  const now = [0, 0, 0];
  for (const b of Object.values(models || {})) plus(now, b);
  const tokens = n(old[0]) - now[0];
  if (tokens <= 0) return null;
  return [tokens, Math.max(0, round(n(old[1]) - now[1])), Math.min(tokens, Math.max(0, n(old[2]) - now[2]))];
}
// A session's sums by day and model, with what a v 1 sum not read again yet adds as Unknown model.
function daysOf(s) {
  if (!s.o) return s.d;
  const out = {};
  for (const day of Object.keys(s.d)) out[day] = s.d[day];
  for (const day of Object.keys(s.o)) {
    const short = shortOf(s.o[day], s.d[day]);
    if (!short) continue;
    const models = out[day] = Object.assign({}, out[day]);
    const b = models[""] = (models[""] || [0, 0, 0]).slice();
    plus(b, short);
  }
  return out;
}
const when = (stamp, ctx) => { const at = Date.parse(stamp); return Number.isFinite(at) ? at : ctx.mtime; };

function claudeLine(line, ctx) {
  const o = parse(line);
  const msg = o && o.type === "assistant" ? o.message : null;
  if (!msg || !msg.usage || msg.model === "<synthetic>") return;
  const k = hash(msg.id + "|" + o.requestId);
  if (keys.has(k)) return;
  keys.add(k);
  const at = when(o.timestamp, ctx);
  const id = typeof o.sessionId === "string" && o.sessionId ? o.sessionId : ctx.session;
  const p = priced(msg.model, msg.usage);
  count(sessionOf(id, "claude", o.cwd, at), at, msg.model, p.tokens, p.cost);
}
function codexHead(line, ctx, entry) {
  const o = parse(line);
  const p = o && o.type === "session_meta" ? o.payload : null;
  ctx.id = p && typeof p.id === "string" && p.id ? p.id : null;
  entry[3] = ctx.id;
  if (!ctx.id) return;
  const s = sessionOf("x:" + ctx.id, "codex", p.cwd, when(p.timestamp || o.timestamp, ctx));
  if (!s.a && typeof p.creator_account_id === "string" && p.creator_account_id) s.a = "codex:" + p.creator_account_id;
}
function codexLine(line, ctx) {
  const o = parse(line);
  if (o && o.type === "turn_context") {
    const model = o.payload && o.payload.model;
    if (typeof model === "string" && model) ctx.model = ctx.entry[4] = model.slice(0, MODEL_MAX);
    return;
  }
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
  const total = p.info && p.info.total_token_usage;
  if (!total) return;
  const now = n(total.total_tokens) || n(total.input_tokens) + n(total.output_tokens);
  const last = index.codex[ctx.id] || 0;
  if (now <= last) return;
  index.codex[ctx.id] = now;
  count(s, at, ctx.model, now - last, null);
}
// Every line of buf between start and stop holding one of markers, in order, to take. Each
// marker's next place is looked up again only once passed, so a marker missing from the rest of
// buf is searched for once.
function scan(buf, start, stop, markers, take, ctx) {
  const next = markers.map((m) => buf.indexOf(m, start));
  let at = start;
  while (at < stop) {
    let i = -1;
    for (let k = 0; k < markers.length; k++) {
      if (next[k] >= 0 && next[k] < at) next[k] = buf.indexOf(markers[k], at);
      if (next[k] >= 0 && (i < 0 || next[k] < i)) i = next[k];
    }
    if (i < 0 || i >= stop) return;
    const from = Math.max(start, buf.lastIndexOf(10, i) + 1);
    let to = buf.indexOf(10, i);
    if (to < 0 || to > stop) to = stop;
    take(buf.toString("utf8", from, to), ctx);
    at = to + 1;
  }
}
const CODEX_MARKS = [TOKENS, TURN], CLAUDE_MARKS = [USAGE];
const chunk = Buffer.allocUnsafe(CHUNK);
// Reads the file from its place on, whole lines only, until its end or the budget: true when it
// reached the end.
function readPlain(at, f, entry, ctx) {
  const fd = fs.openSync(at, "r");
  try {
    let buf = chunk;
    for (;;) {
      if (entry[2] >= f.size) return true;
      if (over()) return false;
      const got = fs.readSync(fd, buf, 0, buf.length, entry[2]);
      if (got === 0) return true;
      if (f.codex && entry[2] === 0) {
        const first = buf.indexOf(10);
        if (first >= 0 && first < got) { codexHead(buf.toString("utf8", 0, first), ctx, entry); entry[2] = first + 1; continue; }
        if (got < buf.length) return true;
      }
      const end = buf.lastIndexOf(10, got - 1);
      if (end < 0) {
        if (got < buf.length) return true;
        if (buf.length < LINE_MAX) { buf = Buffer.allocUnsafe(buf.length * 2); continue; }
        entry[2] += got;
        continue;
      }
      scan(buf, 0, end, f.codex ? CODEX_MARKS : CLAUDE_MARKS, f.codex ? codexLine : claudeLine, ctx);
      entry[2] += end + 1;
      moved = true;
      buf = chunk;
    }
  } finally { fs.closeSync(fd); }
}
function readZst(at, f, entry, ctx) {
  const buf = unzst(fs.readFileSync(at));
  const first = buf.indexOf(10);
  codexHead(buf.toString("utf8", 0, first < 0 ? buf.length : first), ctx, entry);
  if (first >= 0) scan(buf, first + 1, buf.length, CODEX_MARKS, codexLine, ctx);
  entry[2] = entry[1];
  moved = true;
  return true;
}

let unreadable = 0;
function entries(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }); }
  catch (e) { if (e.code !== "ENOENT" && e.code !== "ENOTDIR") unreadable++; return []; }
}
function stat(at) { try { return fs.statSync(at); } catch (e) { if (e.code !== "ENOENT") unreadable++; return null; } }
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
      for (const dir of [a.sessions, realOf(path.join(a.path, "archived_sessions"))]) {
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
    e = e ? e.slice() : f.codex ? [f.ino, f.size, 0, null, null] : [f.ino, f.size, 0];
    e[0] = f.ino; e[1] = f.size;
    next[f.path] = e;
    total += f.size;
    if (e[2] < f.size) work.push(f);
  }
  index.files = next;
  work.sort((a, b) => b.mtime - a.mtime);
  let behind = false, left = 0, read = 0;
  for (const f of work) {
    const e = next[f.path];
    if (behind || over()) { behind = true; left += f.size - e[2]; continue; }
    const from = e[2];
    const ctx = { mtime: f.mtime, session: f.codex ? null : sessionByPath(f.path), id: f.codex && e[2] > 0 ? e[3] : null,
      model: f.codex && e[2] > 0 ? e[4] || null : null, entry: e };
    try {
      const whole = f.zst ? readZst(f.path, f, e, ctx) : readPlain(f.path, f, e, ctx);
      read += e[2] - from;
      if (!whole) { behind = true; left += f.size - e[2]; }
    } catch (err) {
      if (err && err.code === "ENOENT") { delete next[f.path]; continue; }
      unreadable++;
      delete next[f.path];
    }
  }
  const claude = ACCOUNTS.filter((a) => a.kind === "claude");
  for (const id of Object.keys(index.sessions)) {
    const s = index.sessions[id];
    if (s.k !== "claude" || s.a) continue;
    const holders = claude.filter((a) => stat(path.join(a.path, "session-env", id)) !== null);
    if (holders.length === 1) s.a = holders[0].path;
  }
  if (!behind) {
    for (const s of Object.values(index.sessions)) {
      if (!s.o) continue;
      s.d = daysOf(s);
      delete s.o;
    }
  }
  const all = new Float64Array(keys.size);
  let i = 0;
  for (const k of keys) all[i++] = k;
  index.keys = Buffer.from(all.buffer).toString("base64");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp-" + process.pid;
  const text = JSON.stringify(index);
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
  return summary({ done: !behind, total, left, read, files: found.length, skipped, size: Buffer.byteLength(text) });
}

function codexOwners() {
  const owners = new Map();
  for (const a of ACCOUNTS) {
    if (a.kind !== "codex") continue;
    let id = null;
    try { const auth = JSON.parse(fs.readFileSync(path.join(a.path, "auth.json"), "utf8")); id = auth && auth.tokens && auth.tokens.account_id; } catch { id = null; }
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
  const week = new Set(daysBack(7)), month = new Set(daysBack(30));
  const owners = codexOwners();
  const rows = new Map();
  for (const a of ACCOUNTS) if (!rows.has(a.path)) rows.set(a.path, { kind: a.kind, path: a.path, other: false, limits: null });
  const sessions = [], projects = new Map(), day = sum();
  // The days of the chart, today's sum and today's sessions and projects count the sessions of the
  // folders chosen: a Claude folder off the list adds to none of them. A Codex account no folder
  // holds is read from a folder chosen, so it counts. The models count every session.
  const byDay = new Map(), chartDays = new Set(daysBack(R.days));
  const models = new Map();
  let since = null, first = null;
  for (const id of Object.keys(index.sessions)) {
    const s = index.sessions[id];
    const owner = s.k === "codex" && s.a ? owners.get(s.a) || s.a : s.a;
    const at = owner ? owner : "?" + s.k;
    let row = rows.get(at);
    // A Claude session's account is its folder's path; one not among ACCOUNTS is a folder this
    // run didn't list (unticked, or gone from disk), and keeps it. A Codex owner left here is an
    // account id no folder holds. Sessions of no account ("?" and the agent) have a row of no path.
    if (!row) rows.set(at, row = { kind: s.k, path: s.k === "claude" && owner ? owner : null, other: Boolean(owner), limits: null });
    const charted = !(row.other && row.kind === "claude");
    const days = daysOf(s);
    let t = null;
    for (const d of Object.keys(days)) {
      const b = sum();
      for (const [model, one] of Object.entries(days[d])) {
        plus(b, one);
        const k = s.k + "\n" + model;
        let m = models.get(k);
        if (!m) models.set(k, m = { kind: s.k, model: model || null, rest: 0, today: 0, week: 0, month: 0, all: 0 });
        m.all += one[0];
        if (month.has(d)) m.month += one[0];
        if (week.has(d)) m.week += one[0];
        if (d === today) m.today += one[0];
      }
      if (d === today) t = b;
      if (charted) {
        if (chartDays.has(d)) {
          if (!byDay.has(d)) byDay.set(d, sum());
          plus(byDay.get(d), b);
        }
        if (first === null || d < first) first = d;
      }
      if (since === null || d < since) since = d;
    }
    if (!t || !charted) continue;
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
  const order = (a, b) => b.cost - a.cost || b.tokens - a.tokens;
  sessions.sort(order);
  const listed = [...projects.values()].sort(order);
  const accounts = [...rows.values()].filter((row) => row.path || row.limits);
  const kindOrder = (one) => (one.path ? 0 : Math.max(0, R.kinds.indexOf(one.kind)));
  accounts.sort((a, b) => (a.other - b.other) || kindOrder(a) - kindOrder(b));
  return {
    ok: true, done: state.done, started: index.started, began, since, today, ends, total: day,
    days: daysBack(R.days).reverse().filter((d) => d === today || d >= chartFrom).map((d) => byDay.get(d) || sum()),
    progress: { files: state.files, bytes: state.total, left: state.left, read: state.read }, skipped: state.skipped, unreadable, size: state.size, requests: keys.size,
    sessions: sessions.slice(0, R.rows), moreSessions: Math.max(0, sessions.length - R.rows),
    projects: listed.slice(0, R.rows), moreProjects: Math.max(0, listed.length - R.rows), accounts, models: modelRows([...models.values()]), ms: Date.now() - START,
  };
}
// The models' rows: the R.models most used in 30 days (then in all), and for each agent the rest
// summed in one row (model null, rest how many it holds), then its Unknown model (model null, rest 0).
function modelRows(all) {
  const named = all.filter((one) => one.model !== null).sort((a, b) => b.month - a.month || b.all - a.all);
  const out = named.slice(0, R.models);
  const rest = new Map();
  for (const one of named.slice(R.models)) {
    let r = rest.get(one.kind);
    if (!r) rest.set(one.kind, r = { kind: one.kind, model: null, rest: 0, today: 0, week: 0, month: 0, all: 0 });
    r.rest++;
    for (const span of ["today", "week", "month", "all"]) r[span] += one[span];
  }
  return out.concat([...rest.values()], all.filter((one) => one.model === null));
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
export async function readUsage(port, file, accounts, kept) {
  const folders = accounts.map(({ kind, path, sessions, projects }) => ({ kind, path, sessions, projects }));
  const ran = await runHelper(port, INDEX_SCRIPT, [file, JSON.stringify(INDEX_RULES), JSON.stringify(folders), INDEX_BUDGET_MS], { ms: INDEX_MS });
  const base = { at: port.now(), usage: kept?.usage ?? null, fail: null, why: null };
  if (!ran.ok) return { ...base, fail: said(ran.msg), why: ran.why };
  if (ran.value.broken === true) return { ...base, fail: { key: "status.usage.broken", args: { file } }, why: "broken" };
  const usage = takeUsage(ran.value);
  if (!usage) return { ...base, fail: { key: "status.usage.failed", args: { machine: "", detail: "unexpected answer" } }, why: "failed" };
  return { ...base, usage };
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
// The most account rows an answer may hold: the folders and a few more found in the records.
const ACCOUNT_ROWS = 64;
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
//   progress   { files, bytes, left, read }: the records, their bytes, the bytes not read yet, and
//              the bytes this run read
//   skipped    compressed Codex records this node can't read (no zstd); unreadable: files or
//              folders that couldn't be read
//   size       the index file's bytes
//   sessions   today's sessions, costliest first, at most TODAY_ROWS: [{ kind, project, start,
//              account, tokens, cost, unpriced }]; moreSessions how many more
//   projects   today's projects alike: [{ project, sessions, tokens, cost, unpriced }]; moreProjects
//   accounts   [{ kind, path, other, limits }]: the account folders, then accounts not
//              in the list (other): a Claude folder taken off it, with its path, and Codex
//              accounts no folder is signed in to with limits, path null; limits: a Codex
//              account's last rate limits, { at, raw }, else null
//   models     [{ kind, model, rest, today, week, month, all }]: tokens by agent and model id over
//              every session the index counts, whatever its account: at most MODEL_ROWS ids, then
//              an agent's other ids summed in a row of model null and rest how many, then its
//              tokens of no model named (model null, rest 0)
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
  const model = (one) => KINDS.has(one?.kind) && textOrNull(one.model) && Number.isInteger(one.rest) && one.rest >= 0 && (one.model === null || one.rest === 0)
    && MODEL_SPANS.every((k) => num(one[k]));
  if (!list(value.sessions, TODAY_ROWS, session) || !num(value.moreSessions) || !list(value.projects, TODAY_ROWS, project) || !num(value.moreProjects)) return null;
  if (!list(value.accounts, ACCOUNT_ROWS, account) || !list(value.models, MODEL_ROWS + 2 * KINDS.size, model)) return null;
  const pick = (one, keys) => Object.fromEntries(keys.map((k) => [k, one[k]]));
  return {
    done: value.done, started: value.started, began: value.began, since: value.since, today: value.today, ends: value.ends, total: value.total, days: value.days,
    progress: pick(progress, ["files", "bytes", "left", "read"]), skipped: value.skipped, unreadable: value.unreadable, size: value.size,
    sessions: value.sessions.map((one) => pick(one, ["kind", "project", "start", "account", "tokens", "cost", "unpriced"])), moreSessions: value.moreSessions,
    projects: value.projects.map((one) => pick(one, ["project", "sessions", "tokens", "cost", "unpriced"])), moreProjects: value.moreProjects,
    accounts: value.accounts.map((one) => pick(one, ["kind", "path", "other", "limits"])),
    models: value.models.map((one) => pick(one, ["kind", "model", "rest", ...MODEL_SPANS])),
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
