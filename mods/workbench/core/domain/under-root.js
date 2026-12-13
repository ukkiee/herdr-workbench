// Whether an absolute path is a repository's root or lies below it, and the part below it:
// the one rule every screen compares a folder or a file with a repository root by, so the
// Log panel's moves and the Path filter never disagree about the same path.
// No `herdr` import: node runs it through the modules that use it.
//
// Paths are compared as given, so one reached through a link (/tmp for /private/tmp) lies
// elsewhere. Windows paths are the exception: git writes C:/work/repo where a terminal or a
// pane says C:\work\repo\src, so a pair where either starts with a drive letter, \\ or //
// (a share) is compared with / for \ and in one case, as Windows matches names.

const WINDOWS_PATH = /^(?:[A-Za-z]:[\\/]|\\\\|\/\/)/;

// isWindowsPath(path) → whether the string starts as a Windows path does: a drive letter
// with a slash either way, or a share.
export function isWindowsPath(path) {
  return WINDOWS_PATH.test(path);
}

// windowsPair(root, path) → whether underRoot compares the pair the Windows way.
export function windowsPair(root, path) {
  return isWindowsPath(root) || isWindowsPath(path);
}

// underRoot(root, path) → the part of `path` below `root` with / between its names and the
// case `path` gives them ("" for the root itself, no slash at either end), or null when `path`
// is neither the root nor below it. Both are strings; a . or .. part is taken as a name, so a
// caller that may get one refuses it first.
export function underRoot(root, path) {
  const windows = windowsPair(root, path);
  const bare = (p) => (windows ? p.replace(/\\/g, "/") : p).replace(/\/+$/, "");
  const key = (p) => (windows ? p.toLowerCase() : p);
  const top = bare(root), here = bare(path);
  if (key(here) === key(top)) return "";
  if (!key(here).startsWith(`${key(top)}/`)) return null;
  return here.slice(top.length + 1).split("/").filter(Boolean).join("/");
}
