// bun claude-limits.test.mjs: an account's subscription limits from its .claude.json. The files are
// real, under a temporary home, in the shape Claude Code writes (indented by two spaces), made
// by hand with only the keys read and some around them; the sh script reads them.
import "../../../../tools/test-env.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "../../../../tools/temp-dir.mjs";
import { readLimits, limitsOf, usageFile, LIMITS_MS, LIMITS_STALE_MS } from "./claude-limits.js";

const home = realpathSync(tempDir("claude-limits-"));
const exec = async (command, args, options) => {
  const r = spawnSync(command, args, { encoding: "utf8", timeout: options?.timeout });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};
const port = { exec };

const FETCHED = Date.parse("2026-12-01T10:00:00.000Z");
const window = (utilization, resets) => ({ utilization, utilization_precise: utilization, resets_at: resets, limit_dollars: null });
const usage = (over = {}) => ({
  fetchedAtMs: FETCHED, accountUuid: "a-1",
  utilization: { five_hour: window(42, "2026-12-01T14:00:00.000000+00:00"), seven_day: window(13.5, "2026-12-05T09:00:00.000000+00:00"), seven_day_opus: null, ...over },
});
// A file as Claude Code writes it: the keys read, others before and after, and the same names
// nested deeper where only the top level counts.
const file = (top) => `${JSON.stringify({
  numStartups: 3,
  projects: { "/work/app": { oauthAccount: { planDisplayName: "Nested" }, cachedUsageUtilization: null } },
  ...top,
  userID: "u-1",
}, null, 2)}\n`;

const at = (name) => join(home, name);
mkdirSync(at(".claude"), { recursive: true });
mkdirSync(at(".claude-work"), { recursive: true });

// The default account folder's file is beside it, another one's inside it.
assert.equal(usageFile(home, at(".claude")), at(".claude.json"));
assert.equal(usageFile(home, at(".claude-work")), at(".claude-work/.claude.json"));
assert.equal(usageFile(home, at(".claude-x")), at(".claude-x/.claude.json"), "only the folder named .claude is the default");

// Both windows, the plan, when they were fetched, and a model's own 7-day limit from the list
// beside them: the list's other kinds and an entry without a model's name left out.
const scope = (model) => ({ model: { id: null, display_name: model }, surface: null });
const LIST = [
  { kind: "weekly_all", group: "weekly", percent: 14, resets_at: "2026-12-05T09:00:00+00:00", scope: null },
  { kind: "weekly_scoped", group: "weekly", percent: 65, resets_at: "2026-12-05T09:00:00+00:00", scope: scope("Fable") },
  { kind: "weekly_scoped", group: "weekly", percent: 3, resets_at: null, scope: { model: null, surface: "chat" } },
];
writeFileSync(at(".claude.json"), file({ oauthAccount: { accountUuid: "a-1", planDisplayName: "Max", billingType: "x" }, cachedUsageUtilization: usage({ limits: LIST }) }));
// A stale copy inside the default folder is not the one read.
writeFileSync(at(".claude/.claude.json"), file({ cachedUsageUtilization: { ...usage(), fetchedAtMs: 1 } }));
let read = await readLimits(port, usageFile(home, at(".claude")));
assert.deepEqual(read, { ok: true, limits: {
  windows: [{ id: "5h", used: 0.42, resetsAt: Date.parse("2026-12-01T14:00:00Z") }, { id: "7d", used: 0.135, resetsAt: Date.parse("2026-12-05T09:00:00Z") }],
  scoped: [{ id: "7d", model: "Fable", used: 0.65, resetsAt: Date.parse("2026-12-05T09:00:00Z") }],
  plan: "Max", fetchedAt: FETCHED,
} });

// Another account folder: no 5-hour window given, no plan, keys in another order.
writeFileSync(at(".claude-work/.claude.json"), file({ cachedUsageUtilization: usage({ five_hour: null }), oauthAccount: null }));
read = await readLimits(port, usageFile(home, at(".claude-work")));
assert.deepEqual(read.limits.windows.map((one) => one.id), ["7d"]);
assert.equal(read.limits.plan, null);

// A file past the 1 MiB readTextFile reads.
const big = Object.fromEntries(Array.from({ length: 4000 }, (_, i) => [`/work/p${i}`, { history: "x".repeat(300) }]));
writeFileSync(at(".claude-work/.claude.json"), JSON.stringify({ projects: big, cachedUsageUtilization: usage(), oauthAccount: { planDisplayName: "Pro" } }, null, 2));
read = await readLimits(port, at(".claude-work/.claude.json"));
assert.deepEqual([read.ok, read.limits.plan, read.limits.windows.length], [true, "Pro", 2]);

// The failures, told apart: no file, a file it can't read, no key, a key in another shape.
read = await readLimits(port, at(".claude-none/.claude.json"));
assert.deepEqual(read.msg, { key: "status.limitsNoFile", args: { file: at(".claude-none/.claude.json") } });
chmodSync(at(".claude-work/.claude.json"), 0o000);
read = await readLimits(port, at(".claude-work/.claude.json"));
chmodSync(at(".claude-work/.claude.json"), 0o600);
assert.equal(read.msg.key, "status.limitsFailed");
assert.match(read.msg.args.detail, /cannot read/);
writeFileSync(at(".claude-work/.claude.json"), file({ oauthAccount: { planDisplayName: "Max" } }));
read = await readLimits(port, at(".claude-work/.claude.json"));
assert.equal(read.msg.key, "status.limitsNoKey", "only nested ones");
writeFileSync(at(".claude-work/.claude.json"), file({ cachedUsageUtilization: usage({ seven_day: { utilization: "13%" } }) }));
assert.equal((await readLimits(port, at(".claude-work/.claude.json"))).msg.key, "status.limitsShape");
// An exec that throws is a failed read.
read = await readLimits({ exec: async () => { throw new Error("denied\nmore"); } }, at(".claude.json"));
assert.deepEqual(read.msg, { key: "status.limitsFailed", args: { detail: "denied" } });

// limitsOf's shapes: no fetch time, no window at all, a reset time it can't read.
assert.equal(limitsOf({ cachedUsageUtilization: { ...usage(), fetchedAtMs: undefined } }, "f").msg.key, "status.limitsShape");
assert.equal(limitsOf({ cachedUsageUtilization: usage({ five_hour: null, seven_day: null }) }, "f").msg.key, "status.limitsShape");
assert.equal(limitsOf({ cachedUsageUtilization: usage({ five_hour: window(1, "soon") }) }, "f").limits.windows[0].resetsAt, null);
assert.equal(limitsOf({}, "f").msg.key, "status.limitsNoKey");

// The per-model list is optional: none, not a list, or entries of another shape leave the windows
// read and no per-model limit; a reset time it can't read is null, as a window's is.
const scopedOf = (list) => limitsOf({ cachedUsageUtilization: usage({ limits: list }) }, "f");
for (const list of [undefined, null, "weekly", { kind: "weekly_scoped" }]) {
  const one = scopedOf(list);
  assert.deepEqual([one.ok, one.limits.windows.length, one.limits.scoped], [true, 2, []], JSON.stringify(list));
}
const odd = scopedOf([null, 7, { kind: "weekly_scoped", percent: "65", scope: scope("Fable") }, { kind: "weekly_scoped", percent: 65, scope: scope("") },
  { kind: "weekly_scoped", percent: 65, scope: { model: { display_name: 4 } } }, { kind: "weekly_all", percent: 90, scope: scope("Fable") },
  { kind: "weekly_scoped", percent: 20, resets_at: "soon", scope: scope("Sonnet") }]);
assert.deepEqual([odd.ok, odd.limits.windows.length, odd.limits.scoped], [true, 2, [{ id: "7d", model: "Sonnet", used: 0.2, resetsAt: null }]]);

// Read again within a few minutes; stale only well past that.
assert.ok(LIMITS_MS <= 5 * 60000 && LIMITS_STALE_MS > LIMITS_MS);
console.log("ok");
