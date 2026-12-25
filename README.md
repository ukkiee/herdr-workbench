# Workbench

**English** | [한국어](README.ko.md)

Git tools and a file viewer for the [Herdr](https://herdr.dev) desktop app, in one mod. Commit,
push, browse history and branches, stash, merge, rebase, resolve conflicts and fix older commits
without leaving the window, and open a file path an agent printed in an editor pane beside its
conversation. A Status bar along the bottom of the window shows the agent you work with, the branch
and its pull request, and how busy this Mac is.

![Workbench's Git screens](preview.png)

**Contents:** [Install](#install) · [Screens](#screens) · [Git operations](#git-operations) ·
[Editor pane](#editor-pane) · [Status bar](#status-bar) · [Language](#language) ·
[What it runs and writes](#what-it-runs-and-writes) · [Known limits](#known-limits) ·
[Icons and size](#icons-and-size) · [How it's built](#how-its-built) ·
[Contributing](#contributing) · [License](#license)

## Install

You need Herdr 0.1.19 or later, running, with `herdr-app` on your `PATH`; `node`, which runs
the install; and `git` 2.37 or later on every machine your spaces run on. Then:

```sh
git clone https://github.com/ukkiee/herdr-workbench
cd herdr-workbench && node install.mjs
```

`install.mjs` makes every check before it writes anything. It stops, changing nothing, when:

- **`herdr-app` isn't on your `PATH`, or says a version older than 0.1.19**
  (`herdr-app --version`): it says `Workbench needs Herdr 0.1.19 or newer`;
- **the app home has no `layouts/main.json`**: open Herdr once, so it writes its layouts;
- **your `main` layout isn't shaped the way it expects**: it says which part is missing;
- **Herdr isn't running** (`herdr-app status` fails): the layout is cloned and switched to
  through the running app;
- **a mod's folder in the app home is a link, or this clone's own mod folder** (the same folder
  or one inside the other, with `HERDR_APP_HOME` set to the clone, say): a copy there would
  delete the clone's tests. Remove the link to install a copy, or install into an app home
  outside the clone;
- **`herdr-app check` fails on one of this repository's two mods**: it checks them before
  anything is copied, so the mods already installed stay as they were.

Then it:

- **copies the two mods** into the app home's `mods/`: `workbench`, and the launcher
  `workbench-commit` that `cmd-k` opens to show the Commit panel. It writes only the files that
  differ from what is installed, leaves out the tests, and removes what this repository's mod no
  longer holds, so edit in the clone, never in the installed folder;
- **builds the `workbench` layout** from your current `main` layout and switches to it, naming
  what the old `workbench` layout had that the new one doesn't (see
  [After a Herdr update](#after-a-herdr-update)). The first time, Herdr clones it: from your
  `git-tools` layout when there is one (see
  [If git-tools or Side Viewer is installed](#if-git-tools-or-side-viewer-is-installed)), else
  from `main`;
- **adds the [keys](#keys)**;
- **puts the [Status bar](#status-bar) along the bottom of that layout**, on every OS;
- **on macOS, also puts a Git button and the VCS widget beside the tab bar.** Elsewhere the tab
  bar stays as Herdr has it.

It ends with `Installed.` When a step after the layout fails (writing `keys.json` or a personal
layout, moving an older mod), it says why, does the rest, ends with
`Installed, with the problems above.` and exits 1. An option it doesn't know stops it at once
with exit 2, changing nothing; `--remove-old` is the only one.

Everything lives in that `workbench` layout, a copy of Herdr's `main`. Herdr's own layout and
its Changes and Files panels are left as they are. What the mod runs and writes is listed under
[What it runs and writes](#what-it-runs-and-writes).

**Run it again after `git pull` to update**, and after every Herdr update.

### Install names

The two mods install as `workbench` and `workbench-commit`, each name picked on its own:

- **A folder of that name, or of that name and a number (`workbench-2`), that holds this mod**
  (an earlier install, or one Herdr's gallery added) is updated in place, the lowest number
  first.
- **A folder of that name that holds another mod** is never written: this mod installs as the
  first free name (`workbench-2`), and the install says so.
- **A folder of that name that holds no file** but empty folders and the hidden files an
  install writes beside the mod's own files before it renames them into place
  (`.<file>.<pid>.tmp` beside a file the mod has: what a first install that stopped partway
  leaves), counts as free: the next run installs there. A hidden file of that shape beside a
  place the mod has no file makes the folder another mod's.
- **Under another name** the keys take that name (`mod.open:workbench-2`,
  `workbench-2.vcs-ops`), and so do the layout's blocks and the mod's folders in the app home
  (`workbench/installed-as/workbench-2/`, `data/workbench-2/`). The layout keeps the name
  `workbench`.
- **On a volume that ignores case**, names are compared in lower case.

The launcher finds the Workbench mod by what its folder holds, not by its name. Of the folders
in `mods/` that hold it, it opens the one whose block shows the Commit panel in the layout
shown, then one with any other block there, then the one whose name ends like its own (`workbench-commit-2` opens
`workbench-2`), then the first by name. With none, it says `Workbench is not installed` and
opens nothing.

### If git-tools or Side Viewer is installed

When the app home has the mods `git-tools` or `side-viewer`, the install carries over what they
left:

- **The layout.** With no `workbench` layout yet, Herdr clones it from your `git-tools` layout,
  with its sizes and what it showed, and the install then rebuilds it from `main`. The
  `git-tools` layout, what Herdr saved for it and its `layout:git-tools` keys stay.
- **Link handlers.** `side-viewer` in `link_handlers` takes the new mod's name, in the same place
  in the list, in the new layout and in every personal layout (each `layouts/*.json` but
  `main`, `terminals`, `win98` and `workbench`). Only a file whose list names `side-viewer` is
  written, whole, as JSON indented by 2 spaces, so its own layout of the text is lost; any other
  is left byte for byte, and a file that isn't JSON is named and left as it is. When Herdr has
  already put `workbench` in the list as well, only the first of the two stays; another name
  listed twice stays twice.
- **Settings.** `git-tools/settings.json` and `git-tools/console.jsonl` are copied into
  `workbench/` when it doesn't have them yet: the new mod's own files win, and the old ones stay.
  Nothing else is carried: `git-tools/remote-saves/` and `data/side-viewer/` stay where they are.
  An old file that is a link is copied from the file it links to, with that file's permissions;
  one whose file can't be read is named, and the install exits 1.
- **The `cmd-o` key.** `"cmd-o": "mod.open:side-viewer"` under `global`, exactly that, is
  replaced by the new one, and the install says so. A `cmd-o` you changed stays yours: the
  install prints the binding to add by hand.
- **The older mod folders stay** in `mods/`, and Herdr keeps running them. In a layout whose
  `link_handlers` still name `side-viewer` as well as `workbench`, a cmd-click goes to the one
  listed first, and the other gets it only when the first passes it on (a file it can't show):
  put the one you want first, or take `side-viewer` out. The `git-tools` layout still shows
  the `git-tools` mod, with its own keys. The install names them at the end.
- **`node install.mjs --remove-old`** moves them out of `mods/` after every other step,
  deleting nothing: to `workbench/old-mods/<UTC time>/` in the app home (a folder named as
  `YYYY-MM-DDTHH-MM-SSZ`). It moves only a mod nothing names any more: no key in `keys.json`
  opens it (`"mod.open:side-viewer"` or
  `{"command": "mod.open", "args": {"name": "side-viewer"}}`) or runs its command (a
  `layout:<name>` section counts only while
  `layouts/<name>.json` is there), and no personal layout has it in `link_handlers` or shows
  it in a block. One still named stays, the install lists what names it, and it exits 1; so
  does a folder it can't move (onto another volume, say). The `git-tools` layout shows the
  `git-tools` mod, so `git-tools` moves only once you delete `layouts/git-tools.json` (use
  the `workbench` layout instead); its `layout:git-tools` keys then no longer count. With none
  left it says `no older mod to move`.

### From Herdr's gallery

Adding it from Herdr's layout gallery copies this repository's `layouts/workbench.json` and
`mods/workbench/` into the app home. `install.mjs` doesn't run, so:

- **The layout is the same on every OS.** It is built from the `main` layout of the Herdr
  version named in its `cloned_from`.
- **There is no Git button.** The VCS widget sits in the Log panel's toolbar, and
  `cmd-shift-g` or the Commit panel's toolbar shows the Git panel.
- **The keys aren't added.** Add the `global` and `layout:workbench` sections of this
  repository's `keys.json` to yours. If Herdr added the layout or the mod under another name
  (next point), the section's name comes from the layout's file (`layouts/workbench-2.json` →
  `layout:workbench-2`), and the name in `mod.open:workbench` and `workbench.vcs-ops` from
  the `content.mod` in that file (`mod.open:workbench-2`, `workbench-2.vcs-ops`). The two
  may differ: if you had the mod but not the layout, the section stays `layout:workbench`.
- **`cmd-k` needs the launcher.** The layout has no block of `workbench-commit`: if
  `mods/workbench-commit/` isn't in your app home, copy this repository's there, or `cmd-k` has
  nothing to open.
- **Adding it again doesn't replace what you have.** Herdr keeps your `workbench` layout and
  mod and puts the new ones beside them under other names, such as `workbench-2`. The new mod
  works under its new name, with its own Git console, settings and data folder; the two take
  turns writing to a repository, read each other's changes and follow each other's tabs. To
  keep one, remove the other's `layouts/` file and `mods/` folder.
- **A linked mod folder needs the same name as its link.** The mod reads its name from
  where its files really are, so a `mods/workbench` that links to a folder of another name
  (`~/dotfiles/herdr-workbench`) breaks its dialogs, menus, Git panel and viewer. Name the
  folder it links to as the link.

Running `node install.mjs` later rebuilds the layout from your own `main`.

### Keys

| key | section | does |
|---|---|---|
| `cmd-o` | `global` | opens the [path picker](#the-path-picker-cmd-o) |
| `cmd-k` | `layout:workbench` | opens the Commit panel, with the keys going to its list (through the launcher `workbench-commit`) |
| `cmd-shift-g` | `layout:workbench` | shows or hides the Git panel |
| `cmd-shift-v` | `layout:workbench` | opens the VCS Operations popup (while the Commit panel or the Log panel shows) |
| `cmd-shift-n` | `layout:workbench` | opens the New Worktree dialog on the focused space's repository, from its current branch (while the Commit panel or the Log panel shows) |

`cmd-o` works in every layout, the other four only in the `workbench` layout. The install
merges them into Herdr's `keys.json` and prints what it did under `Shortcut keys`:

- **Already there**: left as it is, so running it again adds nothing.
- **A key you already use for something else** is left alone wherever it meets the new one: in
  any section, except that a layout's key doesn't meet one in another layout's section (only
  one layout shows at a time). The install says so; bind the action to another key in
  `keys.json` yourself. A `cmd-shift-n` you bound in `global` to another action, for one,
  stays, and `<name>.new-worktree` isn't added.
- **No `keys.json` yet, or a `keys.json` that isn't valid JSON**: nothing is changed and the
  output shows the lines to add by hand.
- **A `keys.json` it can't write** stays as it was; the install shows the keys to add and
  exits 1.
- **Other keys are never touched**, and a `keys.json` that is a link stays a link.

**A changed `keys.json` no longer gets new default keys.** On an upgrade Herdr gives new
default shortcuts only to a keys file nobody edited; once these lines are in, any new default
key has to be added by hand.

### Turn on cmd-click

Herdr hands cmd-clicks to a mod's link handler only in a **personal layout**, such as the
`workbench` layout the install builds. The first time Herdr sees the mod on a personal layout,
it adds the mod to that layout's root under the name it installed as: `"link_handlers": ["workbench"]`,
or `["workbench-2"]` for a copy installed as `workbench-2`. The install puts it there itself
when it makes the `workbench` layout (the first time, or in place of a `workbench.json` it
has no note of writing, which it copies aside first; see [After a Herdr update](#after-a-herdr-update)):
Herdr adds a mod to a layout only the first time it sees the mod, so one seen in
another layout before would never take cmd-clicks in this one.

- **A layout Herdr ships** (`main`, `terminals`, `win98`) has to be cloned first:
  `herdr-app do layout.clone --name <name>` makes `<name>-copy` and switches to it, and
  Herdr turns Workbench's cmd-click on there.
- **Taken out of `link_handlers`** by hand, the mod stays out: add its installed name
  (`"workbench"`, `"workbench-2"`) back to that list yourself. When the install copies aside
  a `workbench.json` it has no note of writing (After a Herdr update), the one it builds in
  its place gets the mod in its list; one it wrote that you changed since is copied aside too
  but keeps its list as you left it. A layout made after Herdr already added the mod to another one needs the
  same: Herdr adds a mod to one personal layout once.

### After a Herdr update

**Run `node install.mjs` again after every Herdr update** (and after `git pull` here).

The `workbench` layout is a copy, so it doesn't pick up changes Herdr makes to `main`; the
install rebuilds it from your current `main`. Changes you made by hand to
`workbench.json` are lost then, except its `link_handlers` (the mods that take
Ctrl/Cmd-clicks on terminal links), which stay as they were but for `side-viewer`, which
takes the mod's name, and what other mods have there (below). A `workbench.json` that isn't the one this install last wrote (your own
layout of that name, or the built one with changes you made by hand; changes to
`link_handlers`, spacing and line ends don't count) is first copied to
`workbench/old-layouts/<UTC time>/workbench.json` in the app home, and the install says so
(so is JSON that isn't a layout object, such as a list of blocks);
when that copy fails, the file is left as it is and the
install exits 1. The install keeps a note of what it wrote in `workbench/built-layout.sha256`;
the first run of a version that keeps it has no note yet, so it copies the file once. A
`workbench.json` that is a link stays a link, and the file it links to keeps its permissions.

**What another installed mod has in the layout stays**: its blocks, where they were, and the
`"toast"` that hands it Herdr's notifications. It counts as installed while its folder,
with a `main.js`, is in `mods/` and Herdr's own `installed.json`, the list of the mods Herdr ships, doesn't name it.

Nothing else carries over, but the install names what it drops: each node of the old file
the new one doesn't have, with the mod in it, and each top-level key. That is what Herdr took
out of `main` in the update, which needs nothing from you, or something it can't place: a row
or column you added, a block inside one, or anything of another mod when `installed.json` is
missing or isn't a JSON object. If another mod's install added it, run that install again. When
that file or a mod's folder is there but can't be looked at, the install stops and leaves
`workbench.json` as it is.

If `workbench.json` isn't
valid JSON, the install stops without touching it: fix it, or remove it to start again
from a copy of `main`.

### Back to `main`

Press `cmd-shift-l` (Herdr's layout switch) until `main` shows: each press moves to the
next layout. Herdr's own Changes panel is there unchanged.

To come back, press it until the `workbench` layout shows, or run `node install.mjs`.

### Remove it

Each copy is removed by the name it installed as: `workbench`, or the one the install or
Herdr's gallery gave it, such as `workbench-2` (the install says it; the layout's
`content.mod` and the `mods/` folder holding this mod show it). Below, `<name>` is that name.

1. Switch to a layout that doesn't show it, such as `main`.
2. In the app home, delete `mods/<name>/` and `data/<name>/`, and the copy's settings:
   - for `workbench`, the files right in `workbench/` (`settings.json`, `console.jsonl` and
     any `git-tools-result.*`) and `workbench/remote-saves/`, keeping
     `workbench/installed-as/`, which holds the other copies' settings,
     `workbench/old-mods/`, which holds the mods `--remove-old` moved, and
     `workbench/old-layouts/`, which holds a `workbench.json` the install didn't write;
     delete `workbench/built-layout.sha256` with the files right in `workbench/`;
   - for another name, `workbench/installed-as/<name>/` only.
3. Delete the layout whose blocks show `<name>`: `layouts/workbench.json` for an install, or the
   one Herdr's gallery added, such as `layouts/workbench-2.json`. Another copy's layout stays.
4. Delete `mods/workbench-commit/` (or the name the launcher installed as) only when no copy of
   Workbench is left: it opens whichever copy stays.
5. In `keys.json`, delete only the keys this mod added, and only where they still say what the
   install wrote: `"cmd-o": "mod.open:<name>"` under `global`, and under the layout's section
   (`layout:workbench`) `cmd-k`, `cmd-shift-g`, `cmd-shift-v` (`<name>.vcs-ops`) and
   `cmd-shift-n` (`<name>.new-worktree`). A key
   you bound yourself, in that section or any other, stays; so does the section with what's
   left in it.
6. Take `"<name>"` out of the `link_handlers` of your personal layouts. Other mods' entries,
   and another copy's name, stay.
7. Herdr may also have left `layouts/.state/<layout>.json` (the layout you deleted) and these
   keys in `shared.json`: `<name>.bus`, `<name>.lang`, `<name>.menu-rows`, `<name>.menus`,
   `<name>.copy`, `<name>.file-popup-closed`, `<name>.conversations`, `<name>.openings` and
   `<name>.popup`; all are safe to delete. `git-tools.bus`,
   `git-tools.lock` and `git-tools.tabs` are shared with every other installed copy, such as a
   `workbench-2` or a `git-tools` mod: delete them only when none is left.
8. On another machine where you used `>_`, delete `~/.cache/<name>/`.

Rollback and deleted-branch records stay in each repository until git expires them. Run
these there to drop them at once (they can't be restored after that):

```sh
git update-ref -d refs/git-tools/rollback
git update-ref -d refs/git-tools/deleted-branches
```

`git config --remove-section gittools` drops the favorites (and `gittools.scripted`).

### Upgrading from the router

On macOS the install prints a note when the router app of an older Side Viewer,
`~/Applications/Side Viewer Router.app`, is still installed: a background app made the default
app for the extensions, which opened cmd-clicked files. Give those extensions back to their
apps **before you delete it**: the record it gives them back from is of no use without the app.

```sh
"$HOME/Applications/Side Viewer Router.app/Contents/MacOS/SideViewerRouter" --restore
```

1. macOS shows one confirmation window per file type. Before each, the command prints
   `Window i/N: <extensions> (now Side Viewer Router → <app>)` (in Korean on a Mac set to
   Korean).
2. In each window pick the app that line names, **not Side Viewer Router**.
3. Extensions no other app claims (`rbw` and `cp`, for example) stay with the router until
   the app is deleted.
4. Delete `~/Applications/Side Viewer Router.app`, then run `node install.mjs`.

## Screens

- **Commit panel** (Changes button, `cmd-k`)
  - Changed and unversioned files as a checkbox tree. Only the checked files are
    committed, whatever git has staged.
  - Amend, Commit and Push…, Rollback…, Restore Rolled-Back Changes…, Show Diff. With
    Amend on, the files of the last commit show at the bottom.
  - A **Stash** tab beside **Commit** lists your stashes while there are any.
  - A file you marked as read has a faint check at the end of its row, and a dot once it has
    changed since. A group says how many of its files are read. Right-click a file, a folder
    or a group for **Mark as Read** and **Mark as Unread**; what is checked for the commit stays
    as it is. Once you commit what you read, a later change to the file is unread again.
  - During a merge, rebase, cherry-pick or revert it shows what is in progress and the
    conflicted files with **Resolve**, and the commit button goes on with the operation.
- **Files panel** (Files button)
  - The focused pane's folder as a tree. Names are colored by their git status, with a
    dot beside folders with changes inside.
  - A search box finds files by part of their path. Press a file to open it in the preview
    tab of the [editor pane](#editor-pane) in the focused pane's tab, or in the **file popup**
    when that tab has none; press it twice to keep its tab open. Cmd-click it (Ctrl-click on
    Windows and Linux) to open it in a tab that stays, in that editor pane or in a new one
    beside the focused pane.
  - Right-click a row for New File…, New Directory…, Copy, Copy Path, Copy Relative Path, Paste,
    Open in New Tab, Rename…, Duplicate…, Move to Trash…, Open in Right Split, Reveal in Finder,
    Open in Associated Application, Compare with Same Repository Version (a changed file) and
    Show History. Right-click below the rows for the folder's own: New File…, New Directory…,
    Copy Path, Paste and Reveal in Finder. Copy, Paste, Move to Trash… and Reveal in Finder are
    there in a macOS window for a space on this computer, Open in Associated Application in a
    macOS or Linux window for a space on this computer.
  - New File…, New Directory…, Rename… and Duplicate… ask for the name in a dialog and work on
    the space's machine, another one too. They never write over anything: a name already taken
    is refused and nothing changes. Duplicate… proposes `<name> 2.<ext>`.
  - Copy and Paste use the Mac's clipboard, the one Finder's Copy and Paste use: a file or folder
    copied here pastes in Finder, and files copied in Finder paste here. Paste is on only while
    the clipboard holds files; it copies them into the folder right-clicked, beside the file
    right-clicked, or into the panel's folder below the rows, and selects the first copy. A name
    already taken gets the next free one (`<name> 2.<ext>`); nothing is written over. A folder
    can't be pasted into itself, through a link either. There is no Cut.
  - Move to Trash… asks first, then moves the file or folder to the Trash. Nothing deletes for
    good.
  - Show History sets the Log panel's Path filter to the file, replacing the one there, when the
    Log panel shows the file's repository; otherwise a notification says it shows another.
- **Git panel** (under the work area; the Git button beside Changes, `cmd-shift-g`): a
  **Log** tab and a **Console** tab, and Hide. The tab behind keeps its place, and while Console
  is in front the Log tab stops its checks, as when the panel is hidden.
- **Under a peek** (a sub-agent clicked in the sidebar opens it over the window): the
  Commit panel, the Files panel, the Log panel and the VCS widget keep the repository they
  showed and start no read while its terminal has the keyboard, then catch up within 1 s
  of it closing.
- **Log panel** (the Git panel's Log tab)
  - Branch tree: current branch, then favorites, then by name. Checkout, new branch,
    merge, rebase, update, rename, compare, delete, deleted branches, fetch, favorites,
    My Branches.
  - Every commit with a graph. Search by text or hash, Branch / User / Date / Path
    filters, graph and view options, Go to Hash/Branch/Tag. In a narrow Log panel the
    filters that don't fit are behind ⋯ after the filter buttons.
  - The selected commit's files and message.
  - Shift- and Cmd-click pick several commits. Right-click a commit or a file for the
    operations below.
- **VCS widget** (left of the PR button on macOS, left end of the Log panel's toolbar
  elsewhere)
  - The current branch with the commits to pull (↓) and to push (↑), or the operation in
    progress with continue ≫ and abort ■. On macOS its block is as wide as the branch
    name.
  - Click it for a popup right below it: Update Project, Commit, Push, New Branch, New
    Worktree, Checkout Tag or Revision, and every recent, local and remote branch
    (favorites first) and tag. Each branch's menu opens beside its row inside the popup.
- **PR button** (left of the Git button on macOS, right of the VCS widget in the Log panel's
  toolbar elsewhere)
  - How many open pull requests on github.com are your turn, over every repository and every
    account `gh` is signed in with there. Without a number none is, or the first read hasn't
    answered yet: the tooltip says which. In a narrow window its word goes and the icon and the
    number stay. Without `gh` or a signed-in account the button isn't there.
  - When an account can't be read, the number stays, dim, and the tooltip names the account and
    the reason. When its sign-in is what fails, it says to check that, then refresh.
- **PR popup** (press the PR button): the pull requests in groups you can fold, newest update first
  - **Your turn**: your own with conflicts, failed checks, requested changes, open conversations
    or a base to catch up with, your own that can be merged, and other people's that ask you by
    name or are assigned to you. With none, and an account that couldn't be read, it shows — in
    place of a number.
  - **Waiting**: the rest of your own, and other people's you asked for changes on. **Drafts**:
    your drafts.
  - **A group for each team of yours** that is asked, such as **Shop team**, by name and folded at
    first. A request that asks several of your teams is under the first, and its tooltip names them all. Two
    teams of one name go by `organization/team`. A request that asks none of your teams but only one team, such as
    the parent of yours, is under that one.
  - **Team requests** and **Bots**, folded at first: requests whose team isn't known, with the reason in the
    header's tooltip when your teams couldn't be read, and everything a bot opened.
  - In a team's group and in these two, those with no update for over 14 days fold once more inside.
  - A row shows one reason, the checks and how long ago it changed. With more than one account,
    your own pull requests show which login they are from, and the header's account menu narrows the
    popup to one login. The button's number always counts every account.
  - A row whose branch is checked out in a repository a terminal of your spaces or an agent is in, or the
    one the VCS widget follows, says where:
    **Current branch** for the one the VCS widget shows, else the name of the worktree's folder. Its
    tooltip has the whole path and the machine.
  - A dot right after that name means an agent is in the worktree, in the sidebar's colors for needing you,
    done and working, and a ring for idle. Of several it is the first of those in that order. Agents that
    another agent started and no space shows count too. The tooltip names each agent with its state. The dot
    follows the state while the popup is open; which worktree an agent is in is looked up when the popup
    opens and on Refresh.
  - **Go to Work**, the button left of … and in the row's menu, takes you to that worktree: to a
    terminal of a space that is in it, else, also when only an agent no space shows is there, to a new space
    on its folder. It looks again first, and
    says so when the folder is gone or has left the branch.
  - **Open as Worktree…** in the menu is there while no worktree has the branch, for a pull request
    that isn't from a fork, when a repository found that way has the branch's repository as a remote.
  - **Show What's Blocking** in the menu of your own pull request with a failed check or an open conversation shows both in the
    popup: every failed check, and every open review conversation by file and line, with its replies. Open a check to read why it failed: its
    annotations and the end of its log, up to the last error, 100 lines at most. A check that alone blocks is open at first. Untick what you
    don't want fixed and press **Copy What to Fix**: a text for your agent with the pull request, its branch, the checks, the
    annotations and logs of those that are open, and the comments goes to the clipboard, and nothing is sent to an agent. Other people and bots wrote those comments and logs, so read them before you
    hand them over; the text tells the agent to check each one too. Go to Work is there as well.
    A button on each line opens it in the browser. Keys: ↑ ↓ move and page through a long comment or log, Space ticks, Enter opens and
    shuts a conversation or a check, → opens it, ← shuts it, Esc goes back to the list.
  - Press a row to open it on GitHub. Right-click it or press … for Open on GitHub, those three, Copy Link,
    Copy Branch Name and Hide Until It Changes, which takes it off the list and the number until
    the pull request is updated, by a comment too. Hidden ones fold at the end of the list, with
    Show Again.
  - While a row's menu is open the list stays as it is; what was read meanwhile shows once it closes.
  - Keys: ↑ ↓ move, ← → fold and unfold, → on a row opens its menu, Tab opens the account menu, Space
    shows the whole title, Enter opens, Esc closes.
- **VCS Operations popup** (`cmd-shift-v`)
  - The Git menu in one popup: Commit, Push, Update Project, Pull, Fetch, Merge, Rebase,
    Branches, New Branch, New Tag, Reset HEAD, New Worktree, Show Git Log, Patch (Create
    Patch, Apply Patch, Apply Patch from Clipboard), Uncommitted Changes (Stash Changes,
    Unstash Changes, and Rollback while the Commit panel shows), Manage Remotes and Git
    Console.
  - The first 10 rows, Commit to New Tag, are numbered 1 to 9 and 0: press a number to
    run that row.
- **Progress bar**: while Workbench runs a git write (a commit, a pull, a push, a
  fetch…) the bottom of the Commit panel and the Log panel names it over a sliding bar.
- **Diff popup**: opens a file's diff over the window. Double-click a file, or press Enter
  or Show Diff on it, in the Commit panel, Commit details, the Stash tab or a compare,
  History or Update Info tab; in the Files panel, press Compare with Same Repository Version
  in a row's menu or Show Diff in the File popup's header.
  - **Keep Beside** (only when a pane had the focus as the popup opened) moves it to a
    pane right of that pane, **Open in New Tab** to a Diff tab; ×, Esc or a click outside
    closes it.
  - While a diff kept beside has the focus, the panels show its repository.
  - **Next File** and **Previous File** (`‹ ›`, or `⌃⇧→` and `⌃⇧←`; Alt+Shift+→ and
    Alt+Shift+← on Windows and Linux) go through the list you opened it from without closing
    it, folded folders' files too, and the header says which one it is. The list's selection
    follows. From the Files panel and the File popup it holds that one file.
- **Diff tab**: one file's unified diff with line numbers, the same screen as the Diff
  popup and a diff kept beside. A language it has rules for shows in its syntax colors,
  and a working file's diff follows the file as it changes.
  - **Next Change** and **Previous Change** (`↓ ↑` in the header, `F7` and `⇧F7`, or
    `⌃⌥⇧↓` and `⌃⌥⇧↑`) go from change to change; a band at the left marks the one it is
    at. On a Mac laptop, F7 needs `fn` unless the function keys are set as standard ones.
  - At the last change of a Diff popup opened from a list, one more press says which file is
    next and another goes there, to its first change; backward, to the previous file's last. A
    key held down stops at the last change.
  - **Mark as Read** (the check in the header, or `v`) marks a file not committed yet as read
    at the version shown, and turns off when the file changes. At the last change, one more
    `F7` says so and another marks the file and goes to the next unread one. A diff cut short
    is marked only with the check or the key.
  - These open a Diff tab directly: a double-click in the Restore Rolled-Back Changes and
    Rebasing Commits dialogs, Show Diff in a New Tab in Commit details, Show Diff in New
    Tab in the Stash tab, and Show Changes to Parents on a merge commit (a tab per
    parent).
- **File popup**: a file over the window, read only, with line numbers and syntax colors
  (see [The file popup](#the-file-popup)). It follows the file and, from the Files panel, its
  git status as they change.
  - Show Diff (a changed file; it comes and goes with the change) opens its Diff popup
    instead, and goes while a link in the popup shows another file. A file opened before the
    Files panel shows its colors has none: open it again once they show; **Keep Beside** and
    **Open in New Tab** move the file to an editor pane; ×, Esc or a click outside closes it.
  - A file of a machine whose space Herdr no longer lists opens nowhere, with a notification
    that the machine can't be reached.
- **Edit Source** in Commit details opens the file on disk in an editor pane of a new tab.
- **Revision file tab**: Open Repository Version opens a commit's file read only, in a tab
  named with its short hash. A tab Herdr kept from before files were edited in editor panes,
  of a file on disk, opens read only the same way, with **Open in Editor** in its header.

### User filter

Type a few letters: the repository's authors narrow as you type. Check several people
by clicking or with ↑ ↓ and Enter; the list keeps the commits of any of them. Enter with
no row selected adds what you typed as a part of a name or email to match.

### File icons

Files and folders in the changed-file trees, the Files panel and a diff's header
show the [Atom Material Icons](https://github.com/AtomMaterialUI/iconGenerator) icons
(the light or dark variant with Herdr's look). See [Icons and size](#icons-and-size) for
their license.

## Git operations

- **Stash** with a message, keeping the index or including untracked files. From the
  Stash tab: apply, pop (restoring the index, or onto a new branch), drop and clear.
- **Merge, Rebase, Pull, Update Project**: straight from a branch's menu, or from a
  dialog with options.
  - Update Project fetches and merges or rebases your branch (or resets it to the remote
    branch), then an **Update Info** tab lists what came in.
  - Update brings a branch you aren't on up to its remote branch without checking it out.
- **Cherry-Pick** and **Revert Commit** for one commit or several, or for some files of a
  commit (Cherry-Pick Selected Changes, Revert Selected Changes).
- **Reset Current Branch to Here…** (soft, mixed, hard, keep) and **Reset HEAD…**. A hard
  reset records your local changes first; Restore brings them back, staging included,
  even onto another commit.
- **Fix older commits**: Undo Commit, Edit Commit Message, Fixup, Squash Into, Drop
  Commits, Squash Commits, extract or drop some files of a commit, and Interactively
  Rebase from Here (reorder, pick, edit, reword, squash, fixup, drop in one dialog).
  Commits already pushed to `main` or `master` can't be edited.
- **Conflicts**: when an operation stops on conflicts, the Conflicts dialog opens. Accept
  yours or theirs per file, resolve every simple conflict at once, or open the
  three-pane Merge Revisions dialog and pick chunk by chunk.
- **Smart operation**: when local changes are in the way of a checkout, merge, pull,
  rebase, cherry-pick, revert or a history edit, see the files and let Workbench stash
  them, run it, and put them back. Fixup and Squash Into are the exception: they commit
  your checked changes. Force Checkout records your changes before it throws them away.
- **New Tag, Rename branch, Push All up to Here, Push Tag.**
- **Remotes**: Manage Remotes lists every remote with its URL (a password or token in it
  hidden); add, edit or remove one
  there (or edit and remove from a remote's folder in the Branch tree).
- **Patches**
  - Create Patch from commits (Log panel) or from the local changes you check (VCS
    Operations popup), to a file or the clipboard.
  - Apply Patch from a file or the clipboard, picking which of its files to apply. A
    patch that doesn't fit is applied with a 3-way merge, and conflicts open the
    Conflicts dialog.
- **Compare and browse** in space tabs: two branches' own commits, the working tree
  against a branch or a commit, two commits, a file against its commit's parents, the
  repository at a revision, history up to a commit, Get from Revision or Branch. While
  one of these tabs has the focus, the panels show the repository it was opened on.
- **New Worktree** from a branch, opened as a new space that sits under the repository in
  the sidebar. The location starts where Herdr puts a worktree it makes:
  `<worktrees.directory>/<repository>/<branch>` from Herdr's settings.json
  (`~/.herdr/worktrees` when it isn't set), the branch's letters, digits, `.`, `_` and `-`
  kept as they are and anything else a dash. A location that is taken is refused with
  git's words, as when Herdr makes a worktree. A remote branch without New branch is
  checked out as a detached HEAD at its commit. A new branch made from a remote branch
  tracks nothing. **Open as Worktree…** on a pull request opens the same dialog on the pull
  request's branch: it fetches that branch first, and while it can't be had, Create stays off
  with the reason and no other branch is offered. Without a local branch of that name, the new
  branch gets the name and tracks the pull request's branch; under another name it tracks
  nothing. With one, that branch is opened as it is, and a line says how far ahead or behind the
  pull request's it is; when it tracks another branch than the pull request's, a warning names
  that one. When git makes a branch for
  the worktree and then can't
  make the worktree, the branch stays, and the error says so, with the upstream git saved
  for it if any. When git reports an error after it made the worktree (a `post-checkout`
  hook that fails), the space opens all the same and a notification shows git's words. For a
  space on this computer, once the space is open, every enabled Herdr plugin that listens for
  `worktree.created` in Herdr's `plugins.json` (`$XDG_CONFIG_HOME/herdr`, else
  `~/.config/herdr`) and supports this system runs in the background, all of them at once,
  each in its own folder for up to 5 minutes, as Herdr's terminal app runs it after it makes
  a worktree (copying `.env` files, say). The dialog and the space don't wait for them, so an
  agent started in the new space right away may start before the setup is done. One that
  fails, runs out of time or can't start shows a warning with its name and the end of what it
  said, with passwords and tokens in URLs shown as `***`, as soon as that plugin ends; output so
  long that Herdr cut it, or whose last line is too long, isn't shown, the warning only says so.
  A plugin that runs out of time is stopped, but programs it started may go on running. The worktree and its space stay. On
  Windows, or when Herdr's folders can't be read, one warning says the setup didn't run. A
  space on another machine opens with no plugin run.
- **Git console**: the Git panel's Console tab (a space tab in other layouts) with every
  git command Workbench ran that may change the repository and its output (the start and
  the end of a long one), under a row for each day, with passwords and tokens in URLs
  shown as `***`. An error strip has View in Console when the console has that failure.
  Clear All empties that console only: the log stays for the others, and Git Console or
  View in Console shows all of it again on the console they bring forward. Soft-Wrap cuts
  long lines to the width, in every console at once.

### Undo a rollback or a branch delete

**Rollback** records the files it is about to throw away inside the repository first.

- **Right after it**, a row under the Commit panel says `Rolled back N files.` with
  **Restore…**.
- **Any time later**, the toolbar's **Restore Rolled-Back Changes…** lists the last 50
  rollbacks. Pick one, check the files (double-click one to see its diff), press Restore.
- **A file you changed again** since the rollback is never overwritten: it is skipped
  and the dialog says why.
- **A new file still on disk** as it was recorded (rolled back with
  `Delete local copies of added files` off) counts as restored.
- **What was staged comes back too**, so `git status` reads as it did before the
  rollback. A file you staged something else for since keeps that staging, and the
  dialog says so.

**Deleting a branch** records it in the repository first.

- **Right after it**, a row under the Log panel says `Deleted branch 'x' (1a2b3c4).` with
  **Restore**: the branch comes back at the same commit, tracking the same remote branch,
  without checking it out.
- **Any time later**, the Branch tree's **Deleted Branches…** button lists the branches
  deleted in this repository, newest first; check several and press Restore. git keeps
  them for about 30 days.
- **A branch of that name made meanwhile** is left alone.
- **A branch checked out in another worktree** asks once: **Detach and Delete** switches
  that worktree to a detached HEAD at the commit it is on, then deletes the branch. Nothing in
  the worktree is removed: changed, staged and untracked files stay as they are, and removing
  the worktree folder is left to Herdr's worktree removal. The question also says how many
  commits only that branch has; they stay at that worktree's HEAD. If the branch leaves that
  worktree or that count changes before you press the button, or a commit lands on the branch
  as the button runs, nothing changes and the error says what changed. A commit that lands
  just after the worktree is detached keeps the branch: the error says the worktree is detached
  and how to put it back. Refused, with the reason in the error: a branch checked out in more than
  one worktree, a worktree whose folder is gone or can't be entered, and one a Herdr terminal
  is in (close the space it's in, or end that terminal), since an agent there would go on
  committing on no branch. A merge, cherry-pick or revert in progress there is refused too, so
  its Continue still commits to that branch. Detaching needs git 2.46 or later; an older git
  is refused and nothing changes.

### Force push

- **Force Push** sits under the ▾ next to Push in the Push dialog. It is **always
  `--force-with-lease`**: git refuses if someone pushed to the remote branch since your
  last fetch. A plain `--force` is never used.
- **It is disabled on `main` and `master`**, including a branch that pushes to a remote
  `main` or `master`.
- **There is no place to type a password**, passphrase or GPG PIN. A remote that asks
  for one doesn't hang: the push fails and the dialog shows a hint to set up a credential
  helper or SSH agent, then git's error. Your commit is already made; set it up and
  press Push again. A push the remote or a hook refused shows git's error alone.

## Editor pane

Cmd-click a file path in an agent's conversation and the file opens in Herdr instead of in
another app, also in a space on another machine: in the editor pane of the conversation's tab
when it has one, else in a popup over the window.

An editor pane holds the files of one Herdr tab, each in a **file tab**. Read markdown drawn
block by block, read and edit code with syntax colors, look at images, save with cmd+S, and
put a document's shell command into a terminal's input line. `cmd-o` lists the paths a
conversation printed and opens the one you pick, for the paths a cmd-click can't reach.

![The editor pane](preview-viewer.png)

- **Markdown** (`md`, `markdown`, `mdx`): rendered block by block, with code blocks as
  cards. The header's `Rendered | Source` switch shows
  the source, in syntax colors, which you can edit.
- **Code and text**: an editor with line numbers and syntax colors, and you can edit them.
  `html` is code here: you see and edit its source, not the page.
- **Images**: drawn no wider than the pane. An `svg` also has the `Rendered | Source`
  switch, and its source can be edited.
- **File tabs** (see [File tabs](#file-tabs)): one row of tabs over the shown file. A file
  you glance at opens in the **preview tab**, its title dimmer and in italics, which the next glance
  reuses; a file you type in, or open on purpose, keeps a tab of its own.
- **Saving** (cmd+S, Ctrl+S on Windows and Linux): edits are saved with that key or the header's `Save` button, **never on
  their own**. The one exception is a checkbox click in a file without edits (see
  [Edit and save](#edit-and-save)).
- **Drafts**: unsaved text is kept on disk as you type, so a closed pane or a restart doesn't
  lose it (see [Drafts](#drafts)).
- **Find and replace** (cmd+F, cmd+R): in the code view, the sources, the markdown rendering
  and a large file's rows, a find bar under the header finds with Match Case, Words and Regex,
  and in the code view and the sources replaces one match or all of them (see
  [Find and replace](#find-and-replace-cmdf-cmdr)).
- **One editor pane per tab**: the editor pane already in the tab takes the next file, so
  panes don't pile up, and `←` goes back to the file before. A file reloads when it changes
  on disk.
- **Loading**: while a newly opened file is read, or an edited svg's preview is written, a
  small turning arc shows at the top left of the body, where a notice's text starts.
- **New tab**: the header's `Open in New Tab` button opens the file in an editor pane of a
  Herdr tab of its own.
- **`>_` on shell blocks**: types a code block's command into a shell pane below the editor
  pane, without running it (except when a zsh's keys differ from the ones remembered, or
  the terminal's interrupt character was changed, see
  [Known limits](#editor-pane-and-file-popup)).
- **Path picker** (`cmd-o`): a popup of the file paths in the focused conversation; pick one
  to open it where a cmd-click would (see [The path picker](#the-path-picker-cmd-o)).
- **File popup**: with no editor pane in the conversation's tab, a cmd-click or a pick opens
  the file in a popup over the window, for reading, and splits no pane. `Keep Beside` puts it
  in an editor pane right of the conversation (see [The file popup](#the-file-popup)).
- **Remote spaces**: in a space on a Linux or macOS machine, the editor pane shows, edits
  and saves that machine's files, and `>_` types into a shell there (see
  [Remote spaces](#remote-spaces)).
- **Outside Herdr** (Finder, another terminal) files keep opening in their default apps, as
  the system decides: Workbench changes no default app.

### File tabs

- **The row.** Tabs sit in one row over the file and scroll sideways when they don't fit; the
  shown tab is always in view. Two files of the same name get their folder after the name. A
  tab with unsaved edits has a dot, and each tab has `×`.
- **The preview tab.** One press on a file in the Files panel, a cmd-click, a pick in `cmd-o`,
  a link in a markdown document and `←` open the file in the preview tab, its title
  dimmer and in italics. The next file opened that way takes its place, so glancing through files leaves no
  trail of tabs. In a Herdr tab without an editor pane, the first three open the
  [file popup](#the-file-popup) instead.
- **Keeping a tab open.** The preview tab becomes an ordinary tab, in the same place, when you
  type in it, double-click its title, double-press the file in the Files panel, or pick
  `Keep Tab Open` in its menu. These open a file in a tab that stays: Open in Right Split and a
  Cmd-press in the Files panel, Open in New Tab, a popup's `Keep Beside` and Edit Source.
- **A file already open** shows in its tab instead of opening again. A cmd-click on
  `app.ts:42:7` puts the cursor on line 42, column 7, in a new tab or an open one.
- **Large files.** A preview of code over 15 KB is drawn as rows without the editor, under
  `Large file preview: shown without the editor`; `Edit` keeps the tab open in the editor.
  Code over 100 KB opens in a kept tab without colors, under
  `Large file: shown without colors`, and `Turn on colors` colors it. Coloring a large file
  holds up every mod while it runs. JavaScript and TypeScript with unbroken words hundreds of
  characters long (hex data, say) take as long at a smaller size, so they open the same way,
  under `Very long words: shown without colors`. The Revision file tab leaves the colors out too,
  without a line that says so.
- **Closing.** `×` closes a tab. A tab with unsaved edits asks first, in a band under the
  row: `Save the changes to <name> before closing?` with `Save`, `Don't Save` and `Cancel`.
- **The tab menu.** Right-click a tab for `Close Tab`, `Close Other Tabs`, `Close All Tabs`,
  `Close Tabs to the Left`, `Close Tabs to the Right`, `Copy Path`, `Keep Tab Open` (on the
  preview tab only), `Select File in Files Panel`, `Reveal in Finder` and `Open in Associated
  Application` (where the header has them), `Compare with Same Repository Version` and
  `Show History` (both on once the file's git status is read: a changed file, a file in a
  repository). Clean tabs close at once and each tab with unsaved edits asks in turn; `Cancel`
  leaves it and the tabs not asked about yet open.
  - **`Select File in Files Panel`** brings the Files panel forward and selects the file. A
    file outside the panel's folder gets a notification, and the panel stays where it is.
- **The body menu.** Right-click in the code view or a source for `Cut`, `Copy` and `Paste`
  on the selection when you click inside it, else where you clicked: `Cut` and `Copy` with text selected, `Paste` with text on
  the clipboard. A popup has no body menu.
- **The last tab.** Closing it also closes an editor pane opened beside a conversation, as
  long as the Herdr tab holds another pane and no other Workbench pane (another editor pane
  or a git screen). Any other editor pane stays, empty: one that is its Herdr tab's only pane
  stays so the Herdr tab stays.
- **Keys.** cmd+S (Ctrl+S on Windows and Linux) saves the shown tab. `cmd-w` is Herdr's everywhere, in an
  editor pane too, and closes the whole Herdr tab, not the file tab. In an editor pane Workbench
  opened (from Files, the file popup or a link), unsaved text already written as a draft stays on
  disk, up to 400,000 UTF-16 units (an emoji counts as two) and 1 MiB as a draft file; the last
  seconds of typing before the close can be lost. It doesn't come back by itself: open the file
  in another such pane and press `Restore` on its band. An editor pane opened by hand with only
  `file` in its props keeps no draft (see [Drafts](#drafts) and
  [Known limits](#editor-pane-and-file-popup)).
- **After a restart** an editor pane comes back with its tabs, its preview tab, the tab that
  was shown and each tab's cursor line. An editor pane a layout places keeps neither its tabs
  nor drafts on disk: it starts empty, or on the file the layout names, each time.

### Drafts

- **Written as you type.** Unsaved text goes to a draft in the app home's
  `data/workbench/drafts/` 1 second after you stop typing, and at least every 5 seconds while
  you type. The last seconds of typing before a pane closes can be lost, and a text over
  400,000 UTF-16 units (an emoji counts as two), or one whose draft would pass 1 MiB, gets no draft: its edits last only
  while its pane is open, and the status says `Unsaved changes not kept as a draft`.
- **Gone when settled.** Saving, `Don't Save` and reloading the disk text delete the drafts
  the pane knows; a draft it could not read stays until the 30-day cleanup. `Don't Save`
  closes the tab at once, without waiting for the delete; when the delete fails, the draft
  comes back the next time you open that file.
- **Asked about before closing.** A tab not shown since the restart, or whose draft could not
  be read yet, is asked about like a tab with unsaved edits when it has a draft. Until the tab
  has looked for its draft the question takes only `Cancel`, and a tab found clean then closes
  without it. When the draft or the file itself can't be read, `Save` and `Don't Save` act on
  the edits shown, and the draft not read stays.
- **Back after a restart.** An editor pane that comes back brings each tab's unsaved text back
  as unsaved edits. When the file changed on disk meanwhile, the status says
  `Changed on disk` with `Reload` and `Overwrite`, as for any edit.
- **A closed pane's drafts.** Open that file in any editor pane and a band offers
  `Unsaved draft from <time>` with `Restore` and `Discard`. `Discard` stops the offer; the
  draft stays on disk, and comes back if its own pane starts again. `Restore` takes the draft
  only while its pane is still closed and the draft is as offered; otherwise the band goes and
  the status says why, and a newer draft its pane wrote stays that pane's.
- **Cleaned up after 30 days**: a draft not written for 30 days is deleted, once each time the
  mod loads. When the editor pane that was to clean up closes first, or the cleanup fails or
  can't look into every pane's folder, the next one does.

### How a cmd-click opens a file

The mod is a **link handler**: Herdr hands it the cmd-clicks on terminal links that match
the rule in [`mods/workbench/mod.json`](mods/workbench/mod.json) (any file path), and
[`mods/workbench/link.js`](mods/workbench/link.js) decides what to do with each. Herdr
does this **only in a personal layout** (see [Turn on cmd-click](#turn-on-cmd-click)).

- **Which files.** A path in any terminal that is a file on that terminal's machine. An
  extension in the [list](#extensions) opens in its view; another extension, or none, opens
  in the code view without colors when the first 4 KB are text (UTF-8, no NUL byte).
- **Path forms.**
  - **Absolute paths.**
  - **`~/…`** (the home of the terminal's machine).
  - **Paths relative** to the clicked terminal's folder.
  - **Paths with a line number** (`a.md:12`, `a.md:12:3`, `a.md:12-20`): the cursor goes to
    the line and column Herdr reads after the path.
  - **Paths in backticks.**
  - **Paths with ASCII punctuation** after them.
  - **`file://` links** a program printed for that machine.
- **Letters of another script stuck to the end fall away.** `plan.md를` and `plan.md에서.`
  open `plan.md`, as the path picker reads them. ASCII letters or digits stuck to it
  (`plan.md-v2`) make it no path.
- **Bare file names don't reach the editor pane.** Herdr hands `RECIPE.md` or `c.json:3` to no
  link handler and opens one it finds in its own file preview;
  [the path picker](#the-path-picker-cmd-o) finds them.
- **Where it opens.** It depends on the clicked conversation, the pane you clicked in, not
  the focused one.
  - **An editor pane showing in that tab** takes the file in its preview tab, so no pane is
    added, and that pane becomes the conversation that last sent a file to the tab.
  - **Otherwise, or when that editor pane doesn't take it within about 0.4 s**, the file opens
    in the [file popup](#the-file-popup) over the window, at the clicked line, and no pane is
    split.
  - **A terminal a layout draws without a pane** has no conversation: an editor pane showing
    in its space takes the file, one the layout placed too, and when none takes it within
    about 0.4 s it opens in the file popup without `Keep Beside`.
- **Everything else goes on.** A path Workbench can't show (a file outside the list that
  isn't text, a folder), a file that doesn't exist, or a click whose popup Herdr can't open
  goes on to Herdr's usual opener on this computer (the file's default app) and does nothing in a
  remote space.
- **A click that opens nothing says why.** When nothing else will open it (a path Herdr
  didn't find on this computer, any path in a remote space, no other link handler after
  Workbench), a notification gives the reason, in Workbench's language:
  - **`No such file`** with the path it looked for (`No such file on <machine>` in a remote
    space).
  - **`Couldn't read this as a path`** when a letter, digit, `_` or `/` follows the
    extension (`plan.md-v2`).
  - **`Can't show this file`** for a file outside the list that isn't text.
  - **A machine out of reach or a Windows machine**, and a popup Herdr refused, in
    Workbench's words for them.
- **Remote spaces.** On Linux and macOS machines a cmd-click works the same, on that
  machine's files. On a Windows machine it opens nothing and says so.

### The path picker (cmd-o)

`cmd-o` opens a popup at the top of the window with the file paths the focused conversation
printed, and opens the one you pick where a cmd-click would. It works the same in a space on
this computer and in a [remote space](#remote-spaces).

It is there for what a cmd-click can't reach: bare file names (`RECIPE.md`), paths scrolled
off the screen, and use from the keyboard alone.

- **Which paths.** From the focused terminal's screen and the **1000 lines** above it:
  - **Absolute paths**, `~` paths and paths relative to the terminal's folder.
  - **Paths with a line number** (`a.md:12`, `a.md:12:3`, `a.md:12-20`; the number is
    dropped: the file opens where its tab's cursor was, or at the top).
  - **Paths in backticks.**
- **Which files.** Only files with an extension in the [list](#extensions) that exist on
  that terminal's machine, newest (lowest on screen) first, each once, **at most 30**. Each
  row shows the file name and its folder.
- **Older paths join later.** The screen's paths show at once; older ones from the lines
  above join below them when Herdr has read those, which can take a few seconds in a
  terminal left alone a while. Until then a spinner under the list says
  `Looking further back for paths…`.
- **Picking.** Type to keep only the paths that contain what you typed (case ignored). ↑↓
  move, Enter or a click opens. Esc, the `Esc` button or a click beside the popup closes it
  and changes nothing.
- **Where it opens.** An editor pane showing in the conversation's tab takes the file in its
  preview tab, so no pane is added; otherwise, or when that editor pane doesn't take it within
  about 0.4 s, the file opens in the [file popup](#the-file-popup).
- **When it closes.** The picker closes once that is settled, within about 0.5 s. When Herdr
  can't open the popup, a notification says so and the picker stays open for another pick.
- **Focus.** With focus on an editor pane beside a conversation, the picker reads the
  conversation that last sent a file to that tab (by cmd-click or this picker) while it is
  still a terminal in the tab, else the tab's conversation (an agent's terminal first).
  Anywhere else without a terminal (an editor pane alone in its tab, another mod) it says
  `Click a conversation terminal, then press again.`
- **Its other lines**:
  - **A small turning arc** while it looks, at the left where these lines start.
  - **`This conversation shows no file path to open.`**
  - **`No path matches.`**
  - **The two remote notices** below.
  - **`Couldn't look for paths: <reason>`** for any other failure (the terminal closed,
    say).

### The file popup

With no editor pane showing in the conversation's tab, a cmd-click or a pick opens the file
in the **file popup**: a dialog in the middle of the window, 0.8 of its width and height,
over the dimmed window. A press on a file in the Files panel of a Herdr tab without an editor
pane opens the same popup.

It shows the file without an editor, and the tab's panes stay as they are. Herdr does not
keep it: after a restart it is gone.

- **Closing.** Esc, a click outside the popup, or the header's `×` (`Close`).
- **Read only.** Code and the markdown and svg sources are drawn as rows, with line numbers
  and colors, and take no typing; a checkbox click changes nothing, and cmd+S does nothing, so
  an Esc or a stray click can't lose an edit. The `Rendered | Source` switch, a code block's
  copy button, links and `←` work inside the popup, and it reloads when the file changes on
  disk. To edit, keep it beside or open it in a new tab.
- **At the clicked line.** A cmd-click on `app.ts:42` starts the code at line 42, marked.
- **Find only.** cmd+F finds in the code, the sources and the rendering. There is no replace
  row, so cmd+R opens the find row only (see [Find and replace](#find-and-replace-cmdf-cmdr)).
- **No `>_`** on shell blocks: a popup has no pane to open a shell below. Keep it beside to
  use `>_`.
- **Header buttons**, left to right: `Show Diff` (a Files panel file with changes),
  `Keep Beside`, `Open in New Tab`, `Open in Associated Application`, `Reveal in Finder` and
  `×`: `Open in Associated Application` only on macOS and Linux, `Reveal in Finder` only on
  macOS, and neither for a file on another machine.
- **`Keep Beside`** opens an editor pane with the shown file in a tab that stays, to the
  right of the clicked conversation (from the Files panel, of the pane that had the focus),
  and closes the popup. That conversation becomes the one that last sent a file to the tab,
  so the tab's next cmd-clicks go to this editor pane, with no popup.
  - **A popup from a terminal without a conversation** (a layout's terminal block) has no
    `Keep Beside`.
  - **When the conversation pane has closed meanwhile**, a notification says
    `Couldn't keep it beside`, the popup stays, and `Keep Beside` leaves its header.
- **`Open in New Tab`** opens the file in an editor pane of a new Herdr tab (see
  [Open in a new tab](#open-in-a-new-tab)), and the popup closes once the tab is right after
  the current one and shown.
  - **Until then** `Open in New Tab`, `Keep Beside`, `×` and Esc do nothing; the rest of the
    popup, such as the `Rendered | Source` switch, still works.
  - **When the tab can't be moved or shown**, a notification says
    `Couldn't switch to the new tab` and then the popup closes; the tab is still open, so
    pick it from the tab bar.
  - **Each click opens one tab.**
  - **A click beside the popup, or a new popup, still closes it meanwhile.** When Herdr
    lists the tab within about 0.2 s, it is moved and shown then, unless you have switched
    to another tab by then, which stays shown. If that fails, you switched, or the tab isn't
    listed in time, the tab stays unshown and the same notification comes.
- **From the top.** An editor pane you keep it beside or open it in a new tab with starts at
  the top of the file, rendered.
- **One popup at a time.** A new popup closes the one shown before. `cmd-o` over a popup
  opens the path picker on top of it, and the pick opens as above: with no editor pane in
  the tab, its popup takes the old one's place.
- **Remote spaces.** A popup from a space on another machine shows that machine's file.

### Remote spaces

An editor pane reads and writes the files of the machine its space is on. In a space on
another machine connected to Herdr, open a file with a cmd-click or `cmd-o`; links, `←` and
editor panes in tabs of their own then stay on that machine. **Linux and macOS machines are
supported.**

- **The same as on this computer**: markdown (rendered and source), code, images with the svg
  switch, pictures in markdown (relative to the document's folder, or absolute, on that
  machine), the size limits and notices, editing, cmd+S, checkboxes, `Changed on disk`, the
  save failures, and `Open in New Tab`, which opens the tab in the same remote space and
  takes unsaved edits along.
- **No `Open in Associated Application` or `Reveal in Finder`** in the header or the tab menu:
  both act on this computer, where the file is not.
- **Changes show within about 3 seconds.** Every 3 seconds the editor pane asks the machine for
  the file's checksum and reads the file again only when it changed. With unsaved edits it
  reads nothing over them and says `Changed on disk`, as on this computer.
- **Saving** writes the file on that machine.
  - **Just before writing, the editor pane reads it again**: if it no longer holds the text last
    read, nothing is written and the status says `Changed on disk`.
  - **The file keeps its mode** (an executable stays executable), and a file opened through
    a symbolic link stays a link, with its target changed.
  - **The text passes through a copy** in the data folder on this computer, deleted once the
    write ends.
  - **Failures show as on this computer** (`No write permission`,
    `Not saved: couldn't check permission`, `File deleted`, `Too large to save`,
    `Couldn't save`).
- **Links** in a remote document: markdown, code and image files open in the editor pane; any
  other file gets a notification, `Can't show this file`, with its path. `~` is that
  machine's home. Web and mail links open on this computer (see
  [Known limits](#editor-pane-and-file-popup)).
- **Out of reach.** When the machine can't be reached, the editor pane shows
  `Can't reach the machine <name>.` instead of `This file no longer exists.`, and the picker
  says the same.
  - **Unsaved edits stay** in the editor, the status beside the file name says
    `Can't reach <name>` with the save button still there, and a save meanwhile fails the
    same way.
  - **Once the machine is back**, the status goes and the editor pane reads the file again at its
    next check.
- **Just after Herdr starts**, a remote editor pane whose space Herdr hasn't listed yet shows a
  turning arc and reads and saves nothing; it reads the file once the space is listed.
- **Windows machines are not supported.** The editor pane and the picker show
  `Files on Windows machines can't be shown yet.`, and a cmd-click there opens nothing and
  shows the same words in a notification.
- **`>_` types into a shell on that machine.**
  - **The shell pane opens there**, in the folder of the conversation terminal beside the
    editor pane on that machine, the one that last sent a file to the tab first (in an editor
    pane alone in its tab, the document's folder; without either, that machine's home).
  - **The zsh** is the one `command -v zsh` finds in that machine's login shell, else the
    first of `/bin/zsh`, `/usr/bin/zsh`, `/usr/local/bin/zsh` and `/opt/homebrew/bin/zsh`
    there.
  - **With none, no pane opens** and a notification says
    `There's no zsh on that machine, so it can't be inserted. Use the copy button and paste it.`
  - **The command passes through a file** in `~/.cache/workbench/shell/` on that machine
    (folder mode 700), which the shell deletes as it takes it, and the zsh's keymap through
    a `.keymap` file beside it, which the editor pane deletes once read; nothing goes into the
    data folder on this computer.
  - **The editor pane waits longer for that shell**: 1.5 seconds after the key, 5 seconds after
    the line that teaches it.
- **`>_` on a machine out of reach** opens no pane and types nothing; the notification says
  `Can't reach the machine <name>`.

### Edit and save

- **Where.** The markdown source, the svg source and the code view take typing. The markdown
  rendering, images (an svg's picture too), the code block cards inside a document and the
  notices do not.
  - **An empty (or blank) markdown or svg file** shows `This file is empty.` on its
    rendering side, and its `Rendered | Source` source is ready to type; back on the
    rendering, what was typed is drawn.
  - **An empty (or blank) code file** opens as an empty code view.
  - **An empty `svgz` or picture** still gets only the notice. An `svgz` has no source view.
  - **The sources wrap long lines** to the pane; the code view does not. All three have line
    numbers.
  - **In the [file popup](#the-file-popup)** none of them takes typing.
- **Edited.** Once you change something, the header shows `Edited` and a `Save` button.
  cmd+S or the button writes the file and both go away; so does undoing your change by hand.
  cmd+S with nothing changed does nothing.
- **Status.** That spot in the header is the file's status: a failed save or a change on
  disk shows there too, in red, in place of `Edited`. In a narrow pane the file name and
  folder are cut first, then the status; hover it to read all of it. Narrower still, the
  buttons hide whole from the right end, `Save` last.
- **Kept per file, in a draft.** Edits not yet saved stay with the file's tab: switch tabs,
  follow a link or cmd-click another file, and when you return to the file your edits and
  their status are back. Closing a tab with edits asks first. Closing the pane or quitting
  Herdr asks nothing, and the edits come back from their [draft](#drafts).
- **Preview before saving.** Switch an edited source to `Rendered` and you see the document,
  or the svg's picture, drawn from your edits. The file is not written.
- **Changed outside.** If the file changes on disk while you have edits (an agent wrote it,
  say), the editor pane does not read it over them. The status says `Changed on disk`, and two
  buttons take the place of `Save`: `Reload` (drop your edits and show the disk) and
  `Overwrite` (save yours over it).
  - **A save that finds the file changed** since the editor pane last read it writes nothing and
    shows the same.
  - **You can keep typing meanwhile.**
  - **Without edits the editor pane reloads by itself**, as before.
- **Save failures.** When a save fails, the status says why, `Save` stays, and your edits
  stay:
  - **`No write permission`**;
  - **`Not saved: couldn't check permission`** when the check before writing gave no answer,
    so the file was left as it was (a Windows window saves its own files without that check);
  - **`File deleted`** (this also shows as soon as an edited file disappears);
  - **`Too large to save`** (over 1 MiB, 1,048,576 bytes);
  - **`Couldn't save`** for anything else, where hovering it shows the error.
- **Checkboxes.** Clicking a task box (`- [ ]`) in the rendering flips it and turns that
  source line's `[ ]` into `[x]` or back.
  - **With no edits in the file it is saved at once**, the one exception to "never on their
    own"; if the file changed on disk meanwhile, nothing is written and the status says
    `Changed on disk`.
  - **With edits, the click joins them** and stays `Edited`.

### Find and replace (cmd+F, cmd+R)

- **Where.** The code view, the markdown and svg sources and the markdown rendering in an editor
  pane, the rows of a large file's preview, and the code, sources and rendering of the file popup.
  Replacing works only in an editor pane's code view and sources.
- **Keys.** On macOS, find is cmd+F, replace cmd+R, the next match cmd+G or F3, the one before
  Shift+F3, and Esc closes. On Windows and Linux they are Ctrl+F, Ctrl+R, F3, Shift+F3 and Esc.
  `cmd-shift-g` is the Git panel's key, so it doesn't go to the match before. The bar's `↑`, `↓`
  and `×` tooltips show these keys. The keys work only while the keyboard is in the file: in an
  editor pane, click in it first; the file popup has the keyboard as soon as it shows.
- **Opening.** cmd+F opens the find row under the header. In the code view and the sources, a
  selection of one line, up to 200 characters, fills it in; otherwise it holds the last query,
  selected.
- **Replace row.** In the code view and the sources, cmd+R opens a replace row under the find
  row too (the replacement, `Replace` and `Replace All`). In the markdown rendering and the file
  popup it opens the find row only. In a large file's preview rows it keeps the tab, turns the
  rows into the editor, then opens the replace row, handing over the query, the options and the
  current match.
- **Options.** Three buttons right of the query turn them on and off: `Cc` Match Case, `W`
  Words and `.*` Regex. All start off, so case is ignored and what you type is found as it is.
  - **Words** skips a match cut out of a longer word: one whose first character and the
    character before it are both letters, digits or underscores, or whose last character and
    the one after it are. A match that starts or ends with a space or punctuation isn't held
    back at that end. Korean letters count as letters.
  - **Regex** reads a JavaScript regular expression, and `^` and `$` match at every line. A
    pattern that doesn't compile shows `Bad pattern`, and one that matches empty text (`a*`,
    `^`) shows `Vague pattern`; neither finds anything.
- **Showing the matches.**
  - **Code view and sources**: the current match is selected and scrolled to. The matches get
    thin marks on the right edge, over the scrollbar, one for each 1/500 of the height that holds
    any, and the current one a thicker mark in a
    color of its own. The text itself isn't painted (see [Known limits](#find-and-replace)).
  - **Rows** (a large file's preview, the file popup's code and sources): the matches are
    painted and the current one in a color of its own; its line is marked and scrolled to the
    middle of the view, sideways too when needed. The marks on the right edge are there too.
  - **Rendering**: every match is painted and the current one has a color of its own; it
    scrolls to the middle of the view. It finds the words as they show, and not in code block
    cards, link addresses or pictures: switch to `Source` for those.
- **Moving.** Enter, `↓`, cmd+G and F3 go to the next match, Shift-Enter, `↑` and Shift+F3 to
  the one before, wrapping at the ends. Typing goes to the first match from the cursor on (from
  the top of the view in the rendering and the rows). With the bar closed, cmd+G, F3 and
  Shift+F3 open it on the last query and take one step, and the keyboard stays in the editor;
  with no last query they do what cmd+F does.
- **Count.** The bar shows where you are, such as `3/12`; `12 results` when none of them is the
  current one (after an edit); or `0 results`. From 10,000 matches on it counts `10000+`. A large
  file is searched a part at a time, so the count grows while it searches.
- **Replacing.** `Replace`, or Enter in the replacement, replaces the current match when the
  selection is exactly one match, then goes to the next one; with the selection on no match it
  only goes to the next one. `Replace All` finds every match, past 10,000 too, then replaces
  them at once, without asking; one cmd+Z brings them all back. A replace is typing: the header
  reads `Edited`, a draft is kept and a preview tab stays open. Saving is still yours to do.
- **The replacement.** With Regex off it goes in as typed. With Regex on it reads `$1` to `$99`
  (a group), `$<name>` (a named group), `$&` (the whole match), `$$` (one `$`), `\n` (a line
  break), `\t` (a tab), `\\` (one `\`), `\l` and `\u` (the next character in lower or upper
  case) and `\L` and `\U` (lower or upper case up to `\E` or the end). A group the pattern
  doesn't have, or any other character after `\`, shows `Malformed replacement string` and
  replaces nothing.
- **Slow patterns.** A regex that takes too long on one search is stopped with `Pattern takes too
  long`. With the same options it isn't run again while the editor pane (or the popup) is open,
  in any of its tabs, even after other queries or the bar closed and opened again; changing the
  query or an option searches again (see [Known limits](#find-and-replace)). A Replace All whose
  replacement takes too long to make stops the same way and replaces nothing.
- **Memory.** The query, the replacement and the options stay when the bar closes, and a bar
  opened next in any tab of the editor pane starts from the last ones you changed, while the
  pane is open; the file popup keeps them while it is open. A bar already open in another tab
  keeps its own and doesn't follow. A restart of Herdr starts them over.
- **Switching** between `Rendered` and `Source` keeps the bar and its words, and finds
  again in what shows.
- **Closing.** Esc or `×` closes the bar, takes the paint away and gives the keyboard back;
  in a popup the first Esc closes only the bar. Opening another file closes it too.
- **While you edit**, in an editor pane, the count follows your typing in the editor.

### Changed lines

The lines changed since the last commit (HEAD) are marked on the right edge of the editor, on
the left half of the strip the find marks use.

- **Colors.** An added line is `ansi2` (green in most themes), a changed line `ansi4` (blue), a
  line whose change is only spaces, tabs or line breaks inside it `ansi3` (yellow), and deleted
  lines a short `muted` mark at the line after them.
- **Where.** In an editor pane: the code view, with or without colors, and the markdown and svg
  sources, counting your unsaved typing; and the rows of a large file's preview, counting the
  file on disk. Not in the file popup, the markdown rendering, a Revision file tab or the Diff tab.
- **When it counts again.** When typing stops for 300 ms, when the keyboard leaves the editor,
  and when the file is read again from disk. A commit or checkout made in Workbench shows at
  once; one made elsewhere, such as in a terminal, within 10 seconds while the file shows with
  its marks (a markdown or svg tab showing its rendering reads nothing until you switch to the
  source). A pane behind another Herdr tab reads nothing either, and catches up as soon as it
  shows again.
- **Remote spaces.** The file is compared with the last commit by that machine's git. When git
  can't be asked (the machine is out of reach), it asks again every 10 seconds while the file shows
  and its pane isn't behind another Herdr tab.
- **The marks.** The height is split into 500 slices, and a long run of changed lines is one long
  mark. A find mark is drawn over the change mark it meets. A mark doesn't take the mouse: while
  the editor's scrollbar shows (just after you scroll with the wheel), pressing and dragging there
  scrolls, on a mark or beside one. Once the scrollbar has faded, a press there selects text, as
  anywhere else in the editor.
- **Keys**, with the keyboard in the file of an editor pane:
  - **Next Change** (ctrl+alt+shift+↓) and **Previous Change** (ctrl+alt+shift+↑), the same on
    every platform, put the cursor at the start of the next or previous change. At the last or
    the first change they do nothing; they don't wrap around.
  - **Rollback Lines** (cmd+alt+Z on macOS, ctrl+alt+Z on Windows and Linux) puts back, as the
    last commit has them, every change the selection touches, or with no selection the change on
    the cursor's line. A selection that ends at the start of a line leaves that line out. One
    undo (cmd+Z, ctrl+Z) brings your lines back. In a view that doesn't edit, it does nothing.
    It reads the file and the last commit again first, the last commit last: when a commit came in
    since the marks were counted or while it reads (one made in a terminal shows only within 10
    seconds), the file got an attribute that makes Git convert it on checkout (`ident`, `filter`,
    `working-tree-encoding`; its marks then go), the file's folder became a repository of its own,
    the text or the selection changed meanwhile, or the space now shows another machine than the
    marks were counted on, it puts nothing back and the marks catch up. Press it again then. After
    a move to another machine there are no marks, and it does nothing, until the file has been read
    there. In the find and replace fields it does nothing.
  - Both count your typing at once, without waiting for it to stop.
  - The rows of a large file's preview have no keys.

### Open in a new tab

The header's `Open in New Tab` button opens a Herdr tab right after the current one, in the
same space, holding only an editor pane with this file in a tab that stays, and switches to
it.

- **The button** is the first icon on the right (after `Keep Beside` in the file popup),
  there while a file is drawn, not on a notice such as `Too large to open.` or
  `This file no longer exists.`
- **The Herdr tab is named after the shown file** and follows it as you switch file tabs,
  follow links, go back and open files. It starts with an empty history.
- **The same file opens a new tab every time.**
- **Unsaved edits move with the file**, as the new pane's draft: the new tab shows them with
  their status, and the editor pane you left shows the disk text. When the draft can't be
  written they stay where they were, and the new tab shows the disk text.

### The markdown view

- **Full width.** The document uses the pane's whole width, body text at 13pt, with the
  folder (dimmed) and the file name at the top.
- **Blocks.**
  - **Headings** in three sizes (24, 19 and 16pt; level 4 and below bold body size), no
    underline.
  - **Lists** with filled dots, hollow dots one level in, numbers and checkboxes; lists of a
    different kind separated by a blank line are drawn apart.
  - **Tables** as wide as their content, bold header row, lines between rows only, column
    alignment kept.
  - **A thick rule** for `---`.
  - **Quotes** with a bar on the left and dimmed text, the blocks inside drawn the same way.
  - **Footnotes** as superscript numbers, listed at the end.
  - **Links, bold, italic, inline code and strikethrough** inside a paragraph work as
    before.
- **Code blocks** become cards: rounded, with a border, a top-to-bottom fade on a dark theme
  and one flat color on a light one.
  - **Bottom left the language**: its name when known (`JavaScript`, `Python`, `HTML` and so
    on), `Shell` for shell commands, `Mermaid` for `mermaid`, otherwise `Code`.
  - **Bottom right a copy button** that puts the whole block on the clipboard and turns into
    a check mark for a moment.
  - **Syntax colors**; long lines wrap inside the card; the card is as tall as its code,
    with no scrolling of its own, so the wheel over it scrolls the document.
  - **Clicking a card puts no cursor in it**, and its text can't be selected or edited.
  - **A code block in a list** is indented with the item's text, one in a quote sits inside
    the quote's bar.
- **`>_` on shell blocks.** A block with no language or with `sh`, `shell`, `bash`, `zsh`,
  `fish` or `console` also has a `>_` button (not in the file popup). It opens a shell pane
  below the editor pane and types the command into its input line.
  - **It does not press Enter** and does not touch the clipboard: check it, then press Enter
    yourself.
  - **The shell is zsh** and starts in the folder of the conversation terminal beside the
    editor pane (in an editor pane alone in its tab, the document's folder). With two
    conversations in the tab, that
    is the one that last sent a file to the tab (by cmd-click or the path picker) while it
    is still there, else an agent's terminal first.
  - **The next `>_` goes into the same shell pane** while it is open. If that shell is
    running a program, nothing is typed and a notification says so
    (`Not inserted into the terminal`).
  - **When it first opens the shell pane** it writes the command to a file in the data
    folder and sends zsh one line that teaches it a key, `ctrl+alt+F12`, puts that file's
    command in and clears the screen, so no line is left on the shell's screen. After that
    `>_` writes the file and presses only that key.
  - **Text you had typed at the prompt** is moved aside with zsh's push-line and comes back
    after the command (with vi keys too).
  - **The line also leaves zsh's keymap** in a file beside the command's, under a mark new
    for each press, so when a new zsh started in that pane is taught again, typed text is
    moved aside there too with emacs keys, and erased, not run, with vi keys or when the
    keymap is not known, as it is when that file carries another press's mark (see
    [Known limits](#editor-pane-and-file-popup)).
  - **If the shell has not taken the file** 0.5 seconds after the key (3 seconds after the
    line), a notification says the command did not go in
    (`Couldn't insert into the terminal`) and the next `>_` teaches the shell again.
  - **In a remote space** the shell and its file are on that machine (see
    [Remote spaces](#remote-spaces)).
- **Pictures.** A local picture on a line of its own (`![alt](path)`, relative to the
  document's folder, or absolute) is drawn in the document: as wide as the pane at most,
  never larger than itself, at most 420 high, centered. One that can't be read shows
  `Couldn't read image: <path>` in its place.

### Extensions

The list lives in [`mods/workbench/extensions.json`](mods/workbench/extensions.json). It
says which view and colors a file gets, and the editor pane, the path picker and the link handler
read it.

| Shown as | Extensions |
|---|---|
| Markdown | `md` `markdown` `mdx` |
| Image | `png` `jpg` `jpeg` `jpe` `gif` `webp` `svg` `svgz` |
| Code | `log` `txt` `json` `jsonc` `yaml` `yml` `toml` `js` `mjs` `jscript` `javascript` `cjs` `jsx` `ts` `tsx` `mts` `cts` `css` `scss` `py` `go` `rs` `rb` `rbw` `java` `jav` `kt` `swift` `c` `h` `cpp` `cp` `c++` `cc` `cxx` `sh` `zsh` `sql` `xml` `csv` `html` `htm` `shtml` `shtm` |

**A file outside the list opens too when it is text.** Another extension (`diff`, `php`,
`sub`), or none (`src/Makefile`), opens in the code view without colors when the first 4 KB
are UTF-8 with no NUL byte.

## Status bar

The `workbench` layout ends in a 26px Status bar along the bottom of the window, across its
whole width, under the sidebar too. Its left side shows the agent you work with (the Agent
Section: what Claude Code, Codex, Pi, omp and OpenCode record, the name and icon of any other agent), then the focused pane's branch and its pull request (the Git
Section); on macOS its right side shows this Mac (the System Section).

Each item is an icon, the value and, for some, a meter of 6 cells; point at it for its words. A
value read more than 65 seconds ago is drawn dim, with its age in the tooltip. When a read
fails, the item is drawn dim with the last value it read (or `—`), and the tooltip says why.
The usage limits are the exception: they never dim (below).
The Agent and System Sections read every 5 seconds while the Herdr window is in front, every 30
seconds while it is behind other windows, and not while it is hidden or minimized; the Git
Section reads on its own times, below. A Section with every item off isn't read, and neither is
the pull request while its item is off.

When the focus moves to another agent or folder (another space or pane), the bar keeps its
place. An agent or folder it showed before shows what it showed then, at full strength; one it
hasn't keeps showing what the bar showed just before the move. Once the agent, the folder and
the pull request are all read, their values take over together, in one step. A read still
unanswered after 2 seconds is no longer waited for: from then on each part changes as its own read
answers. Beside the branch of a folder the bar never showed, the pull request place stays empty
until its own read answers. Until its values show, a part can't be pressed and has no tooltip. The bar keeps what it
showed for the last 8 agents and the last 8 folders.

- **Press the sliders icon at the bar's right end, or right-click anywhere on the bar,** to open
  the Status bar settings: every item the bar can show on this computer, by Section, each with a
  checkbox, and under them the account folders. A change shows at once and is saved
  for every layout, even if you close the settings right away; when you change an item twice
  quickly, the last change is the one kept. If a save fails after you closed the settings, they
  say why the next time you open them.

### Agent Section

The Agent Section follows one agent, the Active session: the agent in the focused pane; while
you are in a pane that isn't an agent, the agent you focused last in the same space; nothing
once that agent's pane closes or it moves to another space. It reads what the agent itself
writes to disk, its session record and its account's cached limits, and changes no setting of
the agent's.

- **Model**: the model's short name and its effort (`Opus 5.5 · high`), with Herdr's icon for
  the agent. The tooltip names the agent and the model's full id.
- **Context**: the tokens the last request sent. The meter is their share of the model's
  context window, known from the model's name; for Claude Code it turns yellow from 90% of the
  point where Claude Code compacts on its own.
- **Cache**: for Claude Code, how long the prompt cache stays warm (`4m`), from the last
  request's start and the cache lifetime it asked for, yellow in the last 1/5 of it. Codex, Pi, omp
  and OpenCode record no cache lifetime, so for them it is how long ago the last response came (`2m ago`).
- **Tokens**: the session's tokens and, for Claude Code, what they would cost at the API list
  prices (`1.2M · $3.40`); the tooltip gives the date of the prices. A model without a list
  price here shows tokens alone. Claude Code's count starts at most 512 KiB before the end of the
  session's record, from when the bar first follows it, and the tooltip then says from when it
  counts. When those bytes hold no answer (one tool result can be larger), the bar looks up to
  16 MiB further back for the last one and counts from it.
- **Usage limits**: the share left of the subscription's 7-day limit (`7d 60%`), as the agent
  last fetched it, and the meter shows it, full when none is used. Without a 7-day value, the
  longest limit there is shows instead (such as the 5-hour one). Another limit joins the text once 25% or less of it is left
  (`7d 60% · 5h 18%`). It turns yellow from 25% left and red from 10% left of the one with the
  least left, by the same marks as the Accounts tab. The tooltip lists every limit, the one on the bar
  first, with what is left and when it resets (`06:59` today, `tomorrow 06:59`, else the date too), then the
  plan and how long ago the value was fetched (seconds under a minute, then minutes, hours,
  days: `16 hours`). The value never dims, however old it is and after a failed read: the
  tooltip says how old it is, and a limit whose reset has passed says its share was the one left
  before that reset (`4% left before the 06:59 reset`). When a
  read fails, the tooltip gives the reason first, then the limits read before and how long ago
  they were fetched. Pressing it opens the Agent popup on Accounts, where each account's limits
  are laid out.
- **Version**: the agent's version.

Claude Code starts a session's record with its first message. Until then the model item shows the
agent's name and icon alone, beside the usage limits and the version, and a press opens This
session, which says the session has no record yet. Once the message is sent, the model and effort
it asked for show before the answer comes; the context, cache and tokens come with the answer. In
a space on another machine, the name and icon stay until the answer.

In a space on another machine, a Claude Code agent is read on that machine: model, context,
cache and version show; tokens and usage limits don't, since the one line read there can't
tell a whole session's tokens or which account's limits apply. A Codex, Pi, omp or OpenCode agent
there shows its name and icon alone.

An omp agent on this computer shows the model and its thinking level, the context as omp counts
it (what the last request sent; none after a compaction or a `/clear` until the next response)
out of the window Workbench knows for the model of that response, the cache and the tokens, with
no amount (the tooltip says Workbench doesn't count amounts for the agent), limits or version.
omp writes no record before the first message, none at all when run with `--no-session`, and
under a profile other than the default (`--profile`) one this bar doesn't find, nor does it find
the one of an omp whose input is a file or a pipe (`omp -p < file`); then the bar
shows its name and icon alone, and a press opens This session on why. So it does, with no token
item, while the record holds no response and no counted call yet. On Windows it isn't read:
its name and icon alone, as an agent Workbench doesn't read.

A Pi agent on this computer shows the same items as an omp agent, but the context is the last
response's whole usage on the branch Pi is on (so a branch `/tree` left doesn't count; none after a
compaction or a context edit until the next response). Pi's footer adds its estimate of the messages
after that response, so it can show more. Pi's records name no terminal, so the record is a guess: of the session folder Pi keeps
for the folder the Pi process runs in, the newest record changed since the process started whose
header names that folder. `--session` names the first one, by path (`~/` and `file://` read as
Pi reads them; the records Pi writes next go beside it, and are followed there unless another Pi
runs in the folder that record's header names) or by the id in the
records' headers (that id exactly first, else the one that starts with it; with several, none until
Pi writes to one), `--session-id` the one
with that whole id, and `--continue` takes what Pi continues: the newest record of the session
folder, one older than the process too, whichever folder its header names. A
record of that folder written later than the one picked, and after it was picked, takes its place,
so `/new`, `/fork` and `/resume` show once Pi writes to the record; a print run (`-p`, `--mode json`) stays on its
first pick, and reads a record `--session` names by path alone, whatever lies beside it. Once another Pi has been seen in that folder, before the first message too, both
terminals keep what they picked until the process ends, so a record the other one wrote is never
taken. While another Pi runs in the same folder (unless `--session` or `--session-id` names a record
that is found; the record `--continue` took is no exception, and shows again once the other Pi
ends), or when Pi runs with `--no-session` or `--session-dir`, the bar picks none: it shows the name and icon alone, and a press opens This
session on why. So it does before the first message. Each terminal keeps its own record, and so
does each Pi in one terminal (one suspended beside another). On Windows it isn't read.

An OpenCode agent on this computer shows the same items from OpenCode's database: the model and
its variant (OpenCode's thinking level), the context as OpenCode's sidebar counts it (the last
response's tokens after the last compaction) out of the window Workbench knows for that model, the
time since the last response, and the tokens OpenCode counted for the session and its sub-agents'
sessions, with no amount, limits or version. OpenCode's records name no terminal, so the session
is a guess: the newest session of the folder the OpenCode process runs in that changed since the
process started. `--session` names the first one; `--continue` takes the folder's newest session,
one older than the process too; `run --session <id> --fork` takes the fork made from `<id>`,
wherever it is (none when several were made since the process started). A session of that folder written later than the one picked takes its place, so a
new session in the TUI, or one it switches to, shows once it is written to; `opencode run` doesn't
switch, so the bar stays on its first pick. Once another OpenCode has been seen in that folder, before the first message too, the bar
keeps the session picked until the process ends, in both terminals whichever you were looking at,
so a session the other one wrote is never taken. While another OpenCode runs in the same folder
(or one whose folder can't be read), when OpenCode runs with `--server` or `run --worktree` (its
session is in another database or folder), or when `run --archived` makes a new session (archived
from the start), the bar picks none: it shows the name and icon alone, and a press opens This session on why. So it
does before the first message and without `sqlite3`. Each terminal keeps its own session while you
move between them, and so does each OpenCode in one terminal (one suspended beside another). On Windows it isn't read.

An agent whose records Workbench doesn't read (any agent Herdr knows but Claude Code, Codex, Pi, omp and OpenCode)
shows the name and icon Herdr gives its program, not dim, with no other item, and nothing is
read for it. Pressing it opens the Agent popup, its header the name once; This session says
`This tab doesn't read <name> records`, and Today and Accounts work as for any agent. Back on a
Claude Code agent after it, the tokens count on from where they were.

- **Press an Agent item** to open the Agent popup right above it, with three tabs, on This
  session; the usage limits item opens it on Accounts. It needs
  Node.js: without `node`, every tab is off and says why, and the bar goes on without it. A
  press after the agent's terminal started another program (Codex in place of Claude Code, or
  Claude Code again) opens nothing and reads the agent again.
  - **Keys**: ←/→ move between the tabs and stop at the first and the last. On This session
    and Today, ↓ reads the chart by keyboard: the bar under the pointer, or else the newest, lights
    up and is read out, a frame goes round its row, ←/→ move one bar, Home/End go to the first and
    the last, ↑/↓ to This session's other row. Whichever came last, the pointer or a key, lights its
    bar, and the keys go on from the bar lit; the pointer leaving the chart lights the keys' bar
    again. ↑ from the first row, or another tab, gives ←/→ back to the tabs. Esc closes the popup, also while reading the chart. Accounts scrolls with the
    wheel and its scrollbar, not the keys.
  - **This session**, for a Claude Code session: its whole record summed up in tokens, on the
    machine of its space; amounts at API list prices show only in tooltips. At the top, the
    context now out of the model's window with about how much is left before it compacts on its
    own (from 200K also the 55 idle minutes after which it may, an estimate; after a compaction
    its time, until the next request), and the prompt cache: whether it is still kept, an estimate from the lifetime the last
    request asked for with the minutes left, and the share of the input it read. What isn't known
    says `unknown` (a window or compaction point of a model Workbench has no rule for, a cache with no lifetime). Then
    the new tokens (cache writes, output and input, without the cache's reads) as a band, and the
    cache reads with their share of all tokens. The main thread's requests in at most 60 columns
    of two rows, each on its own scale: the largest cache write and the largest output among the
    requests a column holds, a column whose largest came right after a compaction in magenta,
    named by a legend; the sub-agents' tokens apart, beside the title. The pointer on a bar reads
    out its request's time and tokens. Under it the 3 largest cache writes, each with why (the
    first request, new context, after a compaction, or a rewrite after the cache's lifetime, an
    estimate), and the 3 largest outputs. A kind the record doesn't name is marked not recorded
    (`–` in the band, explained in its tooltip), never 0. A time of an earlier
    day says its day in words (`yesterday 21:26`, `2 days ago 21:26`), never a date. Again every
    30 seconds while the tab shows; when a run fails after a summary, a line at the top says so,
    the reason in its tooltip. For a Codex session on this computer, the same from its whole
    rollout, as Codex models have no list price here: the context now (the last
    request's tokens, its answer included, or after a compaction Codex's estimate of what is left;
    the same number as the Agent Section's context item, though the two can differ for a moment
    until Codex writes token_count after the last request) out of the context window the
    rollout names for that request's model (none when it names none), whether the cache is kept
    `unknown` (Codex records no cache lifetime), cache writes `not recorded` when the rollout
    names none, and no sub-agents (each writes a rollout of its own, not read). A rollout Codex
    compressed (`.jsonl.zst`) is read when `node` reads zstd; otherwise the tab says why. Every amount is at API list
    prices, as the tooltips of the header's amount and Today's tokens say (the header has no
    amount for a Codex session). For an omp session on this computer,
    the same in tokens from its whole record: every model call it records counts, a branch left
    behind in its session tree too, and its auxiliary calls, each call by the total omp wrote; its
    task tool's sub-agent usage counts in the totals and as sub-agent requests, not as one request
    of its own. The context is the Agent Section's, and whether the cache is kept is `unknown`. Until omp writes its
    record the tab says there is none yet; for a run with `--no-session` it says the session keeps
    none, and for one under another profile that it doesn't find that profile's records. For a Pi
    session on this computer, the same as omp's with Pi's context; beside another Pi in the folder,
    with `--no-session` or with `--session-dir`, the tab says why. For an
    OpenCode session on this computer, the same in tokens from its rows of OpenCode's database:
    its responses and its compactions' own calls with tokens are the requests, by the same rule in
    its sub-agents' sessions, which count in the totals and as sub-agent requests; a fork's messages
    copied from its parent count for its context, not as its requests; the totals are what OpenCode
    counted for each session, and whether the cache is kept is `unknown`. Beside another OpenCode in the
    folder, with `--server`, `run --worktree` or a new `run --archived` session, with several forks
    of the session it was forked from, or without `sqlite3`, the tab says why.
  - **Today**: in tokens, today's beside the average of the 7 days before today, and a bar a day
    for the last 30 days with today's lit and a blank for a day without use (the pointer on a bar
    reads its day, tokens and list-price amount). Today's tooltip names the agents counted and
    today's list-price amount, with the tokens that have no list price left out of it. With no tokens
    today it reads `No use` only when every record was read; while the index is behind or some
    records couldn't be read it reads `Not known yet`, and a line over it says why. Then the
    projects and the sessions of this computer's agents today side by side, 6 of each, most tokens
    first; a row's tooltip has its folder in full as far as the index keeps it (its first 400
    characters), its tokens and amount. Open across midnight, the
    tab drops the day before's sums at midnight and reads again.
  - **Accounts**: first what is left of each account's usage limits, under `Limits left`, in a card per account: the agent's icon, the
    account's folder, the plan, and how old the values are (`2 days ago`) only once they are over 30
    minutes old. A row a window: its name (`Weekly`, `5-hour`, or the model's name, `Fable`, when
    Claude Code keeps a model's own weekly limit), a bar of the share left, full when none is used, the
    share left (`58%`, as the Status bar shows it), and
    when it resets by the day (`today 06:56`, `tomorrow 06:56`, `Wed 06:56`, later the date). When,
    at the pace up to when the value was read, the limit runs out before the reset, the row says so
    in yellow (`runs out in about 3h 10m`); every forecast is in the row's tooltip with the share and
    the reset: `about 20% left at reset`, or `may have run out by now` when at that pace it ran out
    after the value was read. The circled `i` by the title says the forecasts are estimates; there is
    none in the window's first 10%. A window whose reset has passed shows `—` and `reset` with no bar,
    so it doesn't read as one with nothing left, and the share left before in its tooltip (`4% left
    before the reset`). The bar and the share turn yellow from 25% left and red from 10% left, the
    Status bar's marks; the Status bar item takes the color of its limit with the least left, so it
    can differ from a row here. When a read of an account's limits fails, the reason
    shows under the values read before, whole in its tooltip. A Codex account none of your account
    folders is signed in to (`Another account`) gets a card from the values its records carry,
    until its last record is over 7 days old, the longest limit window: every value on it has reset
    since. Its tokens still count in the table and in Today. Under the limits, the tokens this
    computer's agents used by model, today, 7 days, 30 days and all, in one table with no money:
    a row per agent and model, the agent's icon and the model's name (`Opus 5.5`, a Codex model
    by its id, `gpt-6.3-astra`), the most used in the last 30 days first, large token counts in
    short units (`9.2B`); `–` means no use recorded. It counts every session, a Claude Code folder
    you left out and sessions of no known account too. An agent's models unused in the last 30
    days and past the 40 most used share one row, `Other models`; when the whole summary, the
    accounts' limits with it, is too large to hand over, the least used of the 40 join that row too.
    Its tooltip names the models unused in 30 days and only counts those the summary left unnamed
    (`and 3 more`). Tokens whose model isn't known (records deleted before the index counted by
    model, and what a Codex sub-agent's record counts before it names a model) share one row,
    `Unknown model`. A row's tooltip names the agent and the
    model ids; until Herdr gives the agents' icons the names start with the agent's short name
    (`Codex · Unknown model`). When there are more rows than fit, the limits, the sums and the
    notes scroll.

  Today and Accounts read the usage index, which Workbench keeps so the sums outlive the
  records the agents delete. The first index reads every record there is and takes a few runs;
  the tab shows how much is left meanwhile.

  The popup remembers the last summary of each session (for the last 8 sessions). Opened again
  on the same session, it shows that summary at once and checks it right away. A run that found
  no summary (it took too long, or there is no record) isn't remembered: the next popup starts
  from faint blocks. Today and Accounts remember their last sums too: opened again, they show
  them at once and read again, then show the new ones. Remembered sums don't show once the
  account folders you chose or the folders found differ, or on another day; a failed read keeps
  them, with its reason above. Until a tab has anything to show, its parts show as faint
  blocks, with no words.

### Git Section

The Git Section follows the repository of the focused pane, on the machine of its space, and
shows what the VCS widget shows there:

- **Branch**: the branch HEAD is on, or the short commit of a detached HEAD.
- **Ahead and behind**: the commits to push (↑) and to pull (↓), only when either isn't 0.
- **Operation in progress**: a merge, rebase, cherry-pick or revert git stopped in the middle
  of, with a yellow icon, in place of the branch and its counts.
- **Pull request**: the number of the branch's pull request on GitHub (`#42`), its icon colored
  by its state (open, draft, merged or closed), then a badge for its checks: passed, failed,
  running or none. The tooltip says both in words.

A branch name or an operation's name wider than 240px (about 33 characters) is cut at its end
with `…`, and the tooltip holds it whole. When the bar is too narrow for every item, the Agent
and Git items are cut at their right end, so the System Section and the settings button stay.

It reads git every 10 seconds while the Herdr window shows, behind other windows too, and at
once when a terminal's git moves a branch or HEAD or starts or ends an operation in a repository
on this computer. A folder outside any repository shows no Git items; a machine that can't be
reached is a failed read. When a read fails, the items go dim with the values read before and git's first line
in the tooltip, after the branch's or the operation's whole name.

- **Press a Git item** to open the VCS widget's popup right above it, its left edge on the
  item's.
- **Press the pull request** to open it in your browser.

The pull request is read with `gh`, the GitHub CLI, on this computer, also for a repository on
another machine: only the address of its remote is read there. It is a pull request from the
branch, under the name the branch has on the remote it tracks (else on `origin`): an open one,
else the newest. The owner and repository names match in any case, as on GitHub. Only the first
100 of a commit's check runs are read: with more runs than that and no failure among those
100, the badge is left off and the tooltip says the checks couldn't be read, even when every run
passed. gh's active account asks first; when GitHub turns it away, each other account
gh is signed in to on github.com asks once, and the one that answers asks first for that owner
next time. gh's active account is never switched. It reads every 60 seconds while the window
shows, and at once when the repository or the branch changes.

When there is no pull request to show, the item hides, and the Pull request row of the Status
bar settings says why: gh isn't installed, gh isn't signed in, no signed-in account can read
the repository, the remote isn't on GitHub, the branch has no pull request, or HEAD is detached.
A read that fails (no network, say) shows the pull request read before (or `—`) dim, with the
reason in the tooltip.

### System Section

On macOS the right side shows this Mac:

- **CPU**: the share of CPU time in use.
- **Memory**: the memory in use, in GB, counted as Activity Monitor counts it.
- **Memory pressure**: the swap in use, in GB. Its tooltip names the pressure level.
- **Disk**: the share of the startup disk in use. Its tooltip says how much is free.

The meter turns yellow from 85% CPU, over 90% disk and at warning pressure, and red at critical
pressure; with no swap in use at such pressure, the value takes the color instead.

- **Press a System item** to open the System popup right above it: `This Mac` with its memory
  size, then a row per item: CPU and memory with a bar chart of the last 24 reads (2 minutes while the
  window is in front), memory pressure with the swap in use, the disk with how much is free. Point at
  a chart's bar to read its value and age in the header. The popup shows the bar's reads as they
  come, and says why when one failed. Esc, a click outside it, or pressing the item again closes it.

### Account folders

An account folder is where an agent keeps one account's records: `~/.claude` and `~/.codex`,
and any other `~/.claude*` or `~/.codex*` folder that holds them (one you point
`CLAUDE_CONFIG_DIR` at, say). The Agent Section looks for the Active session's
record in these, and the usage index counts them. Two folders that are one through a link
count once.

The Status bar settings list them under the items, each with its agent; one you added says so, or
that it holds no records. Untick one to leave it out, tick it to put it back; what the usage index
counted for a Claude Code folder you left out still counts in the Accounts tab's models.
**Add Folder…** opens the system's folder picker, and a folder you pick is added even if the
settings close meanwhile; a folder that holds no session records (`sessions/` or `projects/`), or
is already in the list through a link, isn't added, and the line over the list says why. An added
folder has an × that takes it off the list and leaves the folder itself alone. These choices are
this computer's only: in a space on another machine, the bar looks in that machine's `~/.claude*` folders.

When and what it reads is under [What it runs and writes](#what-it-runs-and-writes).

## Language

The Git screens and the editor pane are Korean when your computer's first preferred language is
Korean, and English otherwise. There is no switch in the mod.

- macOS reads the system's preferred languages (the first entry of
  `defaults read -g AppleLanguages`).
- Linux reads the `LC_ALL`, `LC_MESSAGES` and `LANG` variables.
- Windows reads its display language (not yet checked on a real Windows machine).

A space on another machine still follows the computer the window is on.

- **The Git screens**: after changing the system language, restart Herdr.
- **The editor pane and the file popup** read the language when they open, and every one of
  them follows the language last read on this computer, by a new one or by a Git screen that
  starts (when Herdr starts or a Git screen opens). After you change the system language,
  those already open switch once one of those reads it (cmd-click a file in a tab without an
  editor pane, `Open in New Tab`, or open a Git screen); they don't read it again on their own.
- **When it can't be read**, an editor pane keeps the language it had (English the first time) and
  asks again after 1, 3 and 10 seconds, then every 15 seconds until it gets an answer.

git's own messages are shown as git writes them. Herdr's errors Workbench knows (a machine it
can't reach, git it can't start there, too many commands at once) and a git command that never
answered are worded in this language; the reason ssh gives stays as it came. The editor pane
doesn't translate code block labels (`Shell`, `JavaScript` and so on), file names and paths,
the error Herdr gives (shown when hovering `Couldn't save`), and the header's `Workbench` when
no file is open.

## What it runs and writes

- **Programs**
  - `git`, in the repository of the focused pane (on the space's machine when the space
    is on another one), and `env` to pass `GIT_TERMINAL_PROMPT=0` to git.
  - The Files panel lists folders with `sh` (PowerShell for a folder on a Windows
    computer) where the space runs. Reveal in Finder runs `open -R`, Open in Associated
    Application `open` (macOS) or `xdg-open` (Linux). New File…, New Directory…, Rename… and
    Duplicate… run one `sh -c` script where the space runs: `: >` with `set -C`, `mkdir`, `mv`
    or `cp -RP`, each after checking that nothing is at the new path. Paste runs the same
    `cp -RP` script for each file. Move to Trash… runs `/usr/bin/trash -s <path>` on this
    computer. Copy and Paste run `/usr/bin/osascript -l JavaScript` on this computer to write and
    read the clipboard's files (AppKit's `NSPasteboard`); Copy reads the clipboard back after
    writing it.
  - The editor pane runs shell commands (`sh`, `stat`, `cp`, `rm`, `sleep` and the like, and
    `herdr-app`), and reads the files you open. Its header's `Open in Associated Application`
    runs `open` (macOS) or `xdg-open` (Linux), and `Reveal in Finder` runs `open -R`. Its tab
    menu reads the file's repository and git status with `git`.
  - For a cmd-click, Herdr runs the mod's `handleLink` (`link.js`), which checks that the
    file exists with one `sh` on the clicked terminal's machine.
  - The path picker reads the focused terminal with `hc read` and checks which paths are
    files with one `sh` on that terminal's machine.
  - To pick the language, on your own computer: `defaults read -g AppleLanguages`
    (macOS), `sh -c 'printf …'` printing `LC_ALL`, `LC_MESSAGES` and `LANG` (Linux), or
    `powershell -NoProfile -Command "(Get-UICulture).Name"` (Windows). The Git screens and the
    editor pane run the same command.
  - Saving a merge result and applying a patch from the clipboard run `sh` where the
    space runs (`mkdir -p`, `mktemp`, `printf`, `cp -p`, `mv`, `rm`); saving a merge
    result also reads it with `cat` there.
  - Apply Patch with a `~` path in a space on another machine runs `printenv HOME` there.
  - The [Status bar](#status-bar)'s System Section, on macOS and always on this computer (never
    a space's machine), runs one `sh -c` with `iostat -n 0 -c 2 -w 1`, `vm_stat`,
    `sysctl -n hw.memsize kern.memorystatus_vm_pressure_level vm.swapusage` and
    `df -k /System/Volumes/Data`: every 5 seconds while the Herdr window is in front, every 30
    seconds while it is behind other windows, and not while it is hidden or minimized or while
    every System item is turned off. One read takes about 1 second, as `iostat` waits for a
    second sample. It doesn't use `top`.
  - The Status bar's Agent Section reads on the same 5 and 30 seconds, only while an Active
    session is followed and one of its items is on:
    - it lists the [account folders](#account-folders) with one `sh` (`cd`, `pwd -P`) when the
      bar starts, every 10 minutes and when you change them;
    - for a Claude Code agent, it reads `sessions/<pid>.json` in the account folders (`<pid>`
      the agent's foreground process, as Herdr gives it), then with one `sh` and `tail` the
      bytes its session record grew by, at most the last 512 KiB, and when those hold no answer,
      once, the last answer in the 16 MiB before them (`ls`, `tail`, `head`, `awk`); every 60 seconds, with
      `awk`, it prints only the `cachedUsageUtilization` and `oauthAccount` keys of the
      account's `.claude.json` (`~/.claude.json` for `~/.claude`);
    - for a Codex agent, it runs `lsof -p <pid>` to find the rollout the agent holds open, reads
      a new rollout's first line and last `turn_context` line once with `head` and `grep`,
      then the bytes it grew by with `tail`;
    - for an omp agent, it runs `ps -o tty=` for the agent's process and reads, with `head`, the
      note omp keeps for that terminal under `~/.omp/agent/terminal-sessions/`, and `cd -P` and
      `pwd -P` for the folder the note names and the terminal's; then the record's new bytes with
      `tail`, and when the first read leaves the model, the thinking level or the context untold,
      `tail` and `awk` over up to 16 MiB before it, once;
    - for a Pi agent, it runs `ps` for this user's Pi processes and `lsof -d cwd` for their
      folders, then `find`, `stat` (a batch of records at a time) and `head` in the session folder
      under `~/.pi/agent/sessions/` for the newest records' first lines; then the record as for omp.
      A session folder or a first line it can't read fails the read; it isn't taken for no record;
    - for an OpenCode agent, it runs `ps` for this user's OpenCode processes and `lsof -d cwd` for
      their folders, then `sqlite3 -readonly` once on `~/.local/share/opencode/opencode.db`, which
      reads only the session columns it needs and, when the session or its messages changed
      (recorded usage and a finished compaction too), the last response's model, tokens and time and
      the sessions' token counts (no message text, no account). A database in a folder it can't
      enter fails the read; it isn't taken for no database.
  - The Status bar's Git Section runs the VCS widget's git reads in the focused pane's
    repository, on the space's machine: every 10 seconds while the Herdr window shows, at once
    when Herdr's folder watch sees a terminal's git change the repository's git folder (this
    computer only), never while the window is hidden or minimized, and none while all four Git
    items are off. The VCS widget, where it shows, reads the same repository on its own, so
    these reads run twice.
  - The Status bar's Pull request item runs `gh` on this computer, each call in one `sh -c`
    that first checks `command -v gh` and gives up after 20 seconds. A read is
    `gh api --hostname github.com --include` GET requests: the branch's pull requests
    (`repos/<owner>/<name>/pulls`), then the pull request's check runs (the first 100)
    and commit status. Every gh call names github.com, so a `GH_HOST` in Herdr's environment
    doesn't send it to another server. When GitHub turns an account away, it runs
    `gh auth status --hostname github.com --json hosts` and, for each other
    account, `gh auth token --hostname github.com --user <login>`, whose token reaches gh in
    `GH_TOKEN`, never as an argument. It reads every 60 seconds while the window shows and at
    once when the repository or the branch changes, one read at a time (given up after 2
    minutes), and none while the item is off or before the bar has read which items are on.
    It changes no gh setting and no account.
  - The PR button runs `gh` on this computer the same way: `sh -c`, 20 seconds at most, and
    another account's token only in `GH_TOKEN`. A read is
    `gh auth status --hostname github.com --json hosts`, then one
    `gh api graphql --hostname github.com` query for each account it lists, which searches for the
    open pull requests you opened, are asked to review or are assigned to. It reads every 60
    seconds while the window shows, once after about 10 seconds when GitHub was still working out
    whether one can be merged, and when the PR popup opens or you press Refresh there, then also
    for requests to your teams and pull requests you reviewed. Beside that query it then sends one more for
    each account, which asks for the teams the account is in, its login in the query, and the teams each of those requests asks.
    When the popup opens or you press Refresh there, it also runs one `sh -c` on each machine a
    terminal of your spaces or an agent is on, 10 seconds at most, which only reads: `git rev-parse`,
    `git symbolic-ref`, `git remote -v`, `git config --get-regexp` and `git worktree list` in the
    folders of those terminals and agents and the one the VCS widget follows. Go to Work runs it once
    more on the worktree's machine.
    Show What's Blocking, and Refresh there, sends one `gh api graphql` query as the account that opened the pull request: for its review
    conversations with their comments and the checks of its last commit. Opening a failed check there sends two `gh api` GET requests as the same
    account, one for its annotations and, for a check of GitHub Actions, one for its log, of which `tail` keeps the last 256 KB; nothing is read of a check you don't open.
    An older `gh` that doesn't know `--allow-escape-sequences` is asked for the log once more without it.
    Opening a pull request, a conversation or a check runs `open` (macOS) or `xdg-open` (Linux).
  - The Agent popup runs Node.js with `sh -c` and `node -e`, the script passed as an argument
    (nothing is installed or left on disk), and only while the popup is open. `sh` first looks
    for `node` on the `PATH` Herdr's `exec` gets. One run at a time per machine; a run is
    given up after 20 seconds and its late answer dropped, and an answer over 64 KiB counts as
    failed.
    - **This session** sums up the session's record and its sub-agents' records, on the
      machine of its space, or a Codex session's rollout, again every 30 seconds while the tab shows.
    - **Today and Accounts** grow the usage index on this computer: a run reads for at most 10
      seconds, saves how far it read each file and answers; it runs again at once while the
      index is behind, then every 60 seconds while one of the two tabs shows. Accounts also reads
      each Claude Code account's limits as above, every 60 seconds.
- **Programs on another machine**: in a remote space the editor pane runs, on that machine
  through Herdr, `sh` (with `stat`, `head`, `od`, `uname`, `printf`) and `cksum`, and reads
  files there.
  - **For a Claude Code agent there** the Status bar runs one `sh` (with `sed`, `grep`, `awk`, `wc`, `tail`,
    `head`, `tr`) that finds the session under that machine's `~/.claude*` folders and sends
    back only that one session's newest 4 answer lines and their requests, some KB and at most 4 MiB,
    found in the record's last 512 KiB, else its last 16 MiB; when those 4 lines hold no answer it
    can read, the model stays empty. It waits at most 5 seconds for it and starts no other read
    of another machine until that one answers. The Agent popup's This session tab runs
    `node -e` there.
  - **To save a file there or copy a picture's bytes** it runs Herdr's `hc` command line on
    this computer (`hc file write --on`, `hc exec --on … cat`), the `hc` on your `PATH`, else
    `~/.local/bin/hc`.
  - **For `>_`** it asks that machine's login shell once for zsh (`sh -l -c`), writes the
    command file with `sh` (`mkdir`, `chmod`, `printf`), removes one the shell left with
    `rm`, and opens a zsh pane there.
- **Network**: nothing goes out but these.
  - `git fetch` when you press Fetch, Pull, Update Project, Update or Checkout and
    Update, or save a remote with Fetch from the remote on, and for the branch of a pull
    request you open as a worktree (then `git ls-remote` too when that fetch fails).
  - `git pull` for Pull and the branch menus' Pull into.
  - `git push` when you press Push, Force Push or Push Tag.
  - `gh api` GET requests to GitHub for the Status bar's Pull request item (above); it writes
    nothing to GitHub. Pressing the item opens the pull request's page in your browser.
  - `gh api graphql` queries to GitHub for the PR button and its popup, and `gh api` GET requests for a failed check you open there (above), which only read.
  - The editor pane opens no connection of its own. A file on another machine is read and
    written through Herdr's connection to that machine. A web or mail link you click in a
    document is handed to the system: `open` on macOS, `xdg-open` on Linux, the window's own
    opener on Windows (`http` and `https` only).
- **Agent records**, read only, never written: in each account folder, Claude Code's
  `sessions/<pid>.json`, its session records under `projects/` (with their sub-agents' under
  `subagents/`) and the two keys of the account's `.claude.json` above; Codex's rollouts under
  `sessions/` and `archived_sessions/` (`.jsonl.zst` ones too, when `node` can read zstd). To
  tell Codex accounts apart, the usage index reads each Codex account folder's `auth.json`
  and uses only `tokens.account_id` from it, to match the account id each rollout names.
- **Your repositories**
  - Workbench writes only when you press a button or pick a menu item (commit, rollback,
    checkout, branches, stash, merge, rebase, pull, cherry-pick, revert, reset, history
    edits, tags, remotes, fetch, push and the rest above).
  - It never runs a bare `--force`.
  - It runs `reset --hard` only for Reset with Hard picked and Update Project's Reset to
    Remote Branch, and a forced checkout only for Force Checkout. Each records your local
    changes first (Restore Rolled-Back Changes… lists them as Reset or Checkout) and
    doesn't run if it can't.
  - History edits run `git rebase -i` with a todo list Workbench writes, and never touch
    commits already pushed to `main` or `master`.
  - One write runs at a time per repository: while one runs, the buttons for the others
    are off on every Workbench screen showing that repository.
  - Your git config is left as it is, except for Workbench's own keys in the repository's
    local config: `gittools.favorite` and `gittools.unfavorite` (favorite branches) and
    `gittools.smart-stash` (a Smart operation's stash while its operation is stopped).
- **Rollback records**
  - Each Rollback adds a commit object under the private ref `refs/git-tools/rollback`
    (with its reflog). It isn't a branch or tag and is never pushed, but **the newest
    record shows as one commit in `git log --all`** and in tools that draw every ref
    (like `git stash`).
  - A record also holds what was staged, as a second commit that `git log --all` shows
    beside the newest record.
  - A record the ref no longer points at goes 30 days later, when git's reflog expiry
    runs at `gc` (the default); the newest record stays as long as the ref points at it.
    Workbench deletes none itself.
  - It also leaves an emptied file `git-tools-rollback-index-<id>` in the git folder, one
    for each Commit panel id that rolled back or restored there: 65 bytes in a SHA-1
    repository, 89 in a SHA-256 one. `<id>` is kept in the copy's storage, so copies
    opened with the same props share one; a copy that can't keep it leaves one more file
    each run.
- **Deleted-branch records**
  - Before each Delete, the branch is recorded in the reflog of the private ref
    `refs/git-tools/deleted-branches`. That ref rests on the first commit of HEAD's
    history, so `git log --all` shows no new commit (only that ref's name on the first
    commit).
  - git drops a record about 30 days later, when its reflog expiry runs at `gc`;
    Workbench deletes none itself and changes no git config for it.
  - Records stay in that clone: `push --all` and clone don't carry them.
  - Restoring a deleted branch also writes back its `branch.<name>.remote` and `.merge`
    config.
- **Files in Herdr's app home** (`~/.config/herdr-app`, or `$HERDR_APP_HOME`)
  - `install.mjs` writes `mods/workbench/`, `mods/workbench-commit/`,
    `layouts/workbench.json` and `workbench/built-layout.sha256` (the note of the layout it
    wrote), and adds five keys to `keys.json`. With older mods installed it
    also changes `side-viewer` in your personal layouts' `link_handlers` and copies two files
    of `git-tools/` into `workbench/`; with `--remove-old` it moves `mods/git-tools/` and
    `mods/side-viewer/`, once nothing names them, into `workbench/old-mods/`. A
    `workbench.json` it didn't write is first copied into `workbench/old-layouts/` (see
    [After a Herdr update](#after-a-herdr-update)).
  - Herdr adds the mod's installed name (`workbench`) to the `link_handlers` of the personal
    layout in use (see [Turn on cmd-click](#turn-on-cmd-click)).
  - The mod keeps these small values in `shared.json`:
    - `workbench.bus`: how its screens pass requests, menus' answers and news of a setting;
    - `git-tools.bus`: how every installed copy's screens tell each other a repository changed;
    - `git-tools.lock`: which repository a Workbench write is running on;
    - `workbench.lang`: the system language last read, `"en"` or `"ko"`, which every editor
      pane and file popup reads;
    - `workbench.menu-rows`: the items of an open menu that settled after it opened;
    - `workbench.menus`: how many of its menus are open, so no tooltip covers them;
    - `workbench.file-popup-closed`: the file popup that closed last, for the Files panel that
      opened it;
    - `workbench.copy`: the Commit panel id of the screens a tab or a pane opens, one for the
      app, so they don't each leave a rollback index file;
    - `git-tools.tabs`: its open tabs and the repository each was opened on, with the
      installed name of the copy that opened it, so a copy closes or reuses only its own Git
      screens. A Workbench pane this record doesn't have is an editor pane;
    - `workbench.conversations`: the conversation pane that last sent a file to each tab
      (`{ "<tab id>": "<pane id>" }`), with tabs that are gone taken out;
    - `workbench.openings`: each editor pane it opened beside a conversation, as
      `{ "id": "<opening id>", "tab": "<tab id>" }` (`tab` is null while that tab is not
      known, and filled in with its conversation's tab once that pane shows, when the editor pane
      starts again or takes a file; never from the focus). It keeps all of those of tabs still
      open and the latest 50 of the rest, so an editor pane that starts again (after a mod file is
      saved or the app restarts) does not put back a conversation another file was sent from
      since;
    - `workbench.popup`: the overlay id of the file popup shown last, so the next popup
      closes it;
    - `workbench.editors`: the editor panes open in this run of Herdr, by the key their drafts
      are kept under, so a draft is offered back only when its own pane is closed.
  - Each editor pane keeps its tabs, the shown tab and each tab's cursor line in its own
    `localStorage` (`editor-tabs`), for after a restart.
  - Installed under another name (`workbench-2`), the mod puts that name in place of
    `workbench` in these keys. The three `git-tools.` keys keep their name: every installed
    copy shares them, whatever its name. Its files go in `workbench/installed-as/workbench-2/`
    and `data/workbench-2/` instead of the folders below.
  - In a `workbench` folder there it keeps `console.jsonl` (the Git console, at most
    512 KiB) and `settings.json` (Update Project's method, the Pull dialog's branches,
    graph and view options, Branch tree settings, the console's Soft-Wrap, "don't ask
    again", which Status bar items show under `statusItems`, the account folders you added and
    removed under `accountFolders` as `{ "add": [...], "remove": [...] }`, and under `prList` the PR
    popup's hidden pull requests (address and update time, 200 at most), folded groups (a team's as `team:<organization>/<slug>`, its quiet ones as `team-quiet:<organization>/<slug>`) and account). If `settings.json` isn't one JSON object (a hand edit gone wrong), it is
    left as it is and settings aren't saved until you fix or remove it. If only its `statusItems`
    isn't an object of item names, or its `accountFolders` isn't an object, the Status bar settings
    say so and that key's choices aren't saved until you fix or remove it; the file is left as it is.
  - In the same folder, `read-marks.json` (512 KiB at most, the oldest marks going first): the
    files you marked as read, each with its repository's folder and machine, its path, the hashes
    of what you read, its mode and when. A mark goes 30 days after you made it. If the file isn't
    one Workbench wrote, it is left as it is and no mark is saved until you fix or remove it.
  - In the same folder, `usage-index.json`, the usage index, written only by the Agent popup's
    node helper (to a temporary name, then renamed): per session and local day its tokens and
    list-price amount, per agent, local day and model its tokens, with the session's project folder and account (an account folder's
    path, or the Codex account id its rollout names), how far each record file was read, and
    an 8-byte key per response counted so none counts twice. It grows with the records: about
    5 MB for about 22 GB of records. Nothing deletes it; remove it and the next run indexes
    again from the records still on disk. A file there that the helper didn't write is left
    as it is, and the tabs say so.
  - In the same folder it briefly keeps a `git-tools-result.*` file while a merge result
    is saved or a patch from the clipboard is applied (for a space on another machine, in
    that machine's temporary folder instead).
  - In its data folder, `data/workbench/`, the editor pane and the file popup write:
    - **`request.json` and `answer-<id>`**, the request a cmd-click or the path picker passes
      to an editor pane already showing;
    - **`drafts/`**, the unsaved text of editor panes' file tabs, one folder per pane (see
      [Drafts](#drafts)), deleted when the edits are saved or dropped, or when not written for
      30 days;
    - **`images/`**, copies of the images you view and of the pictures inside markdown
      documents, those from another machine too;
    - **`remote-saves/`**, the text of a save to another machine on its way there, deleted
      once the write ends (one left by a quit in the middle is deleted by a remote save at
      least 10 minutes later);
    - **`previews/`**, copies of edited svg sources, drawn before they are saved;
    - **`handoff-<id>.json`**, left by older builds: the unsaved edits handed to a new tab,
      read and deleted when that tab starts within 1 minute;
    - **`shell/<terminal>.txt`**, the command `>_` hands to a shell pane on this computer,
      deleted by the shell as it puts it in the input line, or by the editor pane when the shell has
      not taken it (one can be left behind if an `hc` call fails; the next `>_` replaces it);
    - **`shell/<terminal>.keymap`**, the press's mark and the keymap of the zsh last taught
      there, written by that line and deleted by the editor pane once read (one can be left behind
      if the shell took the line late; the next line replaces it).

    A copy in `images/` or `previews/` is deleted when a newer copy of the same file replaces
    it, or when not shown for 30 days.
- **The clipboard**: Workbench writes to it only for Copy Revision Number, Copy Path, Copy
  Relative Path, Create Patch to the clipboard, a code block's copy button in a markdown document,
  the editor body menu's Cut and Copy, the PR popup's Copy Link, Copy Branch Name and Copy What to Fix and the Files
  panel's Copy (the file itself), and reads it
  only for Apply Patch from Clipboard, the body menu (whether Paste is on, and Paste) and the
  Files panel's menus (whether Paste is on, and Paste: the files on it only).
- **Your files**: an editor pane writes a file when you save it or click a checkbox in it, on
  the machine of its space. The Files panel's menus make, rename and copy files and folders
  there, and move them to this computer's Trash; none of them writes over a file or deletes for
  good.
- **Another machine's home**: `>_` in a remote space writes its command to
  `~/.cache/workbench/shell/<machine>_<terminal>.txt` there (folder mode 700, file mode
  600), deleted by the shell as it puts it in the input line, or by the editor pane when the
  shell has not taken it. The line that teaches the shell writes that press's mark and its
  keymap to `<machine>_<terminal>.keymap` beside it, which the editor pane reads and deletes once
  the shell has taken the command.
- **Terminal**: the `>_` button opens a zsh pane and types into it through Herdr's `hc`
  (`hc send`, `hc keys`, `hc get`). A shell it opens gets one line binding an insert widget
  to `ctrl+alt+F12`, and a new zsh started there gets it again.

## Known limits

### Screens

- **One repository at a time**, the focused pane's. **Submodules** aren't shown on their
  own.
- **A Workbench tab's repository** is followed by the panels only once that tab has
  recorded itself (usually as it opens); until then they follow the space's folder.
- **A Git tab or a Diff kept beside counts as an editor pane until it has recorded itself**
  (usually as it opens): meanwhile cmd-o in it reads its tab's conversation and a file opened
  from that conversation may go to it, but nothing closes or replaces it. With two new
  Workbench panes in one tab at once, Keep Beside records neither, and the Diff stays an
  editor pane for the panels.
- **A Git tab that can't tell its pane from an editor pane's never records itself**, and so
  counts as an editor pane: a Git tab opened together with an editor pane's tab of the same
  name, one opened by
  hand (`herdr-app do tab.new` with the mod's props), and a Diff kept beside a pane that
  closed before the Diff recorded itself. The panels follow the space's folder there.
- **An editor pane and a Git screen opened in the same tab at almost the same moment** (before
  Herdr lists both) can have the Git screen record the editor pane as its own. When that
  tab's name then fits a comparison's title, Compare Versions closes it; its unsaved text
  comes back from its [draft](#drafts) when you open the file again. This isn't expected when you do the two one after the other, but it
  is unchecked in a real window.
- **Right after you come back to a folder**, the Log panel and the VCS widget show what they
  showed there at once but **write nothing until they have found its repository again**
  (usually within 1 second, a few seconds in a large repository): a Fetch, Continue or other
  write pressed meanwhile does nothing, so press it again.
- **No menu bar menu**: the Git menu is the VCS Operations popup (`cmd-shift-v`), and it
  **opens only while the Commit panel or the Log panel shows**. With Console in front of
  the Git panel and no Commit panel, pick the Log tab or open the Commit panel first.
- **At most one button per notification**, so a rebase stopped to edit says where to go
  on (the VCS widget or the Commit panel) instead of offering Continue and Abort.
- **F2 belongs to Herdr** (renaming a tab) before the Branch tree sees it: rename a
  branch from its right-click menu.
- **No submenus in the Branch tree's and the Commit list's menus**: a current branch's
  Tracked Branch opens a second menu. In the VCS widget popup a branch's menu opens beside
  its row, and a tag's Push Tag opens a second menu of remotes. **The Branch tree's tags
  have no menu.**
- **The VCS widget popup's stars** only show favorites; mark them in the Branch tree.
- **The VCS widget cuts a long branch name** that would make it wider than 360px.
- **Commit details hides** when the Log panel is narrower than about 930px, and **names at
  most 12 branches** that contain the commit, then `and N more`.
- **With a `.mailmap`**, the User filter, the Commit list, Commit details and the Push
  dialog show the mapped names. Checking `bob` matches `bob` alone while only names are
  checked. While a text is searched with Match Case off, or letters typed in the User
  popup are in force (and no text is searched with Match Case on), it also matches
  `Bob`: git has one case setting for the text and the authors.
- **Diffs are unified only**: no side-by-side view.
- **The Diff popup goes through the list as it was when you opened it**: a file changed since
  comes in when you open it again, and one committed meanwhile shows no difference. In a list
  of more than 2,000 files it goes through the 2,000 around the one you opened. A pane or a
  tab holds one file.
- **Diff syntax colors have gaps.** A line over 4,000 characters stays one color. On a
  line with a character outside ASCII (an accented letter, Hangul, CJK, emoji…), text of
  another color after it can sit a little right of its column. A hunk that starts inside
  a block comment or a long string is colored as code until that ends: the lines above
  the hunk aren't in the diff.
- **A renamed file in the Commit panel** lists as a deleted file and an added file, and
  the added file's diff is the whole file.
- **The Merge Revisions dialog's middle pane is drawn**, not an editor with colored
  lines: to type in the result, switch to Edit Result Directly (a plain editor without
  colors) and switch back.
- **The editor's syntax colors** come from the Herdr editor's syntax set. Formats
  it lacks (TypeScript, TOML, Terraform, Kotlin, Swift and others) borrow the closest
  syntax, so keywords only that language has stay uncolored; formats with no close
  syntax (Vim script, Nix, Pug, Stylus, AsciiDoc, CSV and others) show without colors.
  The file popup colors lines as a diff does, with the same gaps.
- **On another machine, a file you can't read shows as deleted**: Herdr reads it as no
  file. Saving over it is refused.
- **A save replaces the file with a new one** holding the same permissions: a hard link to
  it then keeps the old text, and the file's owner and extended attributes aren't kept.
- **A file over 1 MiB doesn't open.** The file popup shows at most 20,000 lines.
- **Text selection in the file popup**: none; Keep Beside or Open in New Tab to copy.
- **The Files panel's search and tree**: the search reads its list again at most every
  10 s while you search, so a file made meanwhile shows within about 20 s. Inside or
  outside a repository it searches the first 20,000 files, and submodules aren't in the
  results. The tree shows at most 500 entries per folder and 5,000 in all.
- **The Files panel's menus act on one row**: no picking several files to move to the
  Trash at once. No undo of a rename, a duplicate or a new file.
- **Rename… and Move to Trash… don't follow open tabs**: an editor tab of that file keeps the
  old path, as if the file were deleted on disk; its unsaved text stays in the tab.
- **A link put at the new name is not followed, and two cases are refused in shared folders**:
  Rename…, Duplicate… and Paste check the new name, then fail when another program puts
  something there in between, and don't follow a link put there. Two cases have no way to make
  the new name without following such a link, so they fail with a message saying other users
  can write in the folder. Renaming on a machine whose `mv` is not GNU's or macOS's (busybox
  and the like) works only in a folder of yours that neither its group nor others can write in;
  the sticky bit doesn't help, as it still lets others add a link. Duplicating or pasting a file
  on a disk without hard links (exFAT and the like) works there too, and in a folder with the
  sticky bit that is yours or the system's, where others can't remove your files. An access
  list (ACL) counts only where `ls` marks it with `+`: macOS shows `@` instead on a folder
  with extended attributes, and busybox shows neither, so the write access such a list gives is
  missed. New Directory… has no such case; New File… makes the file with the shell's
  no-overwrite option.
- **Folders above a path are followed, whoever owns them**: Paste, Duplicate…, Rename… and
  Move to Trash… act on paths, as saving from the editor does. When another user account owns a
  folder on the source's or the destination's path, or can write in the folder that holds it,
  that account can swap the folder for a link before you act, and the file operation then
  happens where the link points: a paste can copy a file out of a folder only you can read, or
  put one into it. Workbench doesn't check who owns the folders on a path.
- **The console's Soft-Wrap counts columns, it doesn't measure**: a monospace font's 0.6
  em each, a CJK character or emoji two. The macOS emoji font draws an emoji a little wider
  than two (about 2.2), so a cut row with many emoji can lose its end. So can one holding
  several emoji that are text by default (`❤`, `✔`, `☺` without the picture selector),
  which count one but may be drawn as pictures, and one in a terminal font wider than 0.6 em.

### Git operations

- **No place to type a password**, passphrase or GPG PIN. A remote that asks for one
  fails at once (push, fetch, pull, update, push tag) with a hint to set up a credential
  helper or SSH agent, then git's words.
- **Commit amends only the last commit** and **commits whole files**, not lines.
- **Editing the message at a stopped squash or fixup**: when another squash follows right
  after it, the message you wrote also stands in for that next commit's message.
- **At a rebase stopped for editing**, when you made more commits on top and then edit
  the message and Continue, git's own Continue runs and the message you wrote isn't used.
- **The Rebase dialog has no `--interactive`** (use Interactively Rebase from Here), and
  **its `--update-refs` needs git 2.38 or later**.
- **A Smart operation's stash** left by a stopped operation is put back by the Commit
  panel's next refresh after the operation ends; with the Commit panel closed it waits.
- **Compare with the working tree** lists tracked files only.
- **A patch of commits that aren't next to each other** also holds the commits between
  them.
- **Apply Patch has no file picker** (Herdr offers a folder picker only): type the
  patch's path, or pick its folder with 📁 in a space on this computer.
- **A patch file over 1 MiB is refused.**
- **Create Patch and Apply Patch have no diff pane.**
- **Apply Patch applies a long file list in parts**: over 1,000 files, or paths that add
  up past 60,000 when each counts as 6 times its length plus 11 (with English names,
  about 10,000 characters of names). When git refuses a later part, the parts before it
  stay applied.

### Rollback and deleted branches

- **Restore doesn't bring back the staging** of a file you staged something else for
  since the rollback, or of a file that was in a conflict; the file itself comes back.
- **Rolling back a submodule** takes back only its staged commit, not its checkout, so
  Restore skips it as changed since the rollback.
- **Restore can overwrite a file edited while it runs.** It checks for changes when it
  starts; a file another program edits in the moment between that check and the write
  (tens of ms to about 100 ms for a few files) is overwritten. git's own checkout has the
  same gap.
- **A copied or synced app home can mix up rollback records.** If Herdr's app home is
  copied to another computer or kept in sync between two, both apps can hold the same
  Commit panel id; if they roll back the same repository at the same moment, their
  records can get mixed up.
- **Deleted branches are kept for about 30 days** (git's default reflog expiry), **the
  Deleted Branches list shows the newest 50**, and **the records stay in that clone**.

### Platforms and languages

- **In a space on another machine nothing watches the files**: a working file's diff and a
  Revision file tab read again every 10 seconds while on screen.
- **The Status bar's System Section reads only on macOS.** Elsewhere the bar shows the Agent
  and Git Sections and its settings button, and in every OS it is only in the `workbench` layout:
  `main` and your other layouts don't get it.
- **The Git button is on macOS only.** On Windows and Linux, show the Git panel with
  `cmd-shift-g` or the Commit panel's Git Log button; the VCS widget and the PR button are at the
  left end of its toolbar, and the PR button reads only while the Log panel shows.
- **The PR button and popup know github.com only**, and list at most the 50 newest of each search
  for an account, and while a search answers only in part, those it found before too. Where a search
  finds more, a line at the end of the list says how many in all and opens that search on GitHub; the button's number and the groups' count only those read. In a Windows window they can't read, as `gh` runs through `sh`.
- **The PR popup divides requests by team only where gh's token may read your teams** (`read:org`, which
  `gh auth login` asks for). A request whose team it can't tell is under Team requests, whose tooltip has GitHub's reason; the rest of
  the popup and the button's number are the same. It reads at most 100 organizations of an account, 100 of your teams in
  each and 100 reviewers of a request.
- **Show What's Blocking reads at most 100 conversations, 50 comments in each and 100 checks** of a pull request. Past that, a line
  there opens the rest on GitHub. It shows comments as plain text, without pictures or formatting, and not the words of a review
  that requested changes. Of a failed check it shows up to 100 annotations and, only for GitHub Actions, the last 100 lines of the log up to its last error, found in the log's last
  256 KB, each line cut at 300 letters. The whole log is on GitHub.
- **The PR popup finds a pull request's worktree only in a repository a space's terminal or an agent is in or
  the VCS widget follows**, and by the branch's own name: a local branch under another name isn't found. On a Windows machine none
  is, as the folders are read through `sh`.
- **English and Korean only**, picked from the system with no switch.
- **Not checked on a real machine**: Windows (picking the language, the Files panel's
  folder lists and search there, and the git operations' screens), Linux, and an English
  macOS.
- **Move to Trash… needs macOS 15 or later and this computer**: it runs `/usr/bin/trash`,
  which came with macOS 15; before that, the dialog says the Mac can't move files to the Trash.
  A space on another machine, a Linux window and a Windows window have no Move to Trash…, so
  the Files panel has no way to delete there.
- **In a Windows window, a space on this computer has no New File…, New Directory…, Rename…
  or Duplicate…**: they run `sh`, which Windows lacks. A space on another machine has them.
- **The Files panel's Copy and Paste need a macOS window and this computer**: the clipboard's
  files are reached through `osascript`, which only macOS has. A space on another machine, a
  Linux window and a Windows window have neither; Copy Path still works there. Copy copies
  one row at a time. Whether running `osascript` from Herdr ever brings up a macOS permission
  prompt is not checked; none came when it was run from a terminal.

### Status bar

- **The Agent popup needs Node.js** on the `PATH` Herdr's `exec` gets. Without it every tab is
  off and says why; the bar works without it. This session for an agent on another machine
  needs `node` there.
- **On another machine, no tokens, amount or usage limits**, and a Codex agent there shows its
  name and icon alone. That machine needs `sh`, `sed`, `grep`, `tail`, `head` and `tr`. Today and
  Accounts count this computer's records only.
- **The account folder choices are this computer's only.** In a space on another machine the
  bar looks in that machine's `~/.claude*` folders, with no way to add or remove one.
- **Codex has no amounts.** There is no list price for Codex models here, so This session's
  tooltips have no amounts for a Codex session. Codex records no cache lifetime, so whether its
  cache is kept is unknown, and This session counts it without its sub-agents, whose rollouts it
  doesn't read. When the codex process
  holds two session rollouts open at once, the Agent Section shows nothing for it.
- **omp is read on this computer only, from its default folder.** It is found by the note omp
  keeps per terminal, and not on Windows. When its input is a file or a pipe, no session shows; if
  `lsof` can't tell the input, the terminal's earlier session can. A profile chosen with `OMP_PROFILE` instead of
  `--profile` isn't seen, so that session's note is looked for in the default folder, and a
  folder moved elsewhere by omp's settings isn't followed (`~/.omp/agent` only). omp's tokens count from where the bar started reading (the last 512 KiB at first;
  the model, thinking level and context those don't tell come each from the last line that tells
  it in the 16 MiB before), they show no amount, limits or version, and Today and Accounts don't
  count them. The note names no process: after `fg` brings back an omp suspended while another
  omp ran and ended in the same terminal and folder, the bar shows the later one's session until
  omp writes that terminal's note again.
- **OpenCode's session is a guess, on this computer only.** OpenCode's records name no terminal
  or process, so the bar takes the newest session of the folder the process runs in that changed
  since it started. It picks none while another OpenCode runs in that folder; one that wrote there
  and ended before the bar first read the terminal can't be seen, and its session can be taken.
  So can the session of one that started, wrote there and ended between two reads. A session the
  TUI switches to shows only once it is written to. After another OpenCode has run in the folder,
  the bar stays on the session it picked until the process ends, so a new session in the TUI isn't
  followed then. A `--session` the TUI has switched away from is a guess like any other then. With
  `--server` or `run --worktree` nothing is read, nor a new session of `run --archived`, nor any of several
  forks of one session made since the process started. The database is read
  at its default place only: `OPENCODE_DB`, `XDG_DATA_HOME` or another release channel aren't
  followed. Its tokens show no amount, limits or version, and Today and Accounts don't count them.
  Not on Windows.
- **Pi's record is a guess, on this computer only.** Pi's records name no terminal or process, so
  the bar takes, of the 8 newest records in the session folder of the folder the process runs in,
  the newest that changed since the process started. A folder with the same session folder name
  (`/a-b` beside `/a/b`) that writes more often can push this one's records past them. It picks
  none while another Pi runs in that folder; one that wrote there and ended before the bar first
  read the terminal, or started, wrote and ended between two reads, can't be seen, and its record
  can be taken. A record `/resume` opens shows once Pi writes to it. A record's time is compared to
  the fraction of a second where `stat` tells it; where it tells whole seconds, a record of the
  same second as the time it must follow isn't taken until it is written again. A first line longer
  than 16 KiB in a record read fails the read. `/tree` without a summary moves Pi to another branch
  without writing: the context follows once Pi writes the next entry. Pi renames its process `pi`
  when it starts, which on macOS wipes the arguments `ps` shows; when the arguments Herdr gives
  are wiped too, `--no-session` and `--session` aren't seen and the record is guessed. A Pi
  that opened a record of another folder with `--session` writes its next records there, naming
  that folder: a Pi running in that folder doesn't see it as a neighbour, and can take them.
  `PI_CODING_AGENT_DIR`, `PI_CODING_AGENT_SESSION_DIR` and the `sessionDir` setting aren't
  followed (`~/.pi/agent` only). Its tokens count from where the bar started reading, as omp's,
  with no amount, limits or version, and Today and Accounts don't count them. Not on Windows.
- **Claude Code's tokens count from where the bar started reading**: at most the last 512 KiB
  of the record when it first follows the session, then each addition. When more than 512 KiB
  is added between two reads, the count starts again from the last 512 KiB, or, when that holds
  no answer, from the last answer in the 16 MiB before it. The tooltip says from when it counts;
  This session counts the whole record.
- **Usage limits can be hours old.** Claude Code fetches its limits at no steady pace, often
  hours apart. The item shows the last value it fetched, as bright as a fresh one, and its
  tooltip says how long ago. Workbench never fetches them itself. Codex's come with its last response.
- **The context window goes by the model's name.** A window lowered by an environment
  variable isn't seen, and a model the rules don't know shows its tokens without a meter.
- **Amounts are API list prices**, not what a subscription is billed. A model with no list
  price here, and a request in fast mode, get no amount.
- **Records an agent deleted before the index read them can't be counted.** The Accounts tab
  says since when it counts. What an index made before it counted by model had counted from
  records deleted since stays in that agent's `Unknown model` row.
- **What an index made before it counted by model had counted gets its models later, by reading
  its records once more.** That reading never changes the sums, amounts, chart and lists. Its
  split by model can be off when one Codex session wrote several rollout files, or a record changed
  in between; the rows still add up to the sums. A tab with no sums to show yet gets them first,
  and this reading goes on while they show.
- **The sums match an older Workbench's only where both read the same records in a run.** Each
  run reads for a set time, and this version does a little more work per record (it finds each
  Codex record's model), so on a busy or slow computer it can stop elsewhere, as an older
  Workbench does from one computer to a slower one. Then a Codex session that wrote several
  rollout files can have its tokens on another day, and records deleted before the next run go
  uncounted. Going back to an older Workbench keeps the index,
  and what that one counts has no model.
- **Days are this computer's local days**, as `node` gives them.
- **A response copied into two records with different usage counts once**, as the record read
  first says.
- **A `node` without zstd skips compressed Codex records** (`.jsonl.zst`), and the Accounts
  tab says how many.
- **The pull request is github.com's only.** A remote on GitHub Enterprise or any other host
  counts as not on GitHub. A pull request from a fork to the repository it came from isn't
  found: only the repository of the branch's own remote is asked. Of a commit's check runs, only the
  first 100 are read: with more and no failure among them, the checks show as unknown, also when
  every run passed.
- **The Pull request row's reason is what a bar read last when the popup drew.** It doesn't
  change by itself while the popup stays open: close it and open it again.
- **Another gh account's token is in gh's environment** while that gh runs, never in its
  arguments. A program of the same user that reads other processes' environments can see it.
- **In a Windows window the pull request isn't read**: gh runs through `sh`, so the item shows
  dim with the reason.
- **The Git Section and the VCS widget read the same repository separately**, so its git reads
  run twice.
- **Right after Herdr starts or the mod reloads, the first bar may read git once** before it
  has read which items are on, even with every Git item off. It runs no gh before then.

### Editor pane and file popup

- **A popup's code block cuts a line wider than the card at its edge.**
- **Remote spaces can be on Linux or macOS machines**; **Windows machines are not supported**
  (the editor pane says so).
- **On this computer, the header's file buttons depend on the system.** `Open in Associated
  Application` is on macOS (`open`) and Linux (`xdg-open`), `Reveal in Finder` on macOS only. On Windows
  there is neither, and the editor pane can't show this computer's files: it reads them with
  `sh`. When one of these, or a link's address, fails to open (no such program, an error
  from it, an address the window refuses), a notification says so, with what the program
  said. The editor pane is not checked on a real Linux or Windows computer.
- **A Windows window without `sh`, `mkdir` and the like can't save a remote file.** With a
  space on a Linux machine, reading works, but a save fails before anything is written there,
  images in a markdown file aren't copied over, and `Open in New Tab` opens the file without
  your unsaved edits (they stay in the first editor pane).
- **A Windows window without a local `sleep` may open a popup for a remote file.** A cmd-click
  on a markdown file on another machine doesn't wait for the editor pane already beside the
  conversation, so a popup opens instead even when that editor pane would have answered in time.
- **Under WSL, a distribution with `powershell.exe` but no `powershell` keeps the language
  unread.** Windows' display language is read with `powershell`; when the active WSL
  distribution has only `powershell.exe`, the screens stay in English (or the language read
  before) and keep asking.
- **A cmd-click needs a personal layout.** In a layout Herdr ships, a cmd-click
  never reaches the editor pane (see [Turn on cmd-click](#turn-on-cmd-click)).
- **The path picker drops line numbers.** Picking `app.ts:12` opens the file where its tab's
  cursor was, or at the top; a cmd-click on it goes to line 12.
- **A file outside the list that isn't text opens in its default app**: one whose first
  4 KB hold a NUL byte or aren't UTF-8 (`pdf`, `zip`, text written in EUC-KR). In a remote
  space it doesn't open, and a notification says so.
- **A text file outside the list opens in the editor pane even when the system has an app for it** (a
  LaTeX `.cls` too). The header's `Open in Associated Application` hands it to that app. Only the first
  4 KB are looked at, so a file whose UTF-8 breaks after them opens in the editor pane too.
- **The path picker lists only the extensions in the list.** A text file outside it opens
  only with a cmd-click.
- **Every `.ts` file opens as code**, a `.ts` video (MPEG-2) too. The header's
  `Open in Associated Application` hands it to the app the system would use.
- **TypeScript gets JavaScript's colors** (`ts`, `tsx`, `mts`, `cts`): Herdr's editor has no
  TypeScript syntax, so types, `interface` and `declare` stay mostly uncolored, in a `.d.ts`
  file above all.
- **`html` is shown as code**, never drawn as a page.
- **Not drawn in markdown**: `mermaid` diagrams (shown as a code card), math, GitHub alert
  boxes, HTML tags, definition lists, pictures from the web (`https`), and pictures inside a
  paragraph rather than on a line of their own. Web pictures are never fetched.
- **No autosave.** Edits are written to the file only by cmd+S, `Save` or a checkbox click on
  a file without edits. Until then they live in a [draft](#drafts), written 1 to 5 seconds
  after the typing, so the last seconds of typing before a pane closes or Herdr quits can be
  lost. Closing a file tab with edits asks first; closing the pane, the Herdr tab or Herdr
  asks nothing.
- **`cmd-w` closes the whole Herdr tab**, with its editor pane, not the shown file tab: it is
  Herdr's key. Close a file tab with its `×` or its menu. In an editor pane Workbench opened,
  unsaved text already written as a draft, up to 400,000 UTF-16 units (1 MiB as a draft file),
  stays as a draft, and comes back only through the `Restore` band when you open the file in
  another such pane. A pane opened by hand with only `file` in its props keeps none.
- **The first `>_` after starting a new zsh in the shell pane clears its screen, and can
  take a second press.**
  - **If you ran `zsh` there, or `exec zsh` with other arguments than the zsh taught last**,
    the editor pane sees a new zsh and sends it the line that teaches it the insert key again,
    then `clear`.
  - **When the arguments match** (a second `exec zsh` in a row, say), it can't tell: that
    `>_` leaves `;7~` in the input line, a notification says
    `Couldn't insert into the terminal`, and the next `>_` teaches the shell again.
  - **Before that line, text typed at the prompt is cleared** by the keymap the last taught
    zsh there had: with emacs keys it is moved aside with alt+q and comes back after the
    command; with vi keys, or when the keymap is not known, `ctrl+c` erases it, so it is
    lost but never run.
  - **The editor pane learns a keymap only when it teaches a zsh**, so in two cases the keymap it
    remembers is wrong, a zsh with vi keys gets alt+q, and its typed text can run along with
    that line. One is the same zsh changing its keys after it was taught (`bindkey -v`) and
    being taught again, as by the `>_` after that notification. The other is a new zsh with
    vi keys after one taught with emacs keys (say, a new zsh started with other settings).
  - **The same can happen with vi keys, or when the keymap is not known, if the terminal's
    interrupt character was changed** (`stty intr`): `ctrl+c` then does not clear the
    prompt, and typed text can run along with that line.
  - **Clear the prompt before a `>_` that teaches a zsh again**: the first after starting a
    new zsh, and the one after that notification.
- **`>_` needs zsh, on another machine too.** On another machine and on a Linux computer it
  takes the one the login shell's `PATH` finds, else one in `/bin`, `/usr/bin`,
  `/usr/local/bin` or `/opt/homebrew/bin`; macOS uses `/bin/zsh`. Where there is none, no
  shell pane opens, only a notification; use the copy button there.
- **No keyboard navigation** between blocks, no `cmd+E` for the source switch, no filling in
  of `{{placeholders}}` in commands.
- **A bare file name doesn't open in the editor pane with a cmd-click.** Herdr hands `RECIPE.md`
  or `c.json:3`, with no folder in front, to no link handler and opens one it finds in its
  own file preview; use `cmd-o`.
- **A cmd-click on a remote Windows machine opens nothing**, as the editor pane can't show its
  files; a notification says so. On a Windows computer itself, a click on a file there is
  passed on without a notification: to the next link handler, and with none Herdr hands it
  to the system, which may open it in its default app.
- **A remote save has a gap of under a second.** The editor pane reads the file there again just
  before writing it, so a change that lands in between is overwritten without
  `Changed on disk`.
- **The path picker misses some paths.** It cuts a path at a space and at `,;=*`. Text in
  backticks is also tried whole when a space sits inside it, not only at its ends, so
  `My Docs/a.md` in backticks is found, but `a,b.md` in backticks, or `My Docs/a.md` outside
  them, is not. A path longer than the terminal is wide, wrapped onto two lines on screen, is
  still found.
- **An editor pane opened in a new tab doesn't take the keyboard until you click in it.** Right after
  `Open in New Tab`, cmd+S does nothing; click anywhere in the tab, then cmd+S saves.
- **The find keys work only while the keyboard is in the file**: click in an editor pane first
  (the file popup has it as soon as it shows).
- **Web addresses go to the browser**, not the editor pane. A web or mail link inside a markdown
  document is handed to the system (`open` on macOS, `xdg-open` on Linux); on Windows only
  `http` and `https` links open, through the window, and a mail link gets
  `Can't show this file`. A link to another markdown file opens in the editor pane, and a link to
  any other local file only shows it in Finder, on macOS; elsewhere it gets
  `Can't show this file` (in a remote space, see [Remote spaces](#remote-spaces)). A link that is only an anchor, such as `#install` in
  this README's contents, does nothing.
- **Too big to draw**: text over 1 MB and images over 20 MB get a notice instead. On this
  computer the header's buttons still open the file in its default app or show it in Finder
  where the system has them. An
  `svg` over 1 MB is drawn but has no source switch.
- **English and Korean only**, picked from the system's first preferred language with no
  switch (see [Language](#language)). Editor panes already open follow a changed system language
  only once a new one or a Git screen that starts reads it.

### Find and replace

- **A slow regex freezes the window once.** A pattern such as `(a+)+$` holds every mod's screen
  for about 0.5 s on one search before it stops with `Pattern takes too long`. After that the
  editor pane (or the popup) doesn't run the same pattern with the same options again while it
  is open.
- **Replace doesn't replace past the 10,000th match.** With the selection on a match after the
  10,000 counted, `Replace` goes to the first match and replaces nothing. `Replace All` still
  replaces every match.
- **A very long replacement pauses the window.** A replacement of hundreds of thousands of
  characters is read in one go when `Replace` or `Replace All` is pressed, which holds the
  window briefly.
- **Replacing in a large colored file freezes the window briefly.** One replace and Replace All
  both color the whole editor again, however little they change: about 0.3 to 0.4 s for 50 KB
  of colored code, about 0.6 to 0.8 s for 100 KB. An editor without colors takes a few ms, even
  at 400 KB.
- **The editor's matches aren't painted.** In the code view and the sources the current match is
  selected, and the others show only as marks on the right edge: Herdr gives a mod no way to
  paint the editor's text. In a source whose long lines wrap, the marks sit a little off the
  scrollbar's thumb.
- **The rendering finds one block at a time.** A match doesn't run from one paragraph, list item
  or table cell into the next, and a regex's `^` and `$` and the Words option stop at its ends
  too. Inside a long list item, or a list or table set inside another block, the current match
  lands near the middle of the view, not exactly on it.
- **Rows find only in what they show.** A file cut at 20,000 lines or 400,000 characters is
  counted up to the cut, so cmd+R in a large file's preview, which hands it to the editor, counts
  again over the whole file and may find more. One draw paints at most 600 places, so where
  matches are dense some aren't painted (the count, the marks and the current match stay exact).
  On a line with characters outside ASCII the paint may sit a few columns off. Reading the file
  again after it changes closes the bar.
- **Replace All replaces nothing if the text changes while it searches.** When the editor's text
  changes before it has found every match, it only counts again, and says nothing about it.
  Press it again.
- **The regex is JavaScript's.** Syntax from other flavors, such as `\Q…\E` or `a*+`, shows
  `Bad pattern`.

### Changed lines

- **No marks beside the line numbers.** Herdr's editor has no way for a mod to decorate a line, so
  the changes show only on the right edge.
- **In a source whose long lines wrap, the marks sit off the lines they stand for**, as the find
  marks do.
- **A change of line ends alone doesn't show.** CRLF turned into LF, or the other way, and a last
  line break added or taken away count as no change. `git diff` still shows them.
- **Some files get no marks:** a file the last commit doesn't have (a new file, the new name of a
  renamed file), a symbolic link (in the last commit or on disk), a submodule, a binary file (in
  the last commit or as it is now), a file Git changes on checkout (one with the `ident`, `filter` or
  `working-tree-encoding` attribute, Git LFS files among them), a file past the editor's 400,000 characters (in the last
  commit or as it is now), a file whose last commit's text, or a `.gitattributes` of that commit
  that may apply to it, a partial clone hasn't downloaded (Git before 2.45 downloads them instead), a repository with no commit yet and a file outside any repository.
  So does a file git can't vouch for on disk, whatever is there: one deleted from disk, one taken
  out of the index (`git rm --cached`), and one marked `skip-worktree` or `assume-unchanged`.
- **Too many changed lines show no marks.** When comparing would take too long, nothing is drawn;
  in a file of 10,000 lines, 5,000 changed lines are past it.
- **Korean being composed shows late.** A syllable still being composed, with the keyboard in the
  editor, is counted at the next key or when the keyboard leaves the editor.
- **A commit made outside Workbench shows within 10 seconds**, and the old marks stay until then.
- **Marks don't come back as soon as you take a conversion rule out.** A file opened while an
  uncommitted rule in `.gitattributes` gave it `ident`, `filter` or `working-tree-encoding` stays
  without marks after you take the rule out, until a commit or checkout moves HEAD or you open the
  file again.
- **With Git before 2.40, a conversion rule only the last commit has is not seen.** Take such a
  rule out of `.gitattributes` without committing, and the file is compared with the text the last
  commit stores: the lines Git changed on checkout show as changed, and Rollback Lines puts back
  the stored text (for a Git LFS file, its pointer).
- **A file opened under a name in other case gets no marks**, on a disk that doesn't tell upper and
  lower case apart (`report.md` when the last commit has `Report.md`).
- **A find mark hides the change mark under it**, while the find bar is open.

## Icons and size

- **File and folder icons**: **Atom Material Icons** by Elior "Mallowigi" Boukhobza, MIT
  License.
  - Taken from
    [`AtomMaterialUI/iconGenerator`](https://github.com/AtomMaterialUI/iconGenerator) at
    commit `90e051eecb393c6380be18a1941c3096170c15d6` (the rules and icons of Atom
    Material Icons 210.0.2): 1,797 file icons and 351 folder icons, closed and open.
  - The license and the source are in
    [`mods/workbench/icons/theme/LICENSE`](mods/workbench/icons/theme/LICENSE) and
    [`NOTICE.md`](mods/workbench/icons/theme/NOTICE.md). Icons that depict a product's
    logo or mark stay that owner's.
  - They add **2,502 files, about 5.6 MB**, to the repository and to the installed mod
    folder.
- **Button and menu icons**: Atom Material Icons too, by the same author, MIT License.
  - Taken unchanged from
    [`AtomMaterialUI/a-file-icon-idea`](https://github.com/AtomMaterialUI/a-file-icon-idea)
    at commit `12c2ce7a0dd4c00f92437034417d44dfbc8f7976` (plugin 210.0.2): 62 files,
    about 24 KB.
  - The license and the source are in
    [`mods/workbench/icons/ui/LICENSE`](mods/workbench/icons/ui/LICENSE) and
    [`NOTICE.md`](mods/workbench/icons/ui/NOTICE.md).
  - Toolbar and menu actions and the branch rows (branch, current branch, tag, star) are
    drawn in the icons' own colors; tree arrows, folders and the search box's magnifier
    in the text color. A disabled button draws the same shape in one dim gray.
  - They are drawn at 16px in 24px buttons; the 8 with a dark variant switch with the
    button's background.
- **Status bar and PR icons**: **Phosphor Icons**, MIT License.
  - Taken unchanged from the npm package `@phosphor-icons/core` 2.1.1, `assets/regular/`:
    5 files, about 3 KB.
  - The license and the source are in
    [`mods/workbench/icons/phosphor/LICENSE`](mods/workbench/icons/phosphor/LICENSE) and
    [`NOTICE.md`](mods/workbench/icons/phosphor/NOTICE.md).
  - They are drawn at 12px, the System items' in cyan (`ansi6`) and the settings button's in
    the muted text color.
- **A menu's check mark** is not one of these icons: it is the Commit panel checkbox's
  tick, Workbench's own drawing, in the text color.
- **The Diff popup's Keep Beside icon and a diff's arrows** are not from these sets either:
  they are Workbench's own drawings, in the text color.
- **To make them again**, run `node tools/gen-icon-theme.mjs <unpacked iconGenerator folder>`;
  the script's header says how to get that folder.

## How it's built

[RECIPE.md](RECIPE.md) walks through the build screen by screen, with what to watch for.

## Contributing

Bug reports, ideas and pull requests are welcome, in English or Korean.
[CONTRIBUTING.md](CONTRIBUTING.md) says how to set up, test and send a change. Report a
security problem privately as [SECURITY.md](SECURITY.md) says, not in a public issue.
Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

The repository is under the [MIT License](LICENSE). The icons in
`mods/workbench/icons/theme/` and `mods/workbench/icons/ui/` follow the `LICENSE` and
`NOTICE.md` in their folder (see [Icons and size](#icons-and-size)); icons that depict a
product's logo or mark stay that owner's.
