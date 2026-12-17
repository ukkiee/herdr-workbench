// The Agent popup's This session for an OpenCode session: a node helper script that reads the
// session from OpenCode's database with sqlite3 and prints the summary session-helper.js
// takeSummary takes, in tokens. session-helper.js runs it for the agent reader table's opencode
// entry (SUMMARY_SCRIPTS). Tested by opencode-summary.test.mjs, which runs it with node on a
// database made with sqlite3 in a temporary folder.
//
// Gotchas:
// - A request is a response with tokens (an assistant message) or a compaction's own model call.
//   Responses of sub-agents' sessions (sessions under this one, at any depth) count in the
//   session's totals and as sub-agent requests (sub), not in the bars, costliest requests or
//   average.
// - The totals are what OpenCode counted for each session (session_v2's token columns), the same
//   the Agent Section shows: they can be a little more than the responses' sum, as OpenCode counts
//   calls of its own (a title) there too.
// - OpenCode's tokens are input, output, reasoning, cache read and cache write, apart from one
//   another: output here is output and reasoning together, and the cache writes have no lifetime
//   (write5m).
// - The context is OpenCode's (opencode-session.js takeRow, of which this holds a copy for node;
//   opencode-summary.test.mjs compares the two): the last response with tokens after the last
//   completed compaction, before a revert's message.
// - A tool result's size is the length of its text, read in SQL: no tool output leaves sqlite3.
//   Newer responses keep their content in session_part, older ones in the message: both are read.
//   No hash of the text is made, so no repeated result is told.
// - OpenCode writes an amount of money per response; it isn't used. No cache lifetime is recorded,
//   so no cache goes cold here.

// Run as `node -e OPENCODE_SCRIPT <database> <rules> <stamp or ""> <now ms or ""> <session id>`,
// rules session-helper.js SUMMARY_RULES (the lists' sizes). Prints one JSON line, as
// session-helper.js SESSION_SCRIPT does, with window null.
export const OPENCODE_SCRIPT = String.raw`
const fs = require("fs");
const { execFileSync } = require("child_process");
const db = process.argv[1];
const R = JSON.parse(process.argv[2]);
const known = process.argv[3] || "";
const NOW = Number(process.argv[4]) > 0 ? Number(process.argv[4]) : Date.now();
const id = process.argv[5] || "";
const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const lit = (text) => "'" + String(text).replaceAll("'", "''") + "'";
function sql(text) {
  const out = execFileSync("sqlite3", ["-init", "/dev/null", "-readonly", "-bail", "-batch", "-noheader", "-list", "-cmd", ".timeout 1000", db, text],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  const line = out.split("\n").find((one) => one.trim());
  return line ? JSON.parse(line) : null;
}
const FAM = "WITH RECURSIVE fam(id) AS (SELECT id FROM session_v2 WHERE id = " + lit(id) + " UNION SELECT v.id FROM session_v2 v JOIN fam ON v.parent_id = fam.id)";
const STAMP = FAM + " SELECT json_object('stamp', (SELECT time_updated FROM session_v2 WHERE id = " + lit(id) + ") || ':' || count(*) || ':' || max(v.time_updated)) FROM session_v2 v WHERE v.id IN (SELECT id FROM fam) AND EXISTS (SELECT 1 FROM session_v2 WHERE id = " + lit(id) + ")";
const COLS = "json_object('input', coalesce(sum(tokens_input), 0), 'output', coalesce(sum(tokens_output), 0), 'reasoning', coalesce(sum(tokens_reasoning), 0), 'read', coalesce(sum(tokens_cache_read), 0), 'write', coalesce(sum(tokens_cache_write), 0), 'files', count(*))";
const SIZE = (item) => "(SELECT sum(length(json_extract(c.value, '$.text'))) FROM json_each(" + item + ", '$.state.content') c WHERE json_extract(c.value, '$.type') = 'text')";
const DATA = FAM + " SELECT json_object("
  + "'msgs', (SELECT json_group_array(json(x)) FROM (SELECT json_array(seq, type, json_extract(data, '$.status'), json_extract(data, '$.time.created'), json_extract(data, '$.model.id'), json_type(data, '$.tokens'),"
  + " json_extract(data, '$.tokens.input'), json_extract(data, '$.tokens.output'), json_extract(data, '$.tokens.reasoning'), json_extract(data, '$.tokens.cache.read'), json_extract(data, '$.tokens.cache.write'), json_extract(data, '$.reason')) x"
  + " FROM session_message WHERE session_id = " + lit(id) + " AND type IN ('assistant', 'compaction') ORDER BY seq)),"
  + "'tools', (SELECT json_group_array(json_array(seq, name, chars, at)) FROM (SELECT seq, name, chars, at FROM ("
  + " SELECT m.seq AS seq, json_extract(j.value, '$.name') AS name, " + SIZE("j.value") + " AS chars, json_extract(j.value, '$.time.completed') AS at"
  + " FROM session_message m, json_each(m.data, '$.content') j WHERE m.session_id = " + lit(id) + " AND m.type = 'assistant' AND json_extract(j.value, '$.type') = 'tool'"
  + " UNION ALL SELECT m.seq, json_extract(p.data, '$.name'), " + SIZE("p.data") + ", json_extract(p.data, '$.time.completed')"
  + " FROM session_part p JOIN session_message m ON m.id = p.message_id WHERE p.session_id = " + lit(id) + " AND p.type = 'tool')"
  + " WHERE chars > 0 ORDER BY chars DESC, seq LIMIT " + Number(R.top) + ")),"
  + "'own', (SELECT " + COLS + " FROM session_v2 WHERE id = " + lit(id) + "),"
  + "'sub', (SELECT " + COLS + " FROM session_v2 WHERE id IN (SELECT id FROM fam) AND id <> " + lit(id) + "),"
  + "'subRequests', (SELECT count(*) FROM session_message WHERE session_id IN (SELECT id FROM fam WHERE id <> " + lit(id) + ") AND type = 'assistant' AND json_type(data, '$.tokens') = 'object'),"
  + "'bound', (SELECT CASE WHEN json_extract(s.revert, '$.messageID') IS NULL THEN NULL ELSE coalesce((SELECT seq FROM session_message WHERE id = json_extract(s.revert, '$.messageID') AND session_id = s.id), -1) END FROM session_v2 s WHERE s.id = " + lit(id) + "))";
const kindsOf = (c) => ({ input: n(c.input), write5m: n(c.write), write1h: 0, read: n(c.read), output: n(c.output) + n(c.reasoning) });
function keepTop(list, item, max, by) {
  let i = list.length;
  while (i > 0 && list[i - 1][by] < item[by]) i--;
  if (i >= max) return;
  list.splice(i, 0, item);
  if (list.length > max) list.pop();
}
function run() {
  if (!fs.existsSync(db)) return { ok: true, missing: true };
  const head = sql(STAMP);
  if (!head || typeof head.stamp !== "string") return { ok: true, missing: true };
  if (head.stamp === known) return { ok: true, same: true, stamp: head.stamp };
  const d = sql(DATA);
  const main = [], compactions = [], breaks = [];
  let compacted = 0, context = null, contextModel = null, model = null;
  const bound = d.bound === null || d.bound === undefined ? Infinity : d.bound;
  for (const [seq, type, status, created, mid, tokensType, input, output, reasoning, read, write, reason] of d.msgs || []) {
    const t = { input: n(input), write5m: n(write), write1h: 0, read: n(read), output: n(output) + n(reasoning) };
    const tokens = t.input + t.write5m + t.read + t.output;
    const at = Number.isFinite(created) ? created : null;
    if (type === "assistant" && typeof mid === "string") model = mid;
    if (tokens > 0) main.push({ seq, at, model: String(mid || model || "?").slice(0, 60), t, tokens });
    if (seq >= bound) continue;
    if (type === "compaction" && status === "completed") {
      compacted++;
      breaks.push(main.length);
      compactions.push({ at, n: main.length, trigger: typeof reason === "string" ? reason.slice(0, 20) : null, pre: 0, post: 0 });
      if (compactions.length > R.compactions) compactions.shift();
      context = null;
      contextModel = null;
    } else if (type === "assistant" && tokensType === "object") {
      context = tokens > 0 ? tokens : null;
      contextModel = tokens > 0 && typeof mid === "string" ? mid : null;
    }
  }
  const every = new Set(breaks);
  const per = Math.max(1, Math.ceil(main.length / R.bars));
  const bars = [], spans = [], marks = [];
  const timeOf = (one) => (one && Number.isFinite(one.at) ? one.at : null);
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
  const own = kindsOf(d.own || {}), subKinds = kindsOf(d.sub || {});
  const totals = { input: 0, write5m: 0, write1h: 0, read: 0, output: 0, tokens: 0, cost: null };
  for (const one of [own, subKinds]) for (const k of ["input", "write5m", "write1h", "read", "output"]) { totals[k] += one[k]; totals.tokens += one[k]; }
  const subTokens = subKinds.input + subKinds.write5m + subKinds.read + subKinds.output;
  const top = main.map((one, i) => ({ one, i })).sort((a, b) => b.one.tokens - a.one.tokens || a.i - b.i).slice(0, R.top)
    .map(({ one, i }) => ({ n: i + 1, at: timeOf(one), model: one.model, cost: null, parts: null, after: every.has(i), cold: false,
      tokens: one.tokens, input: one.t.input, write: one.t.write5m, read: one.t.read, output: one.t.output }));
  // A tool's result goes with the request after the response that called it.
  const tools = [];
  for (const [seq, name, chars, at] of d.tools || []) {
    const before = main.filter((one) => one.seq <= seq).length;
    keepTop(tools, { name: String(name || "?").slice(0, 80), chars: n(chars), at: Number.isFinite(at) ? at : null, n: before + 1, sub: false }, R.top, "chars");
  }
  const last = main[main.length - 1];
  return {
    ok: true, stamp: head.stamp, requests: main.length, priced: false, unit: "tokens", per, bars, spans, marks, first: timeOf(main[0]), last: timeOf(last),
    totals, costs: null, main: { tokens: main.reduce((s, one) => s + one.tokens, 0), cost: null },
    sub: { files: n(d.sub && d.sub.files), requests: n(d.subRequests), tokens: subTokens, cost: null },
    top, tools, compactions, compacted, hints: { cold: null, repeated: [] }, model: contextModel || model || (last ? last.model : null), context, window: null,
    recent: { at: NOW, minutes },
  };
}
try { process.stdout.write(JSON.stringify(run()) + "\n"); } catch (e) { process.stderr.write(String((e && (e.stderr || e.message)) || e) + "\n"); process.exitCode = 1; }
`;
