// Space tabs that come one per kind: opening one where the shown space already has a tab
// of that kind replaces it. A tab doesn't tell which screen its pane shows, so a kind is
// known by its name: the name templates of that kind in every language (a message with
// {placeholders}), as view-console.js knows its tab.
//
//   openSpaceTab({ view: "compare-files", props, name, kind: [en["x.tab"], ko["x.tab"]] })
//
// Only a tab whose one pane is a git screen of this mod (pane-family.js) is replaced: a viewer
// tab is a tab of this mod too, of a file that may have any name, and it may hold unsaved edits.
//
// The new tab opens before the old one closes: closing a space's last tab closes the space.

import { spaces, panes, run } from "herdr";
import { newTab } from "./ui.js";
import { panesOf } from "../../../core/app/pane-family.js";
import { paneRecords } from "../../out/pane-records.js";

const escape = (text) => text.replace(/[.*+?^$()|[\]\\]/g, "\\$&");

// namePattern(templates) → a RegExp that matches a name made from any of the templates,
// whatever went in their placeholders.
export function namePattern(templates) {
  const one = (template) => String(template).split(/\{\w+\}/).map((part) => escape(part)).join(".+");
  return new RegExp(`^(?:${templates.map(one).join("|")})$`);
}

// openSpaceTab({ view, props, name, kind, unlike }): opens a tab in the shown space whose
// only pane is this mod's `view` with `props` (saved with the tab: plain JSON), named
// `name`. A tab of a git screen of this mod in that space whose name fits `kind` (name templates) and
// none of `unlike` (other kinds' templates a name of this kind could also fit, as
// "{a} and {b}" fits "x and Local Version") is closed.
export function openSpaceTab({ view, props = {}, name, kind = [], unlike = [] }) {
  const space = spaces().find((s) => s.active);
  const ours = new Set(panesOf(panes(), paneRecords(), "git").map((p) => p.tab));
  const pattern = kind.length ? namePattern(kind) : null, other = unlike.length ? namePattern(unlike) : null;
  const fits = (text) => pattern.test(text) && !other?.test(text);
  const old = pattern ? space?.tabs?.find((tab) => tab.panes === 1 && ours.has(tab.id) && fits(tab.name ?? "")) : null;
  newTab(name, { ...props, view });
  if (old) run("tab.close", { id: old.id });
}
