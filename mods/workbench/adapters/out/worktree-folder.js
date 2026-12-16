// The New Worktree dialog's questions to the file system of the space's machine, through a
// shell there (run: file-access.js accessOf(on).run, or exec in a test). The machine
// answers, not a list of names compared here: only it knows that a volume ignores case or
// that a folder on the way is a link.
//
//   folderPlace(run, folder)   where the folder really is, and whether it is there yet
//   pathTaken(run, path)       whether anything (a dangling link too) has that name

// Prints the real path of the nearest folder that is there, with the rest of the path
// after it, then "missing" when that isn't the whole path. Exit 3: what is there is no
// folder; exit 4: it can't be entered.
const PLACE = String.raw`d=$1 rest=
while [ ! -e "$d" ] && [ ! -L "$d" ]; do
  up=$(dirname -- "$d")
  [ "$up" = "$d" ] && break
  rest=/$(basename -- "$d")$rest
  d=$up
done
[ -d "$d" ] || { printf '%s\n' "$d" >&2; exit 3; }
cd -- "$d" 2>/dev/null || { printf '%s\n' "$d" >&2; exit 4; }
printf '%s%s\n' "$(pwd -P)" "$rest"
[ -z "$rest" ] || echo missing`;

// folderPlace(run, folder) → { ok: true, real, here } or { ok: false, code, err, msg }: real,
// the folder's path with every link resolved (git keeps a worktree's path that way); here,
// whether the folder is there (when it isn't, nothing in it is taken). A file or a dangling
// link where a folder goes, or a folder that can't be entered, is no place.
export async function folderPlace(run, folder) {
  const r = await run("sh", ["-c", PLACE, "sh", folder]);
  const at = (r.stderr || "").trim();
  if (r.code === 3) return { ok: false, code: 3, err: `'${at}' is not a folder.`, msg: { key: "worktree.placeNotFolder", args: { path: at } } };
  if (r.code === 4) return { ok: false, code: 4, err: `'${at}' can't be opened.`, msg: { key: "worktree.placeShut", args: { path: at } } };
  const [real = "", missing = ""] = (r.stdout || "").split("\n");
  if (r.code !== 0 || !real) return { ok: false, code: r.code, err: (r.stderr || r.stdout || `sh exited ${r.code}`).trim() };
  return { ok: true, real, here: missing !== "missing" };
}

// pathTaken(run, path) → Promise<boolean>: whether the machine has anything at path.
// Rejects when it can't say.
export async function pathTaken(run, path) {
  const r = await run("sh", ["-c", '[ -e "$1" ] || [ -L "$1" ]', "sh", path]);
  if (r.code === 0 || r.code === 1) return r.code === 0;
  throw new Error((r.stderr || r.stdout || `sh exited ${r.code}`).trim());
}
