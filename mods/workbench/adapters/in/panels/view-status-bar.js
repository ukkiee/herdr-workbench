// Status bar: one row of Status items along the window, Agent and Git at its left and the
// System Section at its right (props.view "status-bar"). status-read.js decides what each
// item shows and when to read again; status-face.js how it reads on screen; this file only
// draws and keeps the copy's one timer.
//
// The copy reads only while the window shows (window().visible): a timer every FAST_MS asks
// dueRead, which also stretches the reads to SLOW_MS while the window is behind others. One
// read at a time; a read that never answers is given up after STUCK_MS, and its late answer
// is dropped; a read of an agent on another machine gives up sooner, by the copy's clock
// (claude-remote.js). The first read starts from a timer, not from init (firstLook). Each draw notes
// the focus for the Active session (Herdr redraws the bar when it moves) and, when it moved to
// another agent, reads at once.
//
// Moving the focus never empties the bar. A visit starts when the bar sees the focus on another
// target: an agent (its machine and terminal) for the Agent Section, a folder (and its machine)
// for the Git Section. Until the reads the move asks for answer (the agent's, git's and then the
// pull request's; a read that won't be made, as with no agent there or every item of it off, is
// not waited for; the agent's answers when it ends, not when the System read after it does), each Section draws what it drew last on its target (status-held.js, shared by
// every copy), or else what it drew the frame before the move, or nothing on a copy just started;
// those faces have no press and no tooltip. Once all answered, every Section changes in the same
// frame. Past SWAP_MS each changes as its read answers, and one timer redraws the bar then. A
// press opens only what this visit's read found, and checks at the press that the bar still
// follows it: the session (its record or rollout), the repository, the pull request's address. A
// copy that starts draws the last System read from its first frame.
//
// A press on an Agent item opens the Agent popup (view-agent-popup.js) right over it, its left
// edge on the item's as the Agent Section sits at the bar's left end, with the
// record of the Active session it then follows and what the bar shows of it in its props.
// A press on a System item opens the System popup (view-system-popup.js) right over it. The
// popup draws this copy's reads: the System Section's part of what was kept goes with it as it
// opens, and each read after is left in latestKept for the popup to take while it is open.
//
// The Git Section shows what a VCS widget of the copy's own reads (view-vcs-widget.js, the
// copy is its WidgetHost): the repository the focused pane is in, on its machine, read and
// watched as the widget block does, and only while the window shows. status-git.js turns the
// widget's reads into the items' states with the widget's own widgetFace, so the bar and the
// widget say the same. A press on a Git item opens the widget's popup right over the item.
//
// The pr item reads the pull request of the branch the widget shows (status-pr.js), with gh on
// this computer: from a timer, every PR_MS while the window shows, and at once when the
// repository or the branch changes (render sees it). One read at a time. A press on it opens the
// pull request in the browser. What the Git Section drew last is left in latestGitStates, where
// the Settings popup finds why the pr item hides.
//
// An item turned off is not read: no gh while the pr item is off (nor before this copy read the
// choices), no git while every Git item is off.
//
// The settings button at the right end, or a right press anywhere on the bar, opens the
// Settings popup (view-status-settings.js) over it.
//
// Which items show is the person's choice, app-wide (status-settings.js): every copy, in any
// layout, and the popups go by the same module state, read from the settings file when a copy
// starts (from its first timer, before its first read; LAST_LOOK when that read never answers)
// and again whenever a copy saved a choice (CHOICES_EVENT). The account folders the person added
// and removed come from the same file the same way, and reach the Agent Section's read as the
// port's settings().accounts. No read of any Section starts before the choices are read: an item
// turned off runs no command at all.
//
// A row pressed or a folder ticked, unticked or taken off the list in the Settings popup shows at
// once and is saved by the copy that opened the popup (SAVE_EVENT); a folder to add is picked and
// checked by that copy too (FOLDER_EVENT). The popup may close before the save is done, or while
// the system's folder picker is open, and a closed copy runs nothing after its next await.

import { div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, theme, window, settings, focused, agents, spaces, terminals, home, readTextFile, openOverlay, pickFolder } from "herdr";
import { WidgetHost } from "./view-vcs-widget.js";
import { POPUP_WIDTH, POPUP_HEIGHT } from "../dialogs/view-vcs-popup.js";
import { gitStates } from "../../../core/app/status-git.js";
import { readPr, keepPr, prDue, prState, prKey } from "../../../core/app/status-pr.js";
import { systemOpen, runOpening, openFailedNotice } from "../../../core/app/system-open.js";
import { statusPort } from "../../../core/ports/status-port.js";
import { MOD } from "../../../core/ports/mod-name.js";
import { statusItems, readStatus, dueRead, systemKept, ages, sectionsOn, FAST_MS, STUCK_MS } from "../../../core/app/status-read.js";
import { summaryTarget } from "../../../core/app/session-helper.js";
import { noteFocus, activeAgent, machineOf, readsNow, agentValues } from "../../../core/app/status-agent.js";
import { NO_CHOICES, NO_FOLDERS, STATUS_KEY, FOLDERS_KEY, takeSettings, takeFolders, choose, savedWith, withPending, unsent, shownOf, foldersOf, addedFolder } from "../../../core/app/status-settings.js";
import { checkFolder } from "../../../core/app/agent-accounts.js";
import { readAppSettings, changeAppSetting, LEAVE } from "../../out/app-files.js";
import { faceOf, CELLS, TONE_COLORS, SETTINGS_ICON } from "../logic/status-face.js";
import { keepFaces, heldFaces, heldMatch, heldOf, forgetHeld } from "../logic/status-held.js";
import { SYSTEM_POPUP } from "../logic/system-cells.js";
import { SETTINGS_POPUP } from "../logic/status-settings-rows.js";
import { AGENT_POPUP, agentHead, sessionFacts } from "../logic/agent-popup-model.js";
import { popupPress } from "../logic/popup-press.js";
import { pressAbove, zoomOf } from "../logic/ui-size.js";
import { oneTimer, spawnOrUndo, each } from "../logic/later.js";
import { tip, peeking, notify, broadcast } from "../shared/ui.js";
import { STATUS_ITEMS, itemShown } from "../../../core/domain/status-items.js";

// The bar's height, its icons' and its text's size, and a meter cell's size and gap.
export const BAR_HEIGHT = 26;
const ICON = 12, TEXT = 12, CELL_W = 3, CELL_H = 8, CELL_GAP = 2;
// The widest an item's text gets, in px, past which its end is cut with an ellipsis (the
// tooltip keeps it whole): about 33 characters of the bar's monospaced 12 px type, more than a
// common branch name takes and about twice the widest other item's text ("7d 59% · 5h 18%").
const TEXT_MAX = 240;
// A Section's icons in one color of the theme: the Agent Section's magenta and the System
// Section's cyan; the Git Section's branch in the accent.
const SECTION_COLORS = { agent: "ansi5", git: "accent", system: "ansi6" };
export const DIM = 0.5;
// ms after a move: reads still unanswered then are no longer waited for, and each Section changes
// as its own read answers.
export const SWAP_MS = 2000;
// ms after the bar starts: a first read still unanswered then is made again once.
const FIRST_LOOK = 6000;
// ms after the bar starts: choices still unread then (neither read answered) are waited for no
// longer, and the bar reads by the choices the module holds; an answer after that is still taken.
const LAST_LOOK = 2 * FIRST_LOOK;

// The bus event that tells every copy the choices were saved: they read them again.
export const CHOICES_EVENT = "status-choices";
// The bus event that asks the copy of the bar whose bus id is `owner` to save the presses.
export const SAVE_EVENT = "status-save";
// The bus event that asks the copy of the bar whose bus id is `owner` to pick a folder to add.
export const FOLDER_EVENT = "status-add-folder";

// Module state: the copies share the module.
// The choices last read from the settings file or written to it, and the reason they couldn't
// be read (status-settings.js takeSettings).
let chosen = NO_CHOICES;
// The account folders added and removed last read or written, and the reason values were left
// out (status-settings.js takeFolders).
let folders = NO_FOLDERS;
// The Settings popup's presses not saved yet, the last per item ({ [id]: boolean }), and its
// folder changes not saved yet, in the order made (each (folders) → folders, status-settings.js
// withFolder and the rest): shown over what was read until saved, dropped when their save fails.
let pending = {};
let folderChanges = [];
// When the save going started, or null: one save at a time; one going longer than STUCK_MS (its
// copy closed while it waited) no longer holds the next.
let savingSince = null;
// Why the last save of the choices failed ({ msg, err }, for sentence), or null; the folders'
// last note ({ key, args } for a folder refused, { failed: { msg, err } } for a save), or null.
// Each is kept until a Settings popup has shown it and closed (forgetFailure), so one that comes
// after its popup closed is told the next time one opens; a save that succeeds forgets its own.
let failure = null;
let folderNote = null;
// What the port's settings() gives: the choices, with the folders under "accounts" when there
// are any, the changes not saved over both. Made again only when one changes: the bar's draws
// read it.
let saved = null;
const foldersShown = () => folderChanges.reduce((list, change) => change(list) ?? null, folders.folders);
const settle = () => {
  const choices = withPending(chosen.choices, pending), list = foldersShown();
  saved = list ? { ...choices, accounts: list } : choices;
};
// Counts the reads of the settings file as they are asked (asked), and the newest one taken
// (taken): an answer is dropped only when a newer one was taken before it, never because a newer
// read was only asked. A save that wrote counts as a read asked and taken when it is done. A read
// that failed takes nothing, so it drops nothing either.
let asked = 0, taken = 0;

// statusChoices() → { choices, reason }, what every copy goes by now.
export const statusChoices = () => ({ choices: withPending(chosen.choices, pending), reason: chosen.reason });
// statusFolders() → { folders, reason }, the account folders every copy goes by now.
export const statusFolders = () => ({ folders: foldersShown(), reason: folders.reason });
// saveFailure() → why the last save of the choices failed, or null; folderNotice() → the
// folders' last note, or null.
export const saveFailure = () => failure;
export const folderNotice = () => folderNote;
// forgetFailure(shown): a Settings popup that showed `shown` ({ failure, note }, saveFailure's and
// folderNotice's) closed: each is forgotten, unless a newer one came since.
export function forgetFailure(shown) {
  if (shown?.failure && failure === shown.failure) failure = null;
  if (shown?.note && folderNote === shown.note) folderNote = null;
}

// takeRead(read, turn): takes what the read numbered `turn` found (a failed read keeps what was
// taken before), unless a newer one was taken.
function takeRead(read, turn) {
  if (turn < taken) return;
  if (read.state !== "error") taken = turn;
  chosen = takeSettings(read, chosen);
  folders = takeFolders(read, folders);
  settle();
}

// loadChoices() → reads the settings file and takes what it holds.
export async function loadChoices() {
  const turn = ++asked;
  takeRead(await readAppSettings(), turn);
}

// pickChoice(id, on): a press of the Settings popup, shown at once; a copy of the bar saves it
// (saveChoices) when told by SAVE_EVENT.
export function pickChoice(id, on) {
  pending = choose(pending, id, on);
  failure = null;
  settle();
}

// pickFolders(change): a change of the account folders ((folders) → folders), shown at once and
// saved as pickChoice's presses.
export function pickFolders(change) {
  folderChanges = [...folderChanges, change];
  folderNote = null;
  settle();
}

const unsaved = () => Object.keys(pending).length > 0 || folderChanges.length > 0;

// saveChoices(cx): saves the presses and folder changes not saved yet, in the order they came,
// each over what the file holds then; then tells every copy (CHOICES_EVENT). A save that fails
// drops what it sent and reads the file again; when that read fails too, what was last read or
// written stays. The host refusing the task leaves no save marked as going.
//
// A save going longer than STUCK_MS may still answer after the next one started. It is no longer
// the one going (mine), so it writes nothing more (each try of changeAppSetting asks again) and
// takes nothing of its answer. A write of it already on its way can still land after the newer
// save's; then what it sent is saved again as it shows now (restate), so the last change is what
// the file keeps.
function saveChoices(cx) {
  if (!unsaved()) return;
  const since = Date.now();
  if (savingSince !== null && since - savingSince < STUCK_MS) return;
  savingSince = since;
  const mine = () => savingSince === since;
  spawnOrUndo(cx, () => { savingSince = null; }, async (cx) => {
    while (mine() && unsaved()) {
      if (Object.keys(pending).length) await saveItems(cx, mine);
      else await saveFolders(cx, mine);
    }
    if (!mine()) return;
    savingSince = null;
    broadcast({ type: CHOICES_EVENT });
    cx.notify();
  });
}

// restate(cx, put): put() queues again what a save no longer going wrote; a refused task leaves it
// to the next tick's save.
function restate(cx, put) {
  put();
  settle();
  each(() => saveChoices(cx));
}

// A failed save's reason is set only while the save is still the one going: a save given up
// (no longer mine) leaves the reasons to the save after it.
async function saveItems(cx, mine) {
  const sent = pending;
  let written = null;
  const r = await changeAppSetting(STATUS_KEY, (saved) => { written = mine() ? savedWith(saved, sent) : null; return written ?? LEAVE; });
  if (!mine()) {
    if (r.ok) restate(cx, () => { pending = { ...shownOf(statusChoices().choices, Object.keys(sent)), ...pending }; });
    return;
  }
  pending = unsent(pending, sent);
  if (r.ok) { taken = ++asked; chosen = { choices: written, reason: null }; failure = null; settle(); return; }
  const turn = ++asked;
  const read = await readAppSettings();
  takeRead(read, turn);
  if (!mine()) return;
  failure = r.left
    ? { msg: { key: "status.settings.keyLeft", args: { file: read.file, key: STATUS_KEY } }, err: `${STATUS_KEY} in ${read.file} isn't an object of item names, so the file was left as it is.` }
    : { msg: r.msg ?? null, err: r.err };
}

// A FOLDERS_KEY that isn't an object (a hand edit gone wrong) is left as it is, as a broken
// STATUS_KEY is: writing the changes over it would drop what the person wrote there.
// The changes sent leave folderChanges by identity: a restate may have put one change in place
// of every change while this save was going.
async function saveFolders(cx, mine) {
  const sent = folderChanges;
  let written = null;
  const r = await changeAppSetting(FOLDERS_KEY, (saved) => {
    if (!mine()) return LEAVE;
    const before = saved === undefined ? { folders: null } : foldersOf(saved);
    if (!before) return LEAVE;
    written = sent.reduce((list, change) => change(list) ?? null, before.folders);
    return written ?? undefined;
  });
  if (!mine()) {
    // The whole list as it shows, as one change: the changes are made one over another, so a
    // part of them can't be saved again alone.
    if (r.ok) restate(cx, () => { const shown = foldersShown(); folderChanges = [() => shown]; });
    return;
  }
  folderChanges = folderChanges.filter((change) => !sent.includes(change));
  if (r.ok) { taken = ++asked; folders = { folders: written, reason: null }; if (savedNote(folderNote)) folderNote = null; settle(); return; }
  const turn = ++asked;
  const read = await readAppSettings();
  takeRead(read, turn);
  if (!mine()) return;
  folderNote = r.left ? { key: "status.folders.keyLeft", args: { file: read.file, key: FOLDERS_KEY } } : { failed: { msg: r.msg ?? null, err: r.err } };
}

// Whether a folders' note is a save's (failed, or the key left as it is), not a folder refused.
const savedNote = (note) => Boolean(note?.failed) || note?.key === "status.folders.keyLeft";

// terminals() is read only when a read asks for a pid: a draw that read it would be redrawn on
// every terminal's change.
const workspace = () => ({ focused: focused(), agents: agents(), spaces: spaces(), get terminals() { return terminals(); } });

// The System Section's readers alone. The bar adds the Agent Section's (readFile, workspace, home).
const SYSTEM_PORT = { snapshot: window, exec, readFile: null, now: Date.now, settings: () => saved };
// statusHere() → the port the popups draw their items with: without workspace no Agent item
// has a state, so the popups' draws never read Herdr's focus or agents.
export const statusHere = () => statusPort(SYSTEM_PORT);

// The System Section's part of the last read any Status bar copy kept (systemKept), or null. Module
// state: the copies share the module, and a copy that starts draws it from its first frame.
let latest = null;
export const latestKept = () => latest;
// forgetStatusMemory(): what the copies kept is dropped, so the next copy starts as the first one
// does (for tests).
export function forgetStatusMemory() {
  latest = null;
  forgetHeld();
}
// The Git Section's states any copy drew last (gitItems), or null: the Settings popup's reason
// lines come from them.
let latestGit = null;
export const latestGitStates = () => latestGit;

// Whether one of the items is on, by the choices every copy goes by: an item turned off is not read.
const anyShown = (ids) => STATUS_ITEMS.some((item) => ids.includes(item.id) && itemShown(item, saved));
const GIT_IDS = STATUS_ITEMS.filter((item) => item.section === "git").map((item) => item.id);
const AGENT_IDS = STATUS_ITEMS.filter((item) => item.section === "agent").map((item) => item.id);

// spotAbove(e, size, edge) → where a popup of size ({ width, height }, layout px) opens over the
// press e, at Herdr's zoom (ui-size.js pressAbove): every popup the bar opens takes its spot here.
const spotAbove = (e, size, edge) => pressAbove(e, { width: size.width, height: size.height, edge, zoom: zoomOf(settings()) });

// sessionOf(state) → what a press on the Agent items may open, for an agent read state: its
// terminal, program, kind, machine, process and record (a Codex rollout's too, which summaryTarget
// doesn't name; the process, as one session can go on in another, resumed under a new pid), or for
// an agent whose records aren't read, or an agent found from its terminal with no record told yet (waiting), its
// terminal, program and process alone (the popup says so); null with no session found, or with the
// read failing, as a failed read keeps the session read before.
const sessionOf = (state) => ((state?.session || state?.unread || state?.waiting) && !state.fail
  ? JSON.stringify([state.address, state.program, state.kind, state.machine ?? null, state.pid ?? null, state.session?.path ?? null, state.session?.id ?? null]) : null);
// readAgain(kept) → kept with its agent read due at once (status-read.js dueRead): what it holds was
// read on a visit before.
const readAgain = (kept) => (kept.agent ? { ...kept, agent: { ...kept.agent, at: null } } : kept);
const sameRepo = (a, b) => Boolean(a && b) && a.root === b.root && (a.on ?? null) === (b.on ?? null);
const prUrl = (state) => (state.value ?? state.last)?.url ?? null;

const popupKey = (view) => `${view}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export default class StatusBar extends WidgetHost {
  init(_props, cx) {
    // this.wait: the copy's clock (main.js), the deadline of a read on another machine.
    this.port = statusPort({ ...SYSTEM_PORT, readFile: readTextFile, workspace, home, wait: this.wait ?? null });
    // Whether a press that opens a popup opens it or is the one closing it: one for both popups,
    // so the press that closes either opens neither.
    this.presses = popupPress();
    // No Section reads before the choices are: an item turned off runs no command at all.
    this.choicesRead = false;
    this.kept = systemKept(latest);
    this.busySince = null;
    // A visit lasts while the bar sees the focus on one target: the Agent Section's (its machine and
    // terminal, null with no Active session) or the Git Section's (the folder and machine, null with
    // no folder). Each new one counts up (id). agentSeen, prSeen: the visit a read answered on.
    // session: what a press on the Agent items may open (sessionOf).
    // since: when the visit began; held: the faces drawn until its read shows, own: whether those are
    // the ones kept for its target rather than the frame before's (heldFor); heldPr: the pull request
    // key the pr face among those was kept for (status-held.js heldMatch), or null; shown, prShown: its
    // read (the pull request's) shows, for the rest of the visit (shownParts).
    // drawn: each Section's faces of the last frame, held by the next visit that has none kept.
    this.drawn = { agent: [], git: [] };
    this.agentVisit = { key: undefined, id: 0, since: 0, held: [], own: false, shown: false };
    this.agentSeen = -1;
    this.session = null;
    this.gitVisit = { key: undefined, id: 0, since: 0, held: [], own: false, heldPr: null, shown: false, prShown: false };
    this.swapSoon = oneTimer();
    this.prSeen = -1;
    this.asks = 0;
    // The newest read (by its ask) that started before a press found the terminal running another
    // process: what such a read answers leaves the agent due again, so the read the press asked for
    // runs once it ends rather than FAST_MS later.
    this.staleAsk = 0;
    this.soon = oneTimer();
    this.answered = false;
    this.picking = false; // the system's folder picker is open (addFolder)
    cx.timer.after(0, (cx) => this.readChoices(cx));
    cx.timer.after(FIRST_LOOK, (cx) => this.firstLook(cx));
    cx.timer.after(LAST_LOOK, (cx) => this.lastLook(cx));
    cx.timer.every(FAST_MS, (cx) => this.tick(cx));
    this.gitKept = null; // { key, last }: what status-git.js kept of the widget's folder and repository (gitItems)
    this.pr = null; // what status-pr.js keepPr kept of the pr item's reads
    this.prBusy = null; // when the pr read going started, or null
    this.prAsks = 0;
    this.prSoon = oneTimer();
    // A Git Section turned off reads nothing, by the choices every copy goes by, and nothing is
    // read before this copy read them.
    this.hostWidget(cx, { quiet: () => peeking() || !this.port.snapshot()?.visible || !this.choicesRead || !anyShown(GIT_IDS) });
  }

  // The VCS widget's popup right over the Git item pressed, its left edge on the item's.
  popupAt(e) { return spotAbove(e, { width: POPUP_WIDTH, height: POPUP_HEIGHT }, "left"); }

  // The Git Section's states from the widget's last read. What a failed read keeps is the
  // repository's as found from that folder on that machine: another folder, or another repository
  // found from the same one, starts without it.
  gitItems() {
    const widget = this.widget;
    const key = JSON.stringify([widget.context, widget.repo?.root ?? null]);
    const kept = this.gitKept?.key === key ? this.gitKept.last : null;
    const { states, last } = gitStates(widget.heads, widget.op, kept);
    this.gitKept = { key, last };
    latestGit = { ...states, pr: prState(this.pr, prKey(widget)) };
    return latestGit;
  }

  // The Agent Section's target now: its machine and terminal, or null with no Active session.
  agentKeyNow() {
    const agent = activeAgent(this.kept, this.port);
    return agent ? JSON.stringify([machineOf(this.port, agent), agent.address]) : null;
  }

  // A move of the focus to another agent starts a visit: nothing read before counts for it, and its
  // agent is read at once.
  noteAgentVisit() {
    const key = this.agentKeyNow();
    if (key === this.agentVisit.key) return;
    this.agentVisit = { key, id: this.agentVisit.id + 1, since: this.port.now(), ...this.heldFor("agent", key), shown: false };
    this.session = null;
    this.kept = readAgain(this.kept);
  }

  // heldFor(kind, key) → { held, own }: what a visit to the target named key draws until its read
  // shows, the faces kept for it (own), else those the Section drew the frame before.
  heldFor(kind, key) {
    const kept = key === null ? null : heldFaces(kind, key);
    return { held: kept ?? heldOf(this.drawn[kind]), own: kept !== null };
  }

  // Whether the Agent Section's read answered: a read answered on this visit, still the focus's.
  agentLive() {
    return this.agentVisit.key !== null && this.agentSeen === this.agentVisit.id && this.agentKeyNow() === this.agentVisit.key;
  }

  // The Git Section's target now: the folder and machine the widget is to follow, or null.
  gitKeyNow() {
    const at = this.where();
    return at.folder ? this.widget.contextKey(at) : null;
  }

  // Every visit after the copy's first one starts with the widget letting its folder go
  // (VcsWidget.leave): back on a folder before the widget took the move away up, it never left it,
  // and a repository may have been made in it meanwhile. So whatever reads next, the widget's catchUp
  // or a poll or a `changed`, finds the repository again, and a read started before is dropped.
  // The first visit counts every read of the widget's folder: the widget may read it before the
  // bar's first frame.
  noteGitVisit(cx) {
    const key = this.gitKeyNow();
    if (key === this.gitVisit.key) return;
    if (this.gitVisit.key !== undefined) this.widget.leave();
    if (cx) this.widget.catchUp(cx);
    this.gitVisit = { key, id: this.gitVisit.id + 1,
      since: this.port.now(), ...this.heldFor("git", key), heldPr: key === null ? null : heldMatch("git", key), shown: false, prShown: false };
    // The pull request too is read at once (status-pr.js prDue), and drawn only once that answers.
    if (this.pr) this.pr = { ...this.pr, at: null };
  }

  // Whether the Git Section draws the widget's read: it follows the visit's folder, and a read it
  // started since it took that folder up answered (noteGitVisit).
  gitLive() {
    const visit = this.gitVisit, widget = this.widget;
    return visit.key !== null && this.gitKeyNow() === visit.key && widget.context === visit.key && !widget.recalled && widget.answer > widget.since;
  }

  prLive() { return this.gitLive() && this.prSeen === this.gitVisit.id; }

  // What pr reads belong to: the widget's repository and branch, only while the Git Section draws
  // the widget's read of this visit (gitLive).
  prKeyNow() { return this.gitLive() ? prKey(this.widget) : null; }

  // Whether the pull request is due a read (status-pr.js prDue): only while the window shows and
  // the pr item is on, once this copy read the choices.
  prWanted(key, busySince) {
    return Boolean(key) && this.port.snapshot()?.visible && this.choicesRead && anyShown(["pr"]) && prDue(this.pr, key, this.port.now(), busySince);
  }

  // Reads the pull request when due (prWanted). A read for a key the widget has left since is
  // kept for that key: the next tick reads the new one.
  prTick(cx) {
    this.noteGitVisit(cx);
    const key = this.prKeyNow(), repo = this.widget.repo, now = this.port.now();
    if (!repo || !this.prWanted(key, this.prBusy)) return;
    const ask = ++this.prAsks, visit = this.gitVisit.id;
    this.prBusy = now;
    spawnOrUndo(cx, () => { this.prBusy = null; }, async (cx) => {
      const result = await readPr({ exec: this.port.exec, git: repo.git, root: repo.root }, this.pr?.accounts ?? null);
      if (ask !== this.prAsks) return;
      this.prBusy = null;
      this.pr = keepPr(this.pr, key, result, this.port.now());
      // An answer for a visit before, or another branch since, is kept but read again at once.
      if (visit === this.gitVisit.id && key === this.prKeyNow()) this.prSeen = visit;
      else this.pr = { ...this.pr, at: null };
      cx.notify();
    });
  }

  // e: the press on the pr item; opens the pull request it shows in the browser, in the click
  // (cx.open_url wants it there), and says so when that fails. drawn: the address the item was
  // drawn with; nothing opens once the bar's pull request is another (another folder, branch or read).
  openPr(_e, cx, drawn) {
    const url = this.prLive() ? prUrl(prState(this.pr, this.prKeyNow())) : null;
    const way = url && url === drawn ? systemOpen("address", url, this.port.snapshot()?.platform ?? null) : null;
    if (!way) return;
    runOpening(way, { exec: this.port.exec, openUrl: (address) => cx.open_url(address) }).then((result) => {
      if (!result.ok) notify(openFailedNotice("address", result, this.t), this.t);
    });
  }

  // A read started straight from init, when the layout is switched back to, has been seen to
  // get no answer at all (docs/herdr-mod-platform.md), and while it counts as going (STUCK_MS)
  // no other read starts. So the first read starts from a timer, and one still unanswered at
  // FIRST_LOOK, before any answer, is given up and made again once; so is the first read of the
  // choices.
  firstLook(cx) {
    if (!this.choicesRead) this.readChoices(cx);
    if (this.answered || this.busySince === null) return;
    this.busySince = null;
    this.tick(cx);
  }

  // The choices answered neither read: read by the choices the module holds (the defaults, or
  // what another copy read) rather than never.
  lastLook(cx) {
    if (this.choicesRead) return;
    this.choicesRead = true;
    this.startReads(cx);
    cx.notify();
  }

  // Reads when due (the pr item's read too); else draws again while a value on screen changes
  // with time (status-read.js ages), so one read too long ago turns stale and an age goes on.
  // With none (every such item off or hidden) nothing changes on screen, so nothing is drawn.
  tick(cx) {
    // Presses whose save the copy that opened the popup never started (it closed first).
    saveChoices(cx);
    if (!this.choicesRead) return;
    this.prTick(cx);
    if (!dueRead(this.kept, this.port, this.busySince)) {
      if (this.port.snapshot()?.visible && ages(statusItems(this.kept, this.port))) cx.notify();
      return;
    }
    const ask = ++this.asks;
    this.busySince = this.port.now();
    this.noteAgentVisit();
    const visit = this.agentVisit.id, before = this.kept.agent, sampled = this.kept.asked;
    const take = (kept) => {
      // The focus noted by draws during the read is newer than the one the read started from.
      let next = { ...kept, memory: this.kept.memory };
      // readAgent answers a new state each time it reads: the same one means no agent read now. One
      // that answers on a later visit is that visit's to read again.
      if (visit !== this.agentVisit.id) next = readAgain(next);
      else if (kept.agent && kept.agent !== before) {
        this.agentSeen = visit;
        this.session = sessionOf(kept.agent);
      }
      if (ask <= this.staleAsk) next = readAgain(next);
      this.kept = next;
    };
    spawnOrUndo(cx, () => { this.busySince = null; }, async (cx) => {
      // The agent's read shows as soon as it answers: the System read after it doesn't hold it back.
      const kept = await readStatus(this.port, this.kept, (read) => { if (ask === this.asks) { take(read); cx.notify(); } });
      if (ask !== this.asks) return;
      take(kept);
      // Shared only when this read sampled the System Section (keepReading stamps asked) and no copy
      // shared a newer sample since.
      if (kept.asked !== sampled && (latest?.asked ?? -Infinity) <= kept.asked) latest = systemKept(kept);
      this.busySince = null;
      this.answered = true;
      cx.notify();
    });
  }

  // Reads the choices; the first time, then each Section if due.
  readChoices(cx) {
    cx.spawn(async (cx) => {
      await loadChoices();
      const first = !this.choicesRead;
      this.choicesRead = true;
      if (first) this.startReads(cx);
      cx.notify();
    });
  }

  // The choices are known (or no longer waited for): each Section's first read, and the Git
  // Section's reads held until now (hostWidget's quiet) taken up from a 0 ms timer.
  startReads(cx) {
    this.tick(cx);
    this.peek.hold(cx);
  }

  // A folder to add, asked by the Settings popup this copy opened: picked with the system's
  // picker and checked here, as the popup may close while the picker is open. One picker at a
  // time per copy. The outcome reaches the popup through folderNotice and CHOICES_EVENT.
  addFolder(cx) {
    if (this.picking) return;
    this.picking = true;
    folderNote = null;
    spawnOrUndo(cx, () => { this.picking = false; }, async (cx) => {
      let picked = null;
      try {
        picked = await pickFolder({ prompt: this.t("status.folders.pick") });
      } catch (error) {
        folderNote = { key: "status.folders.pickFailed", args: { detail: String(error?.message ?? error) } };
      }
      const checked = picked ? await checkFolder(this.port, home(), statusFolders().folders, picked) : null;
      this.picking = false;
      const outcome = checked?.ok ? checked.outcome : null;
      if (checked && !checked.ok) folderNote = { key: checked.msg.key, args: checked.msg.args ?? {} };
      else if (outcome?.key === "noRecords") folderNote = { key: "status.folders.refusedNoRecords", args: { path: picked } };
      else if (outcome?.key === "same") folderNote = { key: "status.folders.refusedSame", args: { path: picked, other: outcome.other } };
      else if (outcome) {
        pickFolders((list) => addedFolder(list, picked));
        saveChoices(cx);
        return;
      }
      if (folderNote) broadcast({ type: CHOICES_EVENT });
    });
  }

  // Another copy saved the choices: read them again. A Settings popup this copy opened was
  // pressed: save the presses, or pick a folder to add. Any other event is the VCS widget's
  // (WidgetHost), a repository's `changed` among them; the bar's own never reach it.
  event(e, cx) {
    if (e?.type === CHOICES_EVENT) this.readChoices(cx);
    else if (e?.type === SAVE_EVENT) { if (e.owner === this.bus?.id) saveChoices(cx); }
    else if (e?.type === FOLDER_EVENT) { if (e.owner === this.bus?.id) this.addFolder(cx); }
    else super.event(e, cx);
  }

  // e: the press that opens the popup. size: SYSTEM_POPUP, AGENT_POPUP or SETTINGS_POPUP. edge:
  // pressAbove's. The popup answers its key when it closes (view-system-popup.js,
  // view-agent-popup.js, view-status-settings.js).
  openPopup(e, size, props, edge) {
    if (!this.presses.opens()) return;
    const key = popupKey(props.view), answer = this.bus.wait(key), shown = this.presses.opened();
    const at = spotAbove(e, size, edge);
    openOverlay({ mod: MOD, kind: "popup", ...size, ...(at ? { at } : {}), props: { ...props, key, lang: this.lang } });
    answer.finally(() => this.presses.closed(shown));
  }

  // shownParts(cx, live) → { agent, git, pr }: which of the visits' reads show, live being which
  // answered. A read not shown yet shows once every read the visits wait for answered, or once
  // SWAP_MS passed since its visit began and it answered; from then on it shows for the rest of
  // the visit. A read waited for is one that will be made: a target, an item of it on, the window
  // showing. While one waits, one timer redraws the bar when SWAP_MS is up.
  shownParts(cx, live) {
    const agent = this.agentVisit, git = this.gitVisit, now = this.port.now();
    const visible = Boolean(this.port.snapshot()?.visible);
    const ready = {
      agent: live.agent || !(agent.key !== null && visible && anyShown(AGENT_IDS)),
      git: live.git || !(git.key !== null && visible && anyShown(GIT_IDS)),
      pr: live.pr || !(Boolean(this.prKeyNow()) && visible && anyShown(["pr"])),
    };
    const parts = [[agent, "shown", "agent"], [git, "shown", "git"], [git, "prShown", "pr"]];
    const all = parts.every(([visit, flag, part]) => visit[flag] || ready[part]);
    let wait = Infinity;
    for (const [visit, flag, part] of parts) {
      if (visit[flag]) continue;
      const left = visit.since + SWAP_MS - now;
      if (ready[part] && (all || left <= 0)) visit[flag] = true;
      else if (left > 0) wait = Math.min(wait, left);
    }
    if (wait < Infinity) this.swapSoon.after(cx, wait, (cx) => cx.notify());
    return { agent: agent.shown, git: git.shown, pr: git.prShown };
  }

  // drawnFaces(read, live) → the faces to draw ({ section, face }): a Section's read faces once
  // they show (live, from shownParts: whether each read answered and shows), kept for the visits to
  // come, else what its visit holds, inert. The pull request may show after the Git items: until
  // it does, the one kept for the folder shows if it was kept for the repository and branch this
  // visit's read found, and none when the visit holds the frame before's, which is another folder's,
  // or when this visit's read found no repository or another branch. The System Section's
  // are always the read's.
  drawnFaces(read, live) {
    const of = (section) => read.filter((one) => one.section === section).map((one) => one.face);
    const saved = this.port.settings(), sections = sectionsOn(this.port.snapshot());
    const on = (section) => (sections.includes(section) ? STATUS_ITEMS.filter((item) => item.section === section && itemShown(item, saved)).map((item) => item.id) : []);
    const held = (visit, section) => { const ids = on(section); return visit.held.filter((face) => ids.includes(face.id)); };
    const agentKey = this.agentVisit.key, gitKey = this.gitVisit.key;
    let agent = of("agent"), git = of("git");
    if (!(live.agent || (this.agentVisit.shown && agentKey === null))) agent = held(this.agentVisit, "agent");
    else if (agentKey !== null) keepFaces("agent", agentKey, agent);
    if (!(live.git || (this.gitVisit.shown && gitKey === null))) git = held(this.gitVisit, "git");
    // No folder: nothing, though the widget may still hold the folder before until its timer.
    else if (gitKey === null) git = [];
    else {
      // The pull request kept for the folder sits only beside the repository and branch it was kept
      // for, as this visit's read found them: a branch changed meanwhile leaves the place empty.
      const visit = this.gitVisit, nowPr = prKey(this.widget);
      const keptPr = visit.own && visit.heldPr !== null && visit.heldPr === nowPr ? held(visit, "git").filter((face) => face.id === "pr") : [];
      if (!live.pr) git = [...git.filter((face) => face.id !== "pr"), ...keptPr];
      // The pull request key goes with the folder's faces: a kept pull request shows only beside the
      // same repository and branch.
      keepFaces("git", gitKey, git, live.pr ? nowPr : keptPr.length ? visit.heldPr : null);
    }
    this.drawn = { agent, git };
    const tag = (section) => (face) => ({ section, face });
    return [...agent.map(tag("agent")), ...git.map(tag("git")), ...read.filter((one) => one.section === "system")];
  }

  render(cx) {
    // Another folder to follow, taken up in a timer (render may start no work): after the visit is
    // noted, which may have the widget let its folder go.
    this.noteGitVisit(cx);
    this.widget.catchUp(cx);
    const t = theme();
    this.kept = noteFocus(this.kept, this.port);
    this.noteAgentVisit();
    if (this.choicesRead && this.busySince === null && dueRead(this.kept, this.port, null)) this.soon.after(cx, 0, (cx) => this.tick(cx));
    if (this.prBusy === null && this.prWanted(this.prKeyNow(), null)) this.prSoon.after(cx, 0, (cx) => this.prTick(cx));
    const items = statusItems(this.kept, this.port, this.gitItems());
    const read = items.map((item) => ({ section: item.section, face: faceOf(item, this.t) })).filter((one) => one.face);
    const answered = { agent: this.agentLive(), git: this.gitLive() };
    answered.pr = answered.git && this.prSeen === this.gitVisit.id;
    const shown = this.shownParts(cx, answered);
    const agentLive = shown.agent && answered.agent, gitLive = shown.git && answered.git, prLive = gitLive && shown.pr && answered.pr;
    const faces = this.drawnFaces(read, { agent: agentLive, git: gitLive, pr: prLive });
    // What each press was drawn on, checked again at the press: a read or a move of the focus may
    // come between the frame and the press.
    const session = agentLive ? this.session : null, repo = gitLive ? this.widget.writeRepo() : null;
    const url = prLive ? prUrl(prState(this.pr, prKey(this.widget))) : null;
    const head = agentHead(items);
    return statusBarElement(t, faces, settings()?.font_family, {
      system: (e) => this.openPopup(e, SYSTEM_POPUP, { view: "system-popup", kept: systemKept(this.kept) }),
      agent: session ? this.agentPress(session, head, "session") : null,
      // The usage limits open on the Accounts tab, where each account's limits are laid out.
      limits: session ? this.agentPress(session, head, "accounts") : null,
      git: repo ? (e, cx) => { if (this.gitLive() && sameRepo(this.widget.writeRepo(), repo)) this.widget.press(e, cx); } : null,
      pr: (e, cx) => this.openPr(e, cx, url),
    }, {
      press: (e, edge) => this.openPopup(e, SETTINGS_POPUP, { view: "status-settings", owner: this.bus?.id ?? null }, edge),
      tip: this.t("status.settings.open"),
    });
  }

  // agentPress(session, head, tab) → what a press on an Agent item drawn on session does: opens the
  // Agent popup on tab (agent-popup-model.js AGENT_TABS) for that session.
  agentPress(session, head, tab) {
    return (e, cx) => {
      // The read held, not the Active session's (status-read.js activeState): a read of another
      // program than the terminal runs now is still the one drawn, and the check below finds it.
      const state = this.kept.agent;
      if (!this.agentLive() || this.session !== session || sessionOf(state) !== session) return;
      // The terminal runs another process than the read saw (another pid, or Codex in place of
      // Claude Code) with its address the same: that session is no longer the agent's, so
      // nothing opens and the agent is read again at once.
      const agent = activeAgent(this.kept, this.port);
      if (!readsNow(state, agent, this.port)) {
        this.kept = readAgain(this.kept);
        this.staleAsk = this.asks;
        this.soon.after(cx, 0, (cx) => this.tick(cx));
        return;
      }
      // The window, the compaction point and the cache's lifetime of the same read, whichever items
      // the bar shows: This session draws them beside the summary (agent-popup-model.js sessionFacts).
      const facts = sessionFacts(agentValues(state, agent, this.port.now()), state.at);
      this.openPopup(e, AGENT_POPUP, { view: "agent-popup", tab, target: summaryTarget(state, agent.program?.name ?? null), head, facts }, "left");
    };
  }
}

// The bar for the faces to draw ({ section, face }, in the table's order), the settings button
// at its right end. A zone with no face takes no room: the System Section keeps the right end.
// open: what a press does, by item id or else by Section ({ system(e), agent(e), limits(e, cx),
// git(e, cx), pr(e, cx) }); an item with neither has no press. settings: { press(e, edge), tip }, what a press
// on the settings button or a right press on the bar does (edge "press" for the right press: the
// bar is the element pressed, so the popup goes at the press) and the button's tooltip; without it
// the button is drawn but does nothing.
export function statusBarElement(t, faces, font, open, settings) {
  const left = faces.filter((one) => one.section !== "system");
  const right = faces.filter((one) => one.section === "system");
  return h_flex().id("status-bar").w_full().h(BAR_HEIGHT).min_w(0).px(8).gap(12).items_center().overflow_hidden()
    .bg(t.chrome).text_color(t.muted).text_size(TEXT)
    .when(Boolean(settings?.press), (el) => el.on_mouse_down("right", (e, cx) => { cx.stop_propagation(); settings.press(e, "press"); }))
    .when(left.length > 0, (el) => el.child(zone(t, "status-left", left, font, open, true)))
    .child(div().flex_1())
    .when(right.length > 0, (el) => el.child(zone(t, "status-right", right, font, open)))
    .child(settingsButton(t, settings));
}

// The items and the settings button fill the bar's height: pressAbove puts a popup over the top of
// the element pressed, and only an element as tall as the bar has the bar's top as its own.
function settingsButton(t, settings) {
  const el = h_flex().id("status-settings").flex_none().h_full().items_center()
    .child(svg(SETTINGS_ICON).size(ICON).flex_none().text_color(t.muted))
    .when(Boolean(settings?.press), (el) => el.cursor_pointer().on_mouse_down("left", (e, cx) => { cx.stop_propagation(); settings.press(e); }));
  return tip(el, settings?.tip, "status-settings");
}

// shrink: the zone gives way when the bar is too narrow for every item, its items cut at its
// right edge, so the zones and the button after it keep their width.
function zone(t, id, faces, font, open, shrink = false) {
  const el = h_flex().id(id);
  return (shrink ? el.flex_shrink(1).min_w(0).overflow_hidden() : el.flex_none()).h_full().gap(10).items_center()
    .children(faces.map((one) => itemElement(t, one.section, one.face, font, open?.[one.face.id] ?? open?.[one.section])));
}

function itemElement(t, section, face, font, press) {
  const tint = t[face.iconColor ?? SECTION_COLORS[section]] ?? t.muted;
  // A warning with no cell lit (memory pressure with no swap used) shows in the value's color:
  // lit cells would draw swap that isn't used.
  const value = face.tone && face.cells === 0 ? t[TONE_COLORS[face.tone]] ?? t.foreground : t.foreground;
  const text = (words) => div().flex_none().max_w(TEXT_MAX).truncate().text_color(value).font_family(font ?? "JetBrains Mono").child(words);
  const icon = (path) => svg(path).size(ICON).flex_none().text_color(tint);
  let el = h_flex().id(`status-item-${face.id}`).flex_none().h_full().gap(4).items_center()
    .when(face.dim, (el) => el.opacity(DIM))
    .when(Boolean(press) && !face.inert, (el) => el.cursor_pointer().on_mouse_down("left", (e, cx) => { cx.stop_propagation(); press(e, cx); }));
  if (face.parts) {
    for (const part of face.parts) el = el.child(icon(part.icon)).child(text(part.text));
  } else {
    el = el.child(face.image ? image(face.icon).size(ICON).flex_none() : icon(face.icon)).when(face.cells !== null, (el) => el.child(meter(t, face))).child(text(face.text))
      .when(Boolean(face.badge), (el) => el.child(svg(face.badge.icon).size(ICON).flex_none().text_color(t[face.badge.color] ?? t.muted)));
  }
  return tip(el, face.tip, `status-item-${face.id}`);
}

// CELLS cells, the first face.cells of them lit in the item's warning color or the accent.
function meter(t, face) {
  const lit = t[TONE_COLORS[face.tone]] ?? t.accent;
  const cells = [];
  for (let i = 0; i < CELLS; i++) cells.push(div().w(CELL_W).h(CELL_H).rounded(1).bg(i < face.cells ? lit : t.border));
  return h_flex().flex_none().gap(CELL_GAP).items_center().children(cells);
}