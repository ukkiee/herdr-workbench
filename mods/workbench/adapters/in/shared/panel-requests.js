// What one screen asks of the side panels, over the bus they share: the bus itself (the slots
// ui.js subscribe makes each copy's side on, and broadcast), and the requests that bring a
// panel to the front first. Apart from ui.js so the editor pane, which reaches no git screen's
// module (tools/viewer-modules.mjs), sends them too; ui.js hands them on to the git screens.

import { layout, run, shared, setShared, spaces } from "herdr";
import { post, take, era } from "../../out/bus.js";
import { sharedKey, commonKey } from "../../../core/ports/mod-name.js";
import { showSteps } from "../logic/git-panel.js";
import { logPathRequest } from "../logic/log-path.js";
import { leftFor, tookEvent } from "../logic/left-request.js";
import { revealRequest } from "../logic/files-reveal.js";

// ---- screens talking to each other

// Copies of this mod (panel, dialog, popup, tab) may share these modules, so a copy's
// own state is never kept at module level: each copy has its side of the bus (bus.js
// `makeCopy`, made by `subscribe` in main.js and handed to the screen as `screen.bus`).
// What one copy tells the others (the repository changed, a popup menu's pick) goes
// through Herdr's shared state: one small value (bus.js) holding the last few events,
// each with a number. Setting it re-renders every shown copy; a copy's render (main.js
// calls `bus.pump`) sees a number it hasn't handled and takes the new events in a timer
// of its own. A hidden copy does the same when it shows again.
//
// Never hand anything to another copy directly (a promise or a callback kept in
// globalThis): what the receiving code starts then runs inside the SENDER's call, belongs
// to the sender, and is dropped unfinished when the sender closes (a panel's read would
// hang with its loading flag on; a menu's pick would never run). Taken from its own
// render, the work is the receiving copy's own.
//
// A repository change is told on the bus every installed copy of git-tools shares (mod-name.js
// commonKey): a tab another installed copy opened shows the same repository and must read it
// again too. The rest (requests, menus' answers, news of a setting) stays on the bus of this
// installed copy, which is that same one under "git-tools".
const BUS = sharedKey("bus");
const CHANGES = commonKey("bus");
const slot = { read: () => shared(BUS), write: (value) => setShared(BUS, value) };
const changesSlot = { read: () => shared(CHANGES), write: (value) => setShared(CHANGES, value) };

// The slots ui.js subscribe makes a copy's side on: requests, and changes when the "changed"
// events go on a bus of their own (null: they share the requests' bus).
export const BUS_SLOTS = Object.freeze({ requests: slot, changes: CHANGES === BUS ? null : changesSlot });

// event: { type, ...fields }: plain JSON and small (the value is saved with the person's
// shared state). Known type: "changed" { root, by? } (a git write finished: screens
// showing that repository read it again; without `root`, every screen does, as after
// events went unseen). by: the request key of a write a panel ran for a dialog
// (serveRequest), so the panel can tell that write's own "changed" from later ones.
// Every copy gets it a moment later, the sender too if it is still there; a "changed" goes
// to the copies of every installed git-tools.
export function broadcast(event) {
  post(event?.type === "changed" ? changesSlot : slot, event);
}

// The id of the space this copy's window shows, or null.
export const activeSpaceId = () => spaces().find((s) => s.active)?.id ?? null;

// ---- requests a panel shown for the first time takes (left-request.js)

// A key no other request has (left-request.js: what tells a taken request apart).
const requestKey = (now) => `${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// waitingRequest(type, space) → the request of `type` a panel copy starting now finds among the
// events the bus still keeps, for the window whose active space is `space` and taken by no copy,
// or null (left-request.js leftFor). Its side of the bus starts past them (bus.js makeCopy). One
// pushed out by later events (bus.js KEEP) is not found.
export function waitingRequest(type, space) {
  const value = slot.read();
  return leftFor(take(value, 0, era(value)).events, type, space);
}

// tookRequest(e): a panel acted on the request `e`; a copy started later doesn't act on it again.
export function tookRequest(e) {
  if (typeof e?.key === "string") broadcast(tookEvent(e));
}

// ---- the Workbench layout's nodes

// Ids install.mjs (layout.mjs) gives the layout. The Commit panel is the `changes` child
// of the `panel-body` stack inside `panel`, as in Herdr's own main layout; the Files panel is
// its `files` child.
export const LOG_NODE = "git-log";

// Show Git Log: the Git panel shown with the Log panel in front.
export function showLogPanel() {
  for (const s of showSteps(layout(), "log") ?? [{ name: "layout.show", args: { id: LOG_NODE } }]) run(s.name, s.args);
}

// Show History on a file: requestLogPath({ root, on, path }) → { ok: true } | { ok: false, reason }.
// root, on: the repository the file is in; path: the file's absolute path. The Log panel of
// this window sets its Path filter to the file when it shows that repository, else it tells the
// person it shows another (view-log.js takeLogPath). The Git panel is shown with the Log panel
// in front first, whichever repository it shows: a hidden copy takes no event until it shows
// again (bus.js), and only the panel knows what it shows. A Log panel shown for the first time
// starts only after the event is posted and finds it with waitingRequest. reason (log-path.js
// logPathRequest): "invalid" or "outside", the path is not in the repository; nothing is shown
// or sent then.
export function requestLogPath({ root, on = null, path } = {}) {
  const now = Date.now();
  const r = logPathRequest({ root, on, path }, { space: activeSpaceId(), now, key: requestKey(now) });
  if (!r.ok) return r;
  showLogPanel();
  broadcast(r.event);
  return { ok: true };
}

// Select File in Files Panel: requestFilesReveal({ on, path }) → { ok: true } | { ok: false, reason }.
// on: the file's machine (null: this computer); path: its absolute path. The Files panel of this
// window opens the folders down to it and selects it when it is under the panel's folder, else
// it tells the person (view-files.js takeReveal). The Files panel is brought to the front first,
// as requestLogPath shows the Log panel: a hidden copy takes no event until it shows again, and
// one shown for the first time starts only after the event is posted and finds it with
// waitingRequest. A layout without that panel refuses the steps; the request still goes, for a
// Files panel shown some other way. reason (files-reveal.js revealRequest): "invalid", no path.
export function requestFilesReveal({ on = null, path } = {}) {
  const now = Date.now();
  const r = revealRequest({ on, path }, { space: activeSpaceId(), now, key: requestKey(now) });
  if (!r.ok) return r;
  try {
    run("layout.select", { stack: "panel-body", child: "files" });
    run("layout.show", { id: "panel" });
  } catch {}
  broadcast(r.event);
  return { ok: true };
}
