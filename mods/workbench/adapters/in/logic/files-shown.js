// What the Files panel draws, to tell whether a read changed any of it (view-files.js). render
// keeps shownOf(panel); a read that ends with the same (commit-shown.js sameShown) asks for no
// redraw: the panel reads every 10 s and on every change under its folder, and a redraw is the
// whole window's.
//
// Only the rows in view are kept, each with what it draws of git's marks: a folder read holds up
// to thousands of entries, and comparing them all costs more than the frame it would save.
//
// SHOWN: the fields drawn as they are. files-shown.test.mjs fails when a read sets a field, or
// render reads one, that is neither here nor told in part by shownOf nor in its list of fields
// nothing draws.
export const SHOWN = Object.freeze(["root", "gone", "rootError", "read", "prefix", "limited", "error", "current", "listedError", "hit"]);

// The rows of `items` a WindowedList has in view, as `of` tells them, with where it is
// scrolled to and how many there are (its thumb).
function inView(list, items, of) {
  return { top: list.top, count: items.length, rows: items.slice(list.top, list.top + list.drawn(items.length)).map(of) };
}

// shownOf(panel) → the values drawn now: the SHOWN fields, and the tree's rows in view, or while
// searching the results' and what the notes under them tell. A row still being read has no mark.
// The rows are a field of its own: a closed panel lets go of one level (let-go.js).
export function shownOf(panel) {
  const { marks, listed, ranked } = panel, shown = { searching: panel.searching() };
  for (const key of SHOWN) shown[key] = panel[key];
  if (shown.searching) {
    shown.listed = listed && { ok: listed.ok, limited: listed.limited };
    if (ranked) Object.assign(shown, { cut: ranked.limited }, inView(panel.found, ranked.items, (it) => [it, marks.mark(it.path)]));
  } else {
    Object.assign(shown, inView(panel.list, panel.rows, (r) => (r.loading ? [r] : [r, marks.mark(r.path), r.folder && marks.dot(r.path)])));
  }
  return shown;
}
