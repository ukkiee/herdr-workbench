// The titles of an editor pane's file tabs (tab-strip.js). A tab shows its file's name; files
// that share a name also show a hint, the shortest end of their folder path that no other file
// of that name has at the same length, so two tabs of the same name never read alike. No Herdr
// imports, so it runs under `node --test`.
//
// tabLabels(files) → [{ name, hint }], one per file in the same order. hint is null for a name
// no other file has; "/" for a file at the root of an absolute path, "." for a bare name.
// tabTitleColor(t, { shown, pinned }) → the theme color a tab's title is drawn in.

const nameOf = (file) => file.slice(file.lastIndexOf("/") + 1);

// The folders above a file, outermost first: "/a/b/x.js" → ["", "a", "b"], "x.js" → [].
function foldersOf(file) {
  const at = file.lastIndexOf("/");
  return at < 0 ? [] : file.slice(0, at).split("/");
}

// The last `count` folders as a path; all of them when there are fewer.
const endOf = (folders, count) => folders.slice(Math.max(0, folders.length - count)).join("/");

function shown(end, folders) {
  if (end !== "") return end;
  return folders.length ? "/" : ".";
}

// The shortest end of `folders` that none of `others` has at the same length. When the whole
// path is reached and still shared (the same file twice), the whole path.
function hintOf(folders, others) {
  const most = Math.max(folders.length, ...others.map((o) => o.length), 1);
  for (let count = 1; count <= most; count++) {
    const end = endOf(folders, count);
    if (others.every((o) => endOf(o, count) !== end)) return shown(end, folders);
  }
  return shown(folders.join("/"), folders);
}

export function tabLabels(files) {
  const names = files.map((file) => nameOf(String(file ?? "")));
  const folders = files.map((file) => foldersOf(String(file ?? "")));
  return names.map((name, i) => {
    const others = [];
    for (let j = 0; j < names.length; j++) if (j !== i && names[j] === name) others.push(folders[j]);
    return { name, hint: others.length ? hintOf(folders[i], others) : null };
  });
}

// A kept tab's title is t.foreground while shown, else t.muted; the preview tab's is one step
// dimmer, t.muted while shown, else t.dim. The color tells the preview tab apart on its own: a
// window whose interface font has no italic face draws the preview's italics upright.
export function tabTitleColor(t, { shown, pinned }) {
  if (pinned) return shown ? t.foreground : t.muted;
  return shown ? t.muted : t.dim;
}
