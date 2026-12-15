// bun status-face.test.mjs: what the Status bar draws for an item's state: its icon, its value,
// how many meter cells are lit, whether it is dim, and its tooltip (no app).
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { faceOf, STATUS_ICONS, SETTINGS_ICON, CELLS } from "./status-face.js";
import { translator } from "../../../core/i18n/i18n.js";

const en = translator("en"), ko = translator("ko");
const GiB = 2 ** 30;
const item = (id, state, rest) => ({ id, section: "system", state, ...rest });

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
  assert.deepEqual([stale.text, stale.dim, stale.tip], ["20%", true, "CPU 20% in use · Read 95 seconds ago"]);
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

// The icons: Phosphor regular files under icons/phosphor/, each drawn by an item or the settings
// button, every file there in use, with the source's license and where they came from beside them.
{
  const here = dirname(fileURLToPath(import.meta.url));
  const home = join(here, "../../../../..");
  const folder = join(home, "mods/workbench/icons/phosphor");
  assert.deepEqual(Object.keys(STATUS_ICONS).sort(), ["cache", "context", "cpu", "disk", "limits", "memory", "model", "pressure", "tokens", "version"]);
  const drawn = [...Object.values(STATUS_ICONS), SETTINGS_ICON];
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

  // Tokens and their list-price amount, with the prices' date; counted from a time when the
  // record was read from its tail; no price, tokens alone.
  const tokens = faceOf(agent("tokens", "shown", { value: { tokens: 1234567, cost: 3.4061, since: null, asOf: "2026-12-11" } }), en);
  assert.deepEqual([tokens.text, tokens.tip], ["1.2M · $3.41", "1,234,567 tokens · $3.41 at API list prices (2026-12-11)"]);
  const since = new Date(2026, 11, 1, 9, 5).getTime();
  assert.equal(faceOf(agent("tokens", "shown", { value: { tokens: 950, cost: 0.004, since, asOf: "2026-12-11" } }), ko).tip,
    "950 토큰 · API 정가 환산 $0.00 (2026-12-11 기준) · 09:05부터 센 값");
  const free = faceOf(agent("tokens", "shown", { value: { tokens: 1000000, cost: null, since: null, asOf: "2026-12-11" } }), en);
  assert.deepEqual([free.text, free.tip], ["1M", "1,000,000 tokens · no list price for this model"]);

  // The version, and a failure that keeps the value read before.
  const version = faceOf(agent("version", "shown", { value: { version: "2.1.300", agent: "Claude Code" } }), en);
  assert.deepEqual([version.text, version.icon, version.tip], ["2.1.300", STATUS_ICONS.version, "Claude Code 2.1.300"]);
  const failed = faceOf(agent("version", "failed", { msg: { key: "status.recordFailed", args: { detail: "denied" } }, last: { version: "2.1.300", agent: "Claude Code" } }), ko);
  assert.deepEqual([failed.text, failed.dim, failed.tip], ["2.1.300", true, "세션 기록을 읽을 수 없습니다: denied"]);

  // The limits: the shares used, the meter the first window's, the color the most used one's
  // (from 75% and from 90%); the tooltip each reset (a time within a day, else the date too),
  // the plan and how long ago Claude Code fetched them, which a stale one says once.
  const fetchedAt = new Date(2026, 11, 1, 9, 0).getTime();
  const limits = (windows, rest = {}) => ({ windows, plan: "Max", fetchedAt, age: 5 * 60000, agent: "Claude Code", ...rest });
  const both = [{ id: "5h", used: 0.42, resetsAt: new Date(2026, 11, 1, 13, 0).getTime() }, { id: "7d", used: 0.13, resetsAt: new Date(2026, 11, 5, 9, 0).getTime() }];
  assert.deepEqual(faceOf(agent("limits", "shown", { value: limits(both) }), en), { id: "limits", icon: STATUS_ICONS.limits, text: "5h 42% · 7d 13%", cells: 3, tone: null, dim: false,
    tip: "5h limit 42% used, resets 13:00 · 7d limit 13% used, resets 12-05 09:00 · Max plan · Fetched by Claude Code 5 minutes ago" });
  assert.equal(faceOf(agent("limits", "shown", { value: limits(both) }), ko).tip,
    "5h 한도 42% 사용, 13:00에 초기화 · 7d 한도 13% 사용, 12-05 09:00에 초기화 · Max 플랜 · Claude Code이(가) 5분 전에 받은 값");
  const used = (a, b) => faceOf(agent("limits", "shown", { value: limits([{ ...both[0], used: a }, { ...both[1], used: b }]) }), en).tone;
  assert.deepEqual([used(0.74, 0.1), used(0.1, 0.75), used(0.9, 0.1)], [null, "warn", "bad"]);
  const week = faceOf(agent("limits", "shown", { value: limits([{ id: "7d", used: 0.5, resetsAt: null }], { plan: null, age: 30000 }) }), en);
  assert.deepEqual([week.text, week.cells, week.tip], ["7d 50%", 3, "7d limit 50% used · Fetched by Claude Code 30 seconds ago"]);
  const stale = faceOf(agent("limits", "stale", { value: limits(both, { age: 40 * 60000 }), age: 40 * 60000 }), en);
  assert.deepEqual([stale.dim, stale.tip.endsWith("· Max plan · Fetched by Claude Code 40 minutes ago")], [true, true]);
  const lost = faceOf(agent("limits", "failed", { msg: { key: "status.limitsNoKey", args: { file: "/h/.claude.json" } }, last: null }), en);
  assert.deepEqual([lost.text, lost.dim, lost.tip], ["—", true, "Claude Code left no usage in /h/.claude.json"]);
}

console.log("ok");
