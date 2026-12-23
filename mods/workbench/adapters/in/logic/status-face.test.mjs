// bun status-face.test.mjs: what the Status bar draws for an item's state: its icon, its value,
// how many meter cells are lit, whether it is dim, and its tooltip (no app).
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { faceOf, ageWords, STATUS_ICONS, SETTINGS_ICON, BEHIND_ICON, MERGED_ICON, CI_ICONS, CELLS } from "./status-face.js";
import { translator } from "../../../core/i18n/i18n.js";

// The limits' resets are local days and times: one zone for every run of this file.
process.env.TZ = "Asia/Seoul";
assert.equal(new Date(Date.parse("2026-12-16T21:59:59Z")).getHours(), 6, "TZ takes effect");

const en = translator("en"), ko = translator("ko");
const GiB = 2 ** 30;
const item = (id, state, rest) => ({ id, section: "system", state, ...rest });

// A count of tokens in a few characters: thousands without a decimal, then millions, billions
// and trillions with one, so a sum never takes more than three digits before the unit.
{
  const { compact } = await import("./status-face.js");
  assert.deepEqual([950, 121400, 999499, 999500, 1.2e6, 999.9e6, 999.949e6, 999.95e6, 1e9, 1.05e9, 9.2426e9, 1718.2e6, 999.94e9, 999.95e9, 1.5e12].map(compact),
    ["950", "121K", "999K", "1M", "1.2M", "999.9M", "999.9M", "1B", "1B", "1.1B", "9.2B", "1.7B", "999.9B", "1T", "1.5T"]);
}

// A hidden item draws nothing.
assert.equal(faceOf(item("cpu", "none"), en), null);

// Shown: the value as the chosen design writes it, the meter's lit cells out of six, the tooltip.
{
  assert.equal(CELLS, 6);
  assert.deepEqual(faceOf(item("cpu", "shown", { value: { used: 0.55 } }), en),
    { id: "cpu", icon: STATUS_ICONS.cpu, text: "55%", cells: 3, tone: null, dim: false, tip: "CPU 55% in use" });
  const memory = faceOf(item("memory", "shown", { value: { used: 40.8 * GiB, total: 48 * GiB } }), en);
  assert.deepEqual([memory.text, memory.cells, memory.tip], ["40.8G", 5, "Memory 40.8 of 48 GB in use"]);
  const pressure = faceOf(item("pressure", "shown", { value: { level: "normal", swapUsed: 14.8 * GiB, swapTotal: 16 * GiB } }), ko);
  assert.deepEqual([pressure.text, pressure.cells, pressure.tone, pressure.tip], ["14.8G", 6, null, "메모리 압력 보통 · 스왑 16 GB 중 14.8 GB 사용 중"]);
  const disk = faceOf(item("disk", "shown", { value: { used: 0.7603, free: 222 * GiB, total: 926 * GiB } }), en);
  assert.deepEqual([disk.text, disk.cells, disk.tip], ["76%", 5, "Disk 76% in use · 222 GB free"]);
  // No swap at all lights no cell.
  assert.equal(faceOf(item("pressure", "shown", { value: { level: "normal", swapUsed: 0, swapTotal: 0 } }), en).cells, 0);
}

// Warning colors: CPU from 85%, disk over 90%, memory pressure at warning and critical.
{
  assert.equal(faceOf(item("cpu", "shown", { value: { used: 0.84 } }), en).tone, null);
  assert.equal(faceOf(item("cpu", "shown", { value: { used: 0.85 } }), en).tone, "warn");
  assert.equal(faceOf(item("disk", "shown", { value: { used: 0.91, free: 1, total: 2 } }), en).tone, "warn");
  const level = (l) => faceOf(item("pressure", "shown", { value: { level: l, swapUsed: GiB, swapTotal: 2 * GiB } }), en);
  assert.deepEqual([level("warning").tone, level("critical").tone], ["warn", "bad"]);
  assert.equal(level("critical").tip, "Memory pressure critical · swap 1 of 2 GB in use");
}

// Stale: the value, dim, the tooltip saying how long ago it was read.
{
  const stale = faceOf(item("cpu", "stale", { value: { used: 0.2 }, age: 95000 }), en);
  assert.deepEqual([stale.text, stale.dim, stale.tip], ["20%", true, "CPU 20% in use · Read 1 minute ago"]);
  assert.equal(faceOf(item("cpu", "stale", { value: { used: 0.2 }, age: 5 * 60000 + 2000 }), ko).tip, "CPU 20% 사용 중 · 5분 전에 읽은 값");
}

// Failed: the value read before, dim, the reason as the tooltip; without one a dash and no meter.
{
  const msg = { key: "status.failed", args: { command: "df", code: 1, detail: "df: /no/such/volume: No such file or directory" } };
  const kept = faceOf(item("disk", "failed", { msg, last: { used: 0.5, free: GiB, total: 2 * GiB } }), en);
  assert.deepEqual([kept.text, kept.cells, kept.dim, kept.tip], ["50%", 3, true, "df failed (exit 1): df: /no/such/volume: No such file or directory"]);
  const bare = faceOf(item("cpu", "failed", { msg: { key: "status.noAnswer", args: { command: "iostat" } }, last: null }), ko);
  assert.deepEqual([bare.text, bare.cells, bare.dim, bare.tip], ["—", null, true, "iostat의 답이 없습니다"]);
}

// The Git Section: no meter. The commits to push and to pull each after its arrow, only those
// that aren't 0; an operation in progress named as the VCS widget names it, its icon in the
// warning color (the others take their Section's, view-status-bar.js).
{
  const git = (id, state, rest) => ({ id, section: "git", state, ...rest });
  assert.deepEqual(faceOf(git("branch", "shown", { value: { name: "feat/bar", detached: false } }), en),
    { id: "branch", icon: STATUS_ICONS.branch, text: "feat/bar", cells: null, tone: null, dim: false, tip: "Branch feat/bar" });
  assert.equal(faceOf(git("branch", "shown", { value: { name: "1a2b3c4", detached: true } }), ko).tip, "분리된 HEAD · 1a2b3c4");
  const sync = faceOf(git("sync", "shown", { value: { ahead: 2, behind: 1 } }), en);
  assert.deepEqual([sync.parts, sync.cells, sync.tip], [[{ icon: STATUS_ICONS.sync, text: "2" }, { icon: BEHIND_ICON, text: "1" }], null, "2 commits to push · 1 commit to pull"]);
  const behind = faceOf(git("sync", "shown", { value: { ahead: 0, behind: 3 } }), ko);
  assert.deepEqual([behind.parts, behind.tip], [[{ icon: BEHIND_ICON, text: "3" }], "받을 커밋 3개"]);
  const op = faceOf(git("operation", "shown", { value: { name: { key: "ops.merging", args: { name: "main" } } } }), en);
  assert.deepEqual([op.icon, op.iconColor, op.text, op.cells, op.tone], [STATUS_ICONS.operation, "ansi3", en("ops.merging", { name: "main" }), null, null]);
  // A failed read: the branch read before, dim, its whole name and git's reason in the tooltip
  // (the text may be cut short); nothing read before, a dash and the reason.
  const msg = { key: "status.gitFailed", args: { detail: "fatal: bad object HEAD" } };
  const failed = faceOf(git("branch", "failed", { msg, last: { name: "main", detached: false } }), en);
  assert.deepEqual([failed.text, failed.dim, failed.tip], ["main", true, "Branch main · Couldn't read git: fatal: bad object HEAD"]);
  const opFailed = faceOf(git("operation", "failed", { msg, last: { name: { key: "ops.merging", args: { name: "main" } } } }), ko);
  assert.deepEqual([opFailed.dim, opFailed.tip], [true, `${ko("ops.merging", { name: "main" })} · ${ko("status.gitFailed", { detail: "fatal: bad object HEAD" })}`]);
  assert.deepEqual(faceOf(git("branch", "failed", { msg, last: null }), en).tip, "Couldn't read git: fatal: bad object HEAD");
  assert.deepEqual(faceOf(git("branch", "failed", { msg, last: null }), ko).text, "—");
}

// The pr item: its number, its icon in its state's color (draft and closed the open one's icon,
// a merged one the merge icon), its checks as a badge in their own color; checks that couldn't
// be read draw no badge. A failed read: the pull request read before, dim, or a dash.
{
  const pr = (value, state = "shown", rest = {}) => ({ id: "pr", section: "git", state, value, ...rest });
  const open = faceOf(pr({ number: 12, state: "open", ci: "pass", url: "https://github.com/o/r/pull/12" }), en);
  assert.deepEqual(open, {
    id: "pr", icon: STATUS_ICONS.pr, iconColor: "done", badge: { icon: CI_ICONS.pass, color: "done" },
    text: "#12", cells: null, tone: null, dim: false, tip: "Pull request #12 · open · checks passed",
  });
  const looks = (state, ci) => {
    const face = faceOf(pr({ number: 7, state, ci, url: "u" }), ko);
    return [face.icon, face.iconColor, face.badge ?? null, face.tip];
  };
  assert.deepEqual(looks("draft", "pending"), [STATUS_ICONS.pr, "dim", { icon: CI_ICONS.pending, color: "working" }, "풀 리퀘스트 #7 · 초안 · 검사 진행 중"]);
  assert.deepEqual(looks("merged", "fail"), [MERGED_ICON, "ansi5", { icon: CI_ICONS.fail, color: "ansi1" }, "풀 리퀘스트 #7 · 병합됨 · 검사 실패"]);
  assert.deepEqual(looks("closed", "none"), [STATUS_ICONS.pr, "ansi1", { icon: CI_ICONS.none, color: "dim" }, "풀 리퀘스트 #7 · 닫힘 · 검사 없음"]);
  assert.deepEqual(looks("open", null), [STATUS_ICONS.pr, "done", null, "풀 리퀘스트 #7 · 열림 · 검사 결과를 읽지 못함"]);
  const msg = { key: "status.prFailed", args: { detail: "dial tcp: no such host" } };
  const failed = faceOf(pr(undefined, "failed", { msg, last: { number: 12, state: "open", ci: "pass", url: "u" } }), en);
  assert.deepEqual([failed.text, failed.dim, failed.tip], ["#12", true, "Couldn't read the pull request: dial tcp: no such host"]);
  assert.deepEqual([faceOf(pr(undefined, "failed", { msg, last: null }), en).text, faceOf(pr(undefined, "none"), en)], ["—", null]);
}

// The icons: Phosphor regular files under icons/phosphor/, each drawn by an item or the settings
// button, every file there in use, with the source's license and where they came from beside them.
{
  const here = dirname(fileURLToPath(import.meta.url));
  const home = join(here, "../../../../..");
  const folder = join(home, "mods/workbench/icons/phosphor");
  assert.deepEqual(Object.keys(STATUS_ICONS).sort(), ["branch", "cache", "context", "cpu", "disk", "limits", "memory", "model", "operation", "pr", "pressure", "sync", "tokens", "version"]);
  const drawn = [...Object.values(STATUS_ICONS), SETTINGS_ICON, BEHIND_ICON, MERGED_ICON, ...Object.values(CI_ICONS)];
  for (const path of drawn) assert.ok(existsSync(join(home, path)), path);
  const files = readdirSync(join(folder, "regular")).map((name) => `mods/workbench/icons/phosphor/regular/${name}`).sort();
  assert.deepEqual(files, drawn.sort());
  assert.match(readFileSync(join(folder, "LICENSE"), "utf8"), /^MIT License\s+Copyright \(c\) 2023 Phosphor Icons/);
  assert.match(readFileSync(join(folder, "NOTICE.md"), "utf8"), /@phosphor-icons\/core.*2\.1\.1/);
}

// The Agent Section. The model: Herdr's icon for the agent's program (drawn as an image unless it
// is a one-color glyph), the model's short name and effort.
{
  const agent = (id, state, rest) => ({ id, section: "agent", state, ...rest });
  const model = faceOf(agent("model", "shown", { value: { name: "Opus 5.5", model: "claude-opus-5-5", effort: "high", agent: "Claude Code", icon: "icons/claude.svg", tint: false } }), en);
  assert.deepEqual(model, { id: "model", icon: "icons/claude.svg", image: true, text: "Opus 5.5 · high", cells: null, tone: null, dim: false, tip: "Claude Code · Opus 5.5 (claude-opus-5-5) · effort high" });
  const glyph = faceOf(agent("model", "shown", { value: { name: "Opus 5.5", model: "claude-opus-5-5", effort: null, agent: "Claude Code", icon: "icons/claude.svg", tint: true } }), ko);
  assert.deepEqual([glyph.icon, glyph.image, glyph.text, glyph.tip], ["icons/claude.svg", undefined, "Opus 5.5", "Claude Code · Opus 5.5 (claude-opus-5-5)"]);
  assert.equal(faceOf(agent("model", "shown", { value: { name: "X", model: "x", effort: null, agent: "Claude Code", icon: null, tint: true } }), en).icon, STATUS_ICONS.model, "no icon from Herdr: the item's own");
  // An agent whose records aren't read (no model): Herdr's name and icon for the program, never
  // dim, the tooltip its name alone, stale or not.
  const unread = { name: "Pi", model: null, effort: null, agent: "Pi", icon: "icons/pi.svg", tint: true };
  const named = { id: "model", icon: "icons/pi.svg", text: "Pi", cells: null, tone: null, dim: false, tip: "Pi" };
  assert.deepEqual(faceOf(agent("model", "shown", { value: unread }), en), named);
  assert.deepEqual(faceOf(agent("model", "stale", { value: unread, age: 120000 }), ko), named);
  // The This session line for such an agent, and for Codex, in both languages.
  assert.equal(en("status.agent.unread", { name: "Pi" }), "This tab doesn't read Pi records");
  assert.equal(ko("status.agent.unread", { name: "Codex" }), "이 탭은 Codex 기록을 읽지 않습니다");

  // The context against the window: 121K of 1M lights one cell of six; near the auto-compact
  // point it warns; a model without a window rule shows the count alone.
  const context = faceOf(agent("context", "shown", { value: { used: 121002, window: 1000000, compactAt: 400000 } }), en);
  assert.deepEqual([context.text, context.cells, context.tone, context.tip], ["121K", 1, null, "Context 121,002 of 1M tokens · compacts near 400K"]);
  assert.equal(faceOf(agent("context", "shown", { value: { used: 360000, window: 1000000, compactAt: 400000 } }), en).tone, "warn");
  const unknown = faceOf(agent("context", "shown", { value: { used: 5000, window: null, compactAt: null } }), ko);
  assert.deepEqual([unknown.text, unknown.cells, unknown.tip], ["5K", null, "컨텍스트 5,000 토큰 · 창 크기 모름"]);

  // The cache: minutes left, seconds in the last one, a warning in the last fifth, cold at 0.
  const warm = faceOf(agent("cache", "shown", { value: { ttl: "1h", until: 0, left: 59 * 60000 + 30000 } }), en);
  assert.deepEqual([warm.text, warm.tone, warm.tip], ["59m", null, "Prompt cache (1h) stays warm about 59 more minutes"]);
  assert.equal(faceOf(agent("cache", "shown", { value: { ttl: "5m", until: 0, left: 45000 } }), en).text, "45s");
  assert.equal(faceOf(agent("cache", "shown", { value: { ttl: "1h", until: 0, left: 11 * 60000 } }), en).tone, "warn");
  const cold = faceOf(agent("cache", "shown", { value: { ttl: "5m", until: 0, left: 0 } }), ko);
  assert.deepEqual([cold.text, cold.tone, cold.tip], ["0m", "warn", "프롬프트 캐시(5m) 만료됨"]);

  // A Codex session: its window with no auto-compact point, and the cache item says how long
  // ago the last response came (seconds, then minutes, then hours on the bar), never a warning.
  const codexContext = faceOf(agent("context", "shown", { value: { used: 129200, window: 258400, compactAt: null } }), en);
  assert.deepEqual([codexContext.text, codexContext.cells, codexContext.tone, codexContext.tip], ["129K", 3, null, "Context 129,200 of 258K tokens"]);
  const idle = (ms, t) => faceOf(agent("cache", "shown", { value: { idle: ms, at: 0, agent: "Codex" } }), t);
  assert.deepEqual([idle(45000, en).text, idle(45000, en).tone, idle(45000, en).tip], ["45s ago", null, "Last response from Codex 45 seconds ago · Codex records no cache lifetime"]);
  assert.deepEqual([idle(3 * 60000, ko).text, idle(3 * 60000, ko).tip], ["3m 전", "Codex의 마지막 응답 뒤 3분 지남 · Codex 기록에는 캐시 수명이 없음"]);
  assert.equal(idle(2 * 3600000 + 60000, en).text, "2h ago");
  // The same rule as every other age: 59 seconds, then minutes, hours under a day, then days.
  assert.deepEqual([idle(59000, en).text, idle(60000, en).text, idle(23 * 3600000, en).text, idle(24 * 3600000, en).text], ["59s ago", "1m ago", "23h ago", "1d ago"]);
  assert.deepEqual([idle(90000, en).tip, idle(1017 * 60000, ko).tip, idle(2 * 86400000, en).tip], [
    "Last response from Codex 1 minute ago · Codex records no cache lifetime",
    "Codex의 마지막 응답 뒤 16시간 지남 · Codex 기록에는 캐시 수명이 없음",
    "Last response from Codex 2 days ago · Codex records no cache lifetime"]);

  // Tokens and their list-price amount, with the prices' date; counted from a time when the
  // record was read from its tail; no price, tokens alone.
  const tokens = faceOf(agent("tokens", "shown", { value: { tokens: 1234567, cost: 3.4061, since: null, asOf: "2026-12-11" } }), en);
  assert.deepEqual([tokens.text, tokens.tip], ["1.2M · $3.41", "1,234,567 tokens · $3.41 at API list prices (2026-12-11)"]);
  const since = new Date(2026, 11, 1, 9, 5).getTime();
  assert.equal(faceOf(agent("tokens", "shown", { value: { tokens: 950, cost: 0.004, since, asOf: "2026-12-11" } }), ko).tip,
    "950 토큰 · API 정가 환산 $0.00 (2026-12-11 기준) · 09:05부터 센 값");
  const free = faceOf(agent("tokens", "shown", { value: { tokens: 1000000, cost: null, since: null, asOf: "2026-12-11" } }), en);
  assert.deepEqual([free.text, free.tip], ["1M", "1,000,000 tokens · no list price for this model"]);
  // A reader that counts no money (omp): neutral, as the model may well have a price.
  const plain = (lang) => faceOf(agent("tokens", "shown", { value: { tokens: 1000000, cost: null, since: null, asOf: "2026-12-11", noCost: true } }), lang).tip;
  assert.deepEqual([plain(en), plain(ko)], ["1,000,000 tokens · amounts aren't counted for this agent", "1,000,000 토큰 · 이 에이전트의 사용 금액은 계산하지 않음"]);

  // The version, and a failure that keeps the value read before.
  const version = faceOf(agent("version", "shown", { value: { version: "2.1.300", agent: "Claude Code" } }), en);
  assert.deepEqual([version.text, version.icon, version.tip], ["2.1.300", STATUS_ICONS.version, "Claude Code 2.1.300"]);
  const failed = faceOf(agent("version", "failed", { msg: { key: "status.recordFailed", args: { detail: "denied" } }, last: { version: "2.1.300", agent: "Claude Code" } }), ko);
  assert.deepEqual([failed.text, failed.dim, failed.tip], ["2.1.300", true, "세션 기록을 읽을 수 없습니다: denied"]);

  // The limits: the bar shows the share left of the 7-day window, the 5-hour one only without
  // it; another window joins the text from 25% left. The color is that of the window with the
  // least left (from 25% and from 10% left). The tooltip lists every window, the one on the bar
  // first, each with its share left and its reset (a time today, "tomorrow" and a time, else the
  // date and time), then the plan and how long ago the agent fetched them, which a stale one says once.
  const fetchedAt = new Date(2026, 11, 1, 9, 0).getTime();
  const limits = (windows, rest = {}) => ({ windows, plan: "Max", fetchedAt, age: 5 * 60000, readAt: fetchedAt + 5 * 60000, agent: "Claude Code", ...rest });
  const five = (used) => ({ id: "5h", used, resetsAt: new Date(2026, 11, 1, 13, 0).getTime() });
  const seven = (used) => ({ id: "7d", used, resetsAt: new Date(2026, 11, 5, 9, 0).getTime() });
  const face = (windows, t = en, rest = {}) => faceOf(agent("limits", "shown", { value: limits(windows, rest) }), t);
  assert.deepEqual(face([five(0.42), seven(0.13)]), { id: "limits", icon: STATUS_ICONS.limits, text: "7d 87%", cells: 5, tone: null, dim: false,
    tip: "7d limit 87% left, resets Dec 5 09:00 · 5h limit 58% left, resets 13:00 · Max plan · Fetched by Claude Code 5 minutes ago" });
  assert.equal(face([five(0.42), seven(0.13)], ko).tip,
    "7d 한도 87% 남음, 12월 5일 09:00에 초기화 · 5h 한도 58% 남음, 13:00에 초기화 · Max 플랜 · Claude Code에서 5분 전에 받은 값");
  // The share left is 100 less the whole percent used, so it turns where that percent rounds:
  // the text, the meter's cells out of six (a full meter for none used) and the color, each side
  // of the 25% and 10% marks.
  // The cells count the percent shown, not the share read: 75.1% used shows 25% left, 1.5 cells
  // that round to 2. A share read below 0 shows as none used.
  const weekLeft = (used) => { const one = face([seven(used)]); return [one.text, one.cells, one.tone]; };
  assert.deepEqual([-0.15, 0, 0.15, 0.744, 0.745, 0.751, 0.894, 0.895, 0.996, 1, 1.2].map(weekLeft), [
    ["7d 100%", 6, null], ["7d 100%", 6, null], ["7d 85%", 5, null], ["7d 26%", 2, null], ["7d 25%", 2, "warn"], ["7d 25%", 2, "warn"],
    ["7d 11%", 1, "warn"], ["7d 10%", 1, "bad"], ["7d 0%", 0, "bad"], ["7d 0%", 0, "bad"], ["7d 0%", 0, "bad"]]);
  // Only the 7-day window.
  const weekOnly = face([seven(0.36)]);
  assert.deepEqual([weekOnly.text, weekOnly.cells, weekOnly.tone, weekOnly.tip], ["7d 64%", 4, null, "7d limit 64% left, resets Dec 5 09:00 · Max plan · Fetched by Claude Code 5 minutes ago"]);
  // Only the 5-hour window.
  const fiveOnly = face([five(0.5)]);
  assert.deepEqual([fiveOnly.text, fiveOnly.cells, fiveOnly.tone, fiveOnly.tip], ["5h 50%", 3, null, "5h limit 50% left, resets 13:00 · Max plan · Fetched by Claude Code 5 minutes ago"]);
  // Another window joins the text at 25% left, not at 26%; the meter stays the week's.
  const marked = face([five(0.75), seven(0.4)]);
  assert.deepEqual([marked.text, marked.cells, marked.tone], ["7d 60% · 5h 25%", 4, "warn"]);
  assert.deepEqual([face([five(0.74), seven(0.4)]).text, face([five(0.74), seven(0.4)]).tone], ["7d 60%", null]);
  // It joins by the percent left it shows: 74.5% used rounds to 75, so 25% left.
  const rounded = face([five(0.745), seven(0.4)]);
  assert.deepEqual([rounded.text, rounded.cells, rounded.tone], ["7d 60% · 5h 25%", 4, "warn"]);
  const past = face([five(0.92), seven(0.4)]);
  assert.deepEqual([past.text, past.cells, past.tone, past.tip], ["7d 60% · 5h 8%", 4, "bad",
    "7d limit 60% left, resets Dec 5 09:00 · 5h limit 8% left, resets 13:00 · Max plan · Fetched by Claude Code 5 minutes ago"]);
  // The color is the least left window's, whichever is on the bar: the week's own share, the
  // 5-hour one's past the week's, the week's past the 5-hour one's.
  assert.deepEqual([face([five(0.1), seven(0.75)]).text, face([five(0.1), seven(0.75)]).tone], ["7d 25%", "warn"]);
  assert.equal(face([five(0.1), seven(0.9)]).tone, "bad");
  assert.deepEqual([face([five(0.95), seven(0.8)]).text, face([five(0.95), seven(0.8)]).tone], ["7d 20% · 5h 5%", "bad"]);
  assert.deepEqual([face([five(0.8), seven(0.95)]).text, face([five(0.8), seven(0.95)]).tone], ["7d 5% · 5h 20%", "bad"]);
  assert.deepEqual([face([five(0.8), seven(0.1)]).text, face([five(0.8), seven(0.1)]).tone], ["7d 90% · 5h 20%", "warn"]);
  const week = face([{ id: "7d", used: 0.5, resetsAt: null }], en, { plan: null, age: 30000 });
  assert.deepEqual([week.text, week.cells, week.tip], ["7d 50%", 3, "7d limit 50% left · Fetched by Claude Code 30 seconds ago"]);
  assert.equal(face([{ id: "7d", used: 0.96, resetsAt: null }], ko, { plan: null, age: 30000 }).tip, "7d 한도 4% 남음 · Claude Code에서 30초 전에 받은 값");
  // Fetched long ago: drawn as bright as a fresh value; the tooltip says how old, once.
  const stale = faceOf(agent("limits", "stale", { value: limits([five(0.42), seven(0.13)], { age: 5 * 3600000 }), age: 5 * 3600000 }), en);
  assert.deepEqual([stale.text, stale.dim], ["7d 87%", false]);
  assert.equal(stale.tip, "7d limit 87% left, resets Dec 5 09:00 · 5h limit 58% left, resets 13:00 · Max plan · Fetched by Claude Code 5 hours ago");
  // A window whose reset has passed by the clock the values were read by says the share was the
  // one left before that reset.
  const gone = (resetsAt, t) => faceOf(agent("limits", "stale", { value: limits([{ id: "5h", used: 0.42, resetsAt }, seven(0.13)], { age: 5 * 3600000, readAt: new Date(2026, 11, 1, 14, 0).getTime() }), age: 5 * 3600000 }), t);
  assert.equal(gone(new Date(2026, 11, 1, 13, 0).getTime(), en).tip.split(" · ")[1], "5h limit 58% left before the 13:00 reset");
  assert.equal(gone(new Date(2026, 11, 1, 13, 0).getTime(), ko).tip.split(" · ")[1], "5h 한도 초기화 전 58% 남음, 13:00에 초기화됨");
  assert.equal(gone(new Date(2026, 10, 30, 13, 0).getTime(), en).tip.split(" · ")[1], "5h limit 58% left before the Nov 30 13:00 reset");
  assert.equal(gone(new Date(2026, 11, 1, 13, 0).getTime(), en).dim, false);

  // The reset by local day: today a time, tomorrow "tomorrow" and a time, later the date.
  // The case seen: fetched 2026-12-16 11:26 local, the week resets 2026-12-16T21:59:59Z, 06:59 the next morning here.
  const seen = Date.parse("2026-12-16T21:59:59Z"), at = new Date(2026, 11, 16, 11, 26).getTime();
  const reset = (resetsAt, t) => face([{ id: "7d", used: 0.36, resetsAt }], t, { fetchedAt: at, age: 0, readAt: at }).tip.split(" · ")[0];
  assert.deepEqual([reset(seen, en), reset(seen, ko)], ["7d limit 64% left, resets tomorrow 06:59", "7d 한도 64% 남음, 내일 06:59에 초기화"]);
  const day = (d, h, m) => new Date(2026, 11, d, h, m).getTime();
  assert.deepEqual([reset(day(16, 23, 59), en), reset(day(16, 23, 59), ko)], ["7d limit 64% left, resets 23:59", "7d 한도 64% 남음, 23:59에 초기화"]);
  assert.deepEqual([reset(day(17, 0, 0), en), reset(day(17, 0, 0), ko)], ["7d limit 64% left, resets tomorrow 00:00", "7d 한도 64% 남음, 내일 00:00에 초기화"]);
  assert.deepEqual([reset(day(18, 0, 0), en), reset(day(18, 0, 0), ko)], ["7d limit 64% left, resets Dec 18 00:00", "7d 한도 64% 남음, 12월 18일 00:00에 초기화"]);
  assert.deepEqual([reset(day(19, 6, 59), en), reset(day(19, 6, 59), ko)], ["7d limit 64% left, resets Dec 19 06:59", "7d 한도 64% 남음, 12월 19일 06:59에 초기화"]);
  // Across the year: the 31st's tomorrow is the 1st.
  const eve = (resetsAt) => face([{ id: "7d", used: 0.36, resetsAt }], en, { fetchedAt: new Date(2026, 11, 31, 22, 0).getTime(), age: 0, readAt: new Date(2026, 11, 31, 22, 0).getTime() }).tip.split(" · ")[0];
  assert.deepEqual([eve(new Date(2027, 0, 1, 6, 59).getTime()), eve(new Date(2027, 0, 2, 6, 59).getTime())], ["7d limit 64% left, resets tomorrow 06:59", "7d limit 64% left, resets Jan 2 06:59"]);
  // The day is the clock's when the values were read, not the fetch's: a fetch stamped after
  // midnight, read at 23:59 the day before (the clock moved back), still resets tomorrow.
  const ahead = face([{ id: "7d", used: 0.36, resetsAt: day(17, 6, 59) }], en, { fetchedAt: day(17, 0, 1), age: 0, readAt: day(16, 23, 59) });
  assert.equal(ahead.tip.split(" · ")[0], "7d limit 64% left, resets tomorrow 06:59");

  // How long ago, one rule for every place: seconds under a minute, minutes under an hour, hours
  // under a day, else days, each rounded down; English counts in the singular for one.
  const fetched = (age, t) => face([seven(0.36)], t, { age }).tip.split(" · ").at(-1);
  const ages = [[59000, "59 seconds", "59초"], [60000, "1 minute", "1분"], [59 * 60000 + 59000, "59 minutes", "59분"], [3600000, "1 hour", "1시간"],
    [23 * 3600000 + 59 * 60000, "23 hours", "23시간"], [24 * 3600000, "1 day", "1일"], [1017 * 60000, "16 hours", "16시간"], [3 * 86400000 + 5 * 3600000, "3 days", "3일"], [1000, "1 second", "1초"]];
  for (const [ms, words, koWords] of ages) {
    assert.equal(fetched(ms, en), `Fetched by Claude Code ${words} ago`, String(ms));
    assert.equal(fetched(ms, ko), `Claude Code에서 ${koWords} 전에 받은 값`, String(ms));
    assert.equal(ageWords(ms, en), `Read ${words} ago`, String(ms));
    assert.equal(ageWords(ms, ko), `${koWords} 전에 읽은 값`, String(ms));
  }
  // The particle after the agent's name doesn't depend on how the name ends.
  for (const name of ["Claude Code", "Codex"]) assert.equal(face([seven(0.36)], ko, { agent: name }).tip.includes("이(가)"), false, name);
  const lost = faceOf(agent("limits", "failed", { msg: { key: "status.limitsNoKey", args: { file: "/h/.claude.json" } }, last: null }), en);
  assert.deepEqual([lost.text, lost.dim, lost.tip], ["—", true, "Claude Code left no usage in /h/.claude.json"]);
  // A failed read after one that worked: the bar keeps its text, not dim; the tooltip gives the
  // reason, then every window read before, the one on the bar first, and how long ago they were
  // fetched, so the 5-hour window the bar leaves out still shows and none passes for fresh.
  const failedMsg = { key: "status.limitsFailed", args: { detail: "EACCES" } };
  const kept = faceOf(agent("limits", "failed", { msg: failedMsg, last: limits([five(0.42), seven(0.13)], { age: 12 * 60000 }) }), en);
  assert.deepEqual([kept.text, kept.cells, kept.dim, kept.tip], ["7d 87%", 5, false,
    "Couldn't read the account's usage: EACCES · 7d limit 87% left, resets Dec 5 09:00 · 5h limit 58% left, resets 13:00 · Max plan · Fetched by Claude Code 12 minutes ago"]);
  assert.equal(faceOf(agent("limits", "failed", { msg: failedMsg, last: limits([five(0.42), seven(0.13)]) }), ko).tip,
    "계정 사용량을 읽을 수 없습니다: EACCES · 7d 한도 87% 남음, 12월 5일 09:00에 초기화 · 5h 한도 58% 남음, 13:00에 초기화 · Max 플랜 · Claude Code에서 5분 전에 받은 값");
}

console.log("ok");
