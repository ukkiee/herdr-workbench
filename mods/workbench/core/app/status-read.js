// What the Status bar shows: each Status item's state, decided from what its readers read,
// and when to read again. The screen only draws the states (view-status-bar.js). Pure but for
// the port (status-port.js): tested by status-read.test.mjs.
//
// An item is in one of four states:
//   none     hidden: turned off, nothing read yet, or no reader for it on this platform
//   shown    { value }: read and fresh
//   failed   { msg, last }: the last read of it failed (msg: messages-status.js); last is the
//            value read before, drawn dim, or null
//   stale    { value, age }: read longer ago than STALE_MS, drawn dim with its age
// Only the System Section's items have a reader so far (status-system.js); the others are none.
// DRAWN_SECTIONS names the Sections with a reader, and sectionsOn those whose reader runs on this
// platform, for statusItems and the Settings popup alike.

import { STATUS_ITEMS, itemShown } from "../domain/status-items.js";
import { readSystem } from "./status-system.js";

// While the window is in front a read every FAST_MS, behind other windows every SLOW_MS
// (CPU and memory change by the second, a glance every few seconds is enough), none while it
// is hidden or minimized.
export const FAST_MS = 5000;
export const SLOW_MS = 30000;
// Older than two slow periods and a tick: the window was hidden, or the reads stopped answering.
export const STALE_MS = 2 * SLOW_MS + FAST_MS;
// A read with no answer this long is given up: Herdr's exec has been seen never to answer.
export const STUCK_MS = 30000;
// How many reads the System popup's charts go back: two minutes while the window is in front.
export const SERIES = 24;
// A tick a little early still reads: timers ring late or early by some hundreds of ms.
const EARLY_MS = 1000;

// The Sections the Status bar draws: an item of any other Section is none, and the Settings popup
// lists only these Sections' items (status-settings-rows.js), so a Section given a reader is added
// here and both follow.
export const DRAWN_SECTIONS = ["system"];

const isMac = (snapshot) => snapshot?.platform === "macos";

// sectionsOn(snapshot) → the Sections of DRAWN_SECTIONS the bar draws on the platform Herdr's
// window() snapshot reports: the System Section's reader runs only on macOS. None with no window.
export const sectionsOn = (snapshot) => DRAWN_SECTIONS.filter((id) => id !== "system" || isMac(snapshot));

// The items the System read gives values for: the table's System Section, by the same ids.
const SYSTEM_IDS = STATUS_ITEMS.filter((item) => item.section === "system").map((item) => item.id);

// The share each chart follows, of a good reading's value.
const CHARTS = { cpu: (value) => value.used, memory: (value) => value.used / value.total };

// keepReading(kept, reading) → what the Status bar keeps after a System read: per item the last
// value read and when, the failure of the last read if it failed, and per chart (CHARTS) the
// shares of the last SERIES good readings, oldest first. kept: the one before, or null.
// reading: readSystem's result, or null for nothing read yet.
export function keepReading(kept, reading) {
  const next = { asked: kept?.asked ?? null, last: { ...kept?.last }, fail: { ...kept?.fail }, series: {} };
  for (const id of Object.keys(CHARTS)) next.series[id] = kept?.series?.[id] ?? [];
  if (!reading) return next;
  next.asked = reading.at;
  for (const id of SYSTEM_IDS) {
    const one = reading[id];
    if (one?.ok) {
      next.last[id] = { value: one.value, at: reading.at };
      delete next.fail[id];
      if (CHARTS[id]) next.series[id] = [...next.series[id], CHARTS[id](one.value)].slice(-SERIES);
    } else next.fail[id] = one?.msg ?? { key: "status.noAnswer", args: { command: id } };
  }
  return next;
}

// readStatus(port, kept) → kept with one System read (one exec).
export async function readStatus(port, kept) {
  return keepReading(kept, await readSystem(port));
}

// statusItems(kept, port) → every item of the table, in its order:
// { id, section, state, value?, msg?, last?, age? }.
export function statusItems(kept, port) {
  const saved = port.settings(), drawn = sectionsOn(port.snapshot()), now = port.now();
  return STATUS_ITEMS.map((item) => {
    const base = { id: item.id, section: item.section };
    if (!itemShown(item, saved) || !drawn.includes(item.section)) return { ...base, state: "none" };
    const last = kept?.last?.[item.id] ?? null, fail = kept?.fail?.[item.id];
    if (fail) return { ...base, state: "failed", msg: fail, last: last?.value ?? null };
    if (!last) return { ...base, state: "none" };
    const age = now - last.at;
    return age > STALE_MS ? { ...base, state: "stale", value: last.value, age } : { ...base, state: "shown", value: last.value };
  });
}

// dueRead(kept, port, busySince) → whether to read now. busySince: when the read still going
// started, or null.
export function dueRead(kept, port, busySince) {
  const snapshot = port.snapshot(), now = port.now();
  if (!snapshot?.visible || !isMac(snapshot)) return false;
  const saved = port.settings();
  if (!STATUS_ITEMS.some((item) => item.section === "system" && itemShown(item, saved))) return false;
  if (busySince !== null && busySince !== undefined && now - busySince < STUCK_MS) return false;
  if (kept?.asked === null || kept?.asked === undefined) return true;
  return now - kept.asked >= (snapshot.active ? FAST_MS : SLOW_MS) - EARLY_MS;
}
