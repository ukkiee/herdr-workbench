// What a file view (file-view.js) and an editor pane (editor-pane.js) let go of when they go,
// and the check a late answer of a view's makes. No Herdr imports, so it runs under
// `node --test`.
//
// The app's JS engine frees no cycles (docs/herdr-mod-platform.md), and a view's parts hold it
// through the closures it gave them: its shared parse (markdown-chunks.js parsedOf), the
// chunks' drawing, the image copies' callbacks, the change marks' count. A view whose tab closed would stay in memory
// for good with everything those reach: the parse of each text it showed, the pane. So a view
// that goes cuts them and empties what it held, and stops what would still run for it: the
// folder watch it keeps (folder-watch.js) and the paint of its code rows (code-rows.js).

const NO_DOC = { blocks: [] };
const noDoc = () => NO_DOC;
const nothing = () => {};
const settled = () => Promise.resolve();

// letGoView(view): the view, its editors already handed back (file-view.js dispose), stops its
// folder watch and its rows' paint, empties its parse memo and the large texts it kept, and
// gives its parts inert callbacks in place of its own: a copy or a read that ends later finds
// the shapes it expects and reaches nothing of the view's.
export function letGoView(view) {
  view.folderWatch?.stop();
  view.folderWatch = null;
  view.watched = null;
  view.rows?.stop();
  view.rows = null;
  view.parses.length = 0;
  view.codeCards.parse = noDoc;
  view.codeCards.editors = null;
  Object.assign(view.document, { parse: noDoc, draw: () => null, ring: nothing, actions: [] });
  const images = view.images;
  Object.assign(images, { sweep: settled, dropOlder: settled, access: () => null, parse: noDoc, changed: nothing, file: null, text: null });
  images.found.clear();
  images.pending.clear();
  images.rooms.clear();
  if (view.changes) view.changes.recount = nothing;
  view.written = null;
  view.diskMark = null;
  view.marked = null;
  view.probed = null;
  view.homeFor = null;
}

// askLink(view) → { turn, file }: a link followed in `view` whose step is known only later
// (another machine's home folder, file-view.js followLink). Each link asks anew.
export function askLink(view) {
  view.linkTurn = (view.linkTurn ?? 0) + 1;
  return { turn: view.linkTurn, file: view.file };
}

// stillAsked(view, ask, shown) → whether the answer to `ask` may still act: the view is not
// gone (its tab closed, or its pane), it is still the one its host shows (`shown`: an editor
// pane's active tab's view; a popup's only view), no link was followed in it since, and it shows
// the same file. A late answer would otherwise open a file in a tab the person has left, or in
// another one.
export function stillAsked(view, ask, shown) {
  return !view.gone && shown === view && view.linkTurn === ask.turn && view.file === ask.file;
}

// releasePane(pane, cx): an editor pane that goes lets go of everything it holds, in one place:
// each tab's view and the empty one (each hands its editors back as a closed tab's does, so
// the pane's release() lets them go), then the editors left in its slots (the parked preview
// editor, and any a view kept) and the code cards' editors parked for the next preview
// (card-pool.js CardEditors). An editor's native memory stays until Herdr quits, released or
// not (card-pool.js); what goes is what the pane's objects reach.
//   pane: { views: Map, blank, slots: Map of editor -> { view, editor }, parked, cardEditors }
export function releasePane(pane, cx) {
  const views = [...pane.views.values()];
  pane.views.clear();
  for (const view of views) view.dispose(cx, false);
  pane.blank?.dispose(cx, false);
  pane.blank = null;
  const left = [...pane.slots.values()];
  pane.slots.clear();
  pane.parked = null;
  for (const slot of left) {
    slot.view = null;
    slot.editor.release();
  }
  pane.cardEditors.drop();
}
