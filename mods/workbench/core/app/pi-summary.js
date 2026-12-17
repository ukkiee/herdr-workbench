// The Agent popup's This session for an omp session: a node helper script that reads the whole
// record (Pi's session format, which omp writes) and prints the summary session-helper.js
// takeSummary takes, in tokens. session-helper.js runs it for the agent reader table's omp entry
// (SUMMARY_SCRIPTS). Tested by pi-summary.test.mjs, which runs it with node on records made in a
// temporary folder.
//
// Gotchas:
// - A request is every model call the record names with usage: an assistant message (an aborted or
//   failed one too, when it used tokens), a usage or model_usage entry, a compaction's or branch
//   summary's usage, and a tool result's own usage. Entries form a tree (id, parentId); the
//   branches left by going back in it count as well, as their tokens were spent. omp's own totals
//   count the active messages only, so its numbers can be lower.
// - A task tool's result keeps under details.usage the sum of its sub-agents' calls: those count in
//   the session's totals and as sub-agent requests (sub), not as one request of the session's own,
//   so no bar, costliest request or average holds them. Their number is the sum of the requests
//   each of details.results[] names, else one for each result, else one.
// - A call's tokens are the totalTokens the agent wrote, else its input, output (reasoning
//   inside), cache read and cache write. omp puts orchestration tokens some providers report apart
//   into totalTokens; they are added to their kinds here, so the kinds add up to it. cacheWrite1h
//   is part of cacheWrite.
// - The context is omp's own count (pi-session.js contextOf, of which this holds a copy for
//   node; pi-summary.test.mjs compares the two). After a compaction or a /clear
//   (reset_boundary) it is unknown (null) until the next response. The record names no window: the
//   mod adds its table's for model, the model of the response the context is from
//   (session-helper.js).
// - omp writes an amount of money per call, subscriptions included; it isn't used.
// - omp records no cache lifetime, so no cache goes cold here.

// Run as `node -e OMP_SCRIPT <record> <rules> <stamp or ""> [<now ms>]` (PI_SCRIPT for a Pi record), rules
// session-helper.js SUMMARY_RULES (the lists' sizes; its prices aren't used). Prints one JSON line,
// as session-helper.js SESSION_SCRIPT does, with window null. KIND, which the two set, is the
// agent reader table's key: the context is that agent's (pi-session.js contextOf).
const SCRIPT = String.raw`
const fs = require("fs");
const readline = require("readline");
const crypto = require("crypto");
const file = process.argv[1];
const R = JSON.parse(process.argv[2]);
const known = process.argv[3] || "";
const NOW = Number(process.argv[4]) > 0 ? Number(process.argv[4]) : Date.now();
const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const parse = (line) => { try { return JSON.parse(line); } catch { return null; } };
function keepTop(list, item, max, by) {
  let i = list.length;
  while (i > 0 && list[i - 1][by] < item[by]) i--;
  if (i >= max) return;
  list.splice(i, 0, item);
  if (list.length > max) list.pop();
}
function textOf(c) {
  if (typeof c === "string") return c;
  if (!Array.isArray(c)) return "";
  let s = "";
  for (const p of c) if (p && p.type === "text" && typeof p.text === "string") s += p.text;
  return s;
}
function contextOf(m) {
  const u = m && m.usage;
  if (!u || typeof u !== "object" || m.stopReason === "aborted" || m.stopReason === "error") return null;
  if (KIND === "pi") {
    const used = n(u.totalTokens) || n(u.input) + n(u.output) + n(u.cacheRead) + n(u.cacheWrite);
    return used > 0 ? used : null;
  }
  const total = n(u.totalTokens) || n(u.input) + n(u.output) + n(u.cacheRead) + n(u.cacheWrite);
  const own = Number.isFinite(u.contextTokens) ? Math.max(0, u.contextTokens) : null;
  const o = u.orchestration;
  const whole = own !== null ? own : Math.max(0, total - (o ? n(o.input) + n(o.output) + n(o.cacheRead) : 0));
  const prompt = n(u.input) + n(u.cacheRead) + n(u.cacheWrite);
  if (!((own || 0) > 0 || prompt > 0 || whole > n(u.output))) return null;
  const s = m.contextSnapshot;
  const sent = s && Number.isFinite(s.promptTokens) ? s.promptTokens : own !== null ? own : prompt > 0 ? prompt : whole;
  return Math.max(0, sent - n(s && s.historyRewriteTokensRemoved));
}
const main = [], tools = [], compactions = [], breaks = [], repeats = new Map();
const sub = { requests: 0, tokens: 0, t: { input: 0, write5m: 0, write1h: 0, read: 0, output: 0 } };
let model = null, context = null, contextModel = null, compacted = 0;
// Pi's context is the active branch's (see pi-session.js takeBranch): id → its parent and what it
// tells of the context; the leaf is the last entry written.
const tree = new Map();
let leaf = null;
function grow(o) {
  if (typeof o.id !== "string" || o.type === "session") return;
  const m = o.type === "message" && o.message && typeof o.message === "object" && o.message.role === "assistant" ? o.message : null;
  tree.set(o.id, { parent: typeof o.parentId === "string" ? o.parentId : null, reset: o.type === "compaction" || o.type === "context_edit",
    context: m ? contextOf(m) : null, model: m && typeof m.model === "string" ? m.model : null });
  leaf = o.id;
}
function onBranch() {
  const seen = new Set();
  for (let id = leaf; id !== null && !seen.has(id);) {
    seen.add(id);
    const e = tree.get(id);
    if (!e) return;
    if (e.reset || e.context !== null) {
      context = e.reset ? null : e.context;
      contextModel = e.reset ? null : e.model;
      return;
    }
    id = e.parent;
  }
  context = null;
  contextModel = null;
}
const place = () => main.length;
function kinds(u) {
  const write = n(u.cacheWrite), w1 = Math.min(write, n(u.cacheWrite1h));
  const o = u.orchestration && typeof u.orchestration === "object" ? u.orchestration : {};
  const t = { input: n(u.input) + n(o.input), write5m: write - w1, write1h: w1, read: n(u.cacheRead) + n(o.cacheRead), output: n(u.output) + n(o.output) };
  return { t, tokens: n(u.totalTokens) || t.input + t.write5m + t.write1h + t.read + t.output };
}
function request(at, u, from) {
  if (!u || typeof u !== "object") return;
  const { t, tokens } = kinds(u);
  if (!tokens) return;
  main.push({ at: Number.isFinite(at) ? at : null, model: String(from || model || "?").slice(0, 60), t, tokens });
}
function subRequests(details) {
  const u = details.usage;
  const { t, tokens } = kinds(u);
  if (!tokens) return;
  const results = Array.isArray(details.results) ? details.results : [];
  const named = results.filter((one) => one && Number.isFinite(one.requests) && one.requests >= 0);
  sub.requests += named.length ? named.reduce((s, one) => s + one.requests, 0) : Math.max(1, results.length);
  sub.tokens += tokens;
  for (const k in t) sub.t[k] += t[k];
}
function result(at, m) {
  const text = textOf(m.content);
  if (!text.length) return;
  const name = String(m.toolName || "?");
  keepTop(tools, { name: name.slice(0, 80), chars: text.length, at: Number.isFinite(at) ? at : null, n: place() + 1, sub: false }, R.top, "chars");
  if (text.length < R.bigResult) return;
  const h = crypto.createHash("sha1").update(name).update("\0").update(text).digest("hex");
  const one = repeats.get(h);
  if (one) one.count++;
  else repeats.set(h, { name: name.slice(0, 80), chars: text.length, count: 1 });
}
const MARKS = ['"role":"assistant"', '"role":"toolResult"', '"compaction"', '"usage"', '"branch_summary"', '"model_usage"', '"reset_boundary"', '"context_edit"'];

function take(line) {
  if (KIND !== "pi" && !MARKS.some((m) => line.includes(m))) return;
  const o = parse(line);
  if (!o || typeof o !== "object") return;
  if (KIND === "pi") grow(o);
  const at = Date.parse(o.timestamp);
  if (o.type === "compaction") {
    request(at, o.usage, null);
    compacted++;
    breaks.push(place());
    compactions.push({ at: Number.isFinite(at) ? at : null, n: place(), trigger: null, pre: n(o.tokensBefore), post: n(o.tokensAfter) });
    if (compactions.length > R.compactions) compactions.shift();
    context = null;
    contextModel = null;
    return;
  }
  if (o.type === "reset_boundary" || (KIND === "pi" && o.type === "context_edit")) {
    context = null;
    contextModel = null;
    return;
  }
  if (o.type === "usage" || o.type === "branch_summary" || o.type === "model_usage") return request(at, o.usage, typeof o.model === "string" ? o.model : null);
  const m = o.type === "message" ? o.message : null;
  if (!m || typeof m !== "object") return;
  if (m.role === "toolResult") {
    result(at, m);
    if (m.usage && typeof m.usage === "object") request(at, m.usage, null);
    else if (m.toolName === "task" && m.details && m.details.usage && typeof m.details.usage === "object") subRequests(m.details);
    return;
  }
  if (m.role !== "assistant") return;
  if (typeof m.model === "string") model = m.model;
  request(at, m.usage, null);
  const used = contextOf(m);
  if (used !== null) {
    context = used;
    contextModel = typeof m.model === "string" ? m.model : null;
  }
}
const timeOf = (one) => (one && Number.isFinite(one.at) ? one.at : null);
function statOf(at) {
  try { return fs.statSync(at); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
}
async function run() {
  const stat = statOf(file);
  if (!stat) return { ok: true, missing: true };
  const stamp = [stat.ino, stat.size, Math.floor(stat.mtimeMs)].join(":");
  if (stamp === known) return { ok: true, same: true, stamp };
  const lines = readline.createInterface({ input: fs.createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const line of lines) take(line);
  if (KIND === "pi") onBranch();
  // Every compaction marks the request after it, not only the last ones listed.
  const every = new Set(breaks);
  const per = Math.max(1, Math.ceil(main.length / R.bars));
  const bars = [], spans = [], marks = [];
  for (let i = 0; i < main.length; i += per) {
    const end = Math.min(main.length, i + per);
    let sum = 0, mark = false;
    for (let j = i; j < end; j++) { sum += main[j].tokens; if (every.has(j)) mark = true; }
    bars.push(sum);
    spans.push([timeOf(main[i]), timeOf(main[end - 1]), end - i]);
    marks.push(mark);
  }
  const minutes = new Array(R.slots).fill(0);
  for (const one of main) {
    if (one.at === null) continue;
    const slot = Math.floor((NOW - one.at) / 60000);
    if (slot >= 0 && slot < R.slots) minutes[slot] += one.tokens;
  }
  const totals = { input: 0, write5m: 0, write1h: 0, read: 0, output: 0, tokens: 0, cost: null };
  for (const one of [...main, sub]) { for (const k of ["input", "write5m", "write1h", "read", "output"]) totals[k] += one.t[k]; totals.tokens += one.tokens; }
  const mainTokens = main.reduce((s, one) => s + one.tokens, 0);
  const top = main.map((one, i) => ({ one, i })).sort((a, b) => b.one.tokens - a.one.tokens || a.i - b.i).slice(0, R.top)
    .map(({ one, i }) => ({ n: i + 1, at: timeOf(one), model: one.model, cost: null, parts: null, after: every.has(i), cold: false,
      tokens: one.tokens, input: one.t.input, write: one.t.write5m + one.t.write1h, read: one.t.read, output: one.t.output }));
  const last = main[main.length - 1];
  const repeated = [...repeats.values()].filter((one) => one.count > 1).sort((a, b) => b.chars * b.count - a.chars * a.count).slice(0, R.repeats);
  return {
    ok: true, stamp, requests: main.length, priced: false, unit: "tokens", per, bars, spans, marks, first: timeOf(main[0]), last: timeOf(last),
    totals, costs: null, main: { tokens: mainTokens, cost: null }, sub: { files: 0, requests: sub.requests, tokens: sub.tokens, cost: null },
    top, tools, compactions, compacted, hints: { cold: null, repeated }, model: contextModel || model || (last ? last.model : null), context, window: null,
    recent: { at: NOW, minutes },
  };
}
run().then((answer) => { process.stdout.write(JSON.stringify(answer) + "\n"); }, (e) => { process.stderr.write(String((e && e.message) || e) + "\n"); process.exitCode = 1; });
`;

export const OMP_SCRIPT = 'const KIND = "omp";' + SCRIPT;
export const PI_SCRIPT = 'const KIND = "pi";' + SCRIPT;
