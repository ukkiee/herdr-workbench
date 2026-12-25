# Workbench

Git tools and a file viewer inside the Herdr desktop app: one mod, `workbench` (shown as
"Workbench"), with a launcher mod, `workbench-commit`, and a layout called `workbench`.
The git side is a Commit panel
and a Files panel in the side panel, a Git panel under the work area with two tabs, a Log
panel with the branches and a colored commit graph and the Git console, a VCS widget that
shows the branch, and dialogs, popup menus and tabs for the rest of git.

The viewer side: cmd-click a file path in an agent's conversation and the file opens in the
**editor pane** to the right of it, or, when its tab has none, in a **file popup** over the
window that only reads: markdown rendered block by block, with code blocks as cards; code
and text in an editor with line numbers and syntax colors; images as pictures. The markdown
and svg sources and the code can be edited and saved with cmd+S, searched with cmd+F and replaced
in with cmd+R, and the rendering and the code rows can be searched too. A viewer already showing takes the next file, `←` goes back, the
content reloads when the file changes, and the header can open the file in a tab of its own
or in its **default app**. The mod's **link handler** takes the cmd-click (Herdr's terminal
link handlers, from Herdr 0.1.17), and anything it does not show goes on to Herdr's usual
opener. Outside Herdr nothing changes. `cmd-o` opens the **path picker**, a popup of the
file paths the focused conversation printed, for what a cmd-click can't reach. A viewer
reads, checks and writes the files of its space's **machine**, so in a **remote space** (a
space on a Linux machine or another Mac) it shows that machine's files. On a Windows
computer the viewer shows none of that computer's own files (it reads them with `sh`).

![Workbench](preview.png)

There are two ways to add it. From Herdr's gallery, `layouts/workbench.json` and the
mods are copied into the app home as they are. That layout file is one build
for every OS, made from `main` of the Herdr version in its `cloned_from`: it has no Git
button, and the VCS widget and the PR button sit in the Log panel's Commit list toolbar. Or run
`node install.mjs` while Herdr runs: it copies `mods/workbench/` and `mods/workbench-commit/`,
builds the `workbench` layout as a clone of the running Herdr's `main` with the screens' blocks added (on macOS
also the Git button, the VCS widget and the PR button beside the tab bar), switches to it and adds the
keys: `cmd-o` (the path picker) for every layout, the rest for that layout. Copying the mod
folder alone shows no git panel: the panels are blocks of that layout, and every other git
screen opens from them. The viewer needs no block: Herdr adds the mod to a personal
layout's link handlers itself (Built from).

The tab bar's Changes button opens a **Commit panel**: the changed files as a checkbox
tree, a message box, Commit and Commit and Push…, and while Amend is on the files of the
last commit. The Files button opens a **Files panel**: the focused folder as a tree with
git marks and a search box; a file pressed opens in the **editor pane** of the focused pane's tab,
or with none there in a **File popup** over the window, read only, and from there in an
editor pane beside or in a new tab, to edit. Under the work area a **Git panel** has
two tabs: the **Log panel** shows the branches, every commit with a colored graph, and the
selected commit's files and message, and the **Git console** the git commands Workbench
ran that may write; a **Git button** beside the Changes button shows and hides the panel
(without one, a button in the Commit panel's toolbar does). Diffs open
as tabs; Push, Rollback, Restore, New Branch and Deleted Branches are dialogs;
right-click opens small popup menus. A rollback is recorded first and can be restored,
staging included; a deleted branch is recorded first and can be restored from a notice
under the Log panel or, later, from the Deleted Branches dialog. A **VCS widget** left of
the Git button (without one, at the left of the Log panel's toolbar) shows the branch and any operation in progress and opens a branch popup;
a **PR button** right of it shows how many pull requests are the person's turn, over every
repository and every account gh is signed in with, and opens the **PR popup** that lists them;
`cmd-shift-v` opens the **VCS Operations popup**. Stash, merge, rebase, pull, update,
cherry-pick, revert, reset, history edits, tags, remotes and worktrees run from the
menus, toolbars and dialogs; conflicts open the Conflicts and Merge Revisions dialogs,
and local changes in the way open the Smart dialog. Comparisons, the repository at a
revision, history and Update Info open as space tabs, and so does the Git console in a
layout without the Git panel. Files and folders
show Atom Material Icons, and buttons and menus their UI icons. The words are Korean
when the computer's first preferred language is Korean, English otherwise. Spaces on
another machine run git there.

## What you see

Colors are the theme's names (`t.ansi4` is written `ansi4`). Text is 13px unless said.
Rows are 24px. Icons are 15px in 24px square buttons (5px corners) unless said.

**Loading** (the skeleton): while something is read, only the place its data goes waits.
Toolbars, search boxes, filter rows, column frames, headers and buttons are drawn from
the start, and a screen split into columns waits in each column on its own. The waiting
place shows faint rows in `muted`, the whole list pulsing between 22% and 45% opacity
every 1.2 s: bars 8px tall with round ends where text goes, 14px squares (3px corners)
where checkboxes and icons go, small dots where a commit's dot goes. A bar that takes the
rest of a row stops 24px short of what follows it. The list measures its column and draws
just the rows that column shows, plus one for the part-row at the bottom (720px' worth
until it is measured). Lists draw them in their real rows' shape, given with each screen
below (the Compare branches, History and Update Info tabs: commit rows and, in the
340px details column, file rows; Merge Revisions: a line number and a line in each of
the three panes, under its toolbar and pane titles); the rest (Git console, Diff tab,
Compare files tab, Files panel, File popup, Revision file tab, Commit details, Stash files, file previews) draw a plain
shape: 24px rows, 12px in, one name bar each. A form as tall
as its fields (Pull, Edit Remote) draws its boxes and a bar in each where the value goes.
Pull's two pickers are laid out as once read, each as wide as its value, with a bar of a
usual name's width (40px for the remote, 64px for the branch) and ⌄ right after it, so ⌄
moves only by how much the real name differs.
A spinner stays only in short places: a filter menu's item, `Show more`, an unfolded
folder's row, and buttons. Commit details shows its skeleton only once a pick's read has
taken 300 ms (below).

The words quoted here are the English ones. On a computer whose first preferred language
is Korean every word the mod writes is Korean instead (see "Language" under How it
behaves; every sentence in both languages is in "Words" under Built from). Branch names,
paths, hashes, commit messages, author names and git's own output are never translated,
nor are `HEAD`, `Diff` and `Git`.

**File and folder icons** (the Icon theme): every file row and folder row of a changed-file
tree (Commit panel, Commit details, Push, Rollback and Restore dialogs), of the Files
panel's tree and search results, and the Diff tab's header draws the Atom Material Icons icon its name picks, in the icon's own colors (an
`image`, not tinted). A file's icon is picked from its path, a folder's from its name (a
compact row `src/app` by `app`); an unfolded folder shows the open icon. 48 file icons
have a dark variant (`_dark`), used while Herdr's look is dark. A name no rule matches
gets the theme's plain `file` or `folder` icon. The status color stays on the name's
text. The Branch tree's folders, toolbars and buttons draw UI icons instead (see **Art.**
under Mod).

### Commit panel

The right side panel, in place of Herdr's own Changes. A card: 10px corners, 1px
`border`, `background`. Where the layout gives the block `bare` (the `workbench` layout,
wherever Herdr's `main` has its own panel bare), no corners and no border: the layout's
card around it has both. Top to bottom:

- **Toolbar**, 34px, line under it. Icon buttons, left to right: Refresh (`refresh`,
  spins while a read runs), Rollback… (`rollback`), Restore Rolled-Back Changes…
  (`restore`, a bent arrow pointing right; off only outside a repository), Show Diff
  (`diff`, only with a file selected), View Options (`eye`, lit while grouped by directory), Expand All
  (`expand-all`), Collapse All (`collapse-all`); then on the right Git Log
  (`panel-bottom`, lit while the Git panel shows; absent in a layout without the Git panel,
  and where the tab bar's Git button stands, which does the same).
  Disabled buttons are `dim` at half opacity; a lit one has the `selected` background.
- **File list**, the rest of the height. Two groups, **Changes** and **Unversioned
  Files**, each a row with the name in semibold and `N files` at 12px `dim`, and while
  Amend is on a third, the **Last commit group** (below). A group
  with no files is left out. Unversioned Files starts folded. Each row: a 14px fold
  arrow (`chevron-right` / `chevron-down`, `muted`; an empty 14px place on file rows so
  checkboxes line up), a 14px checkbox, then:
  - flat view: the file's Icon theme icon (14px), the file name in its status color (at
    most 70% of the row), then its folder at 12px `dim`.
  - grouped view: folders (the folder's Icon theme icon, 14px, open while unfolded) with
    `N files` at 12px `dim`; a
    folder whose only child is a folder is one row (`src/app`). Folders before files,
    both by name, case-insensitive first. Files show only their name.
  - Indent: 8px, plus 16px per level.
  - Status colors: modified `ansi4`, added `ansi2`, deleted `muted` struck through,
    unversioned `ansi1`, conflict `ansi9` (`ansi1` if the theme lacks it) in semibold.
  - The selected row has the `selected` background; others get `hover` under the
    pointer.
  - Checkbox: 14px, 3px corners. Off: 1px `input` border. On: `accent` fill with a
    `check` (all) or `minus` (some) at 11px in `accent_foreground`.
  - **Last commit group**, only while Amend is on and the repository has a commit, last
    in the list and unfolded when it appears. Its row: the fold arrow, a 14px commit
    glyph drawn in the checkbox's place (an 8px `muted` ring on a 1px line), the commit's
    subject in semibold (the 8-character hash when the message is empty), then `N files`
    at 12px `dim`. The count always shows whole: a long subject is cut with `…` instead. Tooltip: the full hash. Its folder and file rows have an empty
    14px place where the checkbox would be, and are drawn like the other groups' (flat or
    grouped, Icon theme icons, status colors); a renamed file is `ansi4`, with the
    tooltip `<path> (renamed from <old>)`.
  - **Read marks**, at the right end of a file's row in a 14px place that only a marked file
    has: a 12px `check` in `dim` for one that is read, a 6px `accent` dot with the tooltip
    `Changed since you read it` for one that changed since. The name keeps its status color. A
    group with read files says so after its count, `15 files · 3 read` (changed ones don't
    count). None in the Last commit group.
- **Commit form**, line above it, 8px padding, 6px gaps:
  - An **Amend** checkbox and the word `Amend` (`dim` and with a tooltip when it can't
    be used: `No commits to amend yet`, or why no write can start, as below).
  - Only while Amend is on and the last commit is on a remote: the line
    `The last commit is already pushed: after amending it, the next push needs Force Push.`
    at 12px `ansi3`, under the checkbox (not beside it).
  - Only while HEAD is detached: the line
    `HEAD is detached: a commit made here is on no branch. Create a branch to keep it.`
    at 12px `ansi3`, above the message box.
  - The message box: 4 rows, placeholder `Commit Message`, 6px corners, `input` border
    (`accent` while typing), `background`.
  - Two 28px buttons, 12.5px text, 6px corners: **Commit** (primary: `solid` fill,
    `solid_foreground` text) and **Commit and Push…** (plain: `raised` fill, `input`
    border). With Amend on the labels are `Amend Commit` and `Amend Commit and Push…`;
    when the two don't fit side by side, the second goes to a line under the first. Disabled,
    both are `raised` with `dim` text and the tooltip says why: `Select files to commit`,
    `Specify a commit message`, or why no write can start (the panel's own running
    write's label, or `Another git operation is running: <label>`). Enabled, the
    tooltips are `Commit (⌘Enter)` and `Commit, then review and push` (with Amend on,
    `Amend Commit (⌘Enter)` and `Amend the last commit, then review and push`). The
    button that started a commit shows a 12px spinner.
  - At the panel's bottom, while a write runs on this repository (any screen's), the
    Progress bar: the write's label (`Committing…`, `Amending…`, `Pushing…`, `Force
    Pushing…`, `Rolling back…`, `Restoring…`, `Checking out…`, `Creating branch…`,
    `Deleting…`, `Fetching…`, `Updating…` …) over a bar sliding back and forth, a line
    above it; its tooltip is the whole sentence (`Another git operation is running:
    Committing…`). This panel's own write on another repository reads `Committing…
    (another repository)`, with no spinner on the buttons.
- **Rollback notice**, right after a rollback this panel ran, under the form and above
  the error strips: one row, line above it, `raised`, 10px by 5px padding, 12.5px text in
  `foreground` (not an error color): `Rolled back N files.` (`Rolled back 1 file.`), a
  plain **Restore…** button, and a 20px `x` (Dismiss).
- **Error strips**, when git fails: a commit's output right under the form; then the
  output of a write a dialog asked this panel to run (Push, Rollback); a read's output
  at the bottom. Each: line above, `raised`, 12px `ansi1` text, at most 120px tall and
  scrolling, an `x` (Dismiss) on the right. A write that ends after the panel has moved
  to another repository puts that repository's folder name in front:
  `slowhook: <git's output>`.
- **States** in place of the list: the skeleton (first read of a folder) in the rows'
  shape (8px plus 16px per level: a group's fold arrow place, checkbox, name and count;
  folders and files one and two levels in, with their icon), with the form under it at
  half opacity taking no presses until the repository is found; centered in `dim`,
  `No changes`, `<folder> is not in a git repository.` or, for a folder that isn't there
  (a worktree removed), `<folder> no longer exists.` (then there is no form).

### Files panel

The right side panel under the Files button, in place of Herdr's own Files, on every
OS. The same card as the Commit panel. Top to bottom:

- **Header**, 34px, line under it, 10px side padding, 8px gaps: `Files` in semibold; on
  the right at 12px `dim` the folder's name (cut from the end).
- **Search box**, 30px, line under it, 10px side padding: the `search` icon (13px,
  `dim`, `accent` while typing) and an input at 12.5px, placeholder `Search files`. Not
  shown in place of the states below.
- **Tree**, the rest of the height. 24px rows, indent 8px plus 16px per level. Folders
  before files, each by name, case-insensitive first; `.git` isn't listed. A folder: a
  12px fold arrow (`chevron-right` / `chevron-down`, `muted`), its Icon theme folder icon
  (14px, open while unfolded), its name (at most 85% of the row) and, when a changed file
  sits anywhere below it (deleted ones too, ignored ones not), a 6px `ansi4` dot right
  after the name (tooltip `Changed files inside`). A file: an empty 12px place, its
  Icon theme icon (14px), its name in its status color, and on the right its letter at
  11px in the same color: modified `M` `ansi4`, added (untracked too) `A` `ansi2`,
  deleted `D` `muted`, conflict `U` `ansi9` (`ansi1` if the theme lacks it) with the
  name in semibold; the letter's tooltip is `Modified`, `Added`, `Deleted` or
  `Conflict`. Ignored files and folders, and everything under an ignored folder: the
  name `dim`, the icon at half opacity, no letter. The selected row has the `selected`
  background. Under a folder unfolded but not read yet, one row one level deeper: a
  12px spinner and `Loading…` in `dim`.
- **Search results**, in the tree's place while the box holds text: one 24px row per
  file, its Icon theme icon, its name in its status color (at most 70% of the row), then
  its folder at 11px `dim`. The chosen result has the `selected` background.
- **Notes** under the tree or the results, each a line above it, 10px by 5px padding,
  11px `dim`: `File list limited to 500 entries per folder and 5,000 total` (the tree);
  `Searched only the first 20,000 files in this folder` and
  `Showing the first 200 matches` (the results).
- **Error strip** at the bottom: a folder below the top one that
  can't be read, with the command's words, or `<folder> can't be read: no permission.`;
  a row menu pick that fails, in the command's words (Reveal in Finder that said nothing:
  `Finder could not show this file.`). A
  folder's read failure closed with its `x` (Dismiss) stays closed in later refreshes while the same
  folder keeps failing the same way; another folder's failure, a changed one, or one that
  cleared and came back shows again, and so does unfolding the folder by hand, which
  also takes it off the closed ones, so later refreshes keep it until it is closed again.
- **States** in place of the tree, centered in `dim`: `No folder`,
  `<folder> no longer exists.`, `<folder> can't be read: no permission.`, the words of a
  top folder that can't be read otherwise, the skeleton, `No files`. In place of the
  results: the skeleton,
  `No matching files`, or the words of a file list that can't be read.

### File popup and Revision file tab

A file pressed in the Files panel with no editor pane in the focused pane's tab opens in the
**file popup** (File popup, below): the popup a cmd-click opens, with **Show Diff** (`diff`,
tooltip `Show Diff`) first among its header buttons for a file with a git mark other than
ignored, and **Keep Beside** only when a pane had the focus when it opened.

The **Revision file tab** is a tab titled with the file's name and the commit's short hash,
or with the file's name alone for a file on disk in a tab Herdr kept from before,
`background`:

- Header, 34px, line under it, 10px side padding, 8px gaps: the file's icon, its name
  semibold (up to 360px), its folder in `dim`, then at 12px in `muted` the commit's short
  hash, or `Read only` for a file on disk. The name, the folder and the mark shrink and cut
  with `…`. For a file on disk whose machine has a listed space, on the right `Open in
  Editor` (a primary text button).
- The file in a read-only editor at 12px in the terminal font, with line numbers and the
  syntax colors of the lines (keywords `ansi5`, strings `ansi2`, comments `dim`, functions
  `ansi4`, types `ansi3`, numbers `ansi1`, constants `ansi6`), without the colors when its long
  words would hold every mod (`editor-language.js` `colorsFor`). A text over 400,000
  characters is drawn as code rows instead, with the band `Showing the first 20,000 lines of
  this file` (or `400,000 characters`).
- States: the skeleton, `This file is no longer available`, `Binary file · no text to
  show`, `This file is over 1 MiB and can't be opened`, `This file can't be read`.


### Git button

On macOS only. A 68px block right of the tab bar, in the tab bar's row and as tall as
it, drawn as a continuation of it: `chrome` background, no line under it or between the
two. In it, 12px from the right edge (the tab bar's own right padding), in the middle of
the row's bottom 35px where the tab bar puts its tabs and buttons, one button drawn like
the tab bar's own Files and Changes buttons: 28px tall, 9px side padding, 7px corners,
the `branch-item` icon at 14px, a 6px gap, `Git` at 12.5px. `muted` on `chrome`;
`foreground` on `selected` while the Git panel shows; `hover` under the pointer. Tooltip
`Git Log`. Between the Changes button and it are the tab bar's 12px right padding and the
blocks of the VCS widget and the PR button. Dragging the block around the button moves the window, as dragging
the tab bar does.

### PR button and PR popup

**PR button** (block `git-pr-button`, macOS, between the VCS widget and the Git button; elsewhere
right of the VCS widget in the Commit list's toolbar): one button of the Git button's size on the
same `chrome` band, the `git-pull-request` icon in the blue of the Git button's icon (`VCS_BLUE`), `PR` in `foreground` and, in semibold `accent`, how many open
pull requests are the person's turn. While its popup is open only the background changes, to `selected`. No number for none, and only `PR` until the first read and the
settings file have answered (or the file couldn't be read three times). The block starts at 76px, then is as wide as the button plus 2px each
side. In a window under 900px wide (at Herdr's zoom) the icon and the number stay. So they do in a
toolbar where the word would take from the VCS widget's widest, the search box's least width or the
filter buttons' room; one where the icon and the number still would from the first two has no PR
button. The tooltip says the count in words. When an account can't be read the number stays
at half strength and the tooltip names the account with gh's reason (`Couldn't read <login>: <reason>`,
or `Check the sign-in of <login>, then refresh: <reason>` when GitHub answered 401 or gh has no token of
it); with no number to dim, the button dims. Without gh, or with no account signed in on github.com, there is no button: the
block shrinks to its 4px of padding.

**PR popup** (620×470, 2px under the button, its right edge kept inside the block's; a press on the
button while it is open only closes it), `popover` background, 12.8px text:

- **Header** (36px): the icon, `PR`, with more than one account the account menu
  (`All accounts` or a login, in `accent`; its items say at the right how many pull requests each
  lists, `19 PRs`, in `muted`, `foreground` on the item the keyboard is on; `—` for an account never read, and
  for a sum of none that leaves one out), then `Updated <HH:MM>` (`ansi3` once an account couldn't
  be read since), Refresh (turning while a read of everything goes) and ×. A 26px line under it
  in `ansi3` when an account failed, unless the words in the list's place say the same: the button's
  tooltip's words; what was read of that account before stays in the list.
- **Groups** (28px headers with a fold arrow, the name, the count), each pull request in the first
  that fits: `Your turn` in `accent`, `Waiting`, `Drafts`, open at first; then, shut at first, a group for each of the person's teams with a
  request (`<team name> team`, the name alone when it ends in `team` or `팀` already, in the order of the names
  whatever their case; two shown that would read the same are both `<organization>/<slug>`), `Team requests` for those whose team isn't known, and `Bots`.
  A request is under the first of the person's teams it asks, or, when it asks none of them, under the only team it asks;
  when it asks several, or a reviewer gh's token can't see beside that one, it is in `Team requests`, whose tooltip says for each account with requests there whose teams couldn't be read
  `Couldn't read the teams of <login>: <reason>`. A team's name is cut before the number and the words at the right are,
  and its header's tooltip has it whole. An empty group isn't drawn but Your turn, which says `Nothing is waiting for you`
  unless a search found more than it handed over. When an account shown couldn't be read and nothing
  is the person's turn, the number is `—` and the line `Some accounts couldn't be checked`.
  In the groups shut at first, those with no update for over 14 days fold once more under
  `No updates for over 14 days · <n>`, which stands at the right of the shut header too. Until a read has asked every account shown for these, their
  headers have no number, also over a bot read already, and `Team requests` stands for the teams not read yet; an account never read doesn't
  count here. The numbers count the pull requests read. For each search that found more than the 50
  it hands over, a line after the groups says so (`<login>: <n> assigned to you · See all on GitHub`, `<n>` all it found) and opens that search on
  GitHub, its words with the login. Hidden ones are
  under `Hidden PRs <n>` at the list's end. Newest update first.
- **A row** (44px, two lines): the title over `<owner>/<repo> #<number>` and, for the person's own
  with more than one account, the login in `accent`, or `@<author>` for another's, then where its branch
  is checked out: `Current branch` in `done` in the folder the VCS widget follows, else the `layout` icon
  and the worktree's folder name in `muted`. Right after either, 4px off, a 7px dot when an agent is in that worktree: filled in
  `blocked`, `done` or `working`, or for idle a 1.5px ring in `idle` (`dim` in a theme without it), of several agents the first state in that
  order. It neither turns nor blinks. Short of room that name is cut first, then the login; the icon and the dot stay. At the
  right the places of two 22px buttons, always kept, Go to Work (`locate`) and …: both are drawn on the row
  under the pointer or the keyboard, Go to Work only where there is another worktree to go to, its tooltip
  saying whether that is `its terminal` or `a new space in its folder`. Then the reason in its color (`Conflicts` and `Checks failed` `ansi1`;
  `Changes requested`, `<n> open conversations` and `Update needed` `ansi3`; `Ready to merge` `done`;
  `Review requested` and `Assigned to you` `accent`; the rest `muted`), the checks' icon in the Status bar badge's
  colors but for none, `muted` here (85% strength on another's), and the age (`now`, `12m`, `3h`, `5d`). The tooltip holds what the row may cut (the title, the repository
  and number, who), the branches, the accounts another's reached, the person's teams a request asks (`Your teams: <names>`), and `Current branch: <path> (<machine>)` or
  `Worktree: <path> (<machine>)`, the machine `this computer` here, then each agent there, the most urgent first, as
  `<program's name> <state>` with commas between: `needs you`, `done`, `working` or `idle` (`답을 기다림`, `끝남`, `작업 중`, `쉬는 중`), and
  `agent` (`에이전트`) for one with no name.
- **A row's menu** (right-click or …), drawn inside the popup: `Open on GitHub`, `Show What's Blocking` on the person's own with
  a failed check or an open conversation, whatever its reason, `Go to Work` where the
  row has that button or `Open as Worktree…` where a worktree can be made, `Copy Link`, `Copy Branch Name`, `Hide Until It Changes` (`Show Again` on a hidden one). It turns over at the
  popup's bottom edge and moves left at its right one. While a menu is open the list stays as it was:
  what was read since shows once it shut, so a menu always acts on the row it stands on.
- **Keys**: ↑ ↓ from line to line, ← shuts the group the line is in, → opens it and on a row opens the
  row's menu where … does (the row is brought into view first), Tab opens the account menu when there
  is one, Space shows the row's whole title and one line again, Enter opens the row, Esc closes an open
  menu, else the popup. The line the keyboard is on has the `selected` background and a 2px `accent` bar
  over its left end; the one under the pointer has `hover` and no bar.
  A read that moves the keyboard's row keeps it in view, but not while the thumb is held; scrolled away
  from it, the list stays where it is, and Enter first shows the row and opens it when pressed again.
  A row that is gone hands the keyboard to the one in its place.
- **Blockers view** (`Show What's Blocking`), in the popup's whole place at the same size:
  - Header (36px): back (`Back to the list`), `<owner>/<repo> #<number>` in `muted`, the title cut with …, Refresh (turning while its
    read goes) and ×. Under it, when needed, the 26px `ansi3` line: why the last read failed, or `Only some of it was read: <reason>`.
  - The list: `Failed checks` and `Open conversations`, 28px headers with the count (`100+` when there are more than were read), none for an
    empty one. A check (30px): a tick box, a fold arrow (its room is kept without one for a commit status, which has nothing
    to open), the failed icon, its name, a button that opens it. A conversation (30px): a tick box, a fold arrow,
    `<path>:<line>` cut at its start (the path alone for one on the whole file), `Outdated` in a frame with the original line for one on earlier code,
    `@<author>`, the first comment's start in `muted`, a button that opens it on GitHub. Open, its comments stand under it whole, each under its
    author, wrapped at the popup's width; one with no text says `No text to show`. One conversation alone is open at first. `See all on GitHub`
    stands where there is more than was read, or some is missing.
  - An open check has under it, from 48px in: its annotations, those of failures first, each after its file's path when it is of one (one that says only
    `Process completed with exit code <n>.` is left out beside a log), then what else there is to say, then the end of its log in a 1px `border` frame, in the terminal's
    font at 11.5px on 16px lines. The log is the 100 lines that end with its last `##[error]` line, or its last 100 without one, under `Earlier lines are left out` in
    `muted` when it has more. The time before each line, the terminal's colors, `##[error]`, `##[group]` and the like and what draws nothing are taken out, the runner's `##[start-action …]` and `##[end-action …]` lines whole, a line
    is cut at 300 letters with …, and an error's line is `ansi1`. What else: `Reading why it failed…` with the loading arc; `This check has no log`;
    `See on GitHub why it failed` with no annotation and no log; `GitHub has more annotations of this check` past 100; or, in `ansi3`, `Couldn't read the log: <reason>`,
    `Couldn't read the annotations: <reason>`, or one line for both when they failed alike.
  - Opened, a check's end is in view, with its line when both fit, and stays so while the log comes and is measured, until the person scrolls or presses ↑ or ↓. One
    failed check alone, with nothing else that blocks, is open at first.
  - The bar at the bottom (44px): `Go to Work` where the pull request's row has it, and at the right the primary `Copy What to Fix <n>`, off with
    nothing ticked. All is ticked at first. It says `Copied` for 1.5 s; the popup stays.
  - Keys: ↑ ↓ from line to line, first through a comment or a log taller than the view a page at a time, Space ticks and unticks, Enter opens and shuts a
    conversation or a check, → opens it, ← shuts it and on a shut line goes back, Esc goes back. Enter on `See all on GitHub` opens it. A press on a
    conversation or a check opens and shuts it. On a check with nothing to open, Enter and a press tick it. Back in the list, its scroll and the keyboard's row are as they were.
  - With nothing to list: `Reading what blocks it…` with the loading arc, the reason in `ansi3`, or `No failed checks or open conversations now`.
- **Nothing to list**: `Reading pull requests…` with the loading arc or `No open pull requests`, in
  `muted`, or, when an account shown couldn't be read, each such account with its reason in `ansi3`. A folded group is
  something to list.

### Git panel

A card of its own under the sheet (Herdr's card around the work area and the side
panel), 8px below it, in line with it between Herdr's 8px margins left, right and below,
with the sheet's background and corners. Two tabs: the Log panel, in front at first, and
the Git console, each drawn `bare` from edge to edge of the card. 320px tall at first,
hidden at first. The Git button shows and hides it whole, with the tab in front as it was.
Its header, 28px, is the tab line at the card's top, a 1px `border` line under it: `Git`
semibold, then `Log` and `Console` at 12.5px with 10px side padding (the tab in front
`foreground`, semibold, a 2px `accent` line under it; the other `muted`, `foreground`
under the pointer), and at the right Hide (`x`, 22px, tooltip `Hide`), which hides the
panel. A press on a tab brings it to the front at once: the screen behind stays as it was
(the Log panel's columns and place in its list, the console's scroll).

In a `workbench` layout written before the Git panel (see Layout below) the Log panel is
the block itself: no tab line, its own Hide, and the Git console opens as a space tab.

**Git console** (the `Console` tab, or a space tab `Console`): the same card as the
Commit panel. On its left a vertical toolbar like the Branch tree's (30px, line on its
right): Soft-Wrap (`soft-wrap`, drawn selected while on), Scroll to End (`scroll-end`,
off at the end or with no lines) and Clear All (`clear`, off with no lines, and in a space tab
`Console` that doesn't know its tab: one an older version opened, after a restart in which
Herdr didn't give its pane; its tooltip then says `Clear All: close this tab and open Git
Console again to use it`, since such a console can't tell View in Console picked it). Soft-Wrap
is one setting for every console (the app setting `console.softWrap`, off at first;
turning it tells the others with `{ type: "console-wrap" }`): on, a line longer than the
list goes on in more rows of the same height, cut after the last space that fits, else
where the columns run out (`console-wrap.js`). Columns are counted, not measured: 0.6 em
of the 12px font each, a wide character (CJK, fullwidth, emoji) two, one left free at the
end (the macOS emoji font draws an emoji about 2.2 wide: a row with many loses its end). A command's later rows start under its text (its time and place drawn unseen), an
output's at its 26px indent. When the width changes, it is turned or the log is read again, the row at the top
stays at the top (the piece holding the character that was there, the row found by its
record when the oldest records went, the character kept until the cut lands), or the end
stays in view. A command whose time and place leave fewer than 8 columns (a long repository name in a
narrow list) puts them on a row of their own, its text under them at the output indent. A
cut never falls inside a drawn character: a surrogate pair, a mark on its letter, a
variation selector, a joined emoji, a skin tone, a flag. The rows are cut over timer turns
of about 8 ms each: until a cut lands, a width change keeps the rows cut for the width
before, and turning it on shows the lines uncut. A log read again gives the pieces already
cut of the rows it still has to the new cut (it only grew at its end, or lost its oldest
records whole), from the cut under way first, each row given compared with the one read (a
log edited by hand, a token taken out, keeps its ids), so new records land with the read. Pressed
several times during a save, the setting ends as the button shows, and a read of it that
ends after a press is dropped. Clear All hides the lines read so far on that console
only, by the log's order (the records added after the last one read show, whenever their
command started): the log file stays, so other consoles still show them, and so does this
console once it starts again (a layout switch, Herdr restarted) or once Git Console or View
in Console brings it forward, which shows the whole log at its end. Cleared, it says `Cleared. Commands run from now on
show here.` until a command is recorded. Its rows are described under Space tabs below.

### Log panel

The Git panel's first tab. The same card as the Commit panel. Three columns with 5px drag handles between them
(a 1px `border` line, `accent` while dragged, `hover` under the pointer):

| column | width | min |
|---|---|---|
| Branch tree | 220px | 120px |
| Commit list | the rest | 360px |
| Commit details | 340px | 160px |

When the panel is too narrow Commit details goes first (below 930px with the default
widths), then the Branch tree (below 585px). Outside a repository, or on a folder that
isn't there, the card holds a toolbar (`Git` semibold, `Log` 12px `muted`, Refresh, Hide;
in the Git panel only Refresh, its tab line having the rest) and the notice: `<folder> is not in a git repository.` or `<folder> no longer exists.`

While the panel looks for the folder's repository (from its first frame, and after a move
until the search answers or a remembered view comes back) the three columns stand as they
will once it is found: the Branch tree's and the Commit list's skeletons, `Select commit
to view changes` in Commit details, both filter rows at half opacity, taking no presses or
typing and showing no tooltips, hand or hover look, and Fetch and Go to Hash off. The
filter row shows no values then (its buttons their names, the search box its
placeholder); the Branch tree's filter keeps its own text, without a caret. Refresh, Hide,
Graph Options, Display Options and the Branch tree's Hide Git Branches, Show My Branches,
settings, Expand All and Collapse All work: what they fold holds on the first tree, a
settings change meanwhile included, and Collapse All folds that tree's branch folders too.
When that search can't reach git the columns stay empty under the error strip.
A move to a folder outside the repository shown, or on another machine, shows this at
once, with none of the folder left's commits. A move to a folder the panel remembers in
the repository shown (another tab's terminal there, or the space's folder a `Console` tab
follows) keeps what is shown: the same rows, the commits picked, Commit details and the
branch limit. The search after it asks git only whether anything changed, and reads again
only then; the Refresh button reads everything again. A `cd` inside the repository shown (its root or a folder below it) to a
folder the panel doesn't remember leaves the panel without a repository, so the panel
writes nothing until the search answers (a submodule may be there): the window keeps its
last frame, and a frame drawn before the answer has the columns' skeletons. Into a
submodule's folder that last frame is the outer repository's, until the search finds the
submodule. With a commit picked the move lets go of it and the columns' skeletons show at
once. When the search finds a repository the panel remembers from another of its folders,
that view shows at once, with the commits picked there; Expand All or Collapse All pressed
while the panel looked stays over the folding remembered. On
Windows, `\` and `/` are the same there and case doesn't count. After a move to a
remembered folder, whether it keeps what is shown or brings back the folder's view, the
panel writes nothing there until the search answers: a write item of a menu or a toolbar
(Checkout, Fetch, Cherry-Pick…) and a command that writes (from a script or a key) do
nothing, while reads and dialogs that show their repository and ask (Push…) work. The
folder may hold a repository of its own by now (git init, a submodule). The same holds
while the focus has moved and the panel hasn't taken the move up yet. A menu's pick acts
only on the repository the menu was opened on, a toolbar button's click, and a Branch tree
row's star or right-click menu, only on the one it was drawn on: once the panel shows
another, nothing (the menu doesn't open, nor does Tracked Branch ▸). A search that answers
while the focus is away for a moment is dropped; when the focus comes back before the panel
takes the move up, the next poll looks for the repository again (a check only), and writes
work from then on. The VCS
widget in the toolbar finds and remembers a repository of its own, and its writes go to
the one it has found.

**Branch tree** (12.5px text):

- A vertical toolbar on the left, 30px wide, line on its right. Top to bottom, each
  button's tooltip its name: Hide Git Branches (`hide-branches`, pressed while the tree
  is hidden, when it is the only button left), New Branch… (`plus`), Update Selected
  (`update`, off unless the cursor's branch tracks one), Delete (`branch-delete`, tooltip
  `Delete '<name>'` or why not), Deleted Branches… (`restore`, off only until the branches
  have been read; on while a write runs), Compare with Current (`compare`), Show My
  Branches (`my-branches`, pressed while on), Fetch (`fetch`, spins while fetching),
  Mark/Unmark As Favorite (`favorite`), Navigate Log to Selected Branch Head (`locate`),
  Branches Pane Settings (`branch-settings`), a 16×1px line, Expand All (`expand-all`),
  Collapse All (`collapse-all`). Compare with Current, Mark/Unmark As Favorite and Navigate
  Log are off without a branch at the cursor. The buttons act on the cursor's branch.
- A 34px filter row (as tall as the Commit list's toolbar): `search` icon (13px, `dim`,
  `accent` while typing) and an input, placeholder `Filter branches`.
- The tree: `HEAD (Current Branch)` (or `HEAD (<7-char hash>)` when detached), then
  **Local** and **Remote** groups (semibold, count at 11px `dim`). A `/` in a name makes
  folders (`folder` icon 13px, count shown while folded). Indent 6px plus 21px per
  level (the fold arrow's 16px place and the 5px gap), and every row keeps the arrow's
  place, empty on HEAD, branches and tags: siblings' icons line up, and a child's arrow
  sits under its parent's icon. Each level (the group, every folder, every remote) reads the current branch,
  the favorites (★), the folders by name, then the other branches by name. Branch rows: `branch-item` icon (13px) in `ansi3` for the current branch (whose
  name is semibold), `ansi2` for other local branches, `ansi5` for remote ones; then
  `↑N` (`ansi2`) and `↓N` (`ansi4`) at 11px against its upstream. Tooltip: the name, or
  `<name> → <upstream>`. A branch whose upstream is gone from the remote (deleted there
  and pruned here, git's `[gone]`) shows as one that tracks nothing: no `→ <upstream>`,
  no Tracked Branch menu, and Update and Checkout and Update are off, the current
  branch's Update too (in the VCS widget popup's menus as well; a current branch that
  never tracked one keeps Update on). The row the Commit list is limited to has the `selected`
  background; the keyboard's cursor row has `hover`. `origin/HEAD` is not listed.
- Filtering with no match: `No branches match`. While the branches are read: the
  skeleton in the tree's rows' shape (the arrow's place and a name at depth 0; the
  arrow's place, an icon and a name below), under the toolbar and filter row.

**Commit list** (the middle column):

- **Toolbar**, 34px, holding the **filter row** (below), then Refresh, Fetch (`fetch`),
  and Hide (`x`; not in the Git panel, whose tab line has it). The buttons keep their width in a narrow column, and the search box its
  least (96px): the VCS widget, where the toolbar has it, takes at most 260px of what
  those leave, and the filter row keeps 420px of the rest, all of it when that is less.
  The filter buttons that don't fit in the filter row fold behind ⋯ (below): the room they
  count on is what the widget's words leave (`ui-size.js` `widgetWidth`), not its 260px.
- **Progress bar**, at the Log panel's bottom while a write runs on this repository: the
  write's label, the panel's own (`Fetching…`, `Checking out…`, `Creating branch…`,
  `Deleting…`) or another screen's (`Committing…`, `Pushing…`), over a bar sliding back
  and forth; the panel's own write on another repository reads `Checking out… (another
  repository)`. Its tooltip is the full sentence: the label for the panel's own write
  here, `Another git operation is running: Committing…`, or `Another git operation is
  running in another repository: Checking out…`.
- **Rows**: the graph, the subject (`dim` for a merge commit, also when Collapse Linear
  Branches folds its lines into one), the Ref labels, the
  author (120px, 12px `muted`) and the time (124px, 12px `muted`). Below 520px of list
  width the author goes; below 380px the time too.
  - Graph: lanes 14px apart from 5px in, as many lanes as the history has. Stroked
    lines 1.5px. A commit is an 8px dot; HEAD's commit is a 12px ring (1px border,
    `background` inside) around a 6px dot. Lane colors in order: `ansi4`, `ansi2`,
    `ansi3`, `ansi5`, `ansi6`, `ansi1`, `ansi12`, `ansi10`, `ansi13`, `ansi14`, then
    again. A lane keeps its color.
  - The graph part is as wide as the widest row in view needs, at most half the list's
    width, and never more than the row's padding, gaps and shown columns (author, time,
    hash) leave, so a narrow list shrinks the graph part and the subject before it
    pushes the author and time out of line. When the rows in view need more, it scrolls sideways (see How it
    behaves) and a 3px strip sits at the bottom of the list under the graph part, 2px
    from its left: `border` with a `muted` thumb (at least 16px), 2px corners. The
    subject, labels, author and time never move sideways.
  - Ref label: 16px tall, 5px side padding, 4px corners, 1px border and 11px text in
    one color: the current branch `ansi3` semibold, local `ansi2`, remote `ansi5`, tag
    `muted`, a detached `HEAD` `ansi3`. A local branch and its remote twins are one
    label (`origin & main`). Labels longer than 28 characters lose their middle (`…`).
    4px between labels.
  - Which labels show: whole labels from the first, at most three, that fit in 45% of
    the row and leave the subject at least 40px (each label counted as 12px plus 6.5px
    per character); the rest become `+N` (11px `dim`). A first label too long on its
    own loses its middle to fit. A label is never cut at its left edge. When not even
    `+N` fits (6.5px per character), the row shows no labels and leaves no gap for
    them, so its author and time stay in line with the other rows.
  - Time: `Moments ago`, `N minutes ago` within the hour, `Today 2:30 PM`,
    `Yesterday 11:06 PM`, else `11/9/26, 9:05 AM` (local time).
- **States**: the skeleton while commits are read (a lane's dot, a subject bar, and bars
  in the author and time columns the width shows), `No commits yet`,
  `No commits matching filters`. The skeleton also stands while the repository is still
  looked for (above).

**Filter row** (inside the Commit list's toolbar):

- Search box: 24px tall, 96 to 300px wide (less with every filter button folded: ⋯
  below), 5px corners, `input` border (`accent` while
  typing), `search` icon, placeholder `Text or hash`, and two 20px toggles inside it:
  Regex (`regex`) and Match Case (`case-sensitive`), lit when on.
- Four filter buttons, 24px, 12px text: **Branch**, **User**, **Date**, **Path**. Unset:
  the name in `muted` and a `chevron-down`. Set: `selected` background, `Label:` in
  `muted` and the value (cut at 150px; below 760px of list width only the value, cut at
  84px), a tooltip with the whole value, and an 18px `x` beside it that clears it.
- `filter-x` (Clear all filters) at the end while any filter or the branch limit is set.
- **⋯** (`more`, 24px), when the four buttons don't fit beside a 160px search box (and
  Clear all filters, when it shows): they fold from the last behind it, and it sits where
  the first folded one would. With all four folded, the search box's input keeps 40px
  (about six Latin letters or three Hangul syllables): in a row with less, its two toggles
  move behind ⋯ too, then Clear all filters. Less still (a Commit list under about 280px in
  a Log tab), the input gets less, cut at the search box's edge, and ⋯ stays whole.
  Tooltip `More filters`, then each folded filter in force as `Label: value` and each
  folded toggle that is on by its name, a line each. `selected` background while its
  popup is open or one of those is on. Its popup opens under it (5px padding, 4px gaps,
  8px corners, `border`, `popover`, a shadow) and holds what folded in that order, drawn
  as in the toolbar, in rows no wider than the window less 8px each side. A folded button
  opens its own popup under it with ⋯'s still open. A press elsewhere in ⋯'s popup (another
  button, an `x`, a toggle) closes only that one; its `x` clears its filter. A value
  picked in a folded Branch, Date or Path popup closes both; User's stays open for more,
  as in the toolbar. A press outside both closes both; Esc closes the folded button's
  popup, then ⋯'s. The widths are estimated from the words (`ui-size.js` `chipWidth`),
  erring wide, as a menu's are.
- Each button opens a popup under it: 260px wide, 5px padding, 8px corners, `border`,
  `popover`, a shadow, 12.5px text, 26px items. Each item starts with a 14px check slot
  (as a popup menu's) that shows the Commit panel checkbox's tick (11px, no box, in the
  item's text color) on the one in force.
  - Branch: an input (`Search branches`), then every branch as 26px rows, 10 rows
    (260px) at a time with a 6px scroll thumb on the right: `HEAD` (hint: the current
    branch or `detached`), then `Local` and `Remote` headings at 11px `dim` over their
    branches. The row the arrow keys are on has the `hover` background.
  - User: an input (`Name or email`) on top, then a list of 26px rows, 10 rows (260px)
    at a time, drawn and scrolled like the Branch popup's: `me` (hint: the configured
    name or email, or `not set in git`; `dim` and off when git has neither), then each
    typed value in force (hint `contains`), then the repository's authors that match the
    input, by name. An author row's hint is its email, or the first email and `+N` when
    the name has several: the hint takes at most 110px and only the email is cut with
    `…`, never the `+N`. The row's tooltip is the name and every email, one per line.
    Checked rows have the tick in their check slot. While the authors are first
    read, a `Loading…` row (`dim`); a typed input that matches none, `No matching users`;
    a failed read, git's words at 12px `ansi1`. Last, at 11px `dim`:
    `Enter checks a row or adds the text`. The button's value is the one entry (`me`, a
    name or a typed value) or `N users` (`1 user`), and its tooltip
    `User: me, Ann, oan` names every one.
  - Date: `Last 24 hours`, `Last 7 days`, a line, `From: YYYY-MM-DD`, `To: YYYY-MM-DD`,
    and `Enter applies` or what is wrong (`Dates are written YYYY-MM-DD.`,
    `The start date is after the end date.`, `Type a start date, an end date or both.`)
    in `ansi1`. A typed range shows as `2026-11-01 – 2026-11-05`, `From 2026-11-01`,
    `Until 2026-11-05`, or the one day.
  - Path: an input (`Path from the repository root`), `A file or a folder. Enter applies`.

**Commit details** (12.5px text):

- Toolbar, 34px: `N files` (12px `muted`), Expand All, Collapse All.
- The changed files as a folder tree (compact folders as in the Commit panel), indent 6px
  plus 14px per level, Icon theme folder and file icons at 13px, status colors: modified and
  renamed `ansi4`, added `ansi2`, deleted `muted` struck through. A file's tooltip is its
  path (`<path> (renamed from <old>)` for a rename). The tree always takes half the
  column below the toolbar (whole rows, at least 2), with a line under it, whatever the
  commit, its number of files or whether they are still read: the loading skeleton,
  `No changes` (no files) and the rows are drawn inside it, and more rows scroll.
- While a picked commit's files are read, for 300 ms from the pick (picking on meanwhile
  doesn't start it again) the column keeps what it showed: the last commit's files,
  `N files` and message stay, taking no click, key or right-click, and the new commit's
  replace them in one step. With none shown (the first pick, a read still under way or
  failed, `Select commit to view changes`) the message shows what the list knows at
  once over a blank tree. Past 300 ms: what the list knows and the skeleton. A failed
  read shows at once.
- The message area, 10px by 8px padding, the rest of the column, one list that scrolls
  as a whole with a scrollbar on its right: the subject in semibold, the whole body
  however long, then at 12px `muted`:
  `<7-char hash> · 11/9/26, 9:05 AM · Author <email>`, then
  `Committed by Name <email> · <date>` when the committer differs, then the branches:
  `Reading branches…` with a spinner, then `In N branches: a, b` (12 names, then
  `and N more`), `Not in any branch`, or `Branches could not be read.`.
- No selection: `Select commit to view changes`.

**Deleted-branch notice**, at the bottom of the card above its error strip, after a Delete
that removed a branch: the same row as the Commit panel's Rollback notice, with
`Deleted branch '<name>' (<7-char hash>).`, a plain **Restore** button (a spinner while
it restores; off with the running write as its tooltip while any write runs on the
repository) and the `x`.

### Diff tab

A tab in the shown space, titled with the file name, `background`:

- Header, 34px, line under it: at its left the ways through the diff, 24px icon buttons with the
  mod's own arrows, faint when there is nowhere to go: `↑ ↓` to the previous and the next change
  and, in a Diff popup opened from a list of two files or more, `‹ ›` to the previous and the
  next file with `3 / 15` (12px `muted`, thousands grouped) after them; tooltips
  `Previous Change (⇧F7)`, `Next Change (F7)`, `Previous File (⌃⇧←)`, `Next File (⌃⇧→)`
  (`Shift+F7`, `F7`, `Alt+Shift+←`, `Alt+Shift+→` on Windows and Linux). Then, for a working file only, a
  `check` toggle (24px): `selected` behind it while the version shown is marked as read, faint when
  there is none to mark; tooltip `Mark as Read (V)` or
  `Mark as Unread (V)`. Then the file's Icon theme icon (14px), the file name semibold (up to
  360px), its folder in `dim`, for a file its commit renamed `renamed from <old path>` at
  12px `dim`, what is compared at 12px `muted` (`HEAD → Working Tree`,
  `9d3f6d7 → b7aabca`, or only the right side when there is no left one), then on the
  right `+N` in `ansi4` and `−N` in `ansi1` (12px) and Refresh.
- When cut short, a band under the header: `raised`, 12px `ansi3`,
  `This diff is too large to show in full: it stops after 5,000 lines.` (or
  `400,000 characters.`).
- Lines, 20px rows, 12px in the terminal font (`settings().font_family`, else JetBrains
  Mono): an old and a new line-number column (right-aligned; a side that has no lines at
  all gets no column), an 18px sign column, the text with tabs as 4 spaces. Added rows are
  blue: behind them `ansi4`'s hue at full saturation and lightness 0.12 on a dark
  background or 0.92 on a light one (`diff-colors.js` `rowColor`; graphite gives `#001a3d`,
  paper `#d6e6ff`), their numbers and `+` in `ansi4`. Deleted rows are red the same way
  from `ansi1` (graphite `#3d0007`, paper `#ffd6d6`). Other rows' numbers are `dim`. (Blue,
  not green: red and green rows can't be told apart with red-green color blindness.)
  Hunk headers (`@@ … @@`) on `raised` in `dim`. Git's own
  `\ No newline at end of file` in `dim`. The text is in the file's language colors, the File
  tab editor's: keywords `ansi5`, strings `ansi2`, comments `dim`, functions `ansi4`, types
  `ansi3`, numbers `ansi1`, constants `ansi6`, the rest `foreground`. A language without
  rules, a line over 4,000 characters, and a line not colored yet (a large diff's, for a
  moment after a read) are `foreground`. A colored line keeps every character in the column
  a one-color line has it in: one text per color, the other colors' characters as spaces,
  laid over each other. A line with a character outside printable ASCII (Hangul, CJK, emoji)
  and text of another color after it in view is drawn as colored pieces side by side
  instead, each a little right of its column (about 0.65 px per piece). No side-by-side view.
- The change it is at has a 3px band in `accent` at the left end of each of its rows.
- After a press that found no more changes that way, a 26px line under the rows, `raised` with a
  line over it, 12px: `Press again to go to the next file: b.js` (`previous` for ↑);
  for a working file not read yet `Press again to mark as read and go to the next file: b.js`, or
  `Press again to mark as read` with no file to go to; or
  `This is the last change` / `This is the first change` where there is no file to go to. The rows give it its
  height, and the change it is at stays in view.
- States: the skeleton (in a popup moved to another file, nothing for the first 150 ms), `Binary file`, `Contents are identical`, `Empty file`,
  `Can't show this diff.`, and git's words in an error strip.

The same screen shows in two more places: the **Diff popup**, a dialog over the window
(centered, 0.8 of the window's width and height, the window dimmed behind it, Herdr's
frame), and a pane right of another pane (Keep Beside), titled with the file's name as a
Diff tab is: the split names it when `panes()` lists it right after, else its own screen
does once it finds its pane, and a name the pane has by then (one someone gave it) stays.
Unnamed, a pane would show the mod's id. In the popup the header ends
after Refresh with Keep Beside (only when a pane had the focus when it opened; the mod's
own 16px line icon, `muted`, `foreground` on hover) and Open in New Tab (the UI icon
`new-tab`, the source's `openNewTab.svg`, in its own colors) as 24px icon buttons with
tooltips `Keep Beside` and `Open in New Tab`, then `×` (tooltip `Close`).

### Push dialog

A modal dialog, 760×480, `popover`. Every dialog has a 40px title bar (title semibold,
`x` Close on the right, line under it) and a footer (10px padding, line above it, a note
at 12px `muted` on the left, buttons on the right). Title `Push Commits`.

- Left: a 28px line `<branch> → <remote> : <target>` (branch semibold, remote and target
  `accent`, arrows `dim`), a `New` tag (11px `ansi2`, 1px `ansi2` border, 4px corners)
  when the remote doesn't have that branch yet, and `N commits` (`1,000+ commits` past
  1,000) at 12px `dim` on the right. Clicking it selects all commits. Under it one row
  per commit, indented one level: a 7px `ansi4` dot, the subject, the author (up to
  96px, 12px `muted`), the time (12px `dim`). Or `No commits to push`, or the mod's
  reason in `ansi1` (`This repository has no remote. Add one first: git remote add origin <url>`,
  `HEAD is detached: check out a branch to push.`).
- Right, 290px, line on its left: `N files` (12px `dim`) and the files of the selection
  (all commits, or one) as a folder tree; a folder row folds on click.
- While the commits are read both columns stand, each with its own skeleton inside it:
  left, the 28px target line and commit rows (dot, subject, author, time); right, the
  count line and file rows (the arrow's place, icon, name). Picking a commit reads its
  files again, and only the right column shows the skeleton.
- Footer: the note `<branch> will track <remote>/<target>` when the branch has no
  upstream (`Pushing to <remote>…` while pushing; `Another git operation is running: <label>`
  while another screen writes to the repository), **Cancel**, and the **Push ▾** split
  button: 28px, 6px corners, `solid` when it can push; `Push` (tooltip
  `Push <branch> to <remote>/<target>`, or why it can't), a faint 1px line, and a 24px
  `chevron-down` (tooltip `More push options`; none while its menu is open). While
  pushing: a spinner and `Pushing…` or `Force Pushing…`.
- The ▾ opens a 250px menu with its top left where the ▾ was pressed, with one item,
  **Force Push**. On a Protected branch it is `dim` with the hint `Protected branch` and
  the tooltip `Force Push is not allowed on the protected branch "main"` (the target's
  name when that is Protected, else the branch's); otherwise its tooltip is
  `Overwrites the remote branch, unless someone pushed to it since your last fetch (--force-with-lease)`.
- An error strip above the footer: git's output from a failed push;
  `Nothing was pushed: the current branch is <branch> now. Check the commits shown and push again.`
  (or `it goes to <remote>/<target> now`, `the newest commit to push is a different one now`)
  when the plan changed since the dialog read it;
  `Nothing was started: the Commit panel that opened this dialog didn't respond. Try again.`;
  `The result didn't reach this dialog. The Commit panel shows how it ended.`; or
  `The result didn't reach this dialog. The Commit panel closed while git was running; check the repository before trying again.`

### Rollback dialog

Modal, 520×460, title `Rollback Changes`.

- A 32px row of icon buttons: Group By: Directory (`folder`, lit, on at first), Expand
  All, Collapse All.
- The Changes files in a box (12px side margin, 6px corners, `border`, `background`):
  one `Changes` row with a checkbox, then the files flat or as a tree, drawn like the
  Commit panel's.
- A 26px summary at 12px `muted`: `2 modified, 1 added` (also `deleted`,
  `conflicting`), `No files checked`, or `No changes to roll back`.
- A checkbox row `Delete local copies of added files` (`dim` and disabled when the list
  has no added file).
- Footer note `Rolled-back files can be brought back later with Restore Rolled-Back Changes…` (`Rolling back…` while it runs;
  `Another git operation is running: <label>` while another screen writes to the
  repository), **Close**, **Rollback** (primary, disabled with nothing checked).
- When git fails, its words in an error strip above the footer. Paths left alone are
  listed there one per line under `Not rolled back, to keep what is there now:`, as
  `<path>: a folder is there now`, `<path>: a file git doesn't track is there`,
  `<path>: a file git doesn't track is there at <folder>`,
  `<path>: a file git tracks is there at <folder>` (`<folder>` is the folder above the
  path that is a file or link now), `<path>: something else is there on disk`,
  `<path>: git failed before it could check it` or
  `<path>: git is told not to watch this file (assume-unchanged or skip-worktree); clear
  that flag to roll it back`. A reason ends `; its index could not be put back as it was`
  when the path's staging couldn't be put back, and those paths are also listed under
  `The index could not be put back as it was for:`.

### Restore dialog

Modal, 760×480, title `Restore Rolled-Back Changes`.

- Left, 250px: the repository's Rollback snapshots, newest first, one 24px row each: a
  14px `rollback` icon in `muted`, when it was made (the Commit list's time format:
  `Moments ago`, `Today 2:30 PM`, …) and `N files` at 12px `dim` on the right. The
  selected row has the `selected` background. A record made before a hard reset or a
  forced checkout starts with `Reset` or `Checkout` (`restore.actionReset`,
  `restore.actionCheckout`).
- A record made on another commit than HEAD now shows `Recorded on another commit:
  Restore applies all of it 3-way, and lines changed on both sides may be left as
  conflicts.`, its checkboxes are locked, and Restore applies the whole record; lines
  left in conflict show in the Commit panel's Merge Conflicts node. A changed file HEAD
  doesn't have now (the commit the reset went to came before it) is not merged: it comes
  back as the record's working tree had it, staged as it was when it was staged, else
  untracked, and the result row ends `Not in HEAD now, so brought back as they were in
  the rollback:` with those paths. When something is on disk where such a file would come
  back, nothing is restored: `Nothing was restored: something is on disk now where a
  file HEAD doesn't have would come back:` and the paths.
- Right, line on its left: a 28px row with a checkbox for all the files and `N files`
  (`No files checked` when none is checked) at 12px `dim`, then the selected snapshot's
  files as a folder tree (compact folders, Icon theme icons, a fold arrow on folders,
  a checkbox on every row), names in status colors: modified `ansi4`, added `ansi2`,
  deleted `muted` struck through. Folder rows end with `N files` at 12px `dim`.
- Both columns stand from the start. While the snapshots are read the left one is a
  skeleton of snapshot rows (icon, action, time, count) and the right one keeps its
  check-all line, empty, over a skeleton of file rows (the arrow's place, checkbox, icon,
  name, 8px plus 16px per level). In the left column instead: `Nothing has been rolled
  back in this repository.` (no snapshot), or git's words in `ansi1`.
- After a Restore, a row above the footer (line above, `raised`, scrolling past 108px):
  `Restored N files.`, or
  `Restored N files. Not restored, to keep what is there now:` and one
  `<path>: <reason>` line per path left alone: `it was changed after the rollback`,
  `HEAD has another version of it now`, `git tracks a file at this path now`,
  `something is there on disk now`, `it isn't in this rollback`, or
  `git is told not to watch this file (assume-unchanged or skip-worktree); clear that flag to restore it`.
  Paths whose file came back but whose staging didn't follow under
  `Restored without their staging:`, one `<path>: <reason>` line each:
  `something else is staged for it now`,
  `it was in a conflict, and a conflict can't be brought back`, or
  `git failed before staging it`; in that last case git's words follow as the last line
  (`git failed while staging, without a message.`, `restore.stagingSilent` in the
  screen's language, when git said nothing).
  Any other failure shows in an error strip.
- Footer note `Files changed since the rollback are left as they are.` (`Restoring…`
  while it runs; `Another git operation is running: <label>` while another screen writes
  to the repository), **Close**, **Restore** (primary; off with no snapshot or nothing
  checked; a spinner while it runs).

### Icon sheet

A tab for checking the Icon theme, opened only by a command (nothing on screen opens
it). Toolbar: `Icon sheet` semibold, a 12px `muted` line of lookup timings
(`Lookup: timing…` while it measures, with `<done>/<total>` now and then, then
`Lookup (performance.now, 16 per step): file rules built … ms, …`), and a
`Background: Herdr (dark)` button that cycles Herdr's background, `Light`
(`#ffffff`) and `Dark` (`#1e1f22`). Below, under headings with their counts:
`File icons (1714)`, `File icons with a dark variant (base on light, _dark on dark) (48)`,
`Folder icons, closed (347)`, `Folder icons, open (346)`: each cell 170px wide in 32px
rows, the icon at 14px and at 24px (a file icon as the panels draw it on that
background: its `_dark` variant on a dark one when it has one; the dark-variant cells:
the base icon on a `#ffffff`
chip and the `_dark` one on a `#1e1f22` chip, both 14px) and its name at 12px, its file
path as the tooltip. Only the rows in view are drawn. Its words are English only.

### New Branch and Delete Branch dialogs

- **New Branch**, modal 420×214, title `Create Branch from <HEAD | branch | 7-char hash>`:
  a 30px input (`New branch name`; `accent` border, `ansi1` when refused), a 32px line
  for the reason in 12px `ansi1` (`Branch 'x' already exists.`,
  `'x' is not a valid branch name.`, `Enter a branch name.`,
  `Another git operation is running: <label>`, git's words), a **Checkout branch**
  checkbox (on at first), **Cancel** and **Create** (primary, disabled until git has
  accepted exactly the typed name; a spinner while the Log panel creates it).
- **Delete Branch**, modal 420×190: `N unmerged commits on '<name>' will be lost.`, then
  `No other branch or tag has them.` (`has it` for one) at 12px `muted`, then git's words
  in `ansi1` if it fails, or `Another git operation is running: <label>` in `muted`,
  **Cancel** and **Delete** (primary, a spinner while the Log panel deletes).

### Deleted Branches dialog

Modal, 760×480, title `Deleted Branches`.

- A 28px row, line under it: a checkbox for every branch that can be restored, then
  `N branches checked` (`No branches checked` when none) at 12px `dim`.
- One 24px row per branch deleted in this repository and still kept, newest first, at
  most 50, 8px gaps: a checkbox, the `branch-item` icon (13px, `ansi2`), the name (up to
  40% of the row, cut with `…`), the 7-character hash at 12px `dim`, the commit's subject
  at 12px `muted` (cut with `…`), and when it was deleted at 12px `dim` (the Commit
  list's time format: `Moments ago`, `Today 2:30 PM`, …). The keyboard's row has the
  `selected` background. A row that can't be restored is at 60% opacity with its icon
  and name `dim`, its checkbox off and disabled, and in the subject's place, at 12px
  `ansi3`, `a branch of this name exists now at another commit`; its tooltip is the
  subject.
- While the branches are read the check-all line stands, empty, over a skeleton of
  branch rows (checkbox, icon, name, hash, subject, time). In place of the list:
  `No deleted branches are kept in this repository.`, or git's words in `ansi1`.
- After a Restore, a row above the footer (line above, `raised`, scrolling past 108px):
  `Restored N branches.`, or `Restored N branches. Not restored:` and one
  `<name>: <reason>` line per branch left alone (`a branch of this name exists now`, or
  git's words). Branches made again whose upstream couldn't be set are counted as
  restored and listed under `Restored without their upstream:`, one `<name>: <git's words>`
  line each. Any other failure shows in an error strip.
- Footer note `Deleted branches are kept for about 30 days.` (`Restoring branches…`
  while it runs; `Another git operation is running: <label>` while another screen writes
  to the repository), **Cancel** (off while it runs), **Restore** (primary; off with
  nothing checked or while another write runs; a spinner while it runs).

### Name and Move to Trash dialogs

The Files panel's menus open these two, drawn as the New Branch dialog is.

- **Name dialog**, modal 420×170, title `New File`, `New Directory`, `Rename` or
  `Duplicate`: `Name` at 12.5px, a 30px input (`accent` border, `ansi1` when refused),
  under it a refused name's reason at 12px `ansi1` (`'<name>' already exists.`,
  `This name can't be used.`), any other failure as an error line in `ansi1` (`No
  permission.`, `The file is no longer there.`, `The machine is out of reach.`, `Failed:
  <words>`), **Cancel** and **OK** (primary, a spinner while the file operation runs). New
  File and New Directory open empty; Rename opens with the entry's name and Duplicate with the
  proposed one (`<name> 2.<ext>`, the next number free), each selected up to the extension.
- **Move to Trash dialog**, modal 420×150, title `Move to Trash`: `Move '<name>' to the
  Trash?`, for a folder `The directory and everything in it go to the Trash.` at 12px
  `muted`, the failure as an error line in `ansi1` (`This Mac can't move files to the Trash
  (macOS 15 or later is needed).`, `The file is no longer there.`, `No permission.`,
  `Failed: <words>`), **Cancel** and **Move to Trash** (primary, a spinner while it moves).

### Popup menus

A popup at the pointer (the Push dialog's ▾ menu: where the ▾ was pressed), `popover`,
5px padding, 12.8px text. While any menu is open, no Workbench screen shows a tooltip, so
the one of the row or button that opened it doesn't sit over the menu; it comes back
when the menu closes. Items 28px, 8px side
padding, 6px corners; the keyboard's item has `selected`, others `hover`; a disabled
item is `dim` (its tooltip says why); a hint at 11px `dim` on the right; a 1px `border`
line can sit above an item. A menu with items that can be on keeps a 14px check slot
before those items' labels, 9px from the label (the row's gap): an item that is on shows
the Commit panel checkbox's tick there (11px, no box, in the item's text color: `dim`
when the item is off-limits), one that is off leaves it empty, so the labels start in
one place. A group name in such a menu has no slot and starts at the row's left edge; a
menu with nothing to check has no slot at all. Width: at least 220px (or the width
said), wider to fit the longest label (and the check slot), up to 560px.

| where | items |
|---|---|
| Commit panel, a row | `Show Diff` (files only), `Mark as Read` (a file, folder or group with a file that isn't), `Mark as Unread` (one with a file marked, changed since or not), `Rollback…` (rows in Changes only); the Last commit group has only the first |
| Commit panel, View Options | `Group By: Directory` (ticked while on) |
| Branch tree, another local branch (300px) | `Checkout`, `New Branch from '<name>'…`, `Checkout and Rebase onto '<current>'`, `Checkout and Update`, line, `Compare with '<current>'`, `Show Diff with Working Tree`, line, `Rebase '<current>' onto '<name>'`, `Merge '<name>' into '<current>'`, line, `New Worktree from '<name>'…`, line, `Update`, `Push…`, line, `Rename…`, `Delete` |
| Branch tree, the current branch | `New Branch from '<name>'…`, line, `Show Diff with Working Tree`, line, `New Worktree from '<name>'…`, line, `Update`, `Push…`, `Tracked Branch '<upstream>'` (a second menu), line, `Rename…` (a detached HEAD has no Tracked Branch and no Rename…) |
| Branch tree, a remote branch | as another local branch without Checkout and Update, Update, Push… and Rename…, with `Pull into '<current>' Using Rebase`, `Pull into '<current>' Using Merge` before `Delete` |
| Branch tree, a remote's folder | `Edit Remote`, `Remove Remote` |
| Commit list, a commit (260px) | `Copy Revision Number` (hint: 7-char hash), `Create Patch…`, `Cherry-Pick`, line, `Checkout Revision`, `Show Repository at Revision`, `Compare Versions` (two picked) or `Compare with Local`, line, `Reset Current Branch to Here…`, `Revert Commit`, `Undo Commit…`, line, `Edit Commit Message…`, `Fixup…`, `Squash Into…`, `Drop Commits`, `Squash Commits…` (two or more picked), `Interactively Rebase from Here…`, `Push All up to Here…`, line, `Rebase '<current>' onto Selected Commit`, `New Branch…`, `New Tag…`, line, `Go to Child Commit` (hint ←), `Go to Parent Commit` (hint →) |
| Commit details, a file | `Show Diff`, `Show Diff in a New Tab`, `Compare with Local`, `Compare Before with Local`, `Edit Source`, `Open Repository Version`, line, `Revert Selected Changes`, `Cherry-Pick Selected Changes`, `Extract Selected Changes to Separate Commit…`, `Drop Selected Changes`, `Create Patch…`, `Get from Revision`, `Show History up to Here`, `Show Changes to Parents` |
| VCS widget popup, a branch row (›) | the Branch tree's menu for that branch, drawn inside the popup beside the row (on its left on macOS, on its right elsewhere); `Tracked Branch '<upstream>'` turns it into that remote branch's menu in place |
| VCS widget popup, a tag | `Push Tag` (a second menu: `Push to <remote>` per remote) |
| Files panel, a row or a search result | `New File…`, `New Directory…`, line, `Copy` (in a macOS window, for a space on this computer), `Copy Path`, `Copy Relative Path`, `Paste` (as Copy; off until the clipboard is read and holds files), `Open in New Tab` (files), line, `Rename…`, `Duplicate…`, line, `Move to Trash…` (in a macOS window, for a space on this computer), line, `Open in Right Split` (files, while a pane has the focus), `Reveal in Finder` (in a macOS window, for a space on this computer), `Open in Associated Application` (files, in a macOS or Linux window, for a space on this computer), line, `Compare with Same Repository Version` (files with a git mark other than ignored), `Show History` (files, with the panel's folder in a repository). While a folder first shown waits for its git marks, `Compare with Same Repository Version`, `Show History` and `Copy Relative Path` are listed off, and turn on once git answers that they apply. New File…, New Directory…, Rename… and Duplicate… are left out for a space on this computer in a Windows window |
| Files panel, the space below the rows | the panel's folder: `New File…`, `New Directory…`, line, `Copy Path`, `Paste`, line, `Reveal in Finder`, each where the row menu has it |
| Editor pane, a tab | `Close Tab`, `Close Other Tabs`, `Close All Tabs`, `Close Tabs to the Left`, `Close Tabs to the Right`, line, `Copy Path`, line, `Keep Tab Open` (on for the preview tab only), line, `Select File in Files Panel`, `Reveal in Finder`, `Open in Associated Application` (both as in the Files panel, for a file on this computer), line, `Compare with Same Repository Version`, `Show History` (always listed, off until the file's git facts are read: on for a git mark other than ignored, and for a file in a repository) |
| Editor pane, the code view or a source | `Cut` (text selected, the editor not read only), `Copy` (text selected), `Paste` (the editor not read only, text on the clipboard) |
| Push dialog, ▾ (250px) | `Force Push` |

The menus and toolbars of the Log panel are one table, `MENUS` in `log-menus.js`: the
order, the lines, each item's words key, when it is off (`when`, its reason as the
tooltip) and when it shows (`shown`). An item the screen has no handler for doesn't show.

In the Commit list and Commit details menus, Cherry-Pick, Revert Commit and the history
edits are on or off from the edit facts of the commits picked (`readEditFacts`). The Log
panel keeps the facts it read per commits picked and refs' state (`facts-cache.js`, up to
32), and reads them for the selection once it has stayed 500 ms (`DWELL`; each move starts
the wait again), one read at a time and up to 10 commits, and again on a poll
after a ref moved. A right-click with facts kept at the present refs' state opens the menu with those items settled; without them the menu waits up to 250 ms for the facts,
then opens with those items off and nothing to say until they answer (all on after 3 s
without an answer, checked when picked). Every opening reads the facts again behind the menu
and changes only the items that differ. A `changed` from Workbench's own writes clears the
kept facts.

### Git operations

Every word of these screens is in the tables named under "Words"; the sizes are the
dialog's own (`openDialog` in its file).

- **VCS widget** (block `git-vcs-widget`, macOS, 240px at first and then as wide as the
  widget plus 2px each side, at the left of the block right after the Changes button, in
  the middle of the row's bottom 35px as the Git button is, on a `chrome` strip with no
  line under it; elsewhere the Commit list toolbar's left end): the branch icon, the branch name ▾, commits to pull (blue ↓) and
  to push (green ↑); a detached HEAD shows its 7-char hash, as the Branch tree does; an operation in progress shows
  `⚠ Merging main` and the like (`ops.merging`, `ops.rebasing`, `ops.cherryPicking`,
  `ops.reverting`, named after the current branch) with a green ≫ (resolve, or continue when no conflict is left) and a red
  ■ (abort, after a 420×150 question). The name is cut when the widget would pass 360px.
  Until the block's first read answers, one skeleton bar fills the block at the width
  the layout kept, with no icon or ▾, and the block isn't resized; outside a repository,
  or where there is no folder, it then shrinks to 4px. When the app starts there is no
  folder until Herdr has read its spaces: while the layout a folder would come from is
  still loading (`machines()`: the active space's machine; before a space is active, any
  machine, or none listed yet), no folder is not taken as an answer and the bar stays at its width until
  the folder comes. Moving to another folder does the same until that folder's
  first answer (read at once, or, moved to within 500 ms of the move before, once the folder
  has stayed the focused one 500 ms), except for the 8
  folders it last left: those show what they showed
  (branch, ↓ ↑, operation) at once at their own width, and the read that follows
  changes only what moved since. Until that whole read answers (git's root for the folder,
  then the status with the operation in progress) the widget writes nothing there: ≫, Skip
  and the popup's picks do nothing and ■ asks nothing, also once git has named the same
  repository again, since the operation shown is still the one remembered. The folder may
  hold a repository of its own by now. Nor while the focus has moved and the widget hasn't
  taken the move up yet. ≫ and ■ act on the repository they were drawn on. When the kept width is that 4px (the last folder wasn't a
  repository), the bar doesn't show until the read answers: the block is resized once,
  to the answer, rather than widened for the bar and again for the widget.
  Click: a 380×520 popup 2px below the widget (a click while it is open only closes it),
  kept inside the block's right end: the
  search box `Search for branches and actions` with Refresh; Update Project…, Commit…,
  Push…; the in-progress items; New Branch…, New Worktree…, Checkout Tag or Revision…;
  then Recent (up to 5), Local, Remote and Tags trees, each branch row with a › opening
  the same menu as the Branch tree beside it. The list the widget last read shows at once
  and the popup's own read replaces it, the keyboard and an open branch menu staying on
  their rows. Before the widget has read anything, while the popup reads, the six actions and
  a line show at once and can be picked (the widget runs them on its own repository);
  the groups' place is a skeleton in their rows' shape (26px rows: a group's name, then
  branches 26px in and a remote's 44px in, each with an icon, a name bar and ›). The
  in-progress items of the operation the widget already shows stand from the start and can
  be picked too (they run on the operation the popup shows, its read's once that answers;
  ≫ and ■ run on the widget's own), so nothing
  below them moves when the read answers; the read's answer replaces them if it differs
  (the operation ended meanwhile). Branches… in the VCS Operations popup opens it with the
  operation the Commit panel has read; from a Log panel whose widget hasn't read that
  repository (the Git button is in the window's top bar, or the widget still follows the
  folder just left, the same path on another machine too), the items join once the popup's
  read answers; the widget made for that pick reads the repository once and doesn't watch it.
  A pick made after the widget has moved to another repository does nothing, from the
  popup or from a branch's menu, and so does ■'s yes. ≫, Skip and ■'s yes act only on the
  operation shown: another one in progress by then (started from a terminal) is left as it is. A Recent row
  shows the branch it tracks on its right (11px `dim`), none when that branch is gone from
  the remote. Local and Remote read favorites (★) first, then the current branch, then by
  name.
- **VCS Operations popup** (`cmd-shift-v`, 300px wide, as tall as its rows): title `VCS
  Operations`, group `Git`, then Commit…, Push…, Update Project…, Pull…, Fetch │ Merge…,
  Rebase… │ Branches…, New Branch…, New Tag…, Reset HEAD… │ New Worktree… │ Show Git
  Log, Patch ▸ (Create Patch…, Apply Patch…, Apply Patch from Clipboard…), Uncommitted
  Changes ▸ (Stash Changes…, Unstash Changes…, Rollback…) │ Manage Remotes…, Git
  Console, the first ten numbered 1–9, 0. Rollback… shows only when the Commit panel owns
  the popup; Branches… opens the VCS widget popup. An item without a handler
  (`VCS_ACTIONS` in `view-vcs-ops.js`) wouldn't show; every item has one. When the Log
  panel owns the popup, its items that act on the repository do nothing after a move until
  the panel's search answers (see the Log panel's moves). An item picked, from the top list
  or a group's (Patch ▸, and Uncommitted Changes ▸ Rollback…), acts only on the repository
  the popup was opened on: once the panel that owns it follows another one, nothing.
- **Create Patch** (600×560): the local changes as a checkbox tree (checked as in the
  Commit panel when it owns the popup, all of them when the Log panel does), the counts
  (`N modified`, `N added`, …), `Commit Message` (the Commit panel's draft), Cancel and
  `Create Patch…`, which closes it and opens Patch File Settings.
- **Apply Patch** (600×500; from the clipboard 600×460): `Patch file name:` with 📁 (a
  folder; shown for a space on this computer), the patch's files as a checkbox tree with
  `added`, `modified`, `deleted`, `renamed from <name>`, Cancel and OK. From the clipboard
  the clipboard's patch shows at once; text that isn't a patch shows why and OK is off.
- **Git Remotes** (560×360): a table Name │ URL, a toolbar Add (+), Remove (bin), Edit
  (gear) and OK; double-clicking a row edits it. Add opens an empty Define Remote. A URL
  shows with its credentials hidden, as in the Git console; Define Remote's URL box holds it
  whole.
- **Progress bar**: while a git write runs on the repository, the bottom of the Commit
  panel (Stash tab too) and of the Log panel shows the write's name over a bar sliding
  back and forth; its tooltip is the whole sentence.
- **Commit details toolbar**: View Options (an eye) holds `Group By: Directory` (on by
  default); off, the files are a flat list with each file's folder dim beside it.
- **The VCS widget popup's branch menus** open inside the popup beside the row (click,
  right-click, Enter or →; ← or Esc closes), on the popup's left on macOS and its right
  elsewhere; an item is picked as it is pressed. While a menu is open the popup holds the
  keyboard (opened with the mouse too), so ↑ ↓ Enter ← Esc work in the menu and Esc
  leaves the popup open; once it closes, typing goes to the search box again. ↓ and ↑
  skip lines and remote folders, and while searching the group heads too (a search
  keeps every group open): ↓ after typing lands on the first match. Enter after typing,
  before ↓ or ↑, takes the keyboard to the first match and opens it as Enter on that row
  does (an action runs, a branch's or tag's menu opens beside it).
- **Commit panel in progress**: above the tree a row `⚠ <operation>` with Continue (≫),
  Abort and, for a rebase or several picks, Skip Commit; a `Merge Conflicts` node with a
  `Resolve` link and the conflicted files in the conflict color; the files the operation
  staged checked and locked; the message box holds the operation's message.
- **Stash tab**: the Commit panel's head shows `Commit | Stash` while a stash exists. Rows:
  the message, date and time, the branch on the right; below, the picked stash's files with
  Show Diff, View Options, Expand All and Collapse All; at the bottom Apply (default) and
  Pop.
- **Conflicts dialog** (760×460): the head line by operation, columns Name │ `Yours
  (<branch>)` │ `Theirs (<branch>)` with Modified / Deleted and an Accept per column,
  groups `Unresolved N files` and `Resolved N files`, `Resolve All Simple Conflicts`, and
  Close, Accept and Finish, Resolve Manually (default). A file at the repository's top
  has no folder beside it. After Resolve All Simple Conflicts left files edited by hand,
  the bottom says `N files edited by hand were left as they are.` Overwrite Changes is a
  card over the dialog.
- **Merge Revisions dialog** (1100×680, titled with the path): left `Your version…`
  (read only), middle `Result <path>`, right `Changes from <name>`; chunk buttons ✕ ≫ and
  ≪ ✕ on the borders; toolbar ↑ ↓, `Apply non-conflicting changes:` ≫ ⇋ ≪, the magic wand,
  Edit Result Directly and the count; bottom Accept Left, Accept Right │ Save and Close,
  Apply Changes (default); while the file is read all four stand dimmed, so the row
  doesn't move when it lands. Arrows and chunk buttons are characters, not icons. Its
  questions (`Unprocessed Changes`, `Overwrite Changes`, and the one when the file changed
  on disk since the dialog read it, with Overwrite) are 460px cards over it; Esc on a card
  closes only the card. × and Esc close it without asking about what is left to decide: a result changed since the file
  was opened is written to the working file first (still in conflict, its staging
  unchanged; `conflicts-keep`), and an unchanged one writes nothing. When the working file
  changed on disk since the dialog read it, the same Overwrite question comes first:
  Overwrite keeps the result and closes, Cancel leaves the dialog open. Opening the file again goes on from the working file
  when it has no conflict marks (`<<<<<<<` / `>>>>>>>` lines); with git's marks the
  result starts from the three versions as before. When keeping fails, git's words show
  and the next × or Esc closes without keeping.
- **Smart dialog** (560×440): `Git <name> Problem`, a sentence, the blocking files' tree
  with Group By: Directory, Expand All, Collapse All; buttons Force Checkout, `Don't
  Checkout` and `Smart Checkout` (default) for a checkout (a branch's, and a revision's:
  the Commit list's Checkout Revision and the VCS widget's Checkout Tag or Revision…),
  Cancel and `Smart <name>` (default) for the rest. Force Checkout over a file git doesn't
  track where the target has one (or a folder there, or a file where that file's folder
  is) doesn't run: the error strip names those paths (the first 20, then `…`) and says to
  move or delete them first, as a record can't bring them back.
- **Dialogs**: Stash 520×300 and its Drop and Clear questions 460×190, Unstash 480×260,
  Merge 560×300, Rebase 640×280, Pull 560×230, Update Project 520×230, Git Reset 560×390,
  Reset Head 520×300, Edit Commit Message 560×340, Squashed Commit Message 560×360, Drop
  Commits 480×200, Extract Selected Changes, Rebasing Commits 960×600, New Tag 460×190,
  Rename Branch 460×190, Define Remote 520×240 (adding: the same, empty) and Remove Remote
  420×160, Patch File Settings 560×300, New Worktree 520×300 (for a pull request 520×420); a form dialog is as tall as
  what it holds, up to that size. Popups: Go to Hash/Branch/Tag 320×74, Checkout Tag or
  Revision 360×74.
- **Space tabs**, one per kind (opening the kind again replaces it): `Compare: <a> and
  <b>`, `Changes Between <ref> and Current Working Tree`, `Changes Between <rev> and Local
  Version`, `Changes Between <a> and <b>`, `<folder> at <rev>`, `History up to <rev>`,
  `Update Info`, `Console` (only in a layout without the Git panel). All but `Console` read as they open, also a tab opened in
  place of the one before, and a first read still unanswered after 6 s is made again
  once. Those with Refresh (`Compare: <a> and <b>`, `Changes Between <rev> and Local
  Version`, `History up to <rev>`, `Update Info`) read again from the top on Refresh even
  while a read is going; an answer older than one shown already is dropped. `<folder> at
  <rev>` keeps the first tree it shows, so folders opened in it stay open. The
  `History up to <rev>` and `Update Info` tabs' `Show more` asked again while its read went
  unanswered adds that page once, whichever answer lands first, and the next page starts
  after the last commit shown. The Git console, tab or Git panel tab, lists the commands
  oldest first, each with its
  time of day (`13:27:35`); a row before each day's first command gives the day:
  `Today`, `Yesterday` or the date (`11/9/26`, `26. 11. 9.`), by the local day when
  it is drawn. An output over 4,000 characters shows its start and its end with a row
  `… 1,234 characters left out …` (`… 1,234자 생략 …`) between them.

### Editor pane

Unlike the git screens', the viewer's words on screen and command output are quoted as a
Korean screen shows them, here and in the viewer's sections below (Path picker, Viewer
popup, and the editor pane's parts of How it behaves, Watch out and Done when); an English
screen shows the matching entries of the `messages-*.js` tables (see "Language" under How
it behaves).

One pane, to the right of the conversation the file came from (the clicked pane for a
cmd-click, the picker's conversation for a pick), or a file popup with the same parts
(below). `background` fill, `foreground` text.
Top to bottom:

- **Tab row** (an editor pane only; tab-strip.js), 32px tall, a 1px `border` line under it,
  12px text, one row that scrolls sideways and never wraps, the shown tab brought into
  sight. Each tab: a 1px `border` line on its right, `hover` fill when shown; the file's
  name (up to 200px, cut with an ellipsis) in `foreground` when shown, else `muted`; the
  preview tab's a step dimmer, `muted` when shown, else `dim`, and in italics (a window
  whose font has no italic face draws it upright, so the color tells it apart); for a name two tabs share, the folder that tells them apart
  (11px `dim`, up to 160px); `●` at 10px in `accent` while it has unsaved edits; `×` (18px
  square, radius 4, 14px `muted`, `border` fill under the pointer, tooltip `닫기`). The
  tooltip on a title is the file's path. A right press opens the tab menu (`탭 닫기`,
  `다른 탭 닫기`, `모든 탭 닫기`, `왼쪽 탭 닫기`, `오른쪽 탭 닫기`, a line, `경로 복사`,
  a line, `탭을 열린 상태로 유지`, a line, `파일 패널에서 파일 선택`, `Finder에서 표시`,
  `연결된 애플리케이션에서 열기`, a line, `동일한 저장소 버전과 비교`, `기록 표시`: Popup menus,
  above); a middle press closes the tab.
- **Ask band**, while a tab with unsaved edits waits to close: `raised`, 12.5px, 10px side
  padding, a 1px `border` line under it: `닫기 전에 <name>의 변경 사항을 저장하시겠습니까?`
  (cut with an ellipsis), then `저장` (an `accent` border), `저장 안 함` and `취소`, 24px
  tall, 8px side padding, radius 4, dimmed while the save runs.
- **Header**, 40px tall, 12px side padding, 8px between items, a 1px `border` line under it.
  Left to right:
  - **Back**, only while there is a file to go back to: a 24×24 square, radius 4, `←` at
    14px in `muted`, `hover` background under the pointer.
  - **File name**, 13px semibold, cut with an ellipsis when the pane is narrow.
  - **Folder**, 11px `dim`, the home folder written as `~`. It takes the room that is left
    and is cut with an ellipsis.
  - **Status**, only while the shown file has unsaved edits: one line of text at 11px, then
    its buttons (24px tall, 8px side padding, radius 4, 1px `border`, 12px text), 6px apart
    (edit-state.js, `statusOf`). `편집됨` in `accent` with `저장` (tooltip `저장 (⌘S)`, or `저장 (Ctrl+S)` on Windows and Linux: `file-edit.js` `saveKey`).
    A failed save in `blocked` with `저장`: `쓰기 권한이 없습니다`,
    `권한을 확인할 수 없어 저장하지 않았습니다`, `파일이 지워졌습니다`,
    `너무 커서 저장할 수 없습니다`, or `저장하지 못했습니다` for any other error. A change on
    disk, `외부에서 바뀌었습니다` in `blocked`, with `다시 읽기` (tooltip `내 수정 버리고 다시
    읽기`) and `덮어쓰기` (tooltip `내 수정으로 덮어쓰기`) instead of `저장`. Hovering the text
    shows it whole, or for `저장하지 못했습니다` Herdr's error without its function name. It
    is cut with an ellipsis only once the name and folder have given their room; the
    buttons never shrink.
  - **Switch**, only while a markdown document or an svg with a source is drawn:
    `렌더링 | 원문`, two cells in a 24px tall box with a 1px `border`, radius 5. The cell
    shown is filled with `hover` in `foreground`; the other is `muted` and switches on click.
  - **Buttons**, which never shrink: once the texts have no room left, a narrower pane
    hides whole buttons from the right end, the status's buttons last, and none is cut or
    drawn over another. Each a 24×24 square, radius 4, a 14px icon in `muted`,
    `hover` background under the pointer, a tooltip, 2px apart. In a file popup with a
    conversation, first `옆에 두기` (keep beside, `beside.svg`). While a markdown document,
    code, an image or an svg is drawn, `새 탭으로 열기` (open in a new tab); for every file
    `연결된 애플리케이션에서 열기` (open in the default app; macOS and Linux) and `Finder에서 표시` (show in Finder;
    macOS only), as the window's platform allows (system-open.js `canOpen`): a Windows
    window has neither. A
    notice has only those two. A file on another machine has neither of the two
    (machine.js, `headerActions`), so its notice has none of them; a file popup's notice
    keeps `×`, and `옆에 두기` when it has a conversation. A file popup ends with
    `×` (tooltip `닫기`), a 16px letter in `muted` like back's arrow. `옆에 두기` and `×`
    follow the `beside` and `close` features of the viewer's kind (viewer-popup.js
    `featuresOf`).
  - With no file the name reads `Workbench` (`TITLE`) and there are no buttons.
- **Draft band**, while the shown file has another pane's draft to offer back and no edits
  (file-view.js): drawn as the ask band, `저장 안 한 초안(<YYYY-MM-DD HH:MM>)` with
  `되살리기` and `버리기`.
- **Find bar**, only while open over the code view, a source, the markdown rendering or code
  rows (find-bar.js): under the header, a 1px `border` line under it. The find row is 36px tall,
  12px side padding, 6px between items: an input box (26px tall, 8px side padding, radius 5, a
  1px `accent` border, `ansi1` while the query is in error, `background` fill, 12.5px text,
  placeholder `검색`); the count, 11px `dim`, right-aligned in at least 56px (`3/12`,
  `결과 12개`, `결과 1개`, `결과 0개`, `10000+`), or in its place in `ansi1` the error's words
  (`잘못된 패턴`, `모호한 패턴`, `검색이 너무 오래 걸립니다`, `형식이 잘못된 대체 문자열`); the
  option buttons `Cc`, `W` and `.*`, each 24px tall and at least 24 wide, 4px side padding,
  radius 4, 12px letters, with the tooltips `대/소문자 일치`, `단어` and `정규식` (on: an
  `accent` border, `selected` fill, `foreground` letters; off: `muted` letters on nothing,
  `hover` under the pointer); then `↑`, `↓` and `×`, each 24×24, radius 4, a 14px letter in
  `muted`, `hover` background under the pointer, with the tooltips `이전 찾은 항목 (⇧F3)`,
  `다음 찾은 항목 (⌘G)` and `닫기 (Esc)` (`Shift+F3` and `F3` on Windows and Linux;
  editor-keys.js `findKeyLabels`). The replace row, only for cmd+R in a view that edits, is
  36px tall with the same padding and gaps: the replacement's input box, as the query's
  (placeholder `바꾸기`, an `ansi1` border while it is malformed), then `바꾸기` and `모두 바꾸기`,
  each 24px tall, 8px side padding, radius 4, a 1px `border`, 12px text, `hover` under the
  pointer. Over the rendering every match is painted
  `ansi3` at alpha `59` and the current one `accent` at alpha `99` (TextView
  `highlight_range`; in a table cell drawn as plain text, a piece of the cell with that
  background). Over code rows every match is painted the same behind its characters, at most 600
  paints a draw (code-rows.js `FIND_PAINTS`), and the current match's line is marked. Over the
  code view, a source and code rows, a mark per match on the right edge
  (code-view.js, code-rows.js `findMark`): 6px wide, 2px tall, `ansi3` at alpha `cc`, its top at the match line's
  share of the height; the current match's 3px tall in `accent`, over the others.
- **Change marks**, over the code view, a source and a large preview's code rows of a file in a
  repository (code-view.js, code-rows.js `changeMark`, change-marks.js, change-colors.js): the
  lines changed since HEAD, on the left half of the find marks' strip, 3px wide, its right edge
  3px in from the body's. The height is 500 slices (find.js `MARK_SLICES`); a range covers every
  slice its lines touch, and slices side by side drawn as the same kind make one mark, at least
  2px tall. A slice holding several kinds is drawn as the first of modified `ansi4`, added
  `ansi2`, whitespace only `ansi3` and deleted `muted`; a deletion is a 2px mark at the slice
  of the line after it. Drawn before the find marks, so a find mark covers the change mark it
  meets. No mouse handlers, so a press goes to the editor under the strip: its scrollbar while
  that shows (just after a wheel scroll) takes presses and drags and scrolls; once it has faded,
  a press there selects text, as in the rest of the editor. Code rows
  count their whole text but mark only the lines they draw (change-marks.js `rangesWithin`).
  Keys, counting the editor's text first (file-view.js `changesNow`): Next Change
  ctrl-alt-shift-down and Previous Change ctrl-alt-shift-up put the caret at the start of the
  next or previous range's first line (the text's end for a deletion after the last line) and
  stop at the last and the first; Rollback Lines, cmd-alt-z on macOS and ctrl-alt-z on Windows
  and Linux, in a view that edits, puts back the ranges on the selection's lines (a selection
  ending at a line's start leaves that line out), or the caret's, with one `replace`. With no
  marks, in a popup and in code rows they do nothing; Rollback Lines does nothing in the find
  bar's fields either (the bar takes its action, file-view.js `render`).
- **Body**, one of:
  - **Markdown view**: a scrolling column as wide as the pane, 28px side and 24px vertical
    padding, 13px text, 12px between blocks, selectable. At the top the folder in `muted`,
    the home folder written as `~` as in the header's, and the file name, 12px. Then the
    blocks:
    - Headings: levels 1 to 3 at 24, 19 and 16px, the rest at 13px, all semibold, no
      underline.
    - Lists: a filled 6px dot at the first level, a hollow one below, `n.` in `muted` for
      numbers, a 14×14 box (radius 3) for tasks, `accent` with a `✓` when checked. The
      item's blocks follow the marker, 6px after it.
    - Tables as wide as their content (scrolling sideways when wider than the pane), cells
      with 10px side padding, the header bold, a 1px `border` line between rows only, each
      column aligned as its `:---:` says.
    - A rule is a 3px `border` bar. A quote has a 3px `border` bar on the left, 12px in, text
      in `muted`. Footnotes are superscript numbers in the text and a 12px `muted` list
      after a `border` line at the end.
    - A picture alone on its line, centered, at most the column's width and 420 high, never
      larger than itself; `그림을 읽지 못했습니다: <path>` in `muted` when it can't be read.
    - **Code block cards**: radius 8, a 1px `border`, on a dark theme a fade from `surface`
      at the top to the background darkened to three quarters at the bottom, on a light
      theme `surface` alone. 16px padding, the code at 13px with 21px lines, wrapped, in
      syntax colors, no line numbers. Below it the label at 12px in `muted` on the left and
      16px icons on the right: `>_` on shell blocks, then copy (a check mark for 1.5 s after
      a copy). A card in a list starts at the item's text, one in a quote inside its bar.
  - **Code view**: the app's code editor filling the body, editable, line numbers, no soft
    wrap, in the font from the app's settings. Colors: keyword `ansi5`, string `ansi2`,
    comment `dim`, function `ansi4`, type `ansi3`, number and boolean `ansi1`, constant
    `ansi6`, operator and punctuation `muted`. An extension with no known language draws
    without colors. In an editor pane a right press opens the body menu (`잘라내기`, `복사`,
    `붙여넣기`: Popup menus, above), the sources' too; a popup has none. It works on the
    selection when the press is inside it, its ends included, else where the press put the
    cursor; closed without a pick (Esc), the keyboard goes back to the editor. The markdown source and the svg source are the same editor with soft
    wrap on: the markdown source with `markdown`'s colors (headings, bold and list markers
    in `ansi5` and bold, inline code `ansi2`, quotes `dim`, link URLs `ansi4`), the svg
    source with `xml`'s.
  - **Image view**: the image at its own size, centered, with 20px around it, shrunk to the
    pane's width when it is wider; it scrolls vertically when taller than the pane. An image
    whose size can't be read fills the width as a square. An svg with unsaved edits is drawn
    from them.
  - **Notice**: one line at 13px in `dim`, 20px padding. `열 파일이 없습니다.` (no file),
    `이 파일은 비어 있습니다.` (an empty `svgz` or picture; an
    empty or blank markdown or svg shows it on its rendering side, under the folder and
    name for markdown, with the `렌더링 | 원문` switch to a source ready to type, and an
    empty or blank code file opens as an empty code view),
    `이 파일이 없어졌습니다.` (gone), `이 파일을 읽을 수 없습니다.` (unreadable),
    `너무 커서 열 수 없습니다.` (too large),
    `열 수 없는 종류의 파일입니다.` (no view for this file),
    `<machine> 기계에 연결할 수 없습니다.` (the machine can't be reached),
    `Windows 기계의 파일은 아직 볼 수 없습니다.` (a Windows machine).
  - **Loading**: no words, a 16px arc (`viewer-spinner.svg`) in `dim` at the top left of the body,
    where a notice's text starts (20px padding), turning once every 800 ms, while a newly opened file is read, an svg's preview is
    written, or a remote viewer waits for Herdr to list its space after a start.

### Path picker

The **path picker** is a separate popup over the window, not a pane (mod.json `overlay`: a
`popup` as large as the window with no frame of Herdr's, `frame: "none"`). It is clear, so the
window shows through, and holds one card about 49px below the window's top and about 8px
right of the window's middle:
640px wide, or the window's width less 16px each side when that is narrower (240px at the
least), and at most 0.8 of the window's height. The card is drawn like Herdr's own popup,
`popover` with a 1px `border`, radius 12 and a large shadow, 14px padding, 10px between its
parts:

- **Filter**: a 36px tall row, radius 9, a 1px `accent` border on `background`: the input at
  12.8px with the placeholder `경로 검색`, then a small `Esc` button (11px `dim`, `hover`
  under the pointer).
- **List**: rows 32px tall, radius 7, 10px side padding: the file name in `foreground` (at
  most 280px, cut with an ellipsis), then its folder at 11.5px in `dim`, cut with an
  ellipsis. The chosen row and the row under the pointer have `hover`. Taller than 352px,
  or than the card's 0.8 of the window leaves it (one row at the least), the list scrolls.
- **Status line** in place of the list, in `muted`: while paths are being found, a 14px arc
  (`viewer-spinner.svg`) turning once every 800 ms, at the left where the status line's text starts
  (10px in), as far below the filter as above the card's bottom edge; after that, when no
  list shows,
  `이 대화에 열 수 있는 파일 경로가 없습니다`, `맞는 경로가 없습니다`,
  `대화 터미널을 클릭한 뒤 단축키를 다시 누르세요`, `경로를 찾지 못했습니다: <reason>`, or the two
  remote notices above.
- **Looking-further line** under the list while the screen's paths show and the history is
  still being read: the same 14px arc, then `이전 기록에서 경로를 더 찾는 중…` at 11.5px in
  `muted`, 8px apart, 10px in. It goes when the full list comes, or the history read fails.

### File popup

The **file popup** is a Herdr dialog (`openOverlay`, `kind: "dialog"`), in the middle of
the window, 0.8 of its width and 0.8 of its height, over the dimmed window. It holds the same
header and body as a pane, with `옆에 두기` and `×` in the header, no status or `저장`, and
no `>_` on the cards.

### Status bar

On every OS, a 26px block `status-bar` at the bottom of the `workbench` layout, under
everything else and across the window's whole width, under the sidebar too. `chrome`
background, text at 12px in `muted`, 8px side padding, 12px between its parts. From the
left: the Agent Section, the Git Section, a gap, the System Section, then the settings button.
When the bar is too narrow for all of them, the gap goes first, then the Agent and Git zone
shrinks, its items cut at its right edge (`min_w(0)`, `overflow_hidden()`): the System Section
and the settings button keep their width. The Git Section shows what the bar's own VCS widget reads of the focused pane's repository, on
any OS. The System Section is read only on macOS; elsewhere the bar holds the Agent and Git
Sections and the settings button. Each item and the settings button is as tall as the bar
(`h_full()`), its parts in the middle: a popup goes over the top of the element pressed, which
is then the bar's top. An item only as tall as its text would put the popup that much into the bar.

- **An Agent item**, 10px from the next, for the Active session (Claude Code in a space of any
  machine, Codex, omp and OpenCode in a space of this computer, read by the agent reader
  table's entry for the agent): its icon at 12px in `ansi5`, a meter as the
  System items' for context and usage limits only, then the value in `foreground` in the bar's
  font. In order:
  - Model (Herdr's icon for the agent's program, in its own colors when Herdr's `tint` is
    false, else in `ansi5`; `robot.svg` when Herdr gives none): `{name} · {effort}`
    (`Opus 5.5 · high`), or the name alone; `—` when the read failed before any value. Claude Code
    before its first response: the model and effort its newest request line asked for
    (`params.model`, `params.output_config.effort`, written as the message is sent, the context,
    cache and tokens hidden until the response; on another machine, whose read brings back answers
    alone, the name until the response); before the first message, with no record yet, Herdr's
    name for the program with its icon, never dim, beside the usage limits and the version, a press
    opening the Agent popup, whose This session says `The session has no record yet`. For an
    agent the table has no entry for (Gemini among them), or one it doesn't read on that machine (Codex,
    Pi, omp or OpenCode in a space of another machine): Herdr's name for the program (`Gemini`) with its icon, never dim, its tooltip the
    name, and the Agent popup's header that name once; no other Agent item, and no command or file
    read for it. Back on the terminal read before it, a Claude Code record is read on from where it
    stopped (its process and record checked again first), so its tokens keep what they counted.
  - Context (`stack.svg`): the tokens the last request sent, `121K`; the meter is their share
    of the model's window; `ansi3` from 90% of the auto-compact point (Claude Code only). No
    meter for a model the window rules don't know. omp: its own count (what the last request sent,
    as `pi-session.js` `contextOf` says), out of the window `claude-models.js` has for the model
    of the response it is from; hidden after a compaction or a `/clear` (`reset_boundary`), until
    the next response, also when that reset or a thinking level change is newer than the response
    found before the bytes read. Pi: the last response's `totalTokens`, else its input, output and
    cache tokens (`pi-session.js` `contextOf`), of the branch Pi is on (from the last entry written
    up its parents, so a branch `/tree` left isn't it), hidden after a compaction or a `context_edit`
    on that branch until the next response. OpenCode: its sidebar's count, the input, output, reasoning and
    cache tokens of the last response with tokens after the last finished compaction and before the
    message a revert stops at (none when that message is missing), out of the window
    `claude-models.js` has for that response's model.
  - Cache (`timer.svg`): Claude Code, the time the prompt cache stays warm, `4m`, `45s` in its
    last minute, `0m` once cold, `ansi3` in the last fifth of its lifetime; Codex, Pi, omp and OpenCode,
    `{time} ago` since its last response (`3m ago`).
  - Tokens (`coins.svg`): `1.2M · $3.40`, or the tokens alone without a list price (always for
    Codex, Pi, omp and OpenCode: the amounts Pi, omp and OpenCode write aren't used). Pi's and omp's count of a call
    is the `totalTokens` it wrote, orchestration tokens in; a task result's sub-agent usage counts
    too. OpenCode's is the sum of its session's token columns and those of every session under it
    (`parent_id`, any depth).
  - Usage limits (`gauge.svg`): `7d 87%`, the share left of the 7-day window (else of the longest
    window there is, such as the 5-hour one), and another window after it once 25% or less of it is left
    (`7d 60% · 5h 18%`); the meter is the shown window's share left, full when none is used;
    `ansi3` from 25% and `ansi1` from 10% left of the window with the least left. The share
    left (`leftPercent`) and the warning marks (`limitTone`) are the Accounts tab's for each window;
    the item's one color is its least-left window's, so it can differ from the Accounts tab's bar for
    the window shown (40% used of 7d and 82% of 5h: a yellow item, an `accent` weekly bar).
  - Version (`tag.svg`): `2.1.345`.
- **Agent tooltips**: `{agent} · {name} ({model}) · effort {effort}`;
  `Context {used} of {window} tokens · compacts near {compact}` (or without the compaction, or
  `Context {used} tokens · window unknown`); `Prompt cache ({ttl}) stays warm about {n} more
  minutes` or `Prompt cache ({ttl}) has gone cold`, and for Codex `Last response from {agent}
  {age} ago · {agent} records no cache lifetime`; `{tokens} tokens · {cost} at API list
  prices ({date})` or `{tokens} tokens · no list price for this model` (omp and OpenCode: `{tokens} tokens · amounts
  aren't counted for this agent`, ko `{tokens} 토큰 · 이 에이전트의 사용 금액은 계산하지 않음`), then
  ` · counted from {time}` when the count doesn't start at the record's start; each window's
  `{window} limit {percent}% left, resets {time}` (ko `{window} 한도 {percent}% 남음, {time}에 초기화`)
  from the one on the bar, past its reset `{window} limit {percent}% left before the {time} reset`
  (ko `{window} 한도 초기화 전 {percent}% 남음, {time}에 초기화됨`), `{time}` `06:59` today,
  `tomorrow 06:59`, else `Dec 19 06:59` (ko `{agent}에서 {age} 전에 받은 값`, `내일 06:59에 초기화`,
  `12월 19일 06:59에 초기화`), the plan, `Fetched by {agent} {age} ago`; `{agent} {version}`. A Codex
  plan shows by the name Codex shows (`prolite` `Pro 100`, `pro` `Pro 200`, `promax` `Pro 500`,
  `free` `Free`, `go` `Go`, `plus` `Plus`; another id as recorded), here and on the Agent popup's cards. Every
  `{age}` and stale `Read {age} ago`: seconds under a minute, minutes under an hour, hours under a
  day, else days (`16 hours`, not `1017 minutes`).
- **Agent dim and hidden**: a read failure before any value shows on the model item alone
  (`Couldn't list the agent account folders: …`, `Couldn't read the session record: …`,
  `Couldn't read the session record on {machine}: …`, `{machine} gave no answer in {seconds} s`,
  `Still waiting for {machine} to answer the last read`); after values, every item with a value
  turns dim with that reason. The usage limits never dim while they have a value, however
  long ago it was fetched and after their own failure (`No usage file for this account: {file}`,
  `Couldn't read the account's usage: …`, `Claude Code left no usage in {file}`, `Claude Code's
  usage in {file} has a shape this doesn't know`): the reason first in the tooltip, then the
  windows, plan and `Fetched by {agent} {age} ago` read before. A window whose reset has passed
  by the clock the values were read by says `reset {time}` (`{time}에 초기화됨`) in place of
  `resets {time}`. Without a value they show `—`, dim, with the reason. No Active session, no record yet, or every Agent item off:
  the Agent Section is empty; an omp agent with no record yet, one whose argv (Herdr's foreground
  `argv`, one word an argument) has `--no-session` or a `--profile` other than `default` before
  any `--` (read as omp's parser reads it: `--no-session=<value>` too, and none taken as the value
  of a flag before it, as `--system-prompt --no-session`), shows Herdr's name and icon for it alone,
  and a press opens This session on the reason; so does one whose standard input is a file or a pipe
  (`omp -p < file`: omp names its note by its input's terminal, so the note there is an earlier
  session's), and one whose record holds no response yet,
  read from its start (no token item while nothing is counted) or in its last 512 KiB and the
  16 MiB before. The note's folder and the terminal's are compared as the folders they resolve to
  (`/tmp` is `/private/tmp` on macOS). On Windows an
  omp agent shows its name and icon alone, as an agent the table doesn't read. A Pi agent shows
  Herdr's name and icon for it alone, and a press opens This session on the reason, while no record
  is picked: none of its session folder whose header names its folder changed since the process
  started (before the first message), another Pi process of this user runs in the same folder or
  one whose folder `lsof` doesn't name (a record `--session` or `--session-id` names counts even
  then, once it is found; the record `--continue` took doesn't; with a record of another folder
  opened by `--session`, a Pi running in the folder its header names counts too), or it runs with `--no-session` or `--session-dir`. An OpenCode agent
  shows Herdr's name and icon for it alone, and a press opens This session on the reason, while no
  session is picked: none of its folder changed since the process started (before the first
  message), another OpenCode process of this user runs in the same folder, or one whose folder
  `lsof` doesn't name (left out only when Herdr's argv or, for one in no terminal's foreground, ps shows, right after the program, a command OpenCode's
  source shows writes no session: `serve`, `models`, `mcp` and the like, `session list` and
  `session export`; `api`, which can send a prompt, and `session import` count, and so does any
  other neighbour, as ps can't keep a quoted argument whole; `--session` without `--fork` names
  its session even then, while that session is still the one picked), it runs with `--server` or
  `run --worktree` (its session is in another database or folder), `run --archived` makes a new
  session (archived before its first prompt, with no session it is made from to find it by;
  `--continue` with none to go on from too), several sessions were forked from the one `--fork`
  names since the process started, or
  `sqlite3` isn't found. `run --session <id> --fork` shows the one session whose `fork_session_id` is
  `<id>`, made since the process started, in whatever folder (OpenCode gives a fork its parent's),
  never `<id>` itself. `--continue` picks the
  folder's newest top-level unarchived session, one older than the process too; the TUI's
  `--continue` wins over its `--session`, `run`'s and `mini`'s `--session` over their
  `--continue` (the session named or continued is the first pick). While the same process runs and
  no other OpenCode has been seen in the folder since a session was picked, a top-level unarchived
  session of the folder written later than the one picked (and since the process started) takes
  its place: a new session in the TUI, or one it switches to once written to; `opencode run`
  sends its prompt to one session and doesn't switch, so its first pick stays. Once a neighbour has
  been seen, the session picked stays picked for that process while it is unarchived in the
  folder, after the neighbour leaves too, and a session the neighbour wrote is never taken. The
  neighbour is remembered for every terminal whose process the read saw, whichever terminal was
  read; each terminal keeps its own pick while focus moves between terminals. On Windows an OpenCode agent shows its name and icon alone. In a space on another
  machine: no tokens and no usage limits; a Codex, omp or OpenCode agent there: its name and icon
  alone, as an agent the table doesn't read.

- **A Git item**, 10px from the next, for the focused pane's repository on its space's machine,
  on any OS: its icon at 12px in the accent, 4px, then the value in `foreground` in the bar's
  font; no meter. In order:
  - Branch (`git-branch.svg`): the branch's name, or a detached HEAD's short commit.
    Its text, as every item's, is at most 240px (`TEXT_MAX`, about 33 characters of the
    bar's 12px monospaced type) and cut at its end with `…`; the tooltip keeps it whole.
  - Ahead and behind: `arrow-up.svg` and the commits to push, then `arrow-down.svg` and the
    commits to pull, each only when not 0; the item is gone when both are 0.
  - Operation in progress (`warning.svg` in `ansi3`): the VCS widget's words for it
    (`Merging {name}`, `Rebasing {name}`, …), in place of the branch and the counts.
  - Pull request (`git-pull-request.svg`, `git-merge.svg` once merged): `#42`, the icon in `done`
    when open, `dim` as a draft, `ansi5` merged and `ansi1` closed; then the checks' badge at
    12px: `check-circle.svg` in `done` (passed), `x-circle.svg` in `ansi1` (failed),
    `circle-notch.svg` in `working` (running), `circle-dashed.svg` in `dim` (none). No badge when
    the checks couldn't be read.
- **Git tooltips**: `Branch {name}` or `HEAD detached at {hash}`; `{n} commits to push` and
  `{n} commits to pull`, joined with ` · ` when both; the operation's words;
  `Pull request #{number} · {state}` (`open`, `draft`, `merged`, `closed`), then ` · ` and
  `checks passed`, `checks failed`, `checks running`, `no checks` or `checks couldn't be read`.
- **Git dim and hidden**: a failed git read dims each item that had a value in that folder,
  with it, and the branch with `—` when none had. The tooltip is `Couldn't read git: {detail}`
  (git's first line), after the item's own tooltip for the Branch and Operation in progress
  items with a name read before (`Branch {name} · Couldn't read git: {detail}`): their text may
  be cut short. A failed pull request read keeps the one shown last for the same folder,
  repository and branch, dim (or `—`), with `Couldn't read the pull request: {detail}`. A folder
  outside any repository (git's "not a git repository") or every Git item off: no Git items; a
  machine that can't be reached is a failed read.
  The pull request hides when there is none to show, and the Settings popup's row says why.

- **A System item**, 10px from the next: its icon at 12px in `ansi6`, 4px, a meter of 6 cells
  (3×8px, 1px corners, 2px apart) lit from the left for the item's share in the accent, or in
  `ansi3` (warning) or `ansi1` (critical), unlit in `border`; 4px, then the value in
  `foreground` in the font Herdr's settings name (`JetBrains Mono` when none); a warning with
  no cell lit (memory pressure with no swap, or less than 1/12 of it, in use) draws the value in
  its warning color instead, the cells left unlit. In order:
  - CPU (`cpu.svg`): `<n>%`, the share of CPU time not idle; `ansi3` from 85%.
  - Memory (`memory.svg`): `<n.n>G`, the memory in use in GiB with one decimal; the meter is
    its share of the RAM.
  - Memory pressure (`pulse.svg`): `<n.n>G`, the swap in use; the meter is its share of the
    swap; `ansi3` at warning pressure, `ansi1` at critical.
  - Disk (`database.svg`): `<n>%`, the share of the Data volume's container not available;
    `ansi3` over 90%.
- **Tooltips**: `CPU {percent}% in use`, `Memory {used} of {total} GB in use`,
  `Memory pressure {level} · swap {used} of {total} GB in use` (`normal`, `warning` or
  `critical`), `Disk {percent}% in use · {free} GB free`.
- **Dim** (50% opacity): a value read more than 65 s ago, its tooltip ending
  ` · Read {n} seconds ago` (minutes from 2 minutes on); an item whose last read failed, with the
  value read before (or `—` and no meter) and the failure as its tooltip:
  `{command} failed (exit {code}): {detail}`, `Couldn't read what {command} printed`,
  `{command} gave no answer` or `Couldn't run the system commands: {detail}`.
- An item turned off, or not read yet, takes no room; before the first answer the System
  Section is empty, unless another copy of the bar read it: a copy that starts draws the newest
  System read of any copy from its first frame. A copy's read of its agent alone, or of a System
  sample older than one another copy shared, shares nothing.
- **Held items**: when the bar sees the focus move to another agent (its machine and terminal)
  or folder (with its machine), a visit starts and the Section draws what it drew last there, at
  full strength, without a press, a pointer cursor or a tooltip: the words would name an age or a
  reason no longer true. On an agent or folder it never drew, the Section keeps the items it drew
  the frame before the move, held the same way; a copy that just started draws nothing there.
  Never a `—` placeholder. A folder last found to hold no repository draws nothing. Once the
  swap is due, a visit to no folder, or to a folder this visit's read found to hold no repository,
  draws an empty Git Section: nothing of the repository the widget held before, and no pull
  request kept for the folder. A failed git read shows the branch read before only when it was
  read in the same repository found from the same folder on the same machine. A read
  started before the visit doesn't count, also when the focus came back to the same agent or
  folder. The last drawn of the latest 8 agents and 8 folders are kept, the one drawn longest ago
  dropped first, plain values only (text, icon, cells, color names), for every copy.
- **Swapping at once**: the visit's reads are the agent's, git's and then the pull request's,
  each only when it will be made (an agent there, an item of its Section on, the window showing;
  the pull request once git found a branch, read also for a repository not on GitHub, which
  answers without gh). A failed read counts as an answer. The agent's read answers when it ends,
  not when the System read made after it does: the System read is none of them. Once every one answered, the Agent
  items, the Git items and the pull request change to this visit's values in the same frame and
  can be pressed. A read still unanswered 2 s (`SWAP_MS`) after its visit began is no longer
  waited for: from then on each part changes as its own read answers, the others staying held.
  Once git's read shows, the pull request place holds only the face kept for this folder, and only
  when it was kept for the repository and branch git's read found: on a folder never drawn, or one
  whose branch changed meanwhile, it stays empty until the pull request read answers, as the one
  held is another folder's or branch's and would sit beside this branch. One one-shot timer redraws the bar at `SWAP_MS`; no animation.
- **The settings button** at the right end: `sliders-horizontal.svg` at 12px in `muted`, tooltip
  `Status bar settings`. A press on it, or a right press anywhere on the bar, opens the
  Settings popup; a press on a System item opens the System popup right above it with its right
  edge on the item's; a press on an Agent item the Agent popup (on `Accounts` from the usage limits item, else on `This session`), and a press on a Git item the VCS
  widget's popup (380×520), right above it with its left edge on the item's; each with its bottom
  2px above the bar at any zoom; and a press on the pull request opens it in the browser (a
  notification says why when that fails). A press checks what it was drawn on against what the
  bar follows at the press, and opens nothing when they differ: the Agent items the session
  (terminal, record or rollout, machine, and the pid that read it: one session resumed under a new
  pid is another) a read of this visit found without failing, and the program
  Herdr names (its key with the agent's `app`: Herdr gives every program its table doesn't list
  the one key `program`), kind of agent and foreground pid that read saw still
  the terminal's (else nothing opens and the agent is read at once, or as soon as a read already
  going ends, another program in the terminal since the draw included; a read of another program
  than the terminal's now is never drawn, and is due at once), the Git items
  the repository the widget found for the focused folder, the pull request its address. Every visit
  after the copy's first has the widget let its folder go (`leave`), so whichever read comes next
  (the widget's catchUp, its poll or a `changed`) takes the folder up as one moved to: the
  repository and branches emptied, every read started before dropped however late it answers, the
  folder's repository found again. The Git items stay held, with no press, until a read started
  after that answers: back on a folder before the widget took the move up, a repository made
  inside the one before in the meantime is the one shown and pressed. Only git's "not a git
  repository" empties the Git Section; a machine that doesn't answer or a git that refuses is a
  failed read, drawn dim with its reason and no press.

### System popup

A popup (`openOverlay`, `kind: "popup"`) 620 wide and as tall as its header and rows, 330 with all four, its right edge on the pressed item's, 2px
above it (so 2px above the bar), kept inside the window's left and top edges. Herdr draws it zoom times that size in
window px while `at` stays window px, so the spot takes off the zoomed size
(`settings().zoom`): at zoom 0.9 the 558×297 popup still ends on the item and 2px above the bar.
The card's height is given in px, the one the popup was opened with, not `size_full()`: a popup
overlay is as tall as what it draws, so it reaches down to the bar. `popover` background, text 12.8px.

- **Header**, 36px, 14px side padding, a line under it: `This Mac` semibold, then the RAM in
  `muted` (`48 GB`) once a System read has found it, with the Memory item turned off too. At the
  right end, while the pointer is on a chart's bar, that bar: `CPU {n}% · {n} seconds ago`.
- **Rows**, one per System item the bar draws, in its order, a `border` line between them, 14px
  from the popup's sides: CPU and memory 82px tall, memory pressure and disk 65px. An item turned
  off has no row, and the popup opens that much shorter. It keeps that height while open: rows
  turned on elsewhere meanwhile scroll.
- **A row's left**, 162px: the title semibold (`CPU`, `Memory`, `Memory pressure`, `Disk`); 5px
  under it the value at 17px semibold in the bar's font (`<n>%`, `<n.n> GB`, the level `normal`,
  `warning` or `critical`, `<n>%`), in the warning color when the bar's item has one, the memory's
  followed by `/ {total} GB` in `muted`; for CPU and memory, a bar 6px tall of that value's share.
- **A row's right**, 24px on, the rest of the width:
  - CPU and memory: a chart 52px tall, a bar 15px wide per good read, 2px apart, the last 24,
    which fill the width; fewer gather at the right. Oldest at the left, each as tall as its share
    (at least 1px). The newest, the value shown, is in the accent or the warning color; the ones
    before it in the accent at 45%. A bar stands in a column as tall as the chart; the one under
    the pointer has a `hover` background and its bar at full strength. The spot is kept from the
    newest end, so as reads come the header follows the bar that moved there; a gap between two
    bars keeps the last one, and leaving the bars clears it. No tooltip.
  - Memory pressure: `Swap used`, at the right `{used} GB` and `/ {total} GB` in `muted`, and
    under them a bar of the swap's share, always in the accent: the level's color is the value's.
  - Disk: `{used} GB used`, at the right `{free} GB free`, each over its end of the bar under them,
    which is the share in use, in the value's warning color when it has one.
- **A dim row**, as the bar's item is: its value, chart and line at 50%, and under the right side
  why, at 11.5px and full strength: the failure in `ansi3`, or `Read {n} seconds ago` in `muted`,
  cut to one line with the whole in its tooltip. The chart is 32px tall over it, so nothing else
  moves. A failed one with no value shows `—`, with no bar, chart or line.
- Before anything is read: `Nothing read yet` in the middle, in `muted`.
- Esc, a press outside it, or a press on a System item while it is open closes it; the press
  that closes it opens nothing.

### Settings popup

A popup 620×430, placed as the System popup is, over the settings button pressed; for a right
press on the bar its right edge goes at the press instead (the bar is the element pressed), 2px
above the bar, kept inside the window's left edge. `popover` background, text 12.8px.

- **Header**, 36px, 14px side padding, a line under it: the sliders icon at 14px in `muted`,
  `Status bar` semibold, and at its right end `{on} of {total} on` in `muted`.
- **Note** under the header, one at most, 12px in `ansi3`, cut after two 16px lines with the whole
  text in its tooltip; a path in it has the home folder written `~`, in the tooltip it is in full.
  It says why the choices couldn't be read or saved: a `settings.json` that isn't one JSON object
  (`{file} isn't one JSON object, so every item shows as it does by default and only the account
  folders found are used. Fix or remove it to save your choices again.`) or whose `statusItems` isn't an object (`statusItems in {file} isn't an object
  of item names, so every item shows as it does by default. Fix or remove it to save your choices
  again.`), and a save that failed (`Couldn't save the choice: {err}`). A save that failed for
  what the file's own sentence says takes its place, its `{err}` naming the cause: `{file}
  isn't one JSON object, so it was left as it is: fix or remove it to save settings again.` or
  `statusItems in {file} isn't an object of item names, so the file was left as it is. Fix or
  remove it to save your choices again.` With two causes the save's comes first and the other
  follows it after ` · `, on a line of its own in the tooltip.
- **Items**, 12px padding above and below, a column per Section with a 1px `border` line between
  them, not scrolling: the Sections the bar draws on this computer (`status-read.js`
  `sectionsOn`: those of `DRAWN_SECTIONS` whose reader runs on the platform `window()` reports) in
  the bar's order. On macOS that is all three, the Git column 238px and the others sharing the
  rest, and the header counts all fourteen items (`14 of 14 on`); on any other OS the System
  Section is left out, the two columns are as wide, and it counts `10 of 10 on`. A Section is its
  name semibold (`Agent`, `Git`, `System`) over a 26px row per item of it in the table: a 14px
  checkbox drawn as the Commit panel's, 8px, the item's name (`Model`, `Context`, `Cache`,
  `Tokens`, `Usage limits`, `Version`; `Branch`, `Ahead and behind`, `Operation in progress`,
  `Pull request`; `CPU`, `Memory`, `Memory pressure`, `Disk`), `hover` under the pointer. The
  file's other keys and the saved choices of items not listed stay in the file, and a press on a
  row keeps them. A press on the row or its checkbox turns the item on or off. A row whose reader
  says why it hides an item that is on shows that reason at 11.5px in `muted` under the name, two
  16px lines at most, whole in its tooltip. Only the Pull request row has one, from the pull
  request read of the bar that drew last (`view-status-bar.js` `latestGitStates`, `status-pr.js`
  `prReason`), taken as the popup opens: `Install gh, the GitHub CLI`, `Sign in to gh (gh auth
  login)`, `No signed-in gh account can read it · {repo}`, `The branch's remote isn't on GitHub`,
  `No pull request · {branch}`, `HEAD is detached: no branch to find a pull request from`.
- **Account folders**, under the items with a line over it, the rest of the popup's height. Its
  44px header: `Account folders` semibold, `Where session records are found on this computer` at
  11.5px in `muted` (tooltip `In a space of another machine, the folders are found on that
  machine.`), and at the right end the button `Add Folder…`, which opens the system's folder
  picker (its button `Add`). Under it one note at most, 11.5px in `ansi3`, cut, written and
  put together as the one under the header: a folder refused (`Not added · no session records · {path}`, tooltip `{path} holds
  no session records (sessions/ or projects/), so it wasn't added.`; `Not added · already in the
  list · {other}`, tooltip `{path} is the same folder as {other}, which is in the list
  already.`), the picker failing (`Couldn't open the folder picker: {detail}`), a save that failed,
  and values of the file left out (`accountFolders in {file} isn't an object, so only the account
  folders found are used.`, `{count} values under accountFolders in {file} aren't folder paths and
  are left out.`); a change over an `accountFolders` that isn't an object has `accountFolders in
  {file} isn't an object, so the file was left as it is. Fix or remove it to save the account
  folders again.` in place of the first. Then the list, which scrolls alone with a scrollbar laid
  over it (a plain `overflow_y_scroll()` area and `Scrollbar.vertical` of its id): the popup keeps
  the 430px it opened with, so a long list ends cut at its bottom edge and the bar shows there is
  more. A 26px row per folder the list read gave (`agent-accounts.js` `listFolders`): the
  checkbox; its path with the home folder written `~`, cut at its start when too long, in full in
  its tooltip; at 11.5px in `muted` its agent's name from the agent reader table (88px) and
  `added` for one you added, or `no records` for one you added that holds none or is gone from disk
  (62px); and for a folder you added an × button (18px, tooltip `Remove from List Only · {path}`). In place of
  rows: `Looking for account folders…`, `No account folders found` or `Couldn't list the agent
  account folders: {detail}`. A press on a row or its checkbox removes the folder or puts it back;
  the list is read again as the popup opens and after each change, and a folder just added is
  scrolled into sight.

### Agent popup

A popup 560×470, placed as the System popup is, over the Agent item pressed. `popover`
background, text 12.8px. It opens on `Accounts` from the usage limits item, on `This session`
from any other Agent item; opened on `Accounts`, its first tick runs that tab's reads as a press on
the tab does.

- **Header**, 36px, 14px side padding, a line under it: the agent's icon at 14px (as the model
  item's), the model and effort semibold, the agent and its version in `muted`, and at its
  right end the session's tokens and money in the bar's font: the summary's once this popup has
  read one, and on `This session` the one an earlier popup kept, which that tab draws under it;
  else the bar's. `Today` and `Accounts` don't read the summary again, so a kept one, which may
  be far behind, isn't drawn there.
- **Tabs**, 30px, a line under it: `This session`, `Today`, `Accounts`, each a 22px box
  with 8px side padding and 5px corners, the first label lined up with the header's text; the
  shown one in `foreground` on the `selected` background, the others in `muted`, on `hover`
  with `foreground` text under the pointer; no line under any tab, and every tab the same box
  whichever is shown, so no label moves; announced as a tab list and tabs, the shown one
  selected; all of them at half opacity, not pressable and announced as disabled when node can't run on this computer
  (`Node.js not found: the Agent popup runs node from the PATH`).
- **Keys** (the popup's `on_key_down`, compared by `keystroke`, so ←/→ with a modifier are
  another key and do nothing): ← and → show the tab before and after the one shown, passing over
  a tab that is off and stopping at the first and the last (no wrapping), through the same
  `pick` a press uses. On a tab that draws bars (This session's rows that have bars, Today's
  days; not a line, a skeleton, Accounts or a chart of none), ↓ walks the chart: the bar lit
  (under the pointer), or else the newest bar of the first row, lights up exactly as under the pointer (the band behind its column, the row
  under the chart reading it out), and a 1px `accent` frame with 2px corners is laid over the
  walked row's bars (`absolute`, so nothing moves). While walking, ←/→ move one bar and stop at
  the ends, Home/End go to the first and the last, ↑/↓ to the same column of This session's other
  row, and ↑ from the first row ends the walk (the pointer's bar, if any, lit again) and ←/→ move the tabs
  again. A tab change, or a draw of the tab without bars, ends it too: the next summary lights
  nothing without the pointer. The bar lit is the one of the input that came last: the pointer onto
  a bar lights it, the one the keys lit too, so ending the walk leaves it lit; a key moves from the
  bar lit and lights where it lands. The pointer leaving the chart lights the keys' bar again (none
  when not walking): ←/→ go one bar from there, Home/End to that row's first and last. The frame
  is on the row of the bar lit. A new summary of fewer bars drops a pointer's bar it no longer has
  (the keys' bar shows, and stays lit when the bars grow again with the pointer not moved), keeps
  the row walked and brings the keys' bar into it; a row left without bars hands the walk to the
  first row left. Each chart's circled `i` tooltip ends with the keys
  (`↓: read the bars by keyboard · ←/→: move · ↑: back to the tabs`, none on a chart without bars; This
  session with two rows of bars ends it with `↑/↓: other row · ↑ on the first row: back to the tabs`; ko
  `↓: 키보드로 막대 보기 · ←/→: 옮기기 · ↑: 탭으로 돌아가기`, `↑/↓: 다른 줄 · 첫 줄에서 ↑: 탭으로 돌아가기`). Tab isn't
  used: it doesn't reach a popup's `on_key_down` (`docs/herdr-mod-platform.md`). Esc is Herdr's `overlay.close` and closes the
  popup, walking or not. Accounts doesn't scroll by keys: no handle call sets a scroll position.
- **A line alone** in the middle, in `muted`, while a tab has nothing to draw: why
  (`No session record for this agent`, `This tab doesn't read {name} records`
  (ko `이 탭은 {name} 기록을 읽지 않습니다`) for an agent the agent reader table doesn't read and
  for Codex in a space of another machine, `{name}` Herdr's name for it, `The session has no
  record yet`, for omp before it writes one `No record for this session yet: it starts with the
  first message`, for omp run with `--no-session` `This {name} session keeps no record
  (--no-session), so there is nothing to sum up` (ko `이 {name} 세션은 --no-session 옵션으로 실행해 요약할 기록이 없습니다`), for omp under
  another profile `This {name} session runs under the
  profile {profile}, whose records this tab doesn't find` (ko `이 {name} 세션은 {profile} 프로필로 실행 중입니다. 이 탭에서는 해당 프로필의 기록을
  찾지 않습니다`), for omp whose standard input is a file or a pipe `{name} reads its
  input from a file or a pipe, so nothing in this terminal tells which record is its own` (ko `{name} 실행 시 파일이나 파이프로
  입력을 받아 이 터미널 정보만으로는 이 세션의 기록을 구분할 수 없습니다`), for OpenCode beside another in its folder `{count}
  {name} sessions run in this folder: their records hold no terminal, so this tab doesn't guess
  which is this one` (ko `이 폴더에서 {name} 세션 {count}개가 실행 중입니다. 기록에 터미널 정보가 없어 이 탭에서는 세션을 임의로 고르지 않습니다`), with several
  forks of the session `--fork` names `{count} sessions were
  forked from the same session since {name} started, so this tab doesn't guess which is this one` (ko `{name} 실행 이후 같은
  세션에서 포크한 세션이 {count}개입니다. 이 탭에서는 그중 하나를 임의로 고르지 않습니다`), without `sqlite3` `sqlite3 isn't found, so this tab can't
  read
  the {name} database` (ko `sqlite3를 찾지 못해 이 탭이 {name} 데이터베이스를 읽지 못합니다`), with `--server` or
  `run --worktree` `{name} runs with {flag}, so its session is kept outside this computer's database or
  this folder, and this tab doesn't guess which it is` (ko `{flag} 옵션으로 실행한 {name} 세션은 이 컴퓨터의 데이터베이스 밖이나 이 폴더 밖에
  저장됩니다. 이 탭에서는 세션을 임의로 고르지 않습니다`), for a new session `run --archived` makes
  `{name} runs with --archived, so its new session is archived from the start, and this tab doesn't
  guess which it is` (ko `--archived 옵션으로 실행한 {name}의 새 세션은 처음부터 보관 상태입니다. 이 탭에서는 세션을 임의로 고르지 않습니다`), a failure).
- **Before a tab's first answer**, when no earlier popup left what the tab may show (a summary
  of the same session; sums for the same folders and day): the tab's parts at their sizes as still blocks
  in `border` (8px bars in the text rows, 20px blocks for the context and the cache, the new tokens'
  band and the cache reads, the chart's two rows and the two lists' cards of 3 rows on This session; the line, the
  days' chart and the two lists' titles and cards of 6 rows on Today; on Accounts the limits' title line, one account's card with its first line and 2 window rows (bar included), then the sums' title line and the models' card with its heading row and 3 model rows), each
  part as tall as the part it stands for, so nothing moves when the answer comes (on This session,
  a summary with 3 rows in each list);
  no pulse, and no words: the tab's first row is an 8px bar too.
- **Spacing** on every tab: 10px between blocks, 4px under a block's title, 2px between a list's rows. A line a tab
  doesn't have takes no place: the height left over gathers at the bottom.
- **Past times** on every tab, by the local day they fall on as of the draw: `21:26` today,
  `yesterday 21:26`, `2 days ago 21:26`, `3 days ago 21:26` (`어제 21:26`, `그제 21:26`,
  `3일 전 21:26`); never a month or a day of the month.
- **This session**, 14px side padding, every value in tokens; amounts at API list prices only in
  tooltips (a circled `i` marks words with one). The header stays as on every tab. Blocks, top to
  bottom:
  - After a failed rerun over a kept summary, first, at 11.5px in `ansi3` with a 6px dot:
    `Reading again failed · showing the last summary` (`다시 읽기 실패 · 마지막 요약 표시`), the
    reason in its tooltip.
  - Two halves side by side, 14px between them and as wide as the two lists' at the bottom
    (`HALF_W`), the right one with a 1px `border` line at its left. `Context`, with at its right in
    `muted` `about {tokens} to compaction` (`압축까지 약 {tokens}`), or for a Claude Code model
    that may be compacted while idle (`windowOf`'s `idleFrom`), from that context on, with an
    hour's cache and until 55 minutes after the last request, `compacts in {tokens} or 55m idle`
    (`{tokens} 더 쓰거나 55분 쉬면 압축`), the tooltip saying it is an estimate; under it the context the
    last request sent at 17px semibold in the bar's font, `/ {window}` in `muted` and a 6px bar of
    its share in `accent` with a 2px `foreground` mark at the compaction point. The window and the
    point are the summary's, of its last request's model (`readSummary`): for Claude Code by the
    model and the model asked for (`[1m]`), as the Status bar reads them; a Codex rollout's window
    as it names it, none when it names none; else `window unknown` with no bar; no point gives
    `compaction point unknown`, a context not known yet `unknown`. A Claude Code
    session compacted after its last request (`justCompacted`) shows `Compacted {time}` (`{time}
    압축됨`) alone in the tokens' place, the tokens from before it in the tooltip, until the next
    request. `Prompt cache`, with `input hits {percent}%` at its right (read ÷
    (input + both cache writes + read)); under it `Kept (est.)` in `ansi2` with `· about {n} min
    left`, `Expired (est.)` in `ansi3`, or `Whether it's kept: unknown` in `muted` when no
    lifetime is known (every agent but Claude Code). Kept means the lifetime the last request asked
    for (5 minutes or 1 hour) hasn't passed since it, by the Status bar's rule read from the
    summary (`ttl`, `cacheFrom`): the lifetime its request line set, timed from the request's
    start, else the lifetime the response names, timed from its own time; a record that names
    none is unknown. A session on another machine is timed by this computer's clock: its start
    moves by how far the helper's clock was from this computer's when the answer came. Its tooltip: the
    lifetime assumed and, when that request's terms have a list price (not fast mode; US-only at
    its rate), what writing the context again would cost for the cache write alone.
    The tab draws again when the minutes left change.
  - `New tokens` and their sum at 17px semibold in `accent`: cache writes, output and input,
    without the cache's reads; an 8px band of the three (cache write `accent`, output `ansi2`,
    input `ansi3`) and under it, at the small size, a dot, a short name (`Write`, `Output`,
    `Input`; `쓰기`, `출력`, `입력`) and tokens for each, spread over the half with equal room between
    them. In the other half, right under `Prompt cache` and with the same line and gaps,
    `Cache read` with its tokens at 17px and `{percent}% of all` (`전체의 {percent}%`). The
    tooltips hold the amounts by kind. A kind the record doesn't name (cache writes in a Codex
    rollout that writes no `cache_write_input_tokens`) reads `–` in `muted` with a hollow dot
    and no share of the band, the tooltip naming it `not recorded` (`기록 없음`) with no amount;
    its chart row keeps its place with no bars and `unrecorded` (`기록 없음`) for the scale, and
    its list says the record doesn't name it; never 0. A kind the requests read don't name but the
    session's totals hold (an OpenCode session whose tokens are all its sub-agents' so far), or
    that only a sub-agent's request names, a zero too, counts in the band and the reads; the chart
    and the lists stay unrecorded.
  - The chart's head: `Main thread: {n} requests` (`본 대화 요청 {n}회`), `largest of every {n}`
    (`{n}건씩 묶어 최댓값`) when a column holds more than one, an `i` whose tooltip says each row
    has its own scale, the average and the last hour's amount; `sub-agents {tokens} apart` in
    `muted` when any (the sub-agents, their requests and amount in its tooltip); at the right an 8px `ansi5`
    square and `{n} compactions` when a column is marked (the last compaction's sizes in its
    tooltip). Two rows of 34px, `Cache write` and `Output`, each with its name and `max {tokens}`
    in an 80px column at the left and one bar per run of requests (at most 60), 1px apart, as tall
    as the largest request of that kind in the run, on the row's own largest; `accent` and `ansi2`,
    a column whose largest came right after a compaction in `ansi5`. Each bar stands in a column
    as tall as its row: under the pointer the column takes the `hover` background and the row
    under the bars reads it out, `{time} · {kind} {tokens} tokens` with `· after a compaction`;
    off the bars it holds the first request's time, `request order` and the last one's.
  - Two lists side by side, each a title with `top 3` and a card of up to 3 rows of 18px: the time
    in `muted` at the small size in a 118px column, then for `Cache write` why it wrote, short
    enough for what the time and the tokens leave of the card, at the small size (`compacted` /
    `압축 직후` in `ansi5`, `cold (est.)` / `재작성 추정` for a request the helper marks `cold` (it started past the known lifetime of the request before, from that one's start; never when that lifetime isn't known),
    `1st request` / `첫 요청`, else `added` / `새 내용`) and for `Output` a bar of its share of
    the first row, and the tokens at the right. Each row's tooltip has the reason in full (cache
    writes), saying only what the record shows (`Written to the cache by this session's first
    request`, `New context written to the cache`), the tokens in full, the whole request and its amount. No request numbers. A list
    with no rows says `No request wrote to the cache`, or `Not in this agent's record` (`이
    에이전트 기록에 없음`) with the title's tooltip saying the record doesn't name these tokens.
  Everything fits the body with the failure line and 3 rows in each list, in both languages. A Codex
  session of this computer has the same parts from its whole rollout (no list price for Codex
  models): a request a `token_usage_record`, before the first one a `token_count` whose running
  totals grew (totals that drop start again and count no request); its cache's state `unknown`
  (Codex records no cache lifetime), no `cold (est.)`, no sub-agents (each writes a rollout
  of its own, not read), and `Couldn't sum up the session: {detail}` when the rollout, compressed
  to `.jsonl.zst`, can't be read (a `node` without zstd).
- **Today**, every amount in tokens (`1.2M tok`, ko `토큰 1.2M`): a note at 11.5px in `ansi3` after a
  6px dot while the index is behind (`Indexing the agents' records: {percent}% · {left} left`) or
  failed (`Showing the last index. {reason}`), after `Some records couldn't be read` (ko `일부 기록을
  읽지 못함`) when the index skipped or couldn't read records: that comes first, as the line is cut
  at its end and a reason can be long. Its tooltip has the failure in full and the counts. Then a
  20px line: `Today` semibold, today's tokens at 17px semibold in `accent`, a 13px circled `i`; at
  the right `7-day average` (ko `직전 7일 평균`) in `muted` and its tokens (the days before today, at
  most 7, a day with nothing counting as zero; fewer when the index is younger, the label saying
  how many; none for an index of today alone). With no tokens today the value reads `No use` (ko
  `사용 없음`, in `foreground`) only when the index is whole, every record was read and the last run
  succeeded; else `Not known yet` (ko `사용량 미확인`, in `muted`): a zero isn't stated as a fact.
  Today's tooltip: `This computer's Claude Code and Codex records` (the agents of the account
  folders), then today's dollars, `{cost} at API list prices`, with `{tokens} tokens without a list
  price left out` when some had none, or `{tokens} tokens without a list price` alone. The
  average's tooltip: `Yesterday {tokens} · days without use count as zero`. Under the line a bar a
  day for the last 30 days, from the day the index began (or the first day it counts, when
  earlier), oldest first, 44px tall, 2px apart, in `accent` as tall as their share of the tallest
  day's tokens (at least 1px), today's whole and the others at 45% opacity; a day with no tokens is
  a blank, no bar. Each stands in a column as tall as the chart that takes the `hover` background
  under the pointer. Under them at 11.5px in `muted` the first day's word and a circled `i`
  (tooltip `A blank day had no use`, or `A blank day had no use in the records read` unless the
  index is whole, every record was read and the last run succeeded, then `Amounts are at API list
  prices`) at the left and `today` at the right, or the day under the
  pointer read out (`3 days ago · 9M tok · $12.30`, `yesterday · 3.6M tok · $1.20 + 3.4M tokens
  without a list price`); today's reads the head line's value, `today · Not known yet` rather than
  a zero. The days, today's tokens and the lists count every session but those of
  a Claude Code folder off the list; the lists only those with tokens today. Then, 10px under, `Projects` and `Sessions` side by side,
  14px apart: each a semibold title with `Top {n}` (ko `상위 {n}개`) at 11.5px in `muted` (tooltip
  `{n} of {total} projects used today`, or `Projects used today: {total}` when all show), then 8px
  under it a card (1px `border`, 8px corners, 11px by 6px inside) of up to 6 rows of 36px: the
  name, the tokens in the mono font at the right, the row on `selected` under the pointer. A
  project's name is its folder's last two parts, the first in `muted` (`work/``app`); a
  session's its folder's last part, `Codex` after it at 11.5px in `muted` for a Codex session, and
  `started {time}` (the past time, `yesterday 21:26`) under it only when another row has the same
  name. A row's tooltip: the folder in full (the home as `~`) as far as the index keeps it, its
  first 400 characters (two folders alike that far are one project), then for a project `{n} sessions` (`1 session`),
  for a session the agent and `started {time}`, then its tokens and dollars as today's. Both lists
  come in the index's order: most tokens first, then dollars. Without a row in either, the lists
  don't show.
- **The header's total** has a tooltip saying its money is at API list prices, in the words of the
  Status bar's tokens tooltip (`{cost} at API list prices`, `API 정가 환산 {cost}`): every sum of
  money in the popup is. A Codex session's header has no money, so Today's tooltip says it too.
- **Accounts**: the same note; then the limits and the sums, 16px apart, each under its title
  with its cards 8px under it.
  - **The limits' title**, `Limits left` (ko `남은 한도`) semibold with a 13px circled `i` in `muted`
    beside it. The title says the rows' shares are what is left, so no row repeats `left`. The
    title's tooltip: `Left as of each account's reading · projected at its average pace until then`
    (ko `계정마다 마지막으로 확인한 시점에 남은 한도입니다. 그때까지의 평균 사용 속도로 예측합니다.`). With the `about` in a forecast's words, it says the
    forecasts are estimates.
  - **An account's card**, 7px apart: a 1px `border` with 8px corners, 6px × 11px inside. Its first
    line, 20px, 9px gaps: the agent's icon in a 16px box, the account's name semibold, cut short
    (`~/.claude`, `~/.codex`, `Another account`; ko `다른 계정`), how
    long ago the values were fetched in 11.5px `muted` only when that is longer than the Status bar
    calls stale (`LIMITS_STALE_MS`, 30 minutes; `2 days ago`, ko `2일 전`, by the Status bar's rule
    in words), a warning that is never left out, and the plan at the right end in a pill (1px
    `muted` border, 10px corners, 11.5px). The line's tooltip says it in full: `{agent} · {account}
    · {plan} plan · as of {age} ago` (ko `… · {plan} 플랜 · {age} 전 기준`). No email. Then, 4px under
    it, a 20px row a window, and when this popup's last read failed the reason in `muted`: alone
    when there are no values, else under the values read before, so they don't pass for a new read;
    the reason whole in its tooltip, as a long folder in it pushes the rest past the card's edge.
    No card for a Claude Code folder the list no longer has, nor for sessions of no known account.
    `Another account` (a Codex account id no folder's `auth.json` holds) has a card from the limits
    its records carry until that record is older than the longest limit window (`OTHER_CARD_MS`,
    7 days: every value on it has reset since); the tab is drawn again the moment it goes, and its
    tokens still count in the sums and in Today.
  - **The agent's icon**: Herdr's for the agent's program, the program table entry whose key is
    the agent's kind (`knownAgents()`'s `Program.icon`; asked once a popup, when Accounts first
    shows, as it checks the shell agents start in, and kept for the next popup): a one-color glyph in
    `ansi5` as the header's, a picture as it is. Until Herdr answers, or when it gives none or
    fails, the model item's robot in `muted`. The sums' rows draw the same icon.
  - **A window's row**, 12px gaps: its name in a 48px column, cut short (`Weekly` for `7d`,
    `5-hour`; ko `주간`, `5시간`; a model's own limit by the model's name, `Fable`); a 6px bar in
    `border` filling the room left, filled by the share left (full when none is used); the share left
    right-aligned in a 39px column in the code font, 100 less the whole percent used (`leftPercent`
    in `status-face.js`, `0%` from 99.5% used), as the Status bar shows the same window; `runs out in about {time}` (ko `약 {time} 뒤 소진`) in `ansi3` when the
    forecast says so; and the reset right-aligned in a 92px column in 11.5px `muted`, by the local
    day it falls on: `today 06:56`, `tomorrow 06:56`, a weekday from 2 to 6 days ahead (`Wed 06:56`),
    later the date (`Dec 28 06:56`); ko `오늘 06:56`, `내일 06:56`, `수 06:56`, `12월 28일 06:56`;
    nothing without a reset time. The share and its bar are `accent`, `ansi3` from 25% left, `ansi1`
    from 10% left, through `limitTone`, the Status bar's marks; the Status bar item takes the color of its window with the least left, so it can differ from this row's. The days are counted as the Status bar's
    limits tooltip counts them, whose words stay its own (a bare time today, no weekday): in its
    sentence a bare time reads as today's, while here the rows' times stand in one column, so each
    names its day. The row's tooltip: `{window} {percent}% left · resets {time} · {forecast}` (ko
    `{window} {percent}% 남음 · {time} 초기화 · {forecast}`), `{window}` in full for a model's own limit
    (`Fable Weekly`, ko `Fable 주간`), the reset and the forecast left out when there are none.
  - **A model's own limit** (Claude Code): an entry of `cachedUsageUtilization.utilization.limits`
    with `kind` `weekly_scoped`, a `scope.model.display_name` and a numeric `percent`, its
    `resets_at` read as a window's; a row right after the 7-day window. Without that list, or for
    an entry of another shape, that row is left out and the rest shows; the Status bar's limits item
    doesn't show them.
  - **The forecast** goes at the pace up to the reading: the window starts at its reset less its
    length (from its id, `5h`, `7d`), `e` is the time from that start to when the share was read
    (`fetchedAt`), and at the same pace all of the limit is used at start + `e` ÷ share. After the
    reset: `about {n}% left at reset` (ko `초기화 때 약 {n}% 남음`, `n` = 100 less share × length ÷ `e`
    as a rounded percent);
    before the reset and after now: `runs out in about {time}` (ko `약 {time} 뒤 소진`, the time as
    `{d}d {h}h` from a day, `{h}h {m}m` from an hour, else `{m}m`, ko `{d}일 {h}시간`, minutes rounded
    up); before now: `may have run out by now` (ko `이미 소진됐을 수 있음`). Only running out shows in
    the row; every forecast is in its tooltip. None for a value read before 10% of the window had
    gone, without a reset time, at 100% used, past the reset, or for an id of another shape.
  - **Past its reset** the value read is of a window that ended: `—` for the share and `reset` (ko
    `초기화됨`) for the time, the name too in `muted`, and no groove where the bar goes, only its
    room: an empty groove is a window with nothing left (`0%` in `ansi1`), and a past window must
    not read as one. The tooltip `{window} · {percent}% left before the reset · use since the reset
    unknown` (ko `… · 초기화 전 {percent}% 남음 · 초기화 이후 사용량 미확인`).
  - **Drawn again by the clock**: a card changes with no read, when a row's forecast's time to run
    out passes (it turns `may have run out by now`), when its reset passes, at this computer's
    local midnight while a row shows a reset time (`tomorrow 06:56` turns `today 06:56`; the
    mod's midnight, whatever day the index helper is on), and when its values first become older
    than `LIMITS_STALE_MS` (the age shows). The one-second tick draws the tab again once the first
    of those among the cards drawn has passed, once, a read going on or not; that draw sets the
    next, also after a clock set back.
  - **The sums' title**, `Usage on this computer` (ko `이 컴퓨터의 사용량`) semibold.
    Then one table of tokens by agent and model, in a card as an account's: a 26px heading row,
    `Model` (ko `모델`) semibold, then `Today`, `7 days`, `30 days`, `All` in `muted` in 82px cells,
    right-aligned, 8px apart. No money, in the table or in a tooltip. It counts every session the
    index holds, whatever its account: a Claude Code folder the list no longer has, a Codex account
    no folder holds and sessions of no known account too. A 26px row per agent and model name: the
    agent's icon, then the model's name as the Status bar's model item writes it (`Opus 5.5`), an id
    that name doesn't know as it is (`gpt-6.3-astra`); ids of one name (`claude-opus-5-5`,
    `claude-opus-5-5-20261120`, `claude-opus-5-5[1m]`) are one row, two agents' models are two
    rows. Rows by tokens in the last 30 days, most first, then by all. After them, an agent's
    together in the agent reader table's order: `Other models` (ko `그 밖의 모델`), the agent's
    models with no tokens in the last 30 days and the names the index summed past `MODEL_ROWS` (40),
    or the least used of those when the whole summary, the accounts' limits with it, is still too
    long for the helper's answer (`OUTPUT_MAX`) with each row naming one id; its tooltip names the
    models unused in 30 days and only counts those the summary left unnamed (`Claude Code · Sonnet 4.5, Haiku 4.5 and 3 more`, ko `… 외 3개`); and
    `Unknown model` (ko `모델 미상`), tokens of records that name no model (a Codex count before the first line
    naming its model: a `turn_context`, or the `thread_settings_applied` a sub-agent's rollout
    writes first), and tokens counted without a model (before the index counted by model, or
    by an older Workbench) whose records weren't read again yet or are gone since, its tooltip
    `Tokens of records that name no model, or counted without one (before the index counted by
    model, or by an older Workbench) from records not read again yet or gone since: deleted,
    rewritten or unreadable` (ko `기록에 모델 이름이 없는 토큰입니다. 모델별로 집계하기 전이나 옛 Workbench에서 센 토큰도, 그 기록을 아직 다시 읽지 않았거나 기록이
    지워지거나 바뀌거나 읽을 수 없으면 여기에 넣습니다.`). A model
    row's tooltip says the agent and its ids (`Claude Code · claude-opus-5-5, claude-opus-5-5-20261120`).
    While the agent has no icon (Herdr hasn't answered, or gave none) the robot is the same for
    every agent, so the name starts with the agent's short name (`Claude · Unknown model`, `Codex ·
    Unknown model`). The cells are tokens on one line (cut short, never wrapped), `–` for none;
    tokens as `950`, `121K`, `1.2M`, `9.2B`, `1.5T`, as on the Status bar, with one decimal from `M`
    and the next unit where a fourth digit would come.
  - **Under the table**, in 11.5px `muted`: `Counted since {date} · with records left from {since}`
    (ko `{date} 집계 시작 · {since}부터 남은 기록 포함`, dates as `Dec 9`, ko `12월 9일`; the start alone
    when no record from before it was found; both are the index helper's local dates, compared and
    written as they are, as node may run in another time zone), with `– no use recorded` (ko `– 기록 없음`) at the right
    end when a cell shows `–`; then a line each when they apply: the compressed records skipped, the
    files that couldn't be read.
  - The limits, the sums and the notes scroll when they are taller than the tab, with a scrollbar
    over them at the popup's right edge: the overlay keeps the height it opened with.
- Esc, a press outside it, or a press on an Agent item while it is open closes it; the press
  that closes it opens nothing.

## How it behaves

Agent statuses aren't shown anywhere. Nothing moves on its own except spinners, the
Progress bar, and the Status bar's values with the System popup and the Agent popup that follow them.

### Where git runs

Both panels follow the focused pane's folder, else the space's folder. A space on
another machine runs every git command on that machine. A panel opened with
`props.folder` (and `props.on`) stays on that folder instead. While a tab Workbench
opened has the focus (a Diff, Compare, History or Update Info tab, a Commit panel or
Log tab opened with `props.folder`, or a Diff kept beside a pane), the side panels follow
that repository (and machine); back on a terminal, they follow its folder again. An open
Diff popup changes nothing: they follow what had the focus under it.

A peek (a sub-agent clicked in the sidebar, or a terminal address Cmd-clicked: Herdr's
dialog over 0.8 of the window, its terminal holding the keyboard) moves nothing: the Log
panel, the Commit panel, the Files panel and the VCS widget keep the folder they showed,
and read nothing while it is open. Their 10 s reads, folder watches and other screens'
changes wait, and so does a read that waited for one before it to end; a read already
under way goes on, with what its answer leads to, and so do the reads a press before the
peek asked for (a commit picked). The Commit list's next batch waits too, until the list
is drawn after the peek, and graph options another screen saved meanwhile are taken at
once, the reads they ask for made once it closes. A screen started under the peek
takes its folder up within 1 s of the close and reads it then. The
hold lasts while the peek's terminal holds the keyboard: its terminal search (Cmd-F) takes
the keyboard to the search field, and Herdr then names the pane under it, so reads go on
meanwhile (in the same place). A screen that put one off reads once
within 1 s of the peek closing (or with the first read asked before then, which then reads
nothing apart), and one that put nothing off reads nothing then. A Log tab or Commit panel
opened with `props.folder` holds its reads the same way. A screen started under a peek with
no place kept for it (after a reload, in another space) waits with no folder until it
closes. A layout terminal block clicked into is no peek (the panels follow it), and
other overlays (Workbench's own dialogs, other mods') change nothing: Herdr tells a mod of
none. Known limit: a terminal holding the keyboard in a window another mod opened with a
layout is told the same as a peek, so the screens hold then too.

While nobody can see the window (`window().visible` false: minimized, hidden, wholly covered, on
another Space, its display asleep), the 10 s reads and folder watches of the Log panel and its
toolbar widget, the Commit panel, the Files panel and the VCS widget read nothing. Within 1 s of
the window showing again, a screen that left something unread reads once. What is asked for
still reads unseen: a screen's first read, a folder moved to, a command, another screen's
write, a dialog or a button. A window Herdr tells nothing of counts as showing.

### Language

- The words follow the computer the window is on, also for a space on another machine:
  Korean when its first preferred language starts with `ko` (`ko`, `ko-KR`,
  `ko_KR.UTF-8`), English for anything else or an empty list. macOS: the system's
  preferred languages. Linux: the first set of `LC_ALL`, `LC_MESSAGES`, `LANG`. Windows:
  the display language (PowerShell's `(Get-UICulture).Name`, such as `ko-KR`); an empty
  answer there is not known (not checked on a real Windows machine). There is no switch
  in the mod.
- The language last read is kept in Herdr's shared state, so a screen opened later
  starts in it at once. A screen starts in that (English the very first time), reads
  the system's again, and changes over when it differs. When one screen reads another
  language than the one kept, every open screen follows it.
- An answer that can't be read is not English. Right after Herdr starts there may be no
  window to ask about yet, and the command can fail: the screen then keeps its language
  and asks again after 1, 3 and 10 seconds.
- After changing the system language, open screens follow it at the next start of
  Herdr, or sooner when a screen that reads the system starts (a Diff tab, for one).
- A dialog or popup menu opens in the language of the screen that opened it, from its
  first frame. A screen opened with `props.lang` (`"en"` or `"ko"`) stays in that
  language (a way to see the English screens on a Korean computer).
- Times and dates follow it too: `방금 전`, `25분 전`, `오늘 오후 2:30`,
  `어제 오후 11:06`, `26. 11. 9. 오전 9:05` (English as in the Commit list).
- git's own words (hooks, `fatal: …`, refusals) show as git wrote them.

### Keys and buttons

- **Changes** button (Herdr's tab bar): shows and hides the Commit panel.
- **`cmd-k`**: opens the Commit panel when the side panel is hidden or shows Files, and
  gives its list the keyboard. Pressing it again leaves it open.
- **Git** button (right of Changes, macOS only), **`cmd-shift-g`**, the Commit panel's
  Git Log button (only where the Git button isn't) and the Git panel's Hide: show and hide
  the Git panel, with the tab in front as it was. Drag its top
  edge to resize it (120 to 900px); Herdr keeps the height and the tab in front.
- **`Log`** and **`Console`** in the Git panel's tab line bring that tab to the front.
  Show Git Log in the VCS Operations popup shows the Git panel with the Log panel in front;
  Git Console there and an error strip's View in Console with the console in front, at its
  end. In a layout without the Git panel those two open or pick the space's Console tab.
- **`cmd-shift-v`**: the VCS Operations popup, opened by the Commit panel when it shows,
  else by the Log panel; nothing when neither shows. Behind the console the Log panel
  doesn't show: with `Console` in front and no Commit panel, pick `Log` or open the
  Commit panel first. In it 1–9 and 0 run the numbered items, ↑ ↓ and Enter pick, Esc
  closes.
- **`cmd-shift-n`**: the New Worktree dialog on the repository of the focused space,
  Source branch the current branch: what `cmd-shift-v` → New Worktree… opens, from the
  same panel, and nothing when neither panel shows. After Create the space opens and the
  dialog closes at once; then, for a space on this computer, the enabled Herdr plugins with a
  `worktree.created` command for this system in Herdr's `plugins.json` run in the
  background, all at once, each for up to 5 minutes; a space on another machine opens with no
  plugin run.
- **New Worktree for a pull request** (`openPrWorktree`, the PR's Open as Worktree…): the same
  dialog, open at once with `Fetching '<remote>/<branch>'…` under a Source branch that has no ▾
  and can't be changed, New branch and Create off. Then, with no local branch of the PR's
  branch name, New branch is on with that name and `The new branch tracks '<remote>/<branch>', the
  pull request's branch.` under it; another name, or New branch off, takes the line and the upstream away.
  With a local one, Source branch is that branch, New branch is off, and `Your '<branch>' is <n>
  ahead of and <n> behind '<remote>/<branch>'. It stays where it is.` shows when they differ (only
  the side that isn't 0). When that local branch has an upstream that isn't the pull request's branch, a
  `⚠` line in `ansi3` says `Your '<branch>' tracks '<upstream>', which isn't the pull request's branch.`
  while New branch is off; Create stays on. A branch that can't be had leaves Create off for good, with the reason:
  `The remote '<remote>' has no branch '<branch>'.`, `The remote '<remote>' is no longer <owner>/<repo>, so
  nothing was fetched.` (its address, read right before the fetch), git's words for any other failed fetch, or
  `'<remote>/<branch>' isn't among the repository's branches, so there is nothing to open.`. Esc
  closes it while it fetches; the fetch ends and nothing opens. A local branch gone by the time Create
  runs makes nothing (`There is no local branch '<branch>' any more, so no worktree was made.`), in
  every New Worktree dialog.
- In the Commit list, Shift-click picks a range, Cmd-click adds or takes off one,
  Cmd-Shift-click adds a range; ← goes to the child commit and → to the parent.
- In the Files panel, Cmd-click on a file (Ctrl-click on Windows and Linux) opens it as a
  kept tab of an editor pane.
- **`cmd-s`** in an editor pane saves the file shown, as its `저장` does (`ctrl-s` on Windows
  and Linux); with nothing to save it does nothing. A file tab closes by its `×` or its
  right-click menu.
- **`cmd-w`** is Herdr's in every layout and every pane, an editor pane included, and closes
  the whole Herdr tab. In an editor pane with an `editor` prop (one Workbench opened from
  Files, the file popup or a link), unsaved text already written as a draft within the draft
  limit (400,000 UTF-16 code units, an emoji counting two; 1 MiB as a draft file) stays on
  disk. The write at the close has Herdr's 250 ms, so the last seconds of typing can be lost.
  The text comes back only when the closed pane's file is opened in another such pane, as the
  `되살리기` band, never by itself. An editor pane opened with only `file` in its props has
  no key (`editor-start.js` `editorKeyOf`): it neither writes drafts nor offers one.
- `cmd-k`, `cmd-shift-g`, `cmd-shift-v` and `cmd-shift-n` work only while the `workbench` layout shows:
  they are installed for that layout (`keys.json` `layout:workbench`). `cmd-s` works in an
  editor pane in any layout. F2 is Herdr's (renaming a tab) and doesn't rename a branch.

### Commit panel

- **Reads**: when the folder changes on disk (this computer only; for a linked worktree
  also its own git folder: HEAD, the index, an operation's state files), every 10 s, on
  Refresh, when the focused folder changes, and when another screen reports a change to
  this repository (none of these under a peek, and the first two not while the window is
  unseen: Where git runs). A folder moved to shows at once (as left, or the skeleton) and is read
  at once too. One moved to within 500 ms of the move before is read once it has stayed the
  focused one 500 ms: switching spaces or tabs quickly reads the first folder and the last, none
  of those between (the first one's answer is dropped), and what would read meanwhile waits for that read. A change on disk is read at once and again 1 s later: a terminal's
  `git merge` or `checkout` writes many files, and the watch may wake at the first and
  miss the rest. While the working tree keeps changing (a dev server's cache, a log file,
  `npm install`, ignored by git or not), it is read once a second, the last time after the
  last change: a change shows at most 1 s later than in a quiet folder. What is written inside
  `.git` that moves no ref, HEAD, index or operation (objects, locks, git's own daemon) makes
  no read; an edit of `.git/info/exclude` or the config shows with the 10 s read. A read that finds
  what the panel shows already doesn't redraw the window. A read asked for during a read, or while any screen writes to this
  repository, runs once that ends (when the write lets go of the repository, without
  waiting for its report). A read of another folder doesn't wait for the read going, and
  no read waits for one that started 80 s ago and hasn't ended. A failed read keeps the
  list and shows git's words.
- **Moving to another repository** (the focused pane's folder changes) shows that
  repository at once, also while this panel's own write still runs on the one before:
  the write goes on there, and the write error strip of the repository before goes away.
  A press that writes at once (Commit, Commit and Push…, cmd-enter, Commit and Rebase…,
  Skip, Abort before its question, the Stash tab's Apply and Pop) in the moment after a move, while the panel still
  draws the repository before, writes nothing: the panel reads where it is now and draws
  that, and the next press writes there.
- **Coming back to a folder** shown before: its files, checks, folding and place in the
  list show as they were left from the first frame there, without the skeleton (a group
  folded there never shows its files for a moment), and the read that follows puts them
  right (files gone since then leave the checks). A commit that succeeds
  while the panel shows another repository clears the checks kept for its own. The
  panel keeps this for the 8 folders it last left; a folder not among them starts with
  the skeleton and nothing checked.
- **A detached HEAD** shows its warning line for as long as it lasts; Commit stays one
  press (no second confirmation).
- **Click** a row: selects it. **Double-click**: a file opens its Diff popup, a group or
  folder folds. The arrow folds; the checkbox checks.
- **Checkboxes** start off. A group or folder checks all its files, or unchecks all when
  every one is checked; it shows all / some / none. Checked files stay checked across
  reads while they are still listed.
- **Keys** (after a click in the list, or once `cmd-k`, Commit in the VCS widget or the VCS
  Operations popup, or Fixup… / Squash Into… opened the panel; not the Changes button):
  ↑ ↓ move, ← folds (or goes to the parent), →
  unfolds (or goes to the first child), Space checks, Enter opens the Diff popup or folds.
  Tab puts the keyboard in the commit message (not while a Fixup target, which has no
  message box, is set); Shift-Tab in the message comes back to the list.
- **Right-click** a row: selects it and opens its menu.
- **View Options**: the menu toggles Group By: Directory. The choice is kept.
- **Expand All / Collapse All**: every group (the Last commit group too) and every folder.
- **Rollback…**: opens the Rollback dialog with the selected file, or every file under
  the selected folder, checked; with nothing in Changes selected (a row of the Last
  commit group included), every file. Disabled when Changes is empty or a write runs.
- **Last commit group**: turning Amend on reads the commit HEAD is on and shows its
  files at the bottom, unfolded; turning it off drops the group at once. Every read
  while Amend is on asks where HEAD is and reads the files again only when it moved (a
  commit, an amend, a checkout, another screen's write). A commit or an amend that
  succeeds turns Amend off and the group goes; turned on again, it shows the new commit.
  Moving to another repository turns Amend off, and the group goes with it. Its rows are
  never checked and never rolled back: Space does nothing on them. Double-click, Enter,
  Show Diff and the row menu's Show Diff on one of its files open that commit's Diff popup
  (`<parent> → <commit>`, as Commit details opens it, a renamed file against its old
  path); on its group row or a folder they fold. A commit with no parent lists every
  file as added; a merge lists what it brought in against its first parent. When
  reading the last commit fails, git's words show in the read strip.
- **Rollback notice**: shows when a rollback this panel ran recorded a snapshot and
  rolled back a file. `N` is the files sent to roll back less the ones skipped; when
  every file was skipped there is no notice, only the error strip naming them
  (`rollbackNotice` in `git-rollback.js`). **Restore…** opens the Restore
  dialog with that snapshot selected. The notice goes on `x`, when this panel starts its
  next write, when any copy's write on that repository ends (its `changed`; the
  rollback's own doesn't count), when events went unseen (the bus's `changed` without a
  root), and when the panel moves to another folder; it isn't drawn while the panel
  shows another repository.
- **Restore Rolled-Back Changes…**: opens the Restore dialog with the newest snapshot
  selected. It is on even when nothing was ever rolled back (the dialog says so), so the
  panel doesn't ask git about snapshots on every read.
- **Show Diff**: the selected file's Diff popup.
- **Commit** (or `cmd-enter` in the message box): commits exactly the checked files as
  they are on disk now, whatever git has staged; everything else staged stays staged.
  Unversioned files are committed too. Hooks run. While it runs the panel reads
  nothing on that repository and starts no other write anywhere. Success: the message
  and checks clear and the list reads again. Failure: the message and checks stay, git's
  output shows under the form. When the panel has moved to another repository by the
  time the commit ends, what it shows there (checks, selection, message, Amend) stays
  as it is: a success clears the kept message of the repository committed to, and a
  failure shows in the error strip with that repository's folder name in front.
- **Amend**: off while the repository has no commit. Turning it on keeps the message
  box's text aside and puts the last commit's message in its place (unless something is
  typed before git answers) and, if any remote branch has that commit, shows the
  force-push warning. Turning it off again, Fixup… / Squash Into…, or the panel moving to
  another repository (which turns it off) puts the kept text back (the moved-away
  repository keeps it as its draft). After an Amend commit the box is empty. With Amend
  on, Commit works with nothing checked (only the message changes).
- **Commit and Push…**: commits; only if that worked, opens the Push dialog (also when the
  panel has moved to another repository meanwhile: the dialog names the branch and where
  it goes).
- **Dialogs' writes**: the Push and Rollback dialogs this panel opened ask it to run
  their push or rollback; it runs them as its own writes (see "One git write at a time").
- The message is kept per repository: moving to another repository puts it away and
  brings back that one's.

### Files panel

- **What it shows**: the focused pane's folder (else the space's), on the space's
  machine. Folders open one by one: the top folder and each unfolded folder are read,
  at most 500 entries per folder and 5,000 in all; past that the note shows, and the
  entries kept are the first the system listed, then sorted. Folding a folder drops
  what was read inside it. An unfolded folder not read yet shows the `Loading…` row,
  which the keys skip; one whose read failed or that is gone shows nothing under it.
  A folder that exists but can't be listed or entered (no read or no execute
  permission) is an error, not an empty folder: `<folder> can't be read: no permission.`
  in the states' place for the top folder, in the error strip for an unfolded one.
- **Reads**: when the folder changes on disk (this computer only), every 10 s (also
  while the panel is hidden, neither under a peek nor while the window is unseen: Where git runs), and when the focused folder changes: at once,
  or once the folder has stayed the focused one 500 ms when it was moved to within 500 ms of the
  move before (a folder passed through quickly is never read), with a search still typed. A read asked for during a read runs once
  that ends. A folder that keeps changing is read as in the Commit panel: at the first
  change, then once a second, the last time after the last change, and what is written inside
  its `.git` that moves nothing shown makes no read. A read that finds what the panel shows
  already doesn't redraw the window. A folder unfolded while a read runs keeps what its
  own read found: the read's result is merged with it, not put over it. Coming back to
  a folder shows its unfolded folders as they were left. For the
  8 folders last left the tree itself (its entries, git marks and place) shows at once too,
  without the skeleton, and the read that follows puts it right; an older folder shows
  the skeleton until its read lands, then its unfolded folders as they were.
- **git marks** come from one `git status` of the repository the folder is in; outside a
  repository there are none. When the panel's folder is itself inside an untracked or
  an ignored folder, git names only that folder, and every path in the panel takes its
  mark (added in `ansi2` with `A` and the folder dot, or ignored and dim); a nearer
  folder's or file's own mark wins. The first look at a folder waits 100 ms for them once its
  folders are read: later than that the tree shows without them, and they color it when they
  come. A read again keeps the marks shown until the new ones are in. A failed git read keeps the marks shown and says
  nothing (the Commit panel shows git's words); only a folder that can't be read shows
  an error. No read writes anything under `.git`.
- **Click** a folder: folds or unfolds it (Cmd-click too). Click a file or a search
  result: the preview tab of the editor pane in the focused pane's tab, else its file popup
  (below); the tree stays as it is. A double-click opens it as a kept tab, or keeps the
  preview tab it opened (files-tree.js `pressOf`). **Cmd-click** (Ctrl-click on Windows and
  Linux: there the Windows key is no click key) a file or a result: a kept tab of that editor
  pane, else of a new editor pane right of the focused pane; with the focus on no pane (a
  layout block's terminal), it opens the popup, which then has no Keep Beside. While this
  panel's popup is open a second press does nothing (the popup the first click opened
  stays, and a second press landing beside the popup does not close it: file-popup.js
  `render`, diff-popup.js `strayPress`); when the first click only closed a popup, the second opens the file's. The panel
  knows its popup closed from the popup itself (shared state `workbench.file-popup-closed`,
  matched by overlay id).
- **Keys** (after a click on a row or in the search box): ↑ ↓ move, → unfolds (or goes
  to the first child), ← folds (or goes to the parent), Enter folds a folder or opens a
  file, Esc ends the search. While the search box has the keyboard and is
  empty, only ↑ ↓ go to the tree. On the results: ↑ ↓ move, Enter opens the file as a click does
  (the box's Enter and the panel's for one press open it once); Esc on that popup gives the
  search box the keyboard back.
- **Search**: typing part of a path (any case) shows the matching files under the
  folder: files whose name holds the text first, then those matching only through their
  folders, each by path, at most 200. Inside a repository it looks through the tracked
  files and the new ones not ignored (not those deleted from disk, not submodules),
  tracked files by path first and the new ones after them, so a cut keeps the tracked
  files; outside one, through the folder's
  files (no `.git`, not following folder links). Either way the first 20,000, with the
  note when there were more. The list is read when a search starts and again when the
  folder changes while one is typed. A refresh while searching (the folder changing on
  disk, the 10 s timer) reads it again at most once per 10 s, keeping the results
  shown until the new list is in, so a file made while searching shows within about
  10 to 20 s and the results don't blink; a failed read again keeps the old list. The
  first result is chosen, so Enter opens it. Emptying the box brings the tree back.
- **Right-click** a row or a result: selects it and opens its menu (Popup menus); a
  right-click on the space below the rows opens the panel's folder's. The menu acts on the row
  it opened on, even when the panel has moved to another folder since. **Open in Right Split**
  (only while a pane has the focus) opens the file where Cmd-click does; **Open in
  New Tab** in a new tab's editor pane. **Compare with Same Repository Version** (and the file popup's Show Diff) opens the file's Diff popup
  against HEAD, as the Commit panel opens a working file. **Copy Path** puts the absolute path on the clipboard
  (with `\` when the folder is written with `\` only). **Copy Relative Path** puts the
  path from the repository root with `/`, or from the panel's folder outside a
  repository. **Reveal in Finder** runs `open -R` on the file or folder, **Open in Associated
  Application** `open` or `xdg-open` on the file.
- **New File…, New Directory…, Rename…, Duplicate…** open the name dialog (on a folder row,
  New File… and New Directory… make the entry inside it; on a file, beside it). OK runs the
  operation on the files' machine, on this computer or another machine, and never writes over
  anything: a name already taken (a broken link too) is refused under the field and nothing
  changes. A rename that only changes the case of the name goes through on a disk that ignores
  case. Once done the dialog closes and the panel reads that folder again, opens the folders down
  to the new entry and selects it; for another machine's folder that is its only refresh
  before the 10 s timer. Rename… doesn't move an editor tab showing the file: the tab keeps the
  old path, as for a file deleted on disk. A new file isn't added to git.
- **Copy and Paste** (a macOS window, a space on this computer) use the Mac's file clipboard,
  Finder's (`adapters/out/file-clipboard.js`, `osascript -l JavaScript` with AppKit's
  `NSPasteboard`). Copy puts the row's file or folder there as a file URL, reads the clipboard
  back, and writes once more when it doesn't hold the written paths, in order and nothing else
  (compared in NFC, as the paths come back in NFD; a write that answers yes has been seen to
  keep only the first file); a second miss is a
  notification `Only <held> of <written> files reached the clipboard. Copy again.` A menu with
  Paste opens with it off and turns it on once the clipboard is read and holds file URLs (ui.js
  `openMenu`'s `live`); text on the clipboard leaves it off. Paste reads the clipboard again
  and copies its files with `file-ops.js` `copyInto` into the folder row, beside the file row,
  or into the panel's folder below the rows: a taken name gets the next free one (`name 2.ext`),
  a folder into itself or a folder inside it is refused with nothing copied, the folders
  compared as entries on disk (`[ -ef ]` up from the target), so a link, another Unicode form
  or case, or the `/System/Volumes/Data` path doesn't get past.
  The copies made, even before a failure, send `files-changed` for the first, which the panel
  selects. A failure is a notification titled Copy or Paste. No Cut.
- **Move to Trash…** (a macOS window, a space on this computer) asks first. Move to Trash or
  Enter moves the entry with `/usr/bin/trash -s`, then the panel reads the folder again. An
  Enter held down (`is_held`) does nothing: the one that picked the menu item, still down,
  repeats into the dialog once it has the focus, so the move needs a new press;
  Cancel or Esc closes it with nothing moved, and while the move runs no key or button
  does anything. Nothing deletes for good. A failure keeps the dialog open: `trash` missing
  (before macOS 15), the entry gone, no permission (`trash`'s `Code=4` and `Code=513`), or
  its own words.
- **Show History** sets the Log panel's Path filter to the file (from the repository root),
  its name as it is, spaces at either end included (a typed Path value is trimmed; this one
  is not), replacing one typed there, and brings the Git panel's Log tab forward. When that Log panel
  shows another repository, it still comes forward, a notification says `The Log panel is
  showing another repository`, and its filter stays as it was.

### File popup and Revision file tab

- **File popup** from the Files panel: as a cmd-click's (File popup under the editor pane's
  sections), and it follows the file's git mark: when the folder watch on the panel's
  folder reports the file or a change under the repository's `.git` (this computer only)
  and every 10 s, while drawn. Show Diff comes with a mark (a clean file changed) and goes
  with it (after a commit). **Show Diff** opens the file's Diff popup in its place (whose
  Keep Beside splits the pane the file popup had); **Keep Beside** and **Open in New Tab**
  move the file into an editor pane, a kept tab (the same words when the pane closed
  meanwhile, `Can't keep the file beside`); **×**, Esc and a click beside it close it. Once
  one of them has moved or closed it, a second click does nothing.
- **Revision file tab**: Open Repository Version in Commit details opens a commit's file in
  one, read only, read once. A tab Herdr kept from before with a file on disk (`compare-file`
  props with no `rev`) opens that file read only too and follows it: when the folder watch
  reports the file (this computer only) and every 10 s while drawn. Its `Open in Editor`
  opens the file as a kept tab in a new tab's editor pane (view-file.js `openInEditor`,
  editor-start.js `opensInEditor`), where it can be edited and saved. A file over 1 MiB,
  binary, unreadable or gone shows its notice. The copy opened just now takes the keyboard,
  once: a body made again later (the file grew past 400,000 characters, a notice went)
  takes it only when the one before had it.

### Log panel

- **Reads**: on Refresh and when the folder changes; after that only when a branch, tag
  or HEAD moved: the panel watches the repository's git folder (this computer; a change
  is checked at once and again 1 s later) and checks every 10 s (one `for-each-ref`, whose list
  comes back as one `hash-object` hash). While the panel is hidden, or behind
  the Git console in the Git panel (the same as hidden), it doesn't check, and a watch or
  another screen's change only marks it behind; a move to another folder is still read, as
  while hidden. Then one timer looks at the layout every second, all the while it stays
  hidden or behind (the 10 s check alone marks it, also one a write held off), and the panel
  catches up with one check within a second of being in front again. Under a peek or while the window is unseen it doesn't check either (Where git runs). After a commit, checkout, branch, delete,
  fetch or push it reads again without Refresh. While any screen writes to the repository it doesn't check; it
  catches up once the write lets go. Refresh and a move to another folder look for the
  repository again, also while a search is still going (on any space: the
  panel shows every space it follows): Refresh at once, a move at once too, or
  once the folder has stayed the focused one 500 ms when it was moved to within 500 ms of the
  move before (meanwhile it shows as left or, outside the repository shown, the
  columns with their skeletons and none of the folder left's commits; a folder passed
  through quickly is never read).
- **Failed reads**: when finding the repository or reading the branches, commits or
  Commit details fails, what was shown stays, git's words show in the error strip, and
  the next 10 s check reads again without Refresh (Refresh does too); the strip goes once
  a read works. A search for the repository that hasn't ended 80 s after it started is
  made again, and so is the read of a Branch tree or Commit list still showing the skeleton
  80 s after it was asked for. Once, 6 s after the panel (or a Log tab) starts, what is
  still unread is read again.
- **Moving to another repository** shows it at once, with a commit selected or while
  this panel's own write still runs on the one before (that write goes on there).
- **Coming back to a folder** shown before: the Branch tree (with its folding and place)
  and the Commit list (its first 1,000 commits, folded as they were, at the commit that
  was on top, or at the top when that one was further down) show at once, without the
  skeleton, with the commits picked there (those among the first 1,000) picked again, and
  the read that follows replaces them. The Branch tree comes back without its tags: they
  come with that read, and a tree left scrolled into its open Tags group scrolls back
  there when they come, unless its rows or its place changed meanwhile. Commit details
  shows what the list knows of them (subject, author, date) at once and reads their files
  and branches again once the folder is read. The branch limit is not
  kept. A folder remembered in the repository shown keeps what is shown instead. The
  Commit list is read afresh with its skeleton (the Branch tree still shows at once) when
  it was kept under a branch limit, or under other filters or graph and sort options than
  the ones now set: the commits picked are picked again when that read lands. It is read
  afresh too, with nothing picked kept, when it was read past its first 1,000 commits with
  No Merges on and merges were left out of it, or when its read hadn't landed or had
  failed on leaving. A Branch tree whose read hadn't landed or had failed shows its
  skeleton. The panel keeps this for the 4 folders it last left (in a repository with
  1,773 branches and 30,315 tags the Branch tree's part is 0.56 MB, 3.06 MB with the
  tags); a folder not among them starts with the skeleton.
- **Column widths**: drag the handles. The Commit list never goes below 360px. Widths
  are kept.
- **Branch tree**:
  - Click a branch (or HEAD): the Commit list shows only what it reaches; click it again
    to show everything. HEAD means the current branch (HEAD itself when detached). The
    Branch filter shows the same value, and setting the Branch filter marks that branch
    in the tree.
  - Click a group or folder: folds it. Typing in the filter shows matching names
    (anywhere in the name, any case) with everything unfolded.
  - Keys (after a click): ↑ ↓ PageUp PageDown Home End move the cursor, ← folds or goes up,
    → unfolds, Enter does what a click does.
  - Right-click: Checkout (disabled on the current branch), New Branch from '…'…, Delete
    (local, not current).
  - **Checkout**: a local branch switches. A remote branch `origin/x` switches to local
    `x` if it exists, else creates `x` tracking it. When local changes are in the way,
    git's refusal shows in the error strip; nothing is forced.
  - **New Branch…** (toolbar): starts at HEAD. From a row's menu: at that branch, even
    when a tag or a local branch has the same short name. If that branch is gone by the
    time Create runs, nothing is made and the error says so.
  - **Delete** (toolbar: the cursor row; menu: that row): a branch whose commits are all
    on another branch, a remote branch, a tag or HEAD is deleted at once (a pushed branch
    too). Otherwise the Delete Branch dialog says how many commits would be lost and
    deletes only on Delete. Remote branches and the current branch can't be deleted.
    Every Delete first records the branch in the repository (see "Deleted branches"
    under Built from); when that fails nothing is deleted and the error strip says
    `Branch '<name>' was not deleted: it couldn't be recorded to restore later.` and
    git's words. A branch checked out in another worktree of the repository opens the
    Delete Branch dialog instead, once, read before it opens (nothing written):
    `'<name>' is checked out in the worktree at <path>. Detach that worktree (its files stay
    as they are) and delete the branch?`, then, when the branch has commits no other branch
    or tag has, `N commits on '<name>' are on no other branch or tag. Deleted Branches can
    restore the branch for about 30 days.`. The one button is **Detach and Delete**: it runs
    `git update-ref --stdin` in that worktree, detaching HEAD at the same commit only while it
    still points at `refs/heads/<name>`, so its changed, staged and untracked files and a
    prepared commit message (`SQUASH_MSG` after `merge --squash`) stay; the worktree folder is never removed (Herdr's
    worktree removal does that). Refused in the error strip without the dialog, each with its
    reason: the branch checked out in more than one worktree; a worktree whose folder isn't
    there (`… the folder of the worktree at <path> isn't there.`), or is there but can't be
    entered (`… the worktree at <path> couldn't be read: ` and git's words); a folder whose git
    isn't that worktree on the branch (its common git folder or its HEAD differ); and one a
    Herdr terminal of the repository's machine is in (its own folder or its foreground
    process's, read after git has answered), naming the spaces to close first, or, for a
    terminal in no space, saying to end it or leave the folder. The mod closes no space. The
    main worktree and a locked one are detached like any other. On the button the panel that
    asked reads it all again under the write locks of both the repository and that worktree:
    the branch moved, another count of its own commits than the dialog showed, or a refusal
    that holds now changes nothing, with the reason in the strip. A merge, cherry-pick or
    revert in progress there changes nothing: `Nothing was deleted: a merge is in progress in
    the worktree at <path>. Finish or abort it first.`. Another git client switching the
    worktree to another branch just before the write changes nothing and says the branch moved;
    a commit on the branch just before the write changes nothing either and says
    `Nothing was deleted: branch '<name>' has N unmerged commits now.` (the branch is read once,
    before its commits are counted again, and the detach checks it is still at that commit). Terminals are looked at once more just before the
    write. A worktree whose git folder's path has a line break is refused, as an operation in
    progress there can't be read for sure: `Nothing was deleted: whether a merge, cherry-pick or
    revert is in progress in the worktree at <path> couldn't be read, as its git folder's path has
    a line break.`.
    git refusing to detach changes nothing and shows git's words:
    `Nothing was deleted: git couldn't detach the worktree at <path>: …`; a git older than 2.46
    says `Nothing was deleted: detaching the worktree at <path> needs git 2.46 or later.`.
    Then the Delete as above, recorded, without a second question, deleting the branch only
    while it is still at that same commit (`update-ref -d`, then its `branch.<name>` config):
    a commit on it after the detach keeps it, reported as below. A failed Delete is read
    again: the branch gone is a success; detached with the branch still there says so, with
    `changed`: `The worktree at <path> is on a detached HEAD now, but branch '<name>' was not
    deleted: … Check out branch '<name>' there again to put it back.`; either unreadable says
    `The worktree at <path> was detached, but whether branch '<name>' was deleted couldn't be
    read: …`. Once the worktree's lock is free its screens (a Push dialog on it) are told
    `changed` too, the branch deleted or not. The dialog sends back only the number of its
    question, never the path; a request with a number the panel doesn't have changes nothing.
    A failed answer leaves the dialog with Close only: the panel no longer holds the question. The VCS widget's Delete (in the Log panel, its own block,
    the Status bar or the Commit panel's Branches…) takes the same way; a failure shows in
    that screen's own strip or notification, and a success in the Log panel's Deleted-branch
    notice when that panel still shows the repository, or else a notification
    `Detached the worktree at <path> and deleted branch '<name>'.`, so either is seen after
    Esc closed the dialog.
  - **Deleted Branches…** (toolbar): opens the Deleted Branches dialog on this
    repository, owned by this panel.
  - **Deleted-branch notice**: every Delete that removes a branch (toolbar, menu, or the
    Delete Branch dialog) shows it, merged branches too, replacing the one before; the
    notice names the last one only. Cancel in the dialog, a Delete git refuses, and the first try
    on an unmerged branch (which opens the dialog) leave the notice as it was. Restoring
    the notice's branch from the Deleted Branches dialog removes the notice.
    **Restore** makes the branch again under the same name at the same commit, with the
    upstream it tracked (`branch.<name>.remote` and `.merge`), without checking it out;
    the notice then goes, every screen reads again and the branch is back in the tree.
    When a branch of that name exists by then, nothing changes and git's words
    (`reference already exists`) show in the error strip; the notice stays. The notice
    goes on `x` and when the panel moves to another repository (another folder of the
    same repository keeps it).
  - **Fetch** (here or in the Commit list's toolbar): all remotes, pruning remote
    branches that are gone. The button spins; then every screen reads again.
- **Commit list**:
  - All branches, remote branches, tags and HEAD, by commit date. 1,000 commits are read
    at first; scrolling near the end reads the next 1,000, and the graph carries on.
  - Read again over itself (refs moved: the 10 s check or the folder watch saw another
    refs' state, or a checkout, fetch or delete here), with No Merges and Collapse Linear
    Branches off, the list reads from the top as far as the rows drawn (the one in part at
    the bottom too) and 60 rows below them (where the next batch starts reading, so none
    starts right after it lands), the lowest commit picked and the Shift range's anchor,
    in whole batches of 1,000 and never further than the list was ever read in this view
    (rows drawn past the rows held, within that, are read at once: 950 to 980 drawn of
    1,000 held after 3,000 were read reads 2,000, so no next batch follows). The rows past
    that go; scrolling down reads them again as next batches. A list scrolled through 10,000
    commits and looked at from its top reads 1,000 again. When that answer is full and
    lacks a commit picked, the anchor or a row drawn (commits added on top pushed it down,
    or it is gone from history), or the person scrolled or picked further down while git
    answered, the list lets that answer go and reads once more from the top as far as it
    was ever read in this view (a read again that kept fewer rows doesn't lower that: a
    commit picked at row 999 is still a row after two reads again with a commit on top
    each); a commit picked still not there is no longer picked. While Go to Hash reads on
    looking for its commit, a read again reads as far as the list was read: the batches it
    looked through stay, and it goes on below them. A search taken over (another commit
    clicked, another search) keeps no depth, though its batch is still on its way. Both reads use the
    branch limit, filter and graph options the read began with. Under No Merges or Collapse
    Linear Branches, a read again reads as far as the list was read. The first read of
    another branch limit, filter or graph option reads as far as the view before was ever
    read: limited to main, read 3,000 deep, read again to 1,000, then the limit cleared, it
    reads 3,000, so a commit picked that other branches push down stays picked.
  - The first look at a repository, a branch or a filter is read twice at once: without
    tags (no tag labels, no commits that only a tag reaches), which shows as soon as it
    answers, and in full, which replaces it when it lands (a preview that answers
    after the full read is dropped). The Refresh button spins until then, and the next
    1,000 are read only after the full read. When the full read replaces a preview
    that was scrolled, the commit on top stays on top if it is among the commits the
    full read brought (1,000, or as many as the list held before), else the list stays
    at the same row number; a list at its top stays at the top; a selected commit that
    is not among them is no longer selected.
  - A list already on screen is read in full only, but where that is slow for its tags: the
    last full read here took over 300 ms and the one without tags less than half of that. Then
    both are read again, and the rows without tags show first if nobody loses anything by it:
    the list is at its top with one batch read, no search for a hash, next batch, fold,
    Non-Picked Commits or error is in play, and the answer holds every commit drawn or picked
    (looked at when the read starts and again when it answers). The tag labels shown stay on
    their commits, a deleted or moved tag's too, until the full read lands. When the full read
    fails, the rows read in full before come back, with git's words in the error strip.
  - When the next 1,000 can't be read, the rows read stay, git's words go in the error strip, and the
    next poll or the next scroll down reads that batch again (at the last row too, where
    the list can't move: each wheel step down is one more try, never two at once). A
    hash search that needs those commits reads it as well. Once it reads, by any of
    these, its error leaves the strip; another action's error stays.
  - Click a row: selects it and shows it in Commit details. Keys: ↑ ↓ PageUp PageDown
    Home End. Right-click: selects it and opens the commit menu. After a menu closes,
    the keys work again without another click.
  - **Sideways**: a sideways swipe, or Shift with the wheel, over the rows moves the
    graph part of every row together, as far as the widest row in view needs; the strip
    under it follows. Up and down scrolling into narrower history pulls it back within
    what those rows need. There is no key or drag for it.
  - **Copy Revision Number**: the full hash on the clipboard. **Checkout Revision**: a
    detached HEAD at that commit (the HEAD row then reads `HEAD (<hash>)`); local
    changes in the way open the Smart dialog, as a branch's checkout does. **New
    Branch…**: the New Branch dialog starting at that commit.
- **Search and filters** (git does the filtering, so commits not read yet are filtered
  too):
  - The search applies on **Enter**; emptying the box removes it at once. Text matches
    commit messages, as typed or as a regular expression (git's extended syntax), any
    case unless Match Case is on.
  - 7 to 64 hex digits on Enter jump to that commit (reading on until it is in the list)
    and select it. If there is none: `Commit <text> not found.`; if it is filtered out:
    `Commit <text> doesn't match the filters in use.`; if no branch or tag has it:
    `Commit <text> is not on any branch or tag.` (in the error strip). A newer search,
    filter change, click or repository drops a jump still running, so a slow one never
    changes the selection afterwards.
  - Branch: a click picks; ↑ ↓ move over the branches (the list follows), Enter picks
    the row they are on, or the first match when they are on none. The wheel scrolls
    the list to its last branch. Opened with a branch in force, that row is in view.
  - User: several people at once; a commit by any of them stays. Opening the popup reads
    the authors of every branch, remote branch and HEAD (not commits only a tag
    reaches), one row per name (after `.mailmap`) with all its emails, sorted by name
    ignoring case (code-unit order: `Óscar` and `김철수` come after `Z`). The input stays
    usable while they are read; the list read last for this repository (the last 8
    repositories are kept) shows at once and is replaced when the new read lands. Typing
    narrows the authors to those whose name or email holds the text, any case. A click,
    or ↑ ↓ then Enter, checks or unchecks a row and the Commit list reads again at once;
    the popup stays open. A checked author matches that exact name only (`Ann` doesn't
    match `Joann`; for case, see the User filter under Watch out). Enter with the arrows on no row adds the typed text as a value that
    matches part of a name or email, literally (a `contains` row; clicking it removes
    it), and empties the input; the popup stays open with the input focused. Typing
    takes the arrows off their row. `me` matches the configured email (`<email>`), else
    name, as part of the author. The button's `x` clears every one.
  - Date: the two presets, or typed days (a day means the
    whole day). Path: one file or folder from the repository root, literally (no
    wildcards).
  - The `x` beside a filter clears it; Clear all filters clears every one and the
    branch limit. Moving to another repository clears them all.
  - With a search, User, Date or Path filter in force the graph shows dots only (the
    commits in between are missing). A branch limit alone keeps the lines.
- **Commit details**: a commit whose files are read within 300 ms replaces the one shown
  in one step, with no skeleton; a slower one shows what the list knows, then the
  skeleton until its files and full message follow; the containing branches come last. Selecting fast through the
  list only ever shows the last one. Double-click or Enter on a file opens the Diff popup of
  that commit's change; a folder folds. Keys: ↑ ↓ ← → Enter. Right-click a file: Show Diff.
  The message area scrolls with the wheel to the end of the message, however long, and
  a newly selected commit starts at its top.

### Diff tab

- Double-click, Enter and Show Diff (menus and buttons) on a file in the Commit panel,
  Commit details, the Stash tab, a Compare tab, History, Update Info and the branch
  compare tab, and Show Diff in the Files panel (a row's or a search result's menu, and
  the File popup), open its Diff popup. In it: **Keep Beside** opens the diff in a
  pane right of the pane that had the focus when the popup opened (usually the terminal
  the panels follow), titled with the file's name, and closes the popup; **Open in New Tab** opens the Diff tab, named
  after the file, and closes the popup; **×**, Esc and a click beside the popup close it.
  With the focus on no pane (a layout block's terminal) there is no Keep Beside. When that
  pane closed meanwhile, Keep Beside leaves the popup open and posts
  `Can't keep the diff beside` / `The pane that had the focus when the diff opened is
  closed. Open in New Tab still works.` (Herdr's words instead when it refuses the split).
  The pane or tab is another copy: it reads the diff again and starts at the top. The
  popup takes the keyboard when it opens. Once Keep Beside, Open in New Tab or × has moved
  the diff or closed the popup, a second click (a double-click) does nothing: one tab or
  pane opens. A Keep Beside that left the popup open can be pressed again.
- These open a Diff tab directly: a double-click in the Restore dialog and the Rebasing
  Commits dialog, `Show Diff in a New Tab` in Commit details, `Show Diff in New Tab` in
  the Stash tab, and Show Changes to Parents on a merge commit (a tab per parent).
- While a Diff kept beside has the focus, the panels follow its repository, as for a tab.
- **From change to change**, in the popup, a pane and a tab, two compared revisions too: ↓ and ↑ in the
  header, F7 and ⇧F7, or ⌃⌥⇧↓ and ⌃⌥⇧↑ (the editor pane's). A change is one run of added and
  deleted lines; one `@@` can hold several. The diff opens at its top with the first change marked by the
  band. A press moves the band to the next change and scrolls so that its first line stands under
  3 lines of context, or not at all when the whole change is in view. After you scrolled the marked
  change out of view, the next press goes on from what is in view. When a working file is read
  again with other lines, the change nearest the same line number is marked and the scroll stays.
- **Marking as read**, on a working file's diff in all three places (none on a commit's or a comparison of
  two revisions): the header's check, `v`, or `ㅍ` on the same key of the Korean layout. The mark is of
  the version whose lines are shown (both sides' hashes and the mode, `git-diff.js` `version`), so a
  file changed between the read and the press is not read but changed. It goes off when the diff is
  read again as another version and on again when the file is put back. Off for a submodule, an
  untracked repository, and a file with no difference. A key held down marks nothing.
- **Past the last change** of a file not read yet, ↓ or F7 says it will mark it, and the next press
  marks it and goes to the first file after it in the list that isn't read (a changed one counts as
  not read), else to the next one; at the list's end, or in a pane or a tab, it stays. It goes where
  the line said. A read file, a diff cut short, ⇧F7 and the file keys mark nothing.
- **Read marks in the Commit panel** follow every copy (`read-marks` on the bus) and each status read.
  Its menu marks the files under the row, folded ones too, as they are at the press; how many
  couldn't be told (a submodule, a file nobody may read) is said in the write strip. A mark committed as it was
  read is over: the file's next change is unread. The marks stay through a stash and back, a branch
  change, a restart; they go 30 days after they were made. Included never changes with them.
- **From file to file**, in the popup only: ‹ and › or ⌃⇧← and ⌃⇧→ (Alt+Shift+← and
  Alt+Shift+→ on Windows and Linux) go through the list the popup was opened from, in its order,
  the files in folded folders too, and stop at its ends. The Commit panel's list is Merge
  Conflicts, Changes and Unversioned Files as one, folded groups too; from the Last commit group it
  is that group. Commit details, the Stash tab, the Compare Files, History, Update Info and branch compare tabs give
  the files they show. The Files panel, the File popup, an editor tab, Commit details' Compare
  with Local and Show Changes to Parents show one file: no ‹ ›. The list and its number stay as they
  were when the popup opened; a file committed meanwhile says it has no difference. Past 2,000
  files the popup goes through the 2,000 around the one opened, and the number still counts all.
- Pressing ↓ at the last change says so under the diff, and pressing it again goes to the next
  file's first change; ↑ at the first goes to the previous file's last. Scrolling or any other
  move takes the line away and the count starts over. A key held down goes through the changes
  and never on to another file.
- The file moved to shows at its first change, scrolled to the left end. The header changes at
  once; the body is empty, then after 150 ms the skeleton, until the file is read. The answer of a
  file left meanwhile is dropped. The list it was opened from selects the file and scrolls to
  it, checks, folds and focus as they were; a file in a folded folder leaves the selection.
  Keep Beside and Open in New Tab move the file shown.
- A working file is compared with HEAD; an unversioned file shows all added, a deleted
  one all removed. A commit's file is compared with the commit's first parent; a first
  commit shows all added. A file the commit renamed (opened from Commit details) is
  compared with the file it was under its old path, so only the changed lines show;
  renamed and nothing else, the body reads `Renamed only: contents are identical`.
- Keys (after a click; in the popup at once): ↑ ↓ one line, PageUp PageDown (and Space, Shift-Space) a page,
  Home End, ← → 8 columns sideways. Mouse wheel scrolls; a sideways swipe or
  shift-wheel scrolls sideways.
- A working file's tab follows the file. It reads again when the folder watch on the
  repository root reports the file, a folder above it, or the root's `.git` folder
  outside `objects` (this computer only); every 10 s; when another screen reports a
  change to its repository; and on Refresh. The watch and the 10 s timer only read a tab
  that was drawn since its last read: a tab behind another one reads once when it is
  shown again. A commit's tab reads once.

### Push dialog

- Lists the commits on HEAD that no branch of the target remote has (as of the last
  fetch or push), newest first, at most 1,000. Click a commit to see only its files;
  click the branch line to see all. Keys: ↑ ↓, Esc closes.
- The files are read as soon as the first list is in, even when a change reported meanwhile
  reads the list again (as one does right after Commit and Push…). A list read again reads
  the files again only when its commits differ. Files whose read failed or never answered
  are read again with the next list, or on a click of the selection shown. Once, 6 s after
  the dialog opens, the list or the files still unread are read again.
- Target: the branch's upstream; without one, `origin` and the same name, and the push
  sets the upstream.
- **Push** pushes exactly what the dialog shows, or nothing. The screen that opened the
  dialog (the Commit panel, the Log panel or the VCS widget) runs it: right before
  `git push` it reads the plan again, and when
  the branch, remote, target or newest commit differ from what the dialog shows, nothing
  is pushed, the dialog says what changed and shows the new plan. While it runs both
  buttons, × and Cancel do nothing. Success: every screen reads again and the dialog
  closes. Failure: git's output stays in the dialog and in the error strip of every
  Commit panel on the repository (the Log panel shows it in its own strip too, the VCS
  widget in a notification), the commit is already made, Push can be pressed again.
  git's output is what a pre-push hook printed (git leaves it on stdout), then git's
  own words.
- Esc closes the dialog even while it pushes (Herdr does that; the mod can't stop it).
  The push goes on in the screen that opened it: every screen reads again when it ends,
  and a failure shows in the Commit panel's error strip.
- When the screen that opened it doesn't take the request within 3 s (it closed),
  nothing is pushed and Push can be pressed again.
- **Force Push** is `--force-with-lease`: git refuses when someone pushed to the remote
  branch since your last fetch. Disabled when the branch or its target is `main` or
  `master`, and when there is nothing to push.
- A remote that asks for a user name, password or passphrase fails with git's message
  (for example `terminal prompts disabled`) instead of waiting.

### Rollback dialog

- **First a Rollback snapshot.** Before writing anything, Rollback records the files it
  is about to roll back, as they are on disk, in the repository (see "Rollback snapshots"
  under Built from). Paths it skips beforehand (flagged, something in the way) are not
  recorded. When the snapshot can't be made, nothing is rolled back and the error strip
  says `Nothing was rolled back: the rollback couldn't be recorded first.` and git's
  words. When every checked path is skipped, no snapshot is made.
- Only the checked files, only on Rollback. Modified and deleted files go back to HEAD,
  in the index and on disk. An added file that HEAD doesn't have is untracked, and its
  file deleted only with `Delete local copies of added files` on (git deletes it, so a
  file git doesn't track is never removed). Unversioned files are never touched.
- A deleted file comes back only where nothing is in its way. Whatever is at its path or
  at a folder above it (a folder, even an empty one, a file git doesn't track, a link, a
  file that isn't checked) stays as it is, under any spelling the disk takes as the same
  name (on macOS `A` and `a`, `Σ` and `ς`, `é` composed and decomposed). The path is named
  in the error strip and its staging is as before; the other checked files are still
  rolled back. A reason names what git has under the same spelling
  (`f: a folder is there now`, `a/b: a file git doesn't track is there at a`), and says
  `something else is there on disk` for the rest (`Σ/x: something else is there on disk`
  with a file `ς`).
- A checked file git is told not to watch (flagged `assume-unchanged` or `skip-worktree`
  in the index) is not rolled back, whatever its state, added files included: its staging
  and its flag stay as they are, and so does its file unless another checked name the
  disk takes as the same name is rolled back (`F` and `f` on macOS). The error strip
  says `f: git is told not to watch this file (assume-unchanged or skip-worktree); clear
  that flag to roll it back`. The other checked files are still rolled back. In a
  repository with `core.ignoreStat` on, git puts `assume-unchanged` on every file it
  stages, so most changed files there are skipped this way. If git can't say which files
  are flagged, nothing is rolled back and git's words show.
- A deleted file git can't confirm was written as HEAD has it (content, kind and
  executable bit) is skipped the same way, `git failed before it could check it` when a
  git call failed on the way. If its staging can't be put back either, its reason ends
  `; its index could not be put back as it was` and the error strip says so after git's
  words.
- The Commit panel that opened the dialog runs the rollback, as for Push: Esc closes
  the dialog even while it runs, the rollback goes on, and a failure also shows in the
  Commit panel's error strip. Not taken within 3 s: nothing is rolled back.
- Click selects, double-click folds, the arrow folds, the checkbox checks. Keys: ↑ ↓ ← →,
  Space. Esc, × and Close close it (not Close and × while it runs).
- Success: every screen reads again and the dialog closes. Failure: git's words stay,
  the files already rolled back stay rolled back, and the list reads again to show what
  is left.
- The footer names the way back: the files, and what was staged of them, come back with
  Restore Rolled-Back Changes….

### Restore dialog

- Opens with the snapshot asked for (the Rollback notice's) or the newest selected, and
  all its files checked. Selecting another snapshot checks all of its files and drops the
  last result. ↑ ↓ move between snapshots; Esc, × and Close close it (not Close and ×
  while it runs). A click on a file selects it, a double-click opens that file's change
  in the snapshot in a Diff tab (`<parent> → <snapshot>`, as a commit's file); a
  double-click or the arrow folds a folder; the checkboxes check.
- **Restore** brings back the checked files as they were right before the rollback: a
  modified file gets that content, a deleted one is deleted again, an added one comes
  back. Then what was staged of each restored file comes back too, so `git status` reads
  as it did right before the rollback: the index entry the snapshot recorded goes back,
  only where the index holds HEAD's entry now (none where HEAD lacks the path). A path
  staged otherwise since, or one that was in a conflict, keeps its index as it is now
  and is listed under `Restored without their staging:` with its reason; its file is
  restored all the same. A new file that was only announced with `git add -N` comes back
  announced the same way (not as an empty file staged). When git fails writing the
  index after the files are written (another git took the index in between), the files
  stay restored, the
  paths whose staging wasn't written are listed with `git failed before staging it`,
  and git's words end the result. A snapshot made before snapshots held the staging, or
  in a repository without a commit, leaves the index alone: an added file then comes
  back untracked. A file that had only its staging changed when it was rolled back (its
  working copy as HEAD had it) is in the list too, by what was staged (its Diff tab shows
  that staged change), and Restore stages it again without writing the file; for such a
  new file (staged, then deleted from disk) that only holds while nothing is at its path. A path
  is restored only when nothing changed it since: HEAD has the same version of it as
  when the rollback ran, the working tree matches HEAD there (for an added file: nothing
  at all is at the path, under any spelling the disk takes as the same name), and it
  isn't flagged `assume-unchanged` or `skip-worktree`. Others are left as they are, their
  index included, and listed with their reason. An added file that is still there under that very name,
  with the content and mode git would record for it (after line-ending conversion and
  filters), counts as restored and is left untouched: what a rollback with
  `Delete local copies of added files` off leaves behind.
- What "changed since" sees is the disk when Restore starts. Another program that edits
  a file between that check and the write (tens of ms to about 100 ms for a few files)
  has its edit overwritten; see Watch out.
- The Commit panel that opened the dialog runs it, as for Push and Rollback, under the
  name `Restoring…`; a skipped path or a failure also shows in that panel's error strip.
  Afterwards every screen reads again and the dialog stays open with the result.
- The snapshot stays after a Restore and can be used again; a Restore makes no snapshot.
- The list shows the 50 newest snapshots. A new rollback while the dialog is open adds
  one on top; the selection stays.

### New Branch and Delete Branch dialogs

- Each name typed is checked with git; Create waits for the answer for exactly that
  text. Enter in the input creates; Esc closes. The new branch tracks nothing. With
  Checkout branch on it is switched to; if switching is refused, no branch is left
  behind and git's words show.
- Delete Branch: Enter deletes, Esc cancels.
- The Log panel that opened them creates or deletes the branch, as for Push: while it
  runs Cancel and × do nothing, Esc still closes the dialog and the branch is still
  made or deleted, and a failure also shows in the Log panel's error strip. Not taken
  within 3 s: nothing happens.
- Both close after success and every screen reads again.

### Deleted Branches dialog

- Lists what the repository's record keeps (every worktree of it shows the same list):
  one row per name and hash, the newest delete first. A branch whose name is a local
  branch at that same commit now is left out (it is back already); one whose name is a
  local branch at another commit is shown but can't be checked.
- Click a row or its checkbox: checks or unchecks it. ↓ ↑ move the keyboard's row,
  Space checks it. The top row's checkbox checks every row that can be restored, or
  none when all are. Esc, × and Cancel close it (not × and Cancel while it runs).
- **Restore** makes each checked branch again under its name at its commit, with the
  upstream it tracked, without checking it out; a name taken meanwhile is left alone and
  listed, and one that fails doesn't stop the rest. A branch made again whose upstream
  can't be set (git can't write its config) stays, counts as restored and is listed
  under `Restored without their upstream:` with git's words. The Log panel that opened the dialog
  runs it under the name `Restoring branches…`: Esc closes the dialog even while it runs
  and the branches still come back, a failure also shows in the Log panel's error strip
  (with the sentence of how many came back when only some did), and when the panel
  doesn't take the request within 3 s nothing happens. Afterwards every screen reads
  again, and the dialog stays open with the result and reads its list again: restored
  branches leave it.
- It opens while another write runs on the repository (Restore stays off until that
  ends), and reads its list again when any screen reports a change there (a Delete adds
  a row).
- Kept: what git's reflog expiry keeps, about 30 days by default (see "Deleted
  branches" under Built from).

### Popup menus

↑ ↓ move (skipping disabled items), Enter picks, a click picks, Esc or a click beside
the menu closes it with nothing picked.

### Git operations

The rules and their reasons are in `docs/design.md` (section 4); what a person sees:

- **Stops and refusals.** An operation that stops on conflicts opens the Conflicts dialog
  from the screen that ran it, and a merge or rebase also notifies (`Merged <name> with
  conflicts`, `Rebase stopped due to conflicts`). Local changes in the way open the Smart
  dialog. Every other failure shows git's words in the error strip.
- **Notifications** (Herdr's `notify` through `ui.js` `notify`, which hides a URL's credentials; no buttons on them): `Revert successful` with the
  hash and subject; `Nothing to cherry-pick` / `Nothing to revert`; `Nothing to update`;
  `Local changes are kept in the stash` when a Smart operation stops; `Local changes came
  back with conflicts`; the history edits' results (`Commit Message Edited`, `Dropped N
  commits`, `Commits Squashed`, `Commit Undone`, `Fixed up commit <hash>`, `Changes
  Extracted`, `Rebased Successfully`) and `Rebase Stopped for Editing`. A cherry-pick that
  worked has no notification. A warning `Local changes came back unstaged` when a Smart
  operation (also a stopped one's cleanup, and Update Project) could bring the changes
  back only without their staging. `Patch applied with a 3-way merge. Its files are
  staged.` when a patch needed a 3-way merge and nothing conflicts; with conflicts the
  Conflicts dialog opens instead. `The remote <name> is defined, but fetching from it
  failed` with git's words when Define Remote added or changed the remote and only its
  Fetch from the remote failed: the dialog closes and the remote stays. After New Worktree
  for a space on this computer, once its space is open, a warning `Worktree setup failed:
  <plugin>` for each Herdr plugin whose `worktree.created` command exits non-zero (with its
  exit code and last lines, URL credentials as `***`; when that output reached exec's 8 MiB
  or its last line is over 4,096 characters, only that it was too long and cut), runs past 5
  minutes (saying that programs it started may still be running) or can't start, each as soon as that
  command ends, and one `Worktree setup didn't run` when Herdr's
  `plugins.json` can't be read or isn't a list of plugins, when this computer's environment
  can't be read, or on Windows; the worktree and its space stay.
- **Apply Patch's path.** `~` and `~/…` mean the home folder of the machine the patch is
  on; `~name` stays as typed. A patch over 1 MiB, counted in UTF-8 bytes, shows
  `Couldn't read <file>: the patch is larger than 1 MiB`. The checked files are always
  named to git; with more than 1,000 of them, or once their paths add up past 60,000 with
  each counted as six times its length plus 11 (about 10,000 characters of English
  names), they go in parts, and a part git refuses after others leaves those others
  applied.
- **Continue on a rebase with an edited message.** A pick stopped on conflicts keeps its
  author and author date; a commit stopped for editing is amended with the message (and
  what is staged). When more commits were made on top of that stop, git's own Continue
  runs and the edited message is not used.
- **Reading.** The Commit panel reads the operation in progress on every refresh; the
  VCS widget when it starts, when its folder changes, on a write to its repository, when
  its git folder shows a moved ref or HEAD, an operation's state files or the index
  (this computer only; at once and again 1 s later) and every 10 s while shown, none of
  these under a peek and the last two not while the window is unseen (Where git runs); the
  Conflicts dialog every 2 s, and beside a read that hasn't answered in 6 s (so one that
  opens as the operation stops fills in even if its first read gets no answer; an answer
  older than one shown is dropped), at most 2 reads at once: while 2 go unanswered, the
  polls and writes meanwhile make one read that starts once either ends; the Stash tab
  on writes in any worktree of the repository and every 10 s.
- **Remembered.** Update Project's method (the dialog opens every time), the Pull dialog's branch
  per repository, Drop Commits' Don't ask again, the graph and view options, Commit
  details' View Options, the Branch tree's settings, the console's Soft-Wrap, which Status items show and the account folders added and removed are app-wide (`workbench/settings.json`); favorites are in the
  repository's config; the Read marks are in `read-marks.json` beside the settings. A `settings.json` that isn't one JSON object is left as it is, and
  saving a setting fails with `ui.settingsUnreadable` until it is fixed or removed.
- **A remote that asks for a password** fails at once with `If the remote asks for a
  password or passphrase, set up a credential helper or an SSH agent: there is nowhere
  here to type one.` first, then git's words (pull, updates, push, Push Tag, fetch, and
  the fetch after defining a remote); nothing waits. A push gets it only when git could
  not reach or read the remote (exit 128); one the remote or a hook refused (exit 1:
  non-fast-forward, a stale lease, pre-push or pre-receive) shows git's words alone
  (`git-remote.js` cannotReach). The hint
  leads so it shows without scrolling the error box, the strip or a notification. Update
  Selected tries each remote once: a branch whose remote already failed fails the same
  way without another fetch, and the notification gives the hint once, on top.

### Status bar

The rules and their reasons are in `docs/design.md` (section 4, "Status bar").

- **When the System Section reads.** On macOS only, on this computer (never a space's machine): one `exec`
  of the four commands (Programs, under Built from). A 0 ms timer after the bar starts reads
  the settings file, and the first read of any Section starts once that file read answers, so
  an item turned off runs no command; one still unanswered 6 s after the start, before any
  answer, is dropped and made again once. When the settings file has answered neither its read
  nor the one made again at 6 s, the bar stops waiting 12 s after the start and reads by the
  choices it has (every item on, unless another copy read the file); the late answer is still
  taken. Then a 5 s timer asks whether to read: 5 s after the last read asked
  while the window is in front (`window().active`), 30 s while it is behind other windows,
  each less 1 s for a timer that rings early; never while the window isn't visible (hidden or
  minimized), while every System item is off, or while the read going is younger than 30 s. A
  read that goes longer is dropped, and its late answer is not used. The `exec` itself gives
  up after 10 s. A read the host refuses (past its limit of outstanding tasks) counts as none
  going: the next tick reads; so does the pull request's. A tick that doesn't read draws again
  while the window shows and a value on the bar changes with time (`status-read.js` `ages`: a
  System or Agent value shown or stale, or an Agent value drawn dim after a failed read, as the
  cache's idle time and the limits' age count from now), so a value turns dim at 65 s and its
  age goes on; with none (the Git Section alone, every such item off) it draws nothing.
- **Items turned off aren't read.** No Section reads before this copy has read the choices (or
  stopped waiting for them at 12 s): the System and Agent reads wait in the tick, the VCS widget
  is `quiet` and its held read is made from a 0 ms timer once they are read, and gh waits for
  `choicesRead`. With the Pull request item off no gh runs; with every Git item off the bar's VCS
  widget reads no git (a held read is made once an item is on again).
- **When the Git Section reads.** The bar's own VCS widget reads as the widget block does
  (`readHeads` without tags, `readOperation`, the favorites; on the space's machine): from a 0 ms
  timer after the bar starts, again once at 6 s if still unanswered, every 10 s (`POLL`), when
  the folder followed changes (at once, or once it has stayed), on `changed` for its repository, and when
  the watch on the git folder (this computer only) sees a ref, HEAD or an operation change.
  Never while the window isn't visible or while every Git item is off; a read held back then is
  made once that ends. The bar's Git states go to `latestGitStates` on every draw.
- **When the pull request reads.** From the bar's 5 s timer, and from a 0 ms timer set by
  `render` when the folder, the repository's root or the branch changes (`prKey`); then every
  60 s (`PR_MS`, less 1 s for a timer that rings early). Only while the window is visible, the
  Pull request item is on and this copy has read the choices; one read at a time, given up after
  2 minutes (`PR_STUCK_MS`) with its late answer dropped. A read: the branch and the remote it
  tracks with git on the space's machine, then gh on this computer: the pull request list, then
  the chosen one's check runs and commit status together. Only the first page of check runs is read
  (`per_page=100`): when GitHub counts more and none of those 100 failed, the checks are unknown
  (`ci` null), never passed or running, also when every run passed. A pull request is taken only at the repository's own
  address, its owner and name compared in lower case as GitHub's names ignore case. Every gh call
  names `--hostname github.com`, so a `GH_HOST` Herdr inherits sends nothing elsewhere. When
  GitHub turns the account away: `gh auth status --hostname github.com --json hosts`, then each
  other github.com account once. What it keeps per key:
  the result, the pull request shown last, and the account that answered per owner.
- **What a read keeps**: per item the last value and when it was asked, and the last failure
  (the value before stays, drawn dim; the next good read clears the failure); the CPU and
  memory shares of the last 24 good reads, each with its time, for the System popup's charts.
- **The System popup** gets the bar's kept read in its props when it opens and, every 1 s
  while open, takes the newest read any copy of the bar kept, as new as the one shown or
  newer. It draws again only when what it shows changed (a new read, a value turning dim, an
  age it shows, the bar under the pointer), and not at all while the window isn't visible: each redraw repaints the whole
  window. It reads nothing itself. Closing it answers the bar.
- **Which items show** is app-wide: `statusItems` in `workbench/settings.json`, an object of
  item ids and `true` or `false` (`{ "disk": false }`); an id not in the table and a value
  that isn't `true` or `false` are ignored, and an item not named shows. A bar reads the file
  from its first timer (again at 6 s if that read hasn't ended; no longer waited for at 12 s) and when another copy says it
  saved (`status-choices`). Whichever of those reads answers first is taken: an answer is dropped
  only when a newer read's answer or a save was taken before it, never because a newer read was
  only asked, and a read that failed drops nothing. The file read is one of four: missing (every item shows), ok, not
  one JSON object (every item shows and the Settings popup's note says why; nothing is
  saved), or failed (the choices from before stay). A `statusItems` that isn't an object
  (`[false]`, `null`) is taken as not one JSON object, its note naming the key, and a press is
  not saved over it: the file and its other settings are left as they are, and the note says why.
- **A press on a Settings popup row** turns the item on or off at once on every bar and System
  popup and asks the bar that opened the popup (`status-save`, with that bar's bus id) to save
  it: the popup may close before a save ends, and a closed copy runs nothing after its next
  await. That bar saves one at a time, the presses in the order they came, each item's last
  press on what the file holds as the write is made (another copy's choice saved meanwhile
  stays); presses that come while a save goes are saved after it, so the last press wins. If
  that bar is gone first, the next tick of any bar saves them. A save going longer than 30 s no
  longer holds the next: a tick saves the presses again, and the older save, if it answers
  later, writes nothing more (it looks again at every try of its write) and its answer is not
  used; when a write of it already on its way lands after the newer save's, the items it sent
  are saved again as they show, so the last press still wins. Then it tells the other copies
  (`status-choices`), which read the file again. A save that fails reads the file again, so the
  bars go back to it, and the note says why; when that read fails too, they go back to the
  choices last read or saved. The note stays until a Settings popup has shown it and closed, or
  a save succeeds: a save that fails after its popup closed is told by the next one opened.
- **The Active session** is worked out on every draw (Herdr redraws the bar when the focus
  moves): the focused pane's agent, a layout terminal block's by its terminal, else the agent
  focused last in the same space, kept per space; none once that agent's pane closes or it moves
  to another space. Every agent Herdr reports counts, in a space of any machine; whether it is read
  is the agent reader table's (`agent-readers.js`): Claude Code in a space of any machine, Codex in
  a space of this computer, any other agent never (its read runs no command and reads no file).
  When it changes to another agent, the bar reads at once.
- **The agent read** goes on the System read's periods (5 s in front, 30 s behind, none while
  hidden), only while one of the Agent items is on. Each read: the account folders listed again
  when 10 minutes have passed or the choices changed (one `exec`; never for omp, which has none,
  so a listing that fails doesn't hold up its read); the agent's foreground pid
  from `terminals()`, read only then. For Claude Code: each Claude account folder's
  `sessions/<pid>.json` (`readTextFile`; of several, the newest `updatedAt`), then one `exec` of
  the record's bytes after the last offset (the last 512 KiB at first, or after another file or
  one cut short); when a read that didn't start at the record's start finds no answer (one tool
  result can be larger than 512 KiB), once, one `exec` for the last answer in the 16 MiB before
  where the first of those bytes start, an answer cut by that start included (`lookBack`: the
  model, context and cache come from it and the tokens count from it; with none there, the
  answer read before on the same file stays, unless the file was cut short in place, and the
  tokens hide; when that `exec` fails, the answer read before shows dim and the next read looks
  again with it to fall back on). `awk` lists the newest 4 lines that may be an answer (holding
  `"type":"assistant"` and `"usage"`, and neither `"isSidechain":true` nor
  `"model":"<synthetic>"`: records hold long runs of synthetic lines that would push the answer
  out of the 4), newest first, and they come over with their request lines in that one `exec`
  (each line at most 1 MiB, a request line at most 64 KiB, all of it at most 4 MiB); the newest
  one `JSON.parse` takes for a main-thread response is it: a line that holds one inside it (a
  sub-agent's progress) is none, and its request line is the last line before it, not itself a candidate, that holds
  `"type":"api-request"` with the `"id"` the response's first `requestRef` names, both picked by
  their bytes in one pass a line (counting depth character by character takes longer than the
  read's 5 or 10 s on a line of 4 MiB in macOS `awk`); `JSON.parse` checks its type and id
  again, else the response comes alone. Known limits: a main-thread answer whose tool input holds
  either of those two texts as it is is no candidate, and the answer before it is taken. A
  response whose tool input names another `requestRef` first, a line holding a request of the
  same id with no response (a sub-agent's progress), a request line holding a response's marks,
  an id with a quote or two requests of one id, a request more than 16 back, or a response written
  after the look whose request lies before the tail first read can give the remote and look-back
  reads another cache time than the popup: the response's own request's, or its own. When none of the 4 is one and older lines are left, or a newer line can't be
  parsed, is over 1 MiB or past the 4 MiB, the answer is unknown and the model, context and cache
  stay empty: the answer before it is never shown as the last one. A scan that fails (no `awk`, or
  the window not read whole) fails the look, so the answer before shows dim and the next read
  looks again; so does a candidate or its request line that comes over with other than the bytes
  the scan counted (`tail` failing, or the file cut short since).
  Every 60 s for the same account, one `exec` of `awk` for the usage keys of its
  `.claude.json`. For Codex: one `exec` of `lsof`, one of the first lines of rollouts not met
  before, one of the rollout's new bytes. For omp: one `exec` of the find (`ps`, the note,
  `cd -P` and `pwd -P` for its folder and the terminal's; a note there that `head` can't read
  fails it), one of the record's new bytes and, once, when the first read past the start leaves
  the model, the level or the context untold, one of `tail` and `awk` over the 16 MiB before
  it, the line the first read starts inside read to its end; anything either writes to stderr,
  or `awk` failing, fails the look, which the next read tries again. For OpenCode: one `exec` of
  the find (`ps` for this user's `opencode` processes, `lsof -d cwd` for their folders, `ps` for
  their start and `args`; ps failing fails it, a process gone is none), then one `exec` of
  `sqlite3 -readonly` with a 300 ms busy timeout that reads the picked session's update stamp
  (the session's id and time, its family's token columns, and its family's messages and parts) and,
  only when it changed, its model, context and tokens; a locked or unreadable database, or one in a
  folder it can't search, fails the read, which keeps what was read and picked before. For Claude Code on another machine: one `exec` with
  `on` and a 5 s timeout, given up by the copy's clock at 5 s too, looking in the last 16 MiB in the
  same `exec` when the last 512 KiB hold 4 candidate lines or fewer, and handing over the
  candidates of the one session sh picks by `findSession`'s rule (none shows when JSON.parse picks
  another), after the machine's time (`date +%s`), by which the answer's times move to this
  computer's clock; a scan that fails, a record whose size can't be read there, or a candidate that comes
  over short fails the read; while one is out, another
  machine's read fails at once with `status.remoteBusy`, and its late answer is dropped. A read
  that fails keeps what was read before, drawn dim.
- **The Agent popup** runs nothing from `init`. A 1 s timer asks `nextRun` and runs one thing
  at a time: This session's summary (`node -e` with a 20 s limit, on the session's machine;
  again 30 s after the last ended, at once when the record and sub-agent records are unchanged);
  Today's and Accounts' index run (on this computer: the account folders listed first, then
  `node -e` reading for up to 10 s; again at the next tick while the index is behind, 60 s after
  once whole, 2 s after one that found another run out; a run while the tab draws no sums, of its
  own or remembered, reads only the new records and answers, leaving the lent reading to the runs
  after it, which read it while the sums show); each Claude account's limits when
  Accounts shows (every 60 s), after the index answer is drawn. With nothing of its own to run it checks once that node runs on
  this computer. A run that answers after the popup closed is dropped. Closing it answers the
  bar. The last summary of each of the last 8 sessions outlives the popup (module state in
  `agent-popup-model.js`): a popup opened again on that session draws it at once and runs the
  summary once, without the kept stamp so the records are read whole, as soon as This session
  shows; its later runs pass the stamp that run answered. A run with no summary (past its
  limit, no record) is not kept and forgets the session's: the next popup starts from the
  skeleton; a failure after a summary shows only in the popup that met it. Today's and Accounts'
  last good answer outlives the popup too (one entry: the index answer and the account folders
  chosen and found it was read for). The Claude accounts' limits are kept apart from it, without
  their failures, for the account folders chosen and the real path each account folder had, read in that real path (a link may
  lead to another account by the read): every limits read replaces them, one after an
  index run that failed too, so the next popup never draws older limits than this one read. An
  account folder whose real path is another now (a link that leads to another account) gets none of them. The
  next popup draws it at once, not faint, and runs the index as it would without it, drawing the
  new answer when it comes. It doesn't draw it when the folders chosen now (`statusFolders`)
  differ, checked on every draw, or once the day its sums are of has ended by the index
  helper's clock (the answer's `ends`: node may run in another time zone than the mod); once the
  popup's listing finds other account folders it drops it, from the memory too, and draws faint
  blocks at once until its own answer. A run asked before the folders chosen changed is dropped.
  Sums of a good run whose day has ended are read again at the first tick after its `ends`, also
  when the run began before midnight and answered after it; the sums drawn are drawn again at
  their `ends` (one timer, set again for what is left when a clock set back rings it early; the one-second tick draws them again in its
  place once the clock is past `ends`, as a clock moved forward rings it late), so they leave then even while a run goes; a failed run waits from its end as
  any failure does, whatever day the sums it kept are of. A failed run keeps the remembered sums
  with its reason; a failure and a missing node aren't remembered. A popup's first read of the
  limits starts from the remembered ones, also when no index answer was remembered (the popup
  before had its index run fail and its limits read succeed), and still reads: when it fails they stay, in the memory
  and in this popup with the reason under them.
- **The account folders' choices** are `accountFolders` in `workbench/settings.json`,
  `{ "add": [paths], "remove": [paths] }` of absolute paths; other values are left out with a
  note, and the key goes once both lists are empty. They go through the same four reads as
  `statusItems` and reach the agent read as `settings().accounts`. A tick, an untick or an × is
  shown at once and saved by the bar that opened the popup, as the items' presses are, each
  change over what the file holds then; an `accountFolders` that isn't an object is left as it
  is and the folders' note says why. A folders' save going longer than 30 s is handled as the
  items' is: the older save writes nothing more, and when a write of it already on its way lands
  after the newer save's, the whole list of folders as it shows is saved again as one change. The
  folders' note stays until a Settings popup has shown it and closed; a save's failure note also
  goes when a folders' save succeeds. `Add Folder…` asks that bar (`status-add-folder`) to open
  the system's folder picker and check the folder picked with the list's one `exec`: the popup
  may close while the picker is open. One picker at a time per bar. Ticking a folder again drops every removal that names
  it, by its path, its real path or a link path to it.

### PR button and PR popup

- **When it reads.** Every 60 s while the window shows (in the Log panel, while that shows too),
  and once about 10 s after GitHub first answers that it is still working a merge out (the row keeps
  the same head's earlier answer meanwhile; a draft waits for this only once it is
  ready), looked at every 5 s by the block and every 10 s by the Log panel. Opening the popup and Refresh read everything, the team requests and the pull requests
  reviewed too, also while a shorter read goes; while everything is being read no other read starts.
  A read is given up after 2 min, and at once by a button's copy that started after it: the copy that
  made it may be gone. The answer of a read of everything is taken however late it comes, a shorter
  one's unless a read started later was taken first. The reads between keep the two longer
  lists as they were. The first read starts from a timer.
- **The teams** are asked for by a read of everything alone, one question an account beside its pull requests. That
  question failing changes nothing of the account: no line under the header, and the button's number isn't dimmed. The teams read before stand, also
  through the reads between; an answer with errors replaces the half it has whole (the account's teams, or the teams
  each request asks) and adds to the other. Every account's teams count as the person's, whatever account the popup is narrowed to.
- **A search answered in part** (a repository behind SAML, say) keeps the pull requests it had that
  the answer lacks, and its account shows the reason until that search is read whole.
- **The popup draws what the button read** at once and reads nothing itself: it asks the button's
  copy over the bus (`pr-read`, `pr-save`, with `owner`), and both draw one module state
  (`pr-state.js`). So the button's number follows the popup's read.
- **What is remembered** is in the app-wide `settings.json` under `prList`:
  `{ hidden: { <address>: <update time> }, folded: { <group>: true | false }, account }` (a team's group is `team:<organization>/<slug>`, its quiet part
  `team-quiet:<organization>/<slug>`). A choice shows
  at once on both; a save that fails takes it back and notifies, and one given up after 2 min writes
  nothing over the next. A hidden pull request is back once a newer update of it is read, and its entry
  then leaves the file. One that isn't listed keeps its entry; past 200 entries those not listed go
  first, the oldest update first. While the file can't be read, each tick tries again.
- **Which worktree is a pull request's** (`pr-worktree.js`): the one whose local branch has the name of
  the pull request's branch, in a repository with a remote that is the repository the branch is in (GitHub's
  names, case aside). A branch that tracks its own name must track it on that remote. An upstream of another name
  says nothing: a branch made from `origin/develop` isn't develop's pull request. Of several, the one the VCS
  widget follows, else one with a terminal, else one on this computer. A worktree whose folder is gone, a
  bare one and a detached HEAD are none. A folder is in the worktree git lists at its top folder; when git
  lists none there (another case, a submodule), in the one on the branch the folder's own HEAD is on. A
  submodule's checkout, which git lists by its git folder, has the folder's top as its path, and is
  none when no folder read is in it.
- **The worktrees are read** when the popup opens and on its Refresh, by the button's copy, from the folders
  of the terminals the spaces show (the foreground program's, else the terminal's own), those of the agents and the folder the
  VCS widget followed right before the popup opened. One command a machine; each machine's answer is
  drawn as it comes, apart from GitHub's, and what was read before is drawn at once. A machine that
  can't be read has no marks, and an earlier read's late answer changes nothing.
- **The agents of a worktree** (`pr-worktree.js` `agentTerminals`, `agentsIn`) are the live terminals that report a state and
  whose folder is in it, by the same rule: also those no space shows, as another agent's workers. One the spaces show has the state
  `agents()` gives it. For another its word in `terminals()` counts, `error` as blocked and `done` as idle. Where each
  is comes with the read of the worktrees; its state is looked at every 0.5 s while the popup is open with no menu, and only another
  state, name or agent draws the popup again, not a title. The agents change neither which of several worktrees is
  taken nor where Go to Work leads: only a space's terminal counts there.
- **Go to Work** closes the popup; the button's copy reads the worktree again, by what git says in its own folder and not by
  where the repository lists it, and focuses the first terminal in
  it, of the space in front, else in Herdr's order, or opens a space on its folder when none is. When the
  folder is gone, has left the branch or can't be read, or Herdr refuses, nothing opens and a
  notification says why (`Couldn't go to the work`).
- **Open as Worktree…** closes the popup and opens New Worktree for the branch (above) in the followed
  repository, else one on this computer, by the name of its remote that has the branch. A fork's pull request has none. While
  git writes in that repository a notification says so instead. The button's copy runs the dialog's writes.
- **What blocks a pull request** is read when its Blockers view opens and on Refresh there, by the button's copy (`pr-blockers` on the bus), for
  that one alone, as the account that opened it. An answer counts only while it is of the read asked for last: one of
  another pull request, of an earlier look or of a closed popup is dropped. Meanwhile, and when a read fails, what was read before stays.
  What was unticked stays so through a read, and what is new is ticked. Leaving the view lets go of all of it. A read given no answer for 2 min can be asked for again.
- **Why a check failed** is read only once its line is open, by the button's copy (`pr-checks` on the bus), as the account that read the pull request: its annotations and
  its log at once, one check after another. Only GitHub Actions' checks have a log to ask for. One read whole isn't read again before the view is left, as a run that
  ended doesn't change. What couldn't be read is read again by Refresh and by opening the check again, that half alone, and what was read of the other stays. A check that ran again has another number: open, it is
  read anew, and the earlier run's answer is dropped. GitHub's 404 for a log means that there is none.
- **What is copied** is the pull request (repository, number, title, branch, address), the ticked checks (name, address, and of one that is open the annotations and the log just as
  the view shows them, `> ` before each line, under a line that says the checks wrote them and to check them against the code) and the
  ticked conversations (place, each comment under its author with `> ` before each line, address), under a line that says others wrote them and to check
  each against the code, in the screen's language. The comments are GitHub's plain text, and characters that draw nothing are taken out
  of both the screen and the copy.
- **Opening** hands the address to `open` or `xdg-open` and closes the popup. A check's address is opened only when it is https. The account chosen
  narrows the popup only. Another one's list starts at its top, with no line the keyboard is on and no
  title shown whole; the one shown, picked again, leaves the list as it was.

### Errors and limits on screen

- git's words go in the error strip of the panel or dialog where it happened, and what
  was read before stays. A machine that can't be reached shows the same way; the next
  poll tries again.
- **Herdr's words for a failure of the host show in the screen's words**: a line of a
  strip's text that is all one of them, in a shape seen (`host-failure.js`), is worded
  in the screen's language when the failure comes in (`shared-text.js` `prepared`): a
  machine out of reach (`Can't reach <machine>.` with the reason ssh gave on the next
  line, as it came), too many execs at once (`Herdr is running too many commands at once.
  Try again in a moment.`), git or `env` that couldn't start (`Couldn't start git: git
  isn't installed there, or the folder is gone.`) and the runner's answer that never came
  (`git didn't answer in <n> s.`). The other lines, git's and the screen's sentence,
  stay as they are; so does a host failure quoted inside a line (`repo: …` after the
  panel moved on). The strip's text (what screens compare) and its View in Console are
  told from the words as they came. A tab or a panel words them again when its language
  changes (`reworded` in `spoke`: the Commit panel's two strips and its form's, the Log
  panel's strip, and each tab's and panel's read failures). Other words of Herdr's show as
  they came. An error strip has `View in Console` only when the console has the
  failure: when the strip's text holds the first line of the stderr or of the stdout,
  10 characters or more, of one of the last 20 failed commands the console recorded
  (`git.js` `inConsole`); both, as a strip shows stderr, or stdout when stderr is empty.
  The answer a dialog gets from the panel that ran its write and a failed push's text that
  other Commit panels show come with credentials hidden and may be cut (below), so they
  may lose those lines or keep only one that other failures share (many git errors end
  with `'git <command> [<revision>...] -- [<file>...]'`). There the panel that ran git
  tells by its whole words, before they are hidden and cut, and says so (`inConsole`, true or
  false, in the answer and in the `push-failed` event); the strip showing the text keeps what
  it said and matches no lines itself, so two failures that read the same once hidden each
  keep their own. A strip is told once, when the failure comes in; a text over 8,000
  characters is looked at in its first and last 4,000 only, as a panel's own strip may get
  megabytes. The console records
  no reads made with the `READ` flags, so such a read's failure, a check made before git
  ran and the Files panel's own errors have none. It shows the Git panel with the console
  in front (in a layout without the Git panel it opens or picks the space's Console tab); a
  console it brings forward reads the log again and shows its end, where the failed command
  is, even if it was scrolled up (it posts `{ type: "console-end" }` naming that console:
  `panel: true` with the window's active `space`, or the `tab` it picked; other consoles
  stay as they were, the Git panel's console in another window included; a console tab that
  doesn't know its tab yet can't tell it was the one picked, so a tab's `console-end` takes
  it to its end only, its Clear All not let go of; a console tab is opened as `newTab` opens
  every tab, with a claim, so its screen finds its tab again after a restart). A console
  cleared with Clear All shows the whole log again then, that failure included.
- **git's words show with a URL's credentials hidden** (a password or token in its user part,
  and in its query the value of a parameter named like a secret: `token`, `private_token`,
  `access_token`, `password`, …) as in the Git console: every error
  strip and a dialog's error text (`ui.js` `scrollText`), centered words (`ui.js` `notice`,
  which some screens show a read's failure in), a notification's title and body (`ui.js`
  `notify`, its omitted line in the language of the screen that made it; the lint stops an
  import of Herdr's `notify` elsewhere), and the few texts drawn outside them (the Push
  dialog's file read error, the Log panel filters' read errors, the Restore and Deleted
  Branches lists' read errors). The Push dialog hides its plan's remote (an upstream can be
  a URL instead of a remote's name) and the plan's error once, when the plan comes in, and
  draws those in the target line, the error, the Push and ▾ tooltips and the footer note;
  the plan itself keeps git's values, for Push to compare with the plan it reads again.
  Git Remotes hides each remote's URL once, when it reads them, a quote in it read as the
  URL's own (in git's words a quote may end git's quotation); Define Remote's URL box
  keeps it whole, as that box is what it writes back. A failure is made ready once, when it comes in, and kept
  with the strip (`ui.js` `failure`, `shared-text.js` `prepared`): hidden and within
  100,000 characters (`SHOWN_CHARS`). A longer one keeps its start and its end with a line
  counting what went between; the Git console keeps only the output's start and end too
  (4,000 characters in all), so the middle is kept nowhere. It is cut before it is hidden,
  and what a cut leaves of a URL's user part is hidden too, all of it when the cut falls
  inside the URL's scheme, and what it leaves of a secret in the URL's query. A read's failure and what a partial Restore left are made ready
  once the same way, with no link (`readFailure`, `shownOnce`); in a tab or a panel, one
  the screen worded (a msg, a key) is worded again when the language changes (`reworded`,
  in `spoke`). The gap's count is of git's characters, not of what hiding added (a user
  part shorter than `***`). A screen draws only what
  was made ready, or its own short words. Anything but a letter right before a URL (a terminal
  code, a digit, an underscore) doesn't stop it from being hidden; after a color code that
  ends in a letter, an ssh URL's user is hidden too. The panel that ran git tells
  `View in Console` by git's words as they came, before they are hidden.
- On every screen, and in the work the Commit panel runs for a dialog, a git command whose
  answer hasn't come 5 s past its timeout (35 s for a read) is given up on (the Files
  panel's reads aside), so the screen doesn't stay loading for
  good: a read is asked once more, then it fails with `git did not answer in 35 s.`, which
  a strip shows as `git didn't answer in 35 s.` in its language. A command that may write is not run again, as it may have done its work.
- **A long output keeps its start and its end.** git's output over 4,000 characters keeps
  about 2,000 at each end and leaves out the middle, each end stopping at a line break when
  one is in its half nearest the gap (else inside a line; an emoji's two UTF-16 halves stay
  together, a combining accent or Hangul jamo may come apart from its letter): in the
  Git console (a row `… 1,234 characters left out …` in its place, an emoji counted as one
  character while the 4,000 count UTF-16 units; the record keeps the count, not the words),
  in the answer a dialog gets from the panel that ran its write, and in a failed push's
  text that other Commit panels show. There the words, in the panel's language, are a line
  of the text, all of it within 4,000 characters, a URL's credentials are hidden first as
  in the console (a short text's too), and an answer's message keeps its key while its
  words, which may hold git's, are cut with the text so the whole answer stays within
  4,000. git's last words
  stay, such as `error: failed to push some refs to …` after a pre-push hook that printed
  at length. A record an older version wrote shows as it was kept, its end cut with `…`.
  A command line over 4,000 characters (many paths) keeps its start, cut with `…`.

### One git write at a time

- **Per repository**: while any screen runs a git write on a repository (Commit, Amend,
  Push, Force Push, Rollback, Restore, Checkout, Checkout Revision, New Branch, Delete,
  a deleted branch's Restore, the Deleted Branches dialog's Restore, Fetch),
  no other write starts there, from any screen: a Commit panel tab, the side panel,
  the Log panel, a dialog. Every screen showing that repository turns its write
  buttons and menu items off (Commit, Commit and Push…, Amend, Rollback…, Push ▾,
  Rollback, Create, Delete, Fetch, New Branch…, Checkout, Checkout Revision, the
  Deleted Branches dialog's Restore) and says
  `Another git operation is running: <label>`: in a dialog's footer or reason line, in
  the tooltips. The Commit panel and the Log panel
  show `<label>` in the Progress bar at their bottom, with that sentence as its tooltip.
  The screen running the write shows its own spinner too. A screen on another repository is
  not held up.
- When the write ends, every screen turns its buttons back on without a click, and reads
  again.
- **Per panel**: a panel runs one write at a time. When it has moved to another
  repository while its write still runs, its write buttons there stay off with
  `Another git operation is running in another repository: <label>` until that write
  ends. Its Progress bar shows it as `<label> (another repository)`, with that sentence
  as its tooltip.

### Editor pane, path picker and link handler

The mod shows files, not agents, so it has no agent statuses.

- **File tabs** (editor-tabs.js, editor-pane.js). An editor pane holds file tabs and shows
  one; only the shown tab has a view (`viewPlan`). At most one tab is the preview tab: a
  press in the Files panel, a cmd-click, a pick, a markdown link and `←` open their file
  there (`openPreview`), and the next such file takes its place under a new id. Typing in
  it, a double press on its title or in the Files panel, and `탭을 열린 상태로 유지` keep it
  (`pin`); Open in Right Split, a Cmd-press, Open in New Tab, `옆에 두기` and Edit Source open a kept
  tab (`openPinned`). A file already open is shown in its tab; a line and column from the
  request put the cursor there. Preview code over `PREVIEW_BYTES` (15 KB) is drawn as code
  rows under `큰 파일 미리보기: 편집기 없이 보입니다` with `편집`, which keeps the tab; the
  editor that takes the rows' place puts its cursor on the line the file was opened at while
  the rows show it, else on the middle line of the rows in view (file-view.js `rowsLine`); kept
  code over `COLOR_BYTES` (100 KB) gets an editor without colors under
  `큰 파일: 색 없이 보입니다` with `색 켜기` (views.js `bodyOf`). Both limits count JavaScript's
  long unbroken words as the size of code that takes as long to color (`colorBytesOf`): code
  under a limit that only they take past it gets the same body, the line over it reading
  `아주 긴 낱말이 있어 편집기 없이 미리 봅니다` or `아주 긴 낱말이 있어 색 없이 표시합니다`. The bar and the editor's box are
  children of one flex column (code-view.js `renderCode`'s `top`): the box is sized by
  `flex_1`, and in a plain `div` it would be as tall as the editor's own line or two.
- **Closing tabs** (editor-tabs.js `closePlan`, tab-close.js, draft-tab.js). `×`, a middle
  press and the menu's closes take the tabs of the press: clean ones close at once; each tab
  with unsaved edits is shown in turn under the ask band: `저장` saves and closes it (a failed
  save keeps it), `저장 안 함` closes it at once and drops the drafts it knows, `취소` keeps it
  and every tab not asked about yet (`askedAfter`). Neither close waits for the draft's delete;
  a draft whose delete fails comes back when the file opens again. A tab not shown yet counts
  as unsaved while its draft may be on disk, by the pane's starting list (`tabUnsaved`): it
  is asked about, and the band takes only `취소` until the tab has looked for its draft
  (`answerable`); a tab whose look finds none closes unasked. The next shown tab is the nearest to the right, else to the left. The last
  tab's close also closes the pane only for a pane split beside a conversation, while its
  Herdr tab holds another pane and it is that tab's one Workbench pane, git screens counted,
  the same pane at the press and just before `pane.close` (`pressOf`, `paneToClose`); any
  other pane stays, empty. Workbench binds neither `cmd-w` (Herdr's, which closes the Herdr
  tab) nor a close key of its own.
- **Restore** (editor-start.js). An editor pane keeps its tabs, the shown one and each tab's
  cursor line in its own `localStorage` under `editor-tabs` (Herdr keeps one per pane), only
  when it has an `editor` key (`restoreText`, `readRestore`), and starts from them; a pane with no key (a layout block,
  with no props or only a `file`) keeps nothing and starts empty or on that file. A storage
  that can't be read starts on the props' file and is not written over (`readStored`); a
  write that fails is tried again at the next change (`keepRestore`).
- **Drafts** (drafts.js, draft-store.js). A tab's unsaved text is written to
  `data/workbench/drafts/<editor>/` 1 s after the last input and at most 5 s after the first
  one not written (`nextWriteAt`), each write under a name never used again
  (`<file key>.<ms>-<line>-<seq>.json`) with the earlier ones its line knows deleted. A pane
  deletes only drafts it knows (`knows`): its line's own writes, a draft it showed or found
  equal to the disk, and the earlier writes of those lines; any other stays for the 30-day
  cleanup. A text over 400,000 UTF-16 code units (`DRAFT_CHARS`, an emoji counting two), or whose draft file would pass 1 MiB (`DRAFT_BYTES`), gets
  none, and the header's status says `초안을 남기지 못함`. A folder that can't be entered or
  listed is a failure, not "no draft". A draft that can't be read is looked for again at every
  read, the whole file read each time (`draftStep`, `probeFor`). A pane that closes writes
  edits not known to be on disk at once under its line's next number, waiting for no earlier
  write and skipping the steps not started (`DraftLine` `last`). A preview tab with a checkbox click not saved yet is
  kept, as by typing. A save, `저장 안 함`, a read again from disk and
  typing back to the disk text drop it. A tab that starts on a file with a draft brings it
  back as unsaved edits, under `외부에서 바뀌었습니다` when the disk no longer holds the text it
  started from (`revivedEdit`). A tab with no draft of its own offers the newest draft of
  the file from a pane not open in this run (`workbench.editors`, `pickOrphans`) in the
  draft band: `되살리기` takes it as edits, `버리기` hides it and the earlier writes of its line
  and leaves them on disk. `되살리기` takes it only while its pane is not open and its file
  still holds it (`orphanCheck`), and then deletes only it and its line's earlier writes
  (`dropOffered`); otherwise the band goes and the status says
  `되살리지 않음: …`. Each mod load deletes drafts not written for 30 days (`staleDrafts`, plain
  numbered names too); when the pane that was to do it closes first or the cleanup fails, the
  next editor pane to draw, one already open included, does it (`SweepTurn`).
- **Opening** (link.js `handleLink`, decisions in link-target.js). Herdr matches a
  cmd-clicked path in any terminal against mod.json's link rule (`kind: "file"`, pattern
  `.`: every file path) and calls `handleLink({link, source})`. Herdr offers
  the paths it detects for its own clicks, missing and remote ones included; it hands no
  bare file name (`RECIPE.md`, `c.json:3`) or backslash path to a link handler, and opens a
  bare file name it finds in its own file preview. In order:
  - Clicks are handled one at a time (link.js keeps them in a queue), so two quick clicks
    never write `request.json` over each other.
  - The conversation is the clicked pane, `source.pane`, not the focused one
    (`linkOpening`): the listed pane with that id, else, for a remote terminal, the one
    under `<source.machine>/`. `source.space` gives the space value (machine.js); no space
    passes. A click from no listed pane (a layout's terminal block) has no conversation: its
    request goes out whatever `panes()` lists, since an editor pane a layout placed is not in
    `panes()`; an editor pane showing in that space takes it, else it opens in a file popup
    with no conversation.
  - A remote terminal whose machine `machines()` lists as `unavailable` passes at once
    (`unreachable`).
  - The file (`linkFile`): `link.path` when Herdr resolved it (a path on this computer). Else
    `link.raw`: a file URI (`file:/…`, `file:///…`, `file://<host>/…`, any case) gives its
    decoded path when its host is none, `localhost` or the terminal machine's `hostname`
    (asked there only for such a URI); any other host passes. Plain text is the path up
    to the first space: for a path it could not resolve, Herdr may hand over the words after
    it too (`plan.md 파일.`). That word is read as the path picker
    reads one (path-picker.js `pathOf`): backticks around it, a line number after it
    (`a.md:12`, `a.md:12:3`, `a.md:12-20`) and what follows when it holds no ASCII letter,
    digit, `_` or `/` fall away, so punctuation and a particle stuck to its end go
    (`plan.md를`, `plan.md에서.`). The line and column come from Herdr's link (link-target.js `placeOf`): the editor pane puts its cursor there, a popup's code rows start there, marked. `plan.md-v2` is no path
    and passes (`noPath`). A relative path is taken from `source.cwd`, the clicked
    terminal's folder; `~/` is the home of the terminal's machine, asked there with `sh`
    only for an unresolved `~` path (file-access.js `home`, remembered per machine); with
    neither known it passes (`noFolder`). A listed extension has a view (views.js
    `viewOf`): markdown, image and code alike; any other file is `unshown` until its
    first bytes are looked at.
  - One look on the terminal's machine (`clickOutcome`). A file with a view: an existence
    check (`sh -c EXISTS`, links followed). An `unshown` one: the probe (`sh -c PROBE`,
    file-probe.js), which opens it in the code view without colors when its first 4096
    bytes read as text (views.js `textViewOf`: UTF-8 with no NUL byte; a character the cut
    splits counts when the file goes on), and passes it as `unshown` when not (a binary
    file, a folder). A missing file passes (`missing`), whatever its kind.
  - Any failure on the way passes: a machine out of reach (`unreachable`), a Windows
    machine (`windows`), anything else, such as `extensions.json` missing or not
    readable under the app home (`failed`).
  - Otherwise the file opens in the tab's editor pane or a file popup (open-beside.js,
    below) and the handler returns `"handled"`. A popup Herdr refuses to open makes it
    return `"pass"` (`popup`).

  A click that passes (`"pass"`) goes to the next mod in the layout's `link_handlers`; when
  all pass, Herdr opens a path of this computer with its usual opener (the file's default app)
  and does nothing for a path in a remote space. Herdr's opener takes only a path it
  resolved (`link.path`), so a click passed on with no later handler and no `link.path`,
  or from a remote space, would end in nothing: the handler then shows a notification
  saying why (`opensElsewhere`, `passNotice`), in the language the viewers last read
  (shared `workbench.lang`, English before any viewer read one):
  - `noPath`: `경로로 읽지 못했습니다`, body
    `확장자 뒤에 영문자, 숫자, _, /가 붙으면 경로로 보지 않습니다: <word>`.
  - `missing`: `파일이 없습니다` (`<machine> 기계에 파일이 없습니다` in a remote space), body the
    path looked for.
  - `unshown`: `이 파일은 보여 줄 수 없습니다`, body the path.
  - `unreachable`: `<machine> 기계에 연결할 수 없습니다.`; `windows`:
    `Windows 기계의 파일은 아직 볼 수 없습니다.`
  - `popup`: `파일을 팝업으로 열지 못했습니다`, body Herdr's words.
  - `noFolder`, `otherHost` (a file URI of another host) and `failed`:
    `파일을 열지 못했습니다`, body why (the first line of the error for `failed`).
  The handler has 30 seconds to answer (Herdr's limit);
  a load or handler error stops the click, shows a toast and appears in `herdr-app status`.
- **Reuse** (open-beside.js `openBeside`, which gives core/app/open-file.js `openFile` Herdr,
  shared by a cmd-click and a pick). An editor pane showing in the conversation's tab
  (`openTargetOf`; one behind another pane's zoom doesn't count; without a conversation no
  check, the request goes out first) takes the file: the pane count stays and only the content changes. The opener
  removes `answer-*` files older than a minute (request.js `CLEAR_ANSWERS`), writes `request.json` (`{"id","file","at","space","conversation","tab"}`, id
  `<seconds>-link-<random>` for a cmd-click and `<seconds>-picker-<random>` for a pick,
  `conversation` the conversation's address on this screen, read only by viewers on this
  screen, `tab` the conversation's Herdr tab, or without one the tab `focused()` named at the
  click when the opener gives it (a press in Files, a layout's block included), else null: only an editor pane whose
  shown Herdr tab, `focused().tab`, is that one takes it), runs `workbench.show`, looks for `answer-<id>` 8 times every 50 ms, and is done
  once it is there. No answer: it takes the answer's name itself and opens a file popup as
  below. A failed request write opens one too. With a conversation and no viewer showing in
  its tab (none, or only in another tab), it runs at once `openOverlay({mod: "workbench", kind: "dialog",
  width: 0.8, height: 0.8, props: {popup: true, file, space, conversation}})`
  (viewer-popup.js `popupOverlay`), `conversation` being the conversation's address on this
  screen or null; no pane is split. A popup Herdr refuses resolves `openFile` false and hands
  Herdr's error to its `fail`; `settle` does not run. A viewer
  takes only a request for its own space (request.js), and a side without a space value (a
  viewer opened with no `space` in its props) counts as this computer. A request naming a
  space `spaces()` does not list (it left after the request was sent) is taken by no viewer
  on this computer: the file of that path here is another file. A request without a
  string `conversation` is taken with none.
- **Sent conversation** (sent-conversation.js). Herdr's shared state
  `workbench.conversations` is `{ <tab id>: <pane id> }`: per tab, the conversation pane
  that last sent a file to its viewers. A viewer that takes a request naming a conversation,
  or first starts with an opening naming one (`afterRequest`, `afterStart`), writes that pane under the tab
  `panes()` puts it in (nothing when `panes()` does not list it). Props carry the pane id
  without its `<machine>/` prefix (ADR 0006); the viewer puts back the prefix its space id has
  on this screen, and takes none while its space is not listed. A request naming none, or a
  first start with an opening naming none, takes out the viewer's tab (`forgottenTabOf`: its
  pane by `viewerPaneOf`, else the focused tab). Each opening counts once, whenever its copy
  first starts (its tab may first show long after the split): the viewer adds `{ id, tab }`
  to shared state `workbench.openings`, a list, latest last, where `tab` is the tab whose
  entry it wrote or took out, or null while that tab is not known. Every opening of a tab `panes()`
  lists is kept, so a viewer still on screen never loses its own; of the rest (tabs gone,
  a remote tab hidden while its machine is cut off, or null), the latest 50 are kept. A bare
  id in that list, as an earlier viewer kept it, counts as `{ id, tab: null }`. A copy that
  starts again with an id already there (a mod file was saved, the app restarted and its tab
  shows) neither writes nor takes out anything; if that id's `tab` is null (a bare id
  included), it only fills in the tab `panes()` puts the props' conversation in, once
  `panes()` lists that pane. It never fills it from the focus or a viewer found by it
  (`viewerPaneOf` guesses the viewer's own pane from the focus, which may sit on another
  tab's viewer), and an opening naming no conversation stays with no tab. A copy whose own
  opening is left with no tab keeps it, and fills it in the same way when it takes a request
  and that pane shows, without starting again; the props' conversation is not written again.
  Props without an `id` (those of an editor pane in its own tab, or an older version's) change nothing. Each write also drops tabs `panes()`
  no longer has, and the map and the list are set only when they change, since `setShared` draws every mod
  again. The picker popup and a file popup never write it; a file popup's `옆에 두기`
  does, through its new viewer's opening. The shell pane's folder and the picker's
  conversation follow the tab's entry while that pane is a terminal in the tab; a pane that
  closed or moved to another tab falls back to the tab's first agent terminal. One tab with
  two viewers shares one entry.
- **Path picker** (`cmd-o`, bound to `mod.open:workbench`). The copy Herdr opens as the
  popup (`props().overlay`) is the picker, not a viewer. Once, as it opens, it takes the
  conversation from `focused()` and `panes()` (path-picker.js `conversationOf`): a focused
  terminal; for a focused editor pane, its tab's sent conversation (`shared`) while it is a
  terminal there, else a terminal in its tab, an agent's first; anything else
  says `대화 터미널을 클릭한 뒤 단축키를 다시 누르세요`. The machine is the focused space's
  (machine.js). A machine `machines()` lists as `unavailable` gets the "can't reach" line at
  once. Otherwise, in order: the machine's home (`sh` there; a Windows machine fails here),
  `hc read <terminal> --lines <n>`, the candidates (`pathCandidates`: absolute, `~`,
  relative to the terminal's `cwd`, with `:12`, `:12:3` or `:12-20` cut off, in backticks;
  URLs out; only extensions in `extensions.json`; latest first; each once; at most 200), one
  existence check on the machine (`sh -c EXISTS`, links followed), and the first 30 that
  exist. That runs twice (`findPaths`): with `n` 0, the screen alone, listed as soon as it
  has paths, then with `n` 1000, whose list replaces it. The screen's paths stay on top, older
  ones join below, and the highlight stays on its path; the looking-further line shows in
  between. A failed second read keeps the screen's list; with none it shows the failure.
  Typing keeps the paths that contain the text, ignoring case; ↑↓ move and wrap; Enter or a
  click picks; Esc, the `Esc` button or a click beside the card closes it.
  A failed `hc read` shows its JSON error's `message` in `경로를 찾지 못했습니다: <reason>`;
  `failureOf` sorts out "unreachable" and "windows" first.
- **Opening a pick** (file-popup.js `openPicked`). The pick opens for the picker's conversation
  as a cmd-click does ("Reuse" above, `kind` `picker`). The picker closes once that is
  settled: when a viewer's answer is there, or just after the file popup opened. A popup
  Herdr refuses leaves the picker open: a notification `파일을 팝업으로 열지 못했습니다`
  (warning) with Herdr's words, and the picker back at its list (`reopen`) for another pick.
- **File popup** (viewer-popup.js, file-popup.js). The copy Herdr opens with popup props
  (`popupOf`) is a viewer, not the picker: `init` looks for them before taking an overlay
  copy for the picker. It reads, watches and follows links as an editor pane does, on the
  machine of its `space`, and `featuresOf` takes away what it can't do: its editors are
  read-only, a checkbox click and cmd-S do nothing, shell cards get no `>_`, and
  `workbench.show` makes it take no `request.json` (a `workbench.click` still reaches
  it). It never calls `takeOpened`, so the sent conversation and `workbench.openings` stay
  as they were.
  - Its ways out, `옆에 두기`, `새 탭으로 열기`, `×` and Esc, go through viewer-popup.js
    `popupExits`, which closes it with `closeOverlay(props().overlay)`.
  - Closing: Esc and a click beside it close the dialog in Herdr; the viewer also closes
    itself on Esc, and `×` closes it.
  - `옆에 두기` (`keepBeside`): `pane.split` right of the popup's conversation with
    `besideSplit`, then the popup closes. That is path-picker.js `pickedSplit` for the shown
    file with a new opening id `<seconds>-beside-<n>`: `pane.split {pane: <conversation>,
    direction: "right", mod: "workbench", props: {file, space, conversation, id}}`, `pane`
    the conversation's address on this screen and the props' `conversation` its id without
    the `<machine>/` prefix. The new viewer takes that opening
    as any split viewer does, so the conversation becomes the tab's sent conversation. A
    conversation pane `panes()` no longer lists, or a split Herdr refuses, leaves the popup
    open with the notification `옆에 둘 수 없습니다` / `대화 pane이 닫혀서 그 옆에 열 수 없습니다.
    팝업은 그대로 둡니다.` (warning). A closed pane does not come back, so after it the popup
    forgets its conversation and the header drops `옆에 두기`; after a refused split the button
    stays for another try. Without a conversation the header has no `옆에 두기`.
  - `새 탭으로 열기` (`toTab`): `tab.new` runs in the click itself, with the viewer
    tab's props and no handoff; with a place found (the current tab's id, viewer-tab.js
    `placeAfter`), the tab is made with `focus: false`, then moved right after the current
    tab and shown (`placeNow`: in the click when `spaces()` lists the tab already, else
    `placeTab` in a task). The popup closes itself only after that: once both `tab.move` and
    `tab.select` ran, or after the notification that they could not. The current tab's index is looked up just before the move, so a tab closed before
    it meanwhile does not shift the place. A `tab.move` or `tab.select` Herdr refuses, a
    current tab `spaces()` no longer lists, or a tab `spaces()` does not list within 3
    seconds, gives the notification `새 탭으로 넘어가지 못했습니다` and then closes the popup,
    so each click makes one tab and nothing is kept to try again. The notification names no
    place for the tab: a refused `tab.select` leaves it moved already, a refused `tab.move`
    where Herdr put it. While a placing task runs, `새 탭으로 열기`, `옆에 두기`, `×` and
    Esc do nothing; the rest of the popup, `렌더링 | 원문` too, still works. A click beside
    the popup or the next popup still closes it: the popup's `close(cx)` (`popupExits`
    `closed`) takes the placing over, and the placing task stops before its next try at
    placing (`placeTab` `stop`), so the commands go out once. It looks for the tab for up to
    200 ms and tries to place it. Just before `tab.move` and before `tab.select` it reads
    `focused()` (`placeTab` `focused`, given only here): when the space and tab there are
    not the clicked ones, or `focused()` is null, that command and the rest are not run, so a
    tab the user picked after the popup went stays shown. That, a refused command, a current
    tab no longer listed, or a tab not listed in time gives the notification, once, and the
    tab stays unshown. A switch between the look and its command, with no wait between, is
    not caught. While the popup is open, and for an editor pane's `새 탭으로 열기`, the
    shown tab is not looked at.
    A refused `tab.new` keeps the popup and shows Herdr's words in a notification. Without a
    place the tab opens where Herdr puts it and the popup closes.
  - One popup: as it starts, a popup closes the overlay id in shared state `workbench.popup`
    when it is another's (`popupToClose`), then writes its own id there (only when it
    changes). A start again with its own id there closes nothing.
- **Remote files.** The viewer's machine is its space's: the props' `space` value is
  looked up in `spaces()` at every read (machine.js `machineOf`), and a viewer without one is
  on this computer. A viewer whose space is not listed yet (just after the app starts) shows
  the loading spinner and reads and saves nothing; within 3 seconds of Herdr listing the space, or
  of the space's machine changing, it reads the file again. On another machine every read
  goes through file-access.js with Herdr's `on`: the probe (`sh` with `stat -c` on Linux,
  `stat -f` on macOS), `readTextFile(path, {on})` for text, and for an image the bytes in
  pieces of 4 MiB from `hc exec --on <machine> sh -c 'tail -c +<from> | head -c <n>'` (20
  seconds each, 120 for the whole copy), run by this computer's `sh` into `<copy>.<pid>.part`, then
  moved to the copy under `images/`, named by a hash of `<machine>:<path>`, only when its size
  is the probe's. The size limits (20 MiB for an image), the first-bytes check and the
  notices are this computer's. A machine that `machines()` lists as `unavailable`, or a refusal
  whose words hold `unreachable` or `timed out`, gives `<machine> 기계에 연결할 수 없습니다.`;
  `cannot start sh: program not found` gives the Windows notice; any other refusal
  `이 파일을 읽을 수 없습니다.`
- **Remote changes.** No folder is watched on another machine. Every 3 seconds, only while
  its file is on another machine or its space is not listed yet, the viewer runs
  `cksum <file>` there (10-second limit; a check still running skips its turn) and
  reads the file again only when the mark (`<sum> <size>`, `missing`, `unreadable`, or the
  failure kind) differs from the last one. The first mark of a file is only noted. Losing
  the machine is a mark too, so the viewer turns to the "can't reach" notice and reads the
  file again when it is back. The 15-second recheck runs as on this computer. A file with unsaved
  edits is never read over them, so a lost machine leaves the editor and its edits on
  screen, and the header's status says `<machine> 기계에 연결할 수 없습니다` (red, the save
  button stays, the whole line on hover) until the machine is back.
- **View by extension.** `md markdown mdx` → markdown view. `png jpg jpeg jpe gif webp svg
  svgz` → image view, and only when the file's first bytes are an image's (PNG, JPEG, GIF,
  WebP, SVG, or gzip for `.svgz`); otherwise the "no view" notice. A `.svg` whose bytes are
  svg and that is at most 1 MB also has a source; `.svgz` never does. The other extensions in
  `extensions.json` → code view, `html htm shtml shtm` among them (colors `html`). Any
  other file → the code view without colors when its first 4096 bytes read as text
  (views.js `textViewOf`, the test a cmd-click uses), else the "no view" notice. A file that
  is gone or can't be read says so first.
- **Limits.** Text over 1 MB (1,048,576 bytes) and images over 20 MB (20,971,520 bytes)
  show the "too large" notice and are never read. Exactly at the limit still draws.
- **Back.** Each viewer keeps its own history. Opening a file adds the one being left;
  opening the file already shown adds nothing. `←` returns to the previous file and drops
  the one left behind (there is no forward).
- **Reload.** On this computer the viewer watches the shown file's folder (another machine's
  file: "Remote changes" above) and also checks the file again every 15 seconds. A file directly in the home folder or in `/` is not watched, only
  checked every 15 seconds. A text file whose size and modified time are as at the last
  read is not read again (unless it changed within the last 2 seconds, since the time is in
  whole seconds). While a read of the shown file is under way, a new change waits for it
  and the file is read once more afterwards; opening another file leaves the read behind.
  Unchanged content leaves the screen and the scroll position alone; changed code keeps
  its editor and only gets the new text. A deleted file turns into the "gone" notice, and
  its content comes back when the file does. "Loading" shows only for a newly opened file.
  A file with unsaved edits is never read over them: see "Changed outside". Nor is it
  replaced by a notice: coming back to one that is now gone, too large or unreadable, a
  file of no listed extension that no longer reads as text, or an svg now past 1 MiB (a
  picture alone) or no longer svg, shows its editor with the edits
  (views.js, `editedContentOf`), and the header's status says what it can. A markdown, code
  or svg file emptied outside is no notice at all: it is a changed file, so the edits stay
  and the status says `외부에서 바뀌었습니다`.
- **Theme.** The code view's colors are fixed when its editor is made, so each check also
  compares them with the theme: after a theme change the open code is redrawn with the new
  colors within 15 seconds. Code block cards take the new colors at the same check, and so
  does the markdown source: only its editor is made again, so the rendering and its
  pictures stay.
- **Language.** Each viewer, when it starts, reads the system language as the git screens
  do (system-lang.js `readSystemLang`, timeout 5 s: `defaults read -g AppleLanguages` on
  macOS, `LC_ALL`, `LC_MESSAGES` and `LANG` on Linux, `(Get-UICulture).Name` on Windows;
  "Language" above). `i18n.js` `systemLang` takes the first tag: `ko` when it is `ko` alone
  or `ko` followed by `-`, `_`, `.` or `@` (`ko-KR`, `ko_KR.UTF-8`, any case), `en` for
  anything else or an empty list. The result goes into Herdr's shared state
  `workbench.lang`, the same value the git screens keep, only when it differs; that write redraws every copy, and every draw takes its words from that
  value through `translator` (English until a value is known). A run that fails or can't
  start writes nothing and asks again after 1, 3 and 10 seconds, then every 15 seconds
  (`askAgainAfter`). An editor pane in its own tab gets no language in its props: like any new viewer it
  starts with the shared value and reads once itself. A viewer already open never reads
  again, so a changed system language reaches open viewers when a new one opens. `>_`'s
  notifications speak the language of the press, a new tab's the language of the moment
  it is written. Not translated: code card labels, file names and paths, Herdr's error text,
  and `Workbench` with no file.
- **Source switch.** `렌더링 | 원문`, shown only while a markdown document or an svg with a
  source is drawn, not on a notice. There is no cmd+E. Every file opens rendered: opening
  another file, `←` and a link all switch back from the source.
- **Editing.** The markdown source, the svg source and the code view take typing; the
  rendering, pictures, code block cards and notices do not. The edits are kept per file in
  that viewer (`{file: {disk, text}}`): `disk` is the text last read, `text` the edited one.
  Typing the text back to `disk` drops the entry. Opening another file, `←` or a link and
  coming back brings the entry back into the editor. Closing the pane or quitting Herdr drops
  them all, without asking.
- **Saving.** cmd+S (from the editor or anywhere in the viewer) or the `저장` button runs
  `writeTextFile(file, text, disk)`. With no entry cmd+S does nothing. Text over 1 MiB
  (1,048,576 UTF-8 bytes) is not sent and the status says `너무 커서 저장할 수 없습니다`. Typing
  that lands while a save is under way stays unsaved, typing back to the text read before
  included: once the save lands the disk holds the saved text. Nothing is ever saved on a timer.
- **Find and replace.** The find keys with the keyboard in the viewer (its root, the editor or
  the bar) open the find bar over the code view's or a source's editor, over code rows (a
  popup's code and sources, a preview past `PREVIEW_BYTES`) or over the markdown rendering
  (file-view.js `openFind`, `findTarget`; editor-keys.js, find.js, find-turns.js,
  rendered-find.js, code-rows.js). The keys follow the save key's modifier (editor-keys.js
  `FIND_KEYS`): on macOS find cmd-F, replace cmd-R, next cmd-G and F3, previous shift-F3,
  close Esc; on Windows and Linux ctrl-F, ctrl-R, F3, shift-F3, Esc. `cmd-shift-g` is not
  bound: it is the Git panel's (Watch out). An editor selection of one line, up to 200
  characters, seeds the query (`seedOf`); otherwise the bar opens on the last query, selected.
  The query, the replacement and the options live in the host's memory (file-view.js
  `newFindMemory`): the tabs of an editor pane share one for the pane copy's life, a popup has
  its own while it is open; nothing is written to disk. A bar copies them as it opens and from
  then on reads only its own (`find.options`, `find.replacement`, its inputs); what it changes
  it writes back, for the next bar opened in any tab, while a bar already open in another tab
  keeps its own. So another tab can't change what a search under way here means, nor the count
  and the matches a Replace or Replace All here acts on.
  - **Matching** is core/domain/find-query.js on every surface. `queryOf` reads the query with
    the options Match Case, Words and Regex, all off at first (case-insensitive and literal):
    flags `g` and `u`, `m` with Regex, `i` without Match Case; `invalid` for a regex that
    doesn't compile, `vague` for one that matches the empty string. `matchesFrom` skips
    zero-length matches and, with Words, a match whose first character and the one before it
    are both letters, digits or `_` (`[\p{L}\p{N}_]`), or whose last character and the one
    after it are: a match that starts or ends with a space or punctuation is not held back at
    that end (`x.y` finds `.`). Offsets are UTF-16 units, like the editor's
    selection. Each search runs in timer turns of `TURN_MS` (20 ms; find-turns.js), the first in
    the handler, and counts up to `MATCH_LIMIT` (10,000); while it goes on the count is the
    matches so far. A turn Herdr cuts (a pattern that backtracks without end) is caught by the
    `WATCH_MS` (1,000 ms) timer set before it: the bar says `검색이 너무 오래 걸립니다` and that
    pattern with those options is not run again by any bar of the host while the host lives,
    recounts after an edit, the bar closed and opened again, other queries searched meanwhile
    and another tab's searches included: the host's memory keeps it (`slow`, the last
    `SLOW_KEPT` (32) keys; Watch out). Another query or option is another key and runs. A step
    takes the last search's matches only while the text, the query and the options are the ones
    it searched with (`foundHolds`). A search the host refuses a turn for leaves no matches,
    paint, current match or marks: the count stays at what it found, and the next step searches
    again.
  - **Steps.** Typing selects the first match at or after the selection's start; Enter, `↓`,
    cmd-G and F3 the first after its end; Shift-Enter, `↑` and shift-F3 the last before its
    start; each wraps (`matchIndex`), and the editor scrolls to the selection, which is selected
    again 50 and 200 ms later while it stays (file-view.js `reveal`, Watch out). With the bar
    closed the next and previous keys open it on the last query and take the step, the keyboard
    left where it was; with no last query they open it as the find key does (`findKey`).
    The marks beside the editor are placed by line (`markShares`): the middle of the match's
    line among the text's lines (in code rows, the lines drawn, with no line after a last line
    break), and the matches in one 1/500 of the height share one mark.
    The count reads `3/12`, `결과 12개` (`결과 1개`) while the selection is on no match (after an
    edit), `결과 0개`, and `10000+` from 10,000 matches on (`findLabel`). An edit counts again, and so does text
    the viewer puts in the editor itself, which reports no change: a changed file read again,
    edits handed to or from an editor pane in its own tab, the conflict's read again, and a theme change, which
    makes a new editor (file-view.js `findFollows`).
  - **Replace.** The replace key in a view that edits (`features.edit`: an editor pane's code
    view and sources) opens the bar with its replace row (`keyStep` `open-replace`,
    `replaceShown`); in the rendering and a popup it opens the find row only. In an editor
    pane's code rows it pins the tab, the rows give way to the editor, and a 0 ms timer set
    before opens the bar with its replace row on the rows' bar's query and options (the
    memory's with that bar closed), the rows' current match selected when it was found with
    them and the editor holds the same text there (`replaceFromRows`). `바꾸기`, or Enter in
    the replacement, replaces the match the selection is exactly (`matchAt`) and goes to the
    next; with the selection on no match it only goes to the next. A selection past the
    matches counted (`MATCH_LIMIT`) is not replaced, a match there too: it goes to the next
    match counted, the first; telling whether it is one would run the pattern there again. When the
    editor's text is no longer the one searched (an edit whose change has not come yet), it
    puts nothing and counts again. `모두 바꾸기` finds every match with no limit and makes
    `replaceAllSpan`'s one span, from the first match's start to the last one's end, in the
    same turns (`spanPieces`, a turn cut there says `검색이 너무 오래 걸립니다` and that
    replacement, kept as typed, is not made again while the pattern still counts), then puts it; when the
    editor's text is no longer the one searched it puts nothing and counts again, without a
    word. Both go through `put`: `set_selected_range` and `replace` as the step's last call
    (one undo step), and a 0 ms timer set before takes the edit as typing if the change has not
    (`edited`: `편집됨`, the draft, a preview tab pinned) and finds again. When the host refuses
    that timer nothing is put in, and the next press tries again. A hidden replace row hides
    its `malformed` too.
    `replacementOf` reads the replacement: as typed with Regex off; with Regex on `$1` to `$99`,
    `$<name>`, `$&`, `$$`, `\n`, `\t`, `\\`, `\l`, `\u`, `\L`, `\U` and `\E`, and `malformed`
    (`형식이 잘못된 대체 문자열`, nothing replaced) for a group the pattern lacks or another escape.
  - **In the rendering** the bar searches the shown text of each TextView on its own
    (rendered-find.js `renderedTextOf`'s `texts`, find-turns.js taking them as its source, the
    turns' time and the cap shared), so a pattern reads nothing of the next TextView and `^`,
    `$` and Words stop at a TextView's ends; the matches sit at their offsets in the texts
    joined with line breaks in document order (`text`, `renderedMatches`). rendered-text.js `visibleOf`
    reads a block's inline markdown as CommonMark shows it (marks, escapes, code spans, link
    text without its address, autolinks, every HTML named entity from html-entities.js;
    images, tags and link addresses show nothing) and
    keeps each shown character's source span, which is what `highlight_range` takes. Code
    block cards, pictures and rules have no shown text. With no current match a step starts at the block at the top of the view
    (`blockAt` on the reported heights and the scroll's offset); the current match is
    scrolled to the middle of the view (`anchorOf`, Watch out). It is placed by its block,
    then, in a list that is a document block, by its item (each item reports its height),
    or, in a table that is one, by its row (32px rows), then by its share of the item's or
    block's shown text (`matchY`). The sizes are the last frame's, another document's after
    an edit in the source, so the box is placed again 50 and 200 ms later while the match
    stays the current one. A changed rendering (an
    edit, a reload) finds again with no current match and no scroll; a search of it the host
    refuses a turn for ends as no matches for that rendering, so the draw it asks for does not
    start it again, and the next step does. Only the chunks whose
    paint changed draw again (`changedTops`, markdown-document.js `notifyTops`).
  - **In code rows** the bar searches the text the rows show (code-rows.js `source`: up to the cut
    at 20,000 lines or 400,000 characters). With no current match a step starts at the line at the
    top of the view; the current match's line is marked and scrolled to the middle, sideways too
    (`leftFor`). Each row paints its matches as layers of the row's text in a clear color with
    the match's columns filled (`rowFinds`, columns counted as `expandTabs` counts them, from
    each line's tab places kept by `show`, `tabStops`, so a long line costs only the columns
    in view; the row's matches are looked at from the first one that reaches the view's left
    column, so those left of the view cost nothing), at most
    `FIND_PAINTS` (600) a draw shared by the rows drawn, the current match's first. A line with
    characters outside ASCII is drawn as pieces side by side (`painted`), so its paint can sit a
    few columns off. A read that brings new content closes the bar (`setContent`).
  - **Esc or `×`** closes the bar, takes the paint away and gives the keyboard back: to the
    editor, where the match stays selected, or to the viewer from the rendering and the rows,
    whose current match's place, line mark and a scroll to it not made yet go with it
    (`clearFound`; the mark of a line a link aimed at is kept apart and stays);
    the query, the replacement and the options stay in the memory. The
    `렌더링 | 원문` switch keeps the bar and its query and finds again in what shows (file-view.js
    `retarget`); opening another file, `←` and a link close it. Pictures and notices have
    no find, and cmd+F does nothing there. A file popup takes the keyboard on its root as it opens, so
    cmd+F works there before a click; in a popup Esc closes the bar first and the popup only
    on the next press.
- **Saving on another machine.** `writeTextFile` writes on this computer only, so a remote file
  goes through file-access.js `write`: `readTextFile(path, {on})` again, and when that is
  not `disk`, nothing is written and the text read goes to the same handling as a refused
  save's read (`외부에서 바뀌었습니다`, or `파일이 지워졌습니다` when gone). A file there the
  user can't write (`test -e && ! test -w`) is not written and says `쓰기 권한이 없습니다`; when
  that check exits otherwise than 0 or 1, nothing is written either and the status says
  `권한을 확인할 수 없어 저장하지 않았습니다`.
  Otherwise the text is written to `data/workbench/remote-saves/<ms>-<random>.txt` (folder made with
  `umask 077`, mode 700; files there older than 10 minutes are deleted first), handed on
  stdin to `hc file write --on <machine> <path>` by this computer's `sh`, and the copy is deleted
  whatever happened. `hc file write` replaces the file and keeps its mode, and writes
  through a symbolic link to its target. Failures (remote-results.js `saveFailureOf`):
  `unreachable` or `timed out` in the error, or a machine `machines()` lists as
  `unavailable` before the save, says `<machine> 기계에 연결할 수 없습니다`; `os error 13`, `1`
  or `30` says
  `쓰기 권한이 없습니다`; anything else `저장하지 못했습니다`, with the error on hover. Checkbox
  clicks save the same way.
- **Rendering edits.** Switching an edited source to `렌더링` draws the edited text: the
  markdown blocks are parsed again, and an svg is drawn from a copy of the edited text under
  `previews/`. The file is not written.
- **Changed outside.** A read that finds the disk no longer holds `disk` keeps the edits on
  screen and the status says `외부에서 바뀌었습니다`; a read that finds the edited text on
  disk drops the entry; a deleted file says `파일이 지워졌습니다`. `다시 읽기` drops the entry
  and shows the disk; `덮어쓰기` saves the edits against the disk text the read found. A
  save that Herdr refuses because the file is not `disk` says the same as the read; a
  refused save of a file that is gone says `파일이 지워졌습니다`. Permission errors
  (`os error 13`, `1`, `30`) say `쓰기 권한이 없습니다`, anything else `저장하지 못했습니다`
  with the error on hover. The `test -w` before a save on this computer (local-write.js) that
  gives no answer (`exec` rejects, or an exit other than 0 and 1) writes nothing and says
  `권한을 확인할 수 없어 저장하지 않았습니다`; a Windows window skips that check. The edits stay
  in every case.
- **Checkboxes.** A click on a task box turns over the first `[ ]`, `[x]` or `[X]` on that
  item's source line, in the edited text if there is one, else in the disk text. Without
  edits the result is saved at once against the disk text (a refusal shows in the status); with
  edits it joins them and stays unsaved. A click during a save waits for the save to end.
- **Pictures in markdown.** A picture alone on its line whose path is relative (to the
  document's folder) or absolute is checked by its first bytes and drawn from a copy under
  `images/`, as in the image view. A path with a scheme or starting with `//` is not drawn
  and not fetched; a picture inside a paragraph stays as the TextView draws it.
- **Code block cards.** The fence language gives the label and colors: a known name or
  alias (`JavaScript`, `TypeScript`, `Python`, `HTML`, …), `Shell` for no language and for
  `sh shell bash zsh fish console`, `Mermaid` for `mermaid`, `Code` for anything else. Copy
  puts `block.text` on the clipboard.
- **`>_`** (shell blocks only). Opens a shell pane below the viewer with `pane.split
  {direction: "down", pane: <viewer>, argv: [<zsh> -c 'cd -- "$1" 2>/dev/null; exec
  "$2" -l' zsh <folder> <zsh>]}` (`<zsh>` is `/bin/zsh` on this computer unless it runs Linux) and finds it by comparing
  `panes()` (up to 5 s). The folder: in an editor pane in its own tab
  the document's; beside a conversation the `cwd` of a terminal pane in the same tab other
  than this viewer's shell pane, the tab's sent conversation first, then an agent's; else
  the home of the viewer's machine. The command (without its last
  newline) is written to the handoff file. On this computer that is
  `data/workbench/shell/<terminal>.txt` (folder made with `umask 077`; `writeTextFile`
  with the file's current text, or null, as `expected`, tried twice). On another machine it
  is `~/.cache/workbench/shell/<terminal>.txt` there (`/` in the address becomes `_`,
  so `mini_t7.txt`), written by one command there, `sh -c 'umask 077; mkdir -p "$1" &&
  chmod 700 "$1" && { [ ! -e "$2" ] || chmod 600 "$2"; } && printf %s "$3" > "$2"' sh
  <folder> <file> <text>`, with the text as an
  argument. Then `hc keys
  <terminal> ctrl+alt+f12`. Instead of that key, a zsh not yet prepared gets the prepare line
  with `hc send`: a zle widget `_side_viewer_insert` that pushes a draft aside (`zle
  push-line`), reads the file into `BUFFER`, puts the cursor at its end and removes the file,
  bound to `\e[24;7~` in the emacs, viins and vicmd keymaps; then `command rm -f -- <keymap
  file>` and `{ print -r -- <mark>; bindkey -lL main } >| <keymap file> 2>/dev/null` (the
  keymap file is the handoff file's name with `.keymap`, in the same folder; `<mark>` is new
  for every press, the time and a random part in `[A-Za-z0-9_-]`; the file is removed first,
  so a read-only one is written anew), then `print -rz` of the file's text (shown at the next prompt, above a
  draft pushed aside before), the file removed, and `clear`. The viewer remembers the pid and
  argv of the zsh it prepared (`hc get`'s `foreground` at the prompt), and, once a prepare
  line's handoff file is taken, reads the keymap file on that machine, removes it (`rm -f`)
  and remembers its keymap only when the file's first line is this press's mark and exactly
  one line follows: `bindkey -A emacs main` is emacs, `bindkey -A viins main` or
  `bindkey -A vicmd main` is vi. Another mark or none (an old file the line could neither
  remove nor write over), anything else after the mark, more lines, no file or a failed read
  is not known. A key
  press, or a prepare line not taken, leaves it as it was; a shell just opened starts not
  known. A shell just opened is prepared with no key first; a zsh with another pid or argv in
  the same pane, or one that left an earlier file, is prepared again after `hc keys
  <terminal> alt+q` when the remembered keymap is emacs, else after `hc keys <terminal>
  ctrl+c`, with no wait before the line. Then the viewer waits for the file to go (500 ms after
  the key, 3 s after the prepare line, looking every 50 ms; for a shell on another machine
  1500 ms, 5000 ms and every 100 ms, each look a file read there; the waits are clock time,
  the reads included). A file still there is removed (`rm -f` on its machine, also when an
  `hc` command after the write fails),
  the zsh is forgotten, and a notification says `터미널에 넣지 못했습니다` with, after the key,
  `셸이 다시 시작돼서(exec zsh 등) 명령을 받지 않았습니다. 입력 칸에 ;7~가 남았다면 지우고
  다시 누르세요.`, or after the prepare line (no key was sent) `셸이 아직 명령을 받을 준비가
  안 됐습니다. 잠시 뒤 다시 누르세요.`
  Otherwise the viewer gives that pane the keyboard.
  The machine is the prefix of an hc address (`mini/t7`): the kept shell's terminal,
  else the viewer's pane, whatever space value its props hold. A machine `machines()` lists
  as unavailable gets nothing, and a step there refused for the connection
  (`remote-results.js`'s `unreachable`; the shell's `hc get` and each look at the handoff
  file count) stops the press: `터미널에 넣지 못했습니다` / `<machine> 기계에 연결할 수
  없습니다.`, with no pane opened after it and the keyboard left where it was. Before the split, another
  machine, or this computer when it runs Linux (`findsZsh`), is asked once for its zsh with `sh -l -c FIND_ZSH sh`: the login shell's
  `command -v zsh` when that is a program file, else the first of `/bin/zsh`,
  `/usr/bin/zsh`, `/usr/local/bin/zsh`, `/opt/homebrew/bin/zsh` there. A path found is
  remembered for that machine. When none is found, no pane opens, the machine is asked again
  at the next press, and the notification is `터미널에 넣지 못했습니다` / `그 기계에 zsh가 없어서 넣을 수 없습니다. 복사 버튼으로 복사해서
  붙여 넣으세요.` (on this computer `이 컴퓨터에 zsh가 없어서 넣을 수 없습니다. …`)
  The next `>_` uses the same pane while it shows the same terminal. `hc get`'s `foreground`
  tells the shell's state: none yet, or exactly the split's argv above (any folder), is
  starting, asked again every 100 ms for up to 5 s. A zsh's other arguments are read in order
  as zsh reads them: a word starting with `-` or `+` is options (a `--name` long option is a
  name alone; in a short bundle, letters and digits, an `o` takes the rest, or the next word
  when nothing is left, as an option's name, so `-oemacs`, `-foemacs` and `-o emacs` hold no
  `c`), and the word `--` or `-`, or the first word that is not an option, ends them. A zsh
  with the `c` flag on runs a line (`-c`, `-fc`, `-ic`, `-4c`, `-cf`); one with neither `c`
  nor `s` and an argument left runs that argument as a script file (`zsh task.zsh`,
  `zsh -o emacs task.zsh`). Either is busy and gets no key and no prepare line. With `s`, or
  no argument left, it is at its prompt and ready (`zsh -l`, `-zsh`, `zsh -f`, `zsh --emacs`,
  `zsh -s foo`, and `zsh -fis -- -c`, whose `-c` is an argument). Anything else is busy too,
  any other `-c` run included (`python3 -c …`, `sh -c 'a; b'`). This reading is exact only
  for `zsh <file>`, `-c`, a one-dash short bundle holding `c`, arguments after `--`, arguments
  after `-s`, and programs other than zsh. Other zsh option syntax (`+c`, `--no-stdin`,
  `--stdin`, `--emulate`, `-b`, an option turned on by name such as `-o stdin`) can be read
  wrong: a zsh running something can count as ready, or one at its prompt as busy.
  A busy shell gets nothing at once, no pane opens, and a Herdr
  notification says `터미널에 넣지 않았습니다` / `셸에서 다른 프로그램(<name>)이 실행
  중입니다. 끝난 뒤 다시 누르세요.`; when no pane can be opened or found,
  `터미널에 넣지 못했습니다` / `셸 pane을 열거나 찾지 못했습니다.`.
- **New tab** (`새 탭으로 열기`). Runs `tab.new {name: <file name>, space, mod:
  "workbench", props: {file, viewerTab: true, editor, space?}}` (the pane's space
  value, so the tab reads from the same machine), finds the new tab by comparing
  `spaces()` (every 50 ms with `cx.sleep`, up to 3 seconds), then `tab.move` right after the
  viewer's tab, whose index is looked up just before the move, and `tab.select` (viewer-tab.js
  `placeTab`). Not found by then, or the viewer's tab no longer listed: a notification
  `새 탭으로 넘어가지 못했습니다` names the tab. Every click makes a tab. Unsaved edits go first as a draft under the new pane's
  `editor` key, which the new tab brings back as it reads the file, and the pane that opened
  it goes back to the disk text; a draft that can't be written leaves the edits where they
  were and the new tab opens on the disk text (editor-pane.js `openTab`). A `handoff-<id>`
  prop and its `handoff-<id>.json` are an older build's: the new tab reads and deletes the
  file, ignoring one older than 60 seconds. An editor pane in its own tab renames its tab
  (`tab.rename`) to each file it shows. It starts with an empty history. Being on screen,
  it answers `workbench.show` like any viewer.
- **Open in Associated Application.** Runs `open <file>` on macOS (the app macOS opens the file
  with, as a double click in Finder would) and `xdg-open <file>` on Linux (system-open.js
  `systemOpen`, by the window's platform). A Windows window has no such button.
- **Reveal in Finder.** Runs `open -R <file>`, on macOS only: Linux has no command every
  desktop answers to show a file in its folder, and a Windows window has no button.
- **Links in the markdown view.** Another markdown file opens in the same viewer and joins
  the history. `http`, `https` and `mailto` go to the system's handler: `open` on macOS,
  `xdg-open` on Linux, and on Windows the window's own opener (`cx.open_url`) for `http`
  and `https` only. Any other local file is only shown in Finder, never opened, and only on
  macOS. What a platform has no way for (`mailto` on Windows, a local file outside macOS)
  gets the notification `이 파일은 보여 줄 수 없습니다` with the address or path
  (system-open.js `linkOpening`). Relative links start from the shown document's
  folder; `~/`, absolute paths and `file://` work; an anchor alone, or another scheme, does
  nothing. In a document on another machine, a markdown, code or image file opens in the
  viewer, any other file gets a notification `이 파일은 보여 줄 수 없습니다` with its path as
  the body, `~` is that machine's home (asked once with `sh` and remembered; unknown, a `~`
  link does nothing), and web and mail links still go to this computer's handler, as above.
- **Outside Herdr.** The mod changes no default app: a file opened from Finder or another
  app opens in its default app, as the system decides.

## Built from

### Layout: `layouts/workbench.json`

`install.mjs` builds it from the person's current `layouts/main.json` with `layout.mjs`.
That `main` is Herdr's from 0.1.19 on: `work` = `[tabs, work-body, work-bottom]`,
`work-body` = `[sheet-left-margin, sheet, sheet-right-margin]`, the sheet a row (a card:
`background`, `corners`) of `main` and `panel`, whose stack `panel-body` holds the blocks
`files` and `changes`.
`toMainGit(main, { button, mod })` is pure and returns `{ ok: true, layout }` or
`{ ok: false, error }`. `mod` is the name the blocks show, `workbench` unless the install
runs under another name (`workbench-2`: then every `"mod"` below is that name). Six
changes, nothing else:

- `panel-body` (stack) > `changes`: same id (the tab bar's Changes button opens it by
  id), content `{ "mod": "workbench", "props": { "view": "commit", "bare": true } }`, with
  `bare` only where Herdr's own `changes` block has `"bare": true` in its props.
- `panel-body` (stack) > `files`: same id (the tab bar's Files button opens it by id),
  content `{ "mod": "workbench", "props": { "view": "files", "bare": true } }`, `bare` as
  for `changes`. On every OS, also with `button: false`; the stack's `active` and its
  children's order stay.
- `work-body` (row, `resizable: false`): its child `sheet` is replaced by a column
  `git-work` = `[sheet, git-log]` with `"gap": 8`, between the same margin nodes;
  `work-bottom` stays under `work-body`. `git-log`, the Git panel:
  `{ "id": "git-log", "type": "stack", "hidden": true, "size": { "px": 320 }, "min": 120, "max": 900, "background": "background", "corners": { "radii": [11, 11, 11, 11], "outside": "chrome" }, "header": { "content": { "mod": "workbench", "props": { "view": "panel-tabs" } }, "height": 28 }, "active": "git-log-panel", "children": [...] }`
  with the children
  `{ "id": "git-log-panel", "type": "block", "content": { "mod": "workbench", "props": { "view": "log", "bare": true } } }` and
  `{ "id": "git-console", "type": "block", "content": { "mod": "workbench", "props": { "view": "console", "panel": true, "bare": true } } }`.
  `background` and `corners` are copies of the sheet's, each left out when the sheet has
  none. The margins and the gap give the space around the card, so neither it nor its
  tabs pad themselves. The header is a Workbench screen because Herdr's own stack header
  (`"content": "tabs"`) names the tabs only by number. `props.panel` tells the console it
  is a layout block, not a space tab. The stack keeps the id an older layout's Log panel
  block had (`"type": "block"` with the Log panel's content): the keys and the Git button
  name it, and the height and shown state Herdr saved for that id carry over. Installing
  over such a layout puts the stack in its place; a copy from the gallery keeps the block
  until it is replaced (README).
- `work` > `tabs` (the tab bar's block) is replaced by a row `git-tabs` =
  `[tabs, git-vcs-widget, git-pr-button, git-log-button]`, so `work` = `[git-tabs, work-body, work-bottom]`.
  The row takes the tab bar's `size` (its height) and is `resizable: false`; `tabs` keeps
  everything else it had. `git-vcs-widget`:
  `{ "id": "git-vcs-widget", "type": "block", "size": { "px": 240 }, "window_drag": true, "content": { "mod": "workbench", "props": { "view": "vcs-widget" } } }`;
  `git-pr-button`:
  `{ "id": "git-pr-button", "type": "block", "size": { "px": 76 }, "window_drag": true, "content": { "mod": "workbench", "props": { "view": "pr-button" } } }`;
  `git-log-button`:
  `{ "id": "git-log-button", "type": "block", "size": { "px": 68 }, "window_drag": true, "content": { "mod": "workbench", "props": { "view": "log-button" } } }`,
  where `window_drag` is the tab bar's own and is left out of the three when the tab bar has
  none. The 240px is where the widget block starts: the widget then resizes it to its own
  width plus 2px each side (`layout.resize {id: "git-vcs-widget", px}` from
  `view-vcs-widget.js`, only when it changes), and the layout file keeps 240. The PR button's block does the same from its 76px
  (`view-pr-button.js`). Installing over a `workbench` layout made without one of the blocks adds it in place.
  The tab bar's mod draws the Files and Changes buttons itself and takes no others,
  which is why the Git button is a block beside it. With `button: false` the tab bar is
  left as Herdr has it (and put back on a layout that has the row), so `work` =
  `[tabs, work-body, work-bottom]`. The command line passes `button: true` only on macOS
  (`process.platform === "darwin"`): elsewhere the tab bar ends with the window's
  minimize, maximize and close buttons, and a block right of it would sit outside them.
- The root's `preview` (the picture Settings shows) goes: it is a picture of `main`, which
  has no Git panel. The root's `options` stay as they are, with the nodes they patch by id
  (`sheet`, `main`, `panel`).
- The Status bar: the layout's root becomes a column
  `{ "id": "status-root", "type": "column", "resizable": false, ... }` of `main`'s root and
  `{ "id": "status-bar", "type": "block", "size": { "px": 26 }, "content": { "mod": "workbench", "props": { "view": "status-bar" } } }`,
  so the bar runs the window's whole width, under the sidebar too. On every OS, also with
  `button: false`: it sits clear of the window's own buttons. `main`'s root keeps its id
  (`root`) and the keys any node may have (`NODE_KEYS` in `layout.mjs`: `background`, the
  paint `border`, `radius`, `shadow` and `focus`, `divider`, `gap`, `movable` and the like)
  and a stack's `active` and `header`,
  so a border on it doesn't take in the bar; a layout that already has a node `status-root` or
  `status-bar` (other than its own output's: a column of the bar and one other node) is refused, naming the id, as node ids are unique;
  every other key of it, the ones Herdr reads only
  on the root (`titlebar`, `traffic_lights`, `options`, `link_handlers`, `cloned_from`, the
  look such as `theme` and `terminal_padding`), goes to the new root, a key a later Herdr
  adds too. The new root also gets a copy of `background`. Every node id stays, so the sizes
  and shown state Herdr saved by id (`layouts/.state/`) still find their nodes.

It refuses, writing nothing and naming the node, unless `work` is a column holding the
block `tabs` and `work-body`, which holds the row `sheet`, which holds the stack
`panel-body`, which holds the blocks `changes` and `files`. Without the `sheet` (the `main`
of Herdr 0.1.18 and before) the reason ends `update Herdr to 0.1.19 or later and run this
again`. On its own output it finds `sheet` inside `git-work`, `tabs` inside `git-tabs` and
`main`'s root inside `status-root` (the new root's keys put back on it), and rebuilds the same
thing; a `workbench` layout made before the Status bar gets it.
`node layout.mjs <main.json>` only checks; `node layout.mjs <main.json> <out.json>`
writes, keeping `cloned_from` and `link_handlers` of an existing file
(`carryOver(layout, old, { renamed, add })`, with each mod named in `renamed`, `{ old: new }`,
put in its place under the new name by `renameHandlers`; a new name that would then come
twice is kept at its first place only (another name listed twice stays twice), as Herdr may
have added the new mod itself; Herdr adds a mod with link rules to a layout's `link_handlers`
only once, so a list lost in a rebuild never comes back; the old list wins over one `main`
carries; each mod in `add` the list lacks goes at its end, a list made for it if there is
none). An existing file it can't read, or one that isn't JSON, stops it with nothing
written: its `link_handlers` can't be carried over. Once written, it names on stderr what
the old file had and the new one doesn't (`writeLayout` returns `dropped(layout, old)`,
`droppedReport` words it): every node id anywhere in the tree (`children` and
`floating`), with the block's `content.mod`, and every key of `main`'s root (with the
`status-root` keys put back on it, so a key that only moved up isn't counted), leaving out what
`toMainGit` drops itself (`preview`; the Git button's row and blocks when built without
them) and fields of nodes that stay. The install also keeps what other mods have there
(`keepOthers(layout, old, isOther)`): the root's `toast` when it names such a mod, and each
block that shows one and whose id the new layout lacks, under the node that held it (among its
`children` or `floating`) and after the nearest earlier neighbor still there. A block whose
parent is gone stays out, and so does a row or column with what it holds. `isOther` is
`install.mjs`'s `othersMod`: `mods/<mod>/main.js` is there, `installed.json`, where Herdr
records the mods it ships, doesn't name it, and it is neither of the two mods here, by the names
they are installed under, nor one they replace. With no record, or one that isn't a JSON object,
no mod is: a block Herdr took out of `main` in an update must stay out. When the record or a
mod's folder can't be looked at for another reason, the install stops with the layout as it was.
`node layout.mjs` itself keeps none. The lines say to run that mod's install again (naming the
mods), and that what Herdr's `main` no longer has needs nothing. It writes with
`replaceFile(fs, file, text, pid, { path })`: the text goes to a hidden file beside the real
file (links resolved), created exclusively, with only its owner able to read it, then takes
the real file's permissions and is renamed over it, so a failed write leaves the old file
whole, a link stays a link and a file only its owner may read stays so. A new file gets the
usual permissions; a link to nothing stops it. `path` (node:path by default, win32 on
Windows) splits the real path into folder and name.
`node layout.mjs --portable <main.json> <out.json> [<version>]` writes the repository's
`layouts/workbench.json`, the file the gallery copies: `toPortable(main, version)` is
`toMainGit` with `button: false` (the Status bar included), without `link_handlers` (Herdr fills that list in for
each person) and with `cloned_from: { "name": "main", "version" }`. The version defaults to
what `herdr-app --version` prints. It writes the whole file with `replaceFile` and carries
nothing over. `layout.test.mjs` checks that file's shape, and where the app home has a
`layouts/main.json`, fails when a rebuild from it would differ.

### Install: `install.mjs`

`node install.mjs [--remove-old]` installs or updates both mods and the layout in the app
home (`$HERDR_APP_HOME`, else `~/.config/herdr-app`). It needs `node` alone, no bun, and
runs on every OS; only the Git button and the note on an older router app are macOS's. Any
other argument prints the usage and exits 2 with nothing changed. In order, stopping with
`Nothing was changed.` (exit 1, or the failing command's code) at any of the first seven,
before anything is written:

1. `herdr-app --version` answers (else `herdr-app not found on PATH: …`) with 0.1.19 or
   newer (`HERDR_SINCE` in `layout.mjs`; `atLeast` compares the first three numbers, a
   missing part as 0): 0.1.17 runs a mod's link handler, 0.1.19 has the `main` layout's
   `sheet` the layout is built around.
2. `layouts/main.json` exists in the app home (else: open Herdr once so it writes its
   layouts).
3. The install names (`installName(fs, home, shipped, mark, files)`), for `workbench` and
   `workbench-commit` each: a folder under `mods/` named so or `<name>-N` that holds the
   mod's mark (an earlier install, or the gallery's under another name) is reused, the
   lowest number first; else the first of those names nothing has taken. A folder of such a
   name without the mark is another mod and is never chosen (the copy would empty it); a
   link of such a name counts as the mod's place, for step 6 to refuse. A folder of such a
   name that holds nothing but folders and files named as `writeBeside` names them beside a
   file the copy installs (`besideOf` in `layout.mjs` reads `.<name>.<pid>[-<n>].tmp` back
   to `<name>`, and `<folder>/<name>` is in `files`, the mod's files the copy installs, tests
   left out, read from the repository's mod before anything is written; what a first copy
   stopped before its mark's rename leaves) counts as free; anything else there, a hidden file
   of that shape beside a place the mod has no file or a link too, makes it another's. Names are read in
   lower case, as a volume that ignores case finds `mods/Workbench` at `mods/workbench`.
   The marks (`pick-main.js` `MAIN_MARK`, `LAUNCHER_MARK`): the main mod's
   `adapters/in/logic/entry-screen.js` holding the line
   `export const OPEN_COMMIT_PANEL = "open-commit-panel";`, and the launcher's
   `pick-main.js` holding `export const LAUNCHER = "workbench-commit";`. A name other than
   the shipped one is said: `workbench is installed as workbench-2: that copy is updated.`,
   or `mods/workbench holds another mod, so workbench installs as workbench-2.`
4. `readMain(fs, from, { button, mod })` (`layout.mjs`) reads `main.json` and `toMainGit`
   accepts it; what is wrong goes to stderr. `button` is true only on macOS
   (`process.platform === "darwin"`): elsewhere the tab bar ends with the window's minimize,
   maximize and close buttons. `mod` is the main mod's install name.
5. `herdr-app status` answers (Herdr is running).
6. For each mod (`installPlace`): the app home's `mods/<name>` is not a link (for example
   to this repository's mod, for live development: remove the link to install a copy), and
   the folder it is (links above it resolved) is not the repository's mod folder, doesn't
   hold it and doesn't sit inside it, compared as folders (device and inode), so no other
   path to the same place hides it, a case-only difference or the data volume's
   `/System/Volumes/Data/…` name included. What is wrong, or a check that fails
   (`Cannot check …`), goes to stderr.
7. `herdr-app check` on each of the repository's two mod folders, before anything is
   copied; one that fails stops the install with its exit code. (So a copy installed as
   `workbench-2` is never checked under that name.)

Then it writes:

8. `carryAppFiles`: `settings.json` and `console.jsonl` from the app home's `git-tools/`
   folder (what an older install of the git screens kept) go into the main mod's own
   folder (`workbench/`, `appFolder`) when that doesn't have them yet; the new mod's own
   file always wins, and the old ones stay. Each is written beside its place under a hidden
   name and linked into place, which fails rather than replace a file that appeared
   meanwhile. It prints `git-tools/settings.json copied to workbench/settings.json.` and the
   like. `remote-saves/` is not carried. This runs before the copy: the new mod writes its
   own files there once it loads. An old file that is a link is copied from the file it
   links to; one whose file can't be read is named
   (`Cannot copy <from> (a link to <target>) to <to>: …`), a problem. The copy has the old
   file's permissions, and only its owner may read it until then.
9. `copyMod(fs, from, to, pid, { first })` for each mod → `{ written, same, removed }`, printed as
   `mods/<name>: N files updated, M already the same.`, with `, K removed` before the period
   when it removed any (`copyReport`). Tests (`*.test.mjs`) are not copied, nor a folder
   that holds only tests. Only a file whose bytes differ is written, first whole under a
   hidden name beside its target (created exclusively; only this run's are cleaned up), and
   the renames come after the last write, so a write that fails leaves every file already
   there whole: Herdr reloads every copy of the mod each time a file in its folder is saved,
   but not for hidden files. Everything the app home's mod folder holds and the repository's
   doesn't (an older version's files, tests an older install copied, an icon taken out) is
   removed after the writes. On a volume that ignores case, an entry whose name changes only
   in case (or in its Unicode composition) is renamed, not removed. An entry that turns from
   a file into a folder or back is removed before the writes; a run that fails there
   finishes when run again. A link inside the folder is never followed: it is replaced by
   what goes there, or removed. The folders go first, each before what it holds, so a link
   where one goes is replaced by a real folder before anything under it is looked at. Then
   every path to be written or removed is checked to be inside the mod folder, its folder's
   links resolved and compared by device and inode; one that leads out stops the copy before
   any file is removed or written
   (`<path> leads out of <mod> (a link on the way): nothing there was removed or written`).
   `first`, the mod's mark file, is written and renamed before the others, so a copy that
   fails partway leaves the mark among the files in place. `gpui-kit.d.ts` and `jsconfig.json`, which
   `herdr-app check` writes into the repository's mod folder, go over like any file; Herdr
   does not reload on them. A copy that fails stops with exit 1:
   `Cannot copy to <mod>: <why>. Files already there are whole.`
10. When `layouts/workbench.json` is there but its `layoutPrint` (the sha256 of its JSON
    without `link_handlers`, so spacing and line ends don't count either) is not the one in
    `<app home>/<appFolder>/built-layout.sha256` (`BUILT_LAYOUT`; no note, or one that can't
    be read, matches nothing; JSON that is no object, such as a list of blocks, has no
    `layoutPrint` and matches nothing either; `layoutOrigin`: a layout that can't be read or
    isn't JSON counts as built here, and `writeLayout` refuses it in step 11), it is first copied to
    `<app home>/<appFolder>/old-layouts/<UTC time>/workbench.json`
    (`layouts/workbench.json was not built by this install: copied to … before it is rebuilt.`);
    a copy that fails stops with exit 1 (`Cannot copy … It was not rebuilt.`) and the file
    as it was.
    The first time only (no `layouts/workbench.json` yet):
    `herdr-app do layout.clone '{"name":"git-tools","as":"workbench"}'` when an older
    install's `layouts/git-tools.json` is there (`Layout workbench was made from your
    git-tools layout, with its sizes and what it showed; git-tools stays as it was.`), else
    `'{"name":"main","as":"workbench"}'`, so the person's clicks (sizes, shown or hidden,
    theme pick) come along. `layout.clone` refuses a name that exists, so after that the
    file is rebuilt in place.
11. Writes `layouts/workbench.json` (`writeLayout` in `layout.mjs`, with `side-viewer` in
    the carried `link_handlers` renamed to the main mod's install name). When this run
    cloned the layout, or copied aside one with no note (`layoutOrigin` `"unrecorded"`: no
    `built-layout.sha256` there), the main mod's install name goes at the end of its
    `link_handlers` when missing (`add`): Herdr adds a mod to a layout's list only the first
    time it sees the mod. A layout this install wrote keeps its list, and so does one copied
    aside while a note is there (`"changed"`: one it wrote and the person changed since, or a
    note that can't be read), which may be a list the person emptied. It
    is written with `replaceFile`, so a link stays a link with its permissions. Once written,
    the file's `layoutPrint` goes to `built-layout.sha256` (only when it differs, with
    `replaceFile`); a note that can't be written is a problem (`Cannot write <note>: <why>.
    The next run copies layouts/workbench.json aside before it rebuilds it.`, exit 1 at the
    end). What other installed mods have in the layout stays (`isOther`, `keepOthers`; Layout above).
    It names on stderr
    what the old file had and the new one doesn't (`droppedReport`; the exit code stays 0),
    runs `herdr-app do layout.switch '{"name":"workbench"}'`, and stops, printing Herdr's reason,
    if Herdr says `layouts/workbench.json was not applied: <why>` among `herdr-app status`'s
    errors or in the app home's `layout.error` (`layoutRefusal`). Herdr loads the layout
    during the switch and writes that line there when it can't; a line about another layout
    doesn't stop it. Neither does a reason made only of Herdr's look problems (`lookProblem`:
    `theme "…" is not one of …`, `themes/….json: …`, `colors.…: "…" is not #rrggbb or #rrggbbaa`,
    `minimum_contrast … is outside 1..21`, `font_weight… … is outside 100..900`,
    `font_size … is outside 6..72`, joined by `; `): Herdr writes those, in the same form,
    after the layout applied. A value is quoted as Rust's `{:?}` writes it, so a `; ` inside
    quotes is the value's (`lookParts`). The install prints `Herdr says a look setting is wrong (this install adds none):`, the reason,
    `Look in Herdr's settings.json and the theme it names, and in the look settings of layouts/main.json (theme, colors, font_size…), which this layout copies.` (a layout's own look wins over the person's, and this one is built from
    main's on every run) and `Fix it there. Until then that note would also hide a refusal
    of this layout: if the Git panel doesn't show, run this again once it's fixed.` on
    stderr, and goes on.
    When the layout applied it prints `Layout workbench is shown. cmd-shift-l switches
    layouts; Herdr's main is unchanged.`, before any look note.
12. `renameInLayouts`: in each personal layout (`layouts/*.json` but `main`, `terminals`,
    `win98` and `workbench`; an older install's `git-tools.json` among them), `side-viewer`
    in `link_handlers` takes the main mod's install name in the same place (a name that
    would then come twice is kept at its first place). Only a file whose list names
    `side-viewer` is written; any other is left byte for byte. It is written whole, as JSON
    indented 2 spaces (`replaceFile`; its own formatting is not kept), and named: `<file>: link_handlers side-viewer → workbench`. One that can't be
    read or isn't JSON is named and left as it is.
13. Under `Shortcut keys (<path>):` it adds the keys of the repository's `keys.json` to the
    app home's (`keysFor` gives `mod.open:<shipped>` and `<shipped>.<command>` the install
    names; `mergeKeys` merges). A key already bound the same is left (`… : already
    there.`). A key the person bound to another action stays theirs wherever it shadows the
    one wanted (in the same section; in any section for a `global` or `terminal` key; in
    any but another layout's section for a layout's key, as one layout shows at a time) and
    is reported with what to bind by hand. The binding an older install added,
    `"cmd-o": "mod.open:side-viewer"` in `global` (`OLD_KEYS`), is replaced only when it is
    still exactly that and the new binding can take its place (`… an older install's:
    replaced.`); one the person changed stays theirs. A missing (`No keys.json yet: …`),
    invalid or non-object `keys.json` is left and the lines to add are printed. A changed
    file is written beside the real one with its permissions and renamed over it
    (`replaceFile`), so a link stays a link. A `keys.json` that can't be merged otherwise
    (a failed write) prints the error, `keys.json was not changed.` and the keys to add by
    hand.
14. The mods an older install left, `mods/git-tools` and `mods/side-viewer`. Without
    `--remove-old` they stay, and a note names them: Herdr still runs them, `side-viewer`
    takes cmd-clicks as well in a layout whose `link_handlers` still name it, and the
    `git-tools` layout still shows `git-tools` with its old keys (`layout:git-tools`); the
    note ends with the command to move them. With `--remove-old`, only a mod nothing names
    any more is moved (`namedBy`): no personal layout (`layouts/*.json` but `main`,
    `terminals`, `win98`) has it in `link_handlers` or shows it in a block, and no key in
    `keys.json` reaches it (`actionMod`: `mod.open:<name>`, `{"command": "mod.open", "args":
    {"name": "<name>"}}`, or `<name>.<command>` as a string or an object's `command`;
    `keysFor` renames the string forms by the same reading), a `layout:<X>` section counting only while `layouts/<X>.json` is
    there. A file that can't be read counts too. One still named stays, with
    `mods/<name> stays in mods/: these still name it:`, one line each, and what to do on
    stderr, a problem. So `git-tools` moves only once `layouts/git-tools.json` is gone.
    After every other step, each mod free to go is renamed to `<app home>/workbench/old-mods/<UTC time, such as
    2026-12-10T09-41-07Z>/<name>` (`--remove-old: no older mod to move.` when none is
    left); one that can't be moved (across volumes, `EXDEV`) stays in `mods/`. Nothing is
    deleted.
15. On macOS only, when the router app of an older version is still at
    `~/Applications/Side Viewer Router.app` (or `$SIDE_VIEWER_ROUTER_APP`, where an older
    install put it), a note says to give its extensions back, then delete it:
    `"<app>/Contents/MacOS/SideViewerRouter" --restore` and where it is explained:
    `(README.md, "Upgrading from the router")`. That app was the default app for
    some extensions, so it gives them back before it is deleted: pick the original app, not
    Side Viewer Router, in each macOS confirmation window it brings up, one per file type;
    deleting it first leaves the extensions with no record to give back. Extensions no other
    app claims (`rbw`, `cp`) stay with it until it is deleted.
16. `Installed.` and exit 0; after a problem in steps 8, 11, 12, 13 or 14,
    `Installed, with the problems above.` and exit 1.

`install(…)` takes `fs`, `platform` and the `herdr-app` runner as arguments;
`install.test.mjs` runs it against a temporary app home and a stand-in `herdr-app`, under
bun and under node.

`layouts/main.json` is never written, nor any layout Herdr ships.

### Keys: `keys.json`

`global`: `cmd-o` → `mod.open:workbench` (the path picker, in every layout). Section
`layout:workbench`: `cmd-k` → `mod.open:workbench-commit` (the launcher, which opens the
Commit panel), `cmd-shift-g` → `layout.toggle:git-log`, `cmd-shift-v` → `workbench.vcs-ops`
(a mod command: every shown copy gets it, and `takesVcsOps` in `vcs-ops.js` lets one of
them open the popup), `cmd-shift-n` → `workbench.new-worktree` (the same way, running the
popup's New Worktree… at once; `VCS_COMMANDS` in `vcs-ops.js` names both). The install
gives `mod.open:` and the mod commands the mods' install names (`mod.open:workbench-2`,
`workbench-2.vcs-ops`, `workbench-2.new-worktree`, `mod.open:workbench-commit-2`); the
section stays `layout:workbench`, the layout it builds. Added from the gallery under other
names, the section takes the layout file's name (`layout:workbench-2` for
`layouts/workbench-2.json`), and `mod.open:` and the mod command take the mods' (the
`content.mod` of that layout for the main mod). The gallery renames each only when its own
name is taken, so they may differ. Nothing renames the keys then: the person adds them by
hand after the gallery (README).

### Mod: `mods/workbench/`

`mod.json`: `{ "place": "none", "title": "Workbench", "focusable": true, "overlay": { "kind": "popup", "at": "top", "offset": 0, "width": 1, "height": 1, "frame": "none" }, "link_handlers": [{ "kind": "file", "pattern": "." }] }`.
`title` is `TITLE` in `mod-name.js` (`mod-name.test.mjs` compares the two). `focusable`
lets Herdr hand a shown copy the keyboard (`pane.go`), with a `"focus"` command that the
copy answers by focusing its own handle; Herdr sends `"focus"` again when a popup over that
copy closes. The viewer needs it for cmd+S (Watch out); the git panels and tabs answer it too
(Commands below). The overlay is the path picker, `mod.open:workbench` (`cmd-o`): the whole
window, with the card drawn by the mod (a popup's `width` in px doesn't shrink with the
window). `at` and `offset` are not in `herdr.d.ts`'s overlay spec; `herdr-app check`
accepts them. The link rule's pattern is link-target.js `LINK_PATTERN`, `.`, any file path,
and `link-target.test.mjs` keeps the two equal.

**Two kinds of copy.** `main.js`'s `Workbench` view starts one of two copies for each
copy Herdr starts, chosen once from its props in `init` (`entry-screen.js` `isViewer`), and
hands `init`, `render` and `close` to it. Every copy whose props have no `view` is a file
screen: a file popup's (`popup: true`, `ViewerPopup` in `adapters/in/viewer/file-popup.js`),
the overlay `mod.open` opens (the path picker, `PickerOverlay` in the same file), and every
other one an editor pane (`EditorPane`, `adapters/in/viewer/editor-pane.js`): one opened
beside a conversation or in a tab of its own (`file`), and a layout block with no props at
all, which starts empty. Every git screen names its screen in `props.view` and
goes to `GitTools` in `main.js` (below), the copy that opens the Commit panel for the
launcher too (`view: "open-commit-panel"`, `OPEN_COMMIT_PANEL`). `link.js` is the link
handler's entry, which Herdr loads apart from any view. A file popup is not the
`mod.json` overlay: it is opened with `openOverlay {mod, kind: "dialog", width: 0.8,
height: 0.8, props: {popup: true, file, space, conversation}}`, `conversation` the pane
address with its `<machine>/` prefix or null (overlay props are not stored, so ADR 0006 does
not apply). An editor pane beside a conversation is opened (a file popup's `옆에 두기`, a
cmd-click or a pick with no editor pane to take it) with `pane.split {direction: "right",
mod, props: {file, space, id, conversation?, editor}}`; `props.file` is the absolute path
to open first, `props.space` the space id without its `<machine>/` prefix (no machine name,
ADR 0006), `props.id` the opening's id (`[A-Za-z0-9_-]`), a new one,
`<seconds>-beside-<n>` (viewer-popup.js `besideSplit`), not the request's,
`props.conversation` the pane id of the conversation that sent it, also without its
`<machine>/` prefix, and `props.editor` the pane's key for its drafts and its restored tabs
(editor-start.js `editorId`). An editor pane in a tab of its own has the props
`{file, viewerTab: true, editor, handoff?, space?}` (open-file.js `editorTabOf`; `viewerTab`
is the stored name of the mark, kept so tabs saved before still read as one). Props from
before the `editor` key are read in one place, editor-start.js `paneStart` (README's
"Editor pane").

**Its name.** Herdr knows the mod by its folder's name. Its gallery adds the mod under
another name (`workbench-2`) when `workbench` is taken, and changes the layout's
`content.mod` to match. Herdr has no call that tells a mod its name, so `mod-name.js`
reads it once, when it loads, from the path QuickJS writes in an `Error`'s stack
(`    at <anonymous> (<app home>/mods/<name>/core/ports/mod-name.js?v=1:48:24)`), and
falls back to `SHIPPED`, `workbench`, when no frame has that path. Every `mod` the screens
hand Herdr (`openOverlay`, `tab.new`, `pane.split`), every `mod` they look for in
`panes()` and `layout()` (`focus-repo.js`, `space-tabs.js`, `git-panel.js`, `ui.js`
`showConsole`, terminal-insert.js `viewerPaneOf`), the mod commands the viewer runs
(`<name>.show`, `<name>.click`), the paths `image()` and `svg()` get
(`mods/<name>/icons/…`, `ASSETS`), `extensions.json`'s path, its shared-state keys but
three (`sharedKey`: `<name>.<key>`), and its folders in the app home go by it: the git
screens' folder is `workbench/`, or `workbench/installed-as/<name>/` under another name,
never one of the app home's own (a mod installed as `layouts` would write over a layout);
the viewer's data folder is `data/<name>/`, and its shell handoff folder on another machine
`~/.cache/<name>/shell/`. What lies in a repository keeps `KEPT`, `git-tools`
(`refs/git-tools/…`, the scratch index files, `gittools.*`), and so do three shared values
every installed copy reads (`commonKey`: `git-tools.<key>`): the write lock, as copies under
two names may write to the same repository; the tab record, as the panels of one follow a
tab the other opened (a layout switch leaves the tabs; an entry of a copy under another name
than `workbench` carries that name, `mod`, so it counts only for that mod's pane); and the
repository changes on `git-tools.bus`, which every copy posts there and hears there besides
its own bus, `workbench.bus` (`changes` in `bus.js` `makeCopy`). Renaming the mod leaves
what repositories and other installed copies already hold where it is. The path in the
stack has its links resolved: a mod folder that links to a folder of another name reads
that folder's name.

The files sit in folders by role, ports and adapters. Imports go `adapters/in` → `core`
← `adapters/out`: nothing under `core/` imports `herdr`, `gpui-*` or `adapters/`
(`.oxlintrc.json` fails it), so bun loads every core module as it is. Screens may import
out adapters (`makeGit`, the locks, the bus) directly; an out adapter never imports a
screen. A file's name is unique across the folders, so the rest of this brief names files
alone. Every `*.test.mjs` sits beside the module it tests; one that reads several
files sits with them (`commit-move`, `commit-press`, `log-wait`, `idle-reads`, `vcs-widget-start`, `status-bar-scene` in `adapters/in/panels/`;
`console-view`, `diff-nav-scene`, `diff-list-scene`, `read-marks-scene` in `adapters/in/tabs/`; `push-shown`, `remotes-shown`, `system-popup-scene`, `status-settings-scene`, `pr-popup-scene`, `worktree-pr-scene` in `adapters/in/dialogs/`; `failure-fields`, `failure-words`, `first-reads`, `screen-fields`, `tab-storage`, `ui-ids` in
`adapters/in/shared/`).

```text
mods/workbench/
  main.js, link.js          the view's entry and the link handler's; Herdr looks for them here,
                            and nothing imports them
  mod.json, extensions.json the mod's settings; the viewer's listed extensions
  icons/                    theme/ (the Icon theme), ui/ (UI icons), phosphor/ (the Status bar's
                            and the PR screens' icons), the mod's own line icons
  jsconfig.json, gpui-kit.d.ts   types for an editor
  core/                     knows neither herdr nor the screens
    domain/                 rules as pure functions: git's (tree, merge-chunks, rebase-plan,
                            branch-order) and a shown file's (views, document, history, links,
                            edit-state, markdown-blocks, checkbox); the Status bar's item
                            table (status-items); a pull request's worktree and the
                            agents in it (pr-worktree), and what blocks one (blockers,
                            check-log)
    app/                    the git modules that run git and read its answer: git-*.js
                            (all but git.js, git-console.js and git-port.js); what the viewer,
                            the path picker and the link handler decide; system-open; what
                            the Status bar reads and shows (status-read, status-system,
                            status-settings); gh and the pull requests it reads (github,
                            pr-read, blockers-read, check-read); the worktrees the terminals and
                            agents are in (worktree-places)
    ports/                  git-port.js: what core expects of a git runner; mod-name.js: the
                            installed name; remote-results.js, write-refusal.js;
                            status-port.js: the Status bar's port
    i18n/                   i18n.js and messages-<area>.js (core's git modules word errors and times)
  adapters/
    in/                     the Herdr screens
      panels/               view-commit, commit-form, commit-stash-tab, view-log, log-branches,
                            log-list, log-details, log-filters, log-pick, log-rewrite,
                            view-files, view-vcs-widget, view-pr-button, view-log-button, view-panel-tabs,
                            view-status-bar
      tabs/                 view-diff, view-console, view-compare-files, view-compare-branches,
                            view-file, view-revision-tree, view-history-tab, view-update-info,
                            view-icon-sheet
      dialogs/              every other view-*.js: dialogs and popups (view-file-popup among them);
                            pr-blockers (the PR popup's Blockers view), pr-lines (its lists)
      viewer/               editor-pane.js (the editor pane's copy), file-popup.js (the popup and
                            picker copies), file-view, editors, tab-strip, header, find-bar,
                            markdown-view, code-card, code-view, image-view, markdown-document
      picker/               picker-view.js (the path picker)
      shared/               ui.js, serve-actions.js, space-tabs.js, code-rows.js (the git
                            screens'); notice-view.js (the viewer's and the picker's);
                            pr-state.js (what the PR button's and the popup's copies share);
                            read-state.js (the Read marks a screen shows)
      logic/                the screens' pure modules and data (graph, read-turns, later,
                            icon-theme, icon-theme-data, files-tree, file-edit, ui-size, recent,
                            entry-screen, find, find-turns, rendered-find, markdown-chunks, diff-nav,
                            status-face, system-rows, status-settings-rows, pr-rows,
                            blocker-rows, ...)
    out/                    git.js (the runner), git-console, clock, folder-watch,
                            app-files, bus, lock, files-data, host-failure,
                            system-lang; file-access, open-beside, markdown-image-loader,
                            listed-extensions, shell-pane (the viewer's); draft-store (the
                            editor pane's)
```

**The viewer's files.**

- `editor-pane.js` (`adapters/in/viewer/`, `EditorPane`): the editor pane's file tabs, the
  tab row and its menu, closing and the ask band, drafts and the restore, the requests it
  takes. `file-view.js` (`FileView`): one shown file, its reads, the watch, edits and saves,
  find, the language read, the tab and shell commands' wiring. `file-popup.js`
  (`ViewerPopup`, `PickerOverlay`): the file popup and the path picker's copy. `main.js` and `link.js` are the entry files Herdr
  looks for at the mod root, beside `mod.json` and `extensions.json`; they import from the
  folders below, and nothing imports them.
- `core/`, the viewer's decisions. Nothing in it imports `herdr`, `gpui-*` or
  `adapters/`, so `bun test` and `node --test` load its modules; each test sits beside
  its module.
  - `core/domain/`, the rules on a shown file and its text: `views.js` (extension → view
    and language, `extensions.json`'s groups (`groupsOf`), size limits, what a file's
    probe stops, which views switch and take
    typing, the editor options), `document.js` (notices, header label), `history.js`, `links.js` (link
    clicks in the markdown view, remote links among them, watch decisions, `normalize`: the
    one path form of links, markdown images and the picker's candidates), `edit-state.js`
    (unsaved edits, disk changes, save results and remote save failures, the header's status,
    handing edits to a tab, checkbox clicks), `edit-handoff.js` (what a view keeps of the edit
    it handed to a new tab), `markdown-blocks.js` (markdown → blocks;
    `literalStart` keeps a heading or cell that starts like a list one line of text),
    `checkbox.js` (turning over a task line), `editor-tabs.js` (an editor pane's tabs:
    preview and pinned tabs, reopening, closing, the restore text).
  - `core/app/`, what the viewer, the path picker and the link handler decide around a
    file, a machine and a conversation: `request.js` (the handoff from `open-beside.js`, and
    whether a request's space is the viewer's), `link-target.js` (a cmd-click's conversation
    and file, the link rule's pattern), `file-probe.js` (the command that asks a
    machine for a file's size, time and first bytes before anything reads it, and its
    answer), `image-copies.js` (image check and size by first bytes, copy names, cleanup),
    `markdown-images.js` (the pictures alone on their line and the file each points at), `svg-preview.js`
    (edited svg previews), `terminal-insert.js` (`>_`'s folder, shell state, commands,
    notices), `sent-conversation.js` (the shared-state keys `workbench.conversations` and
    `workbench.openings`; taking an opening once, remembering, forgetting and finding a
    tab's sent conversation), `viewer-tab.js` (props with the editor id, an older build's handoff file, tab placement and name),
    `open-file.js` (opening a file for a cmd-click and a pick, `openFile`: the order of the
    request, the wait for an answer and the file popup, run with Herdr's functions it is
    given),
    `machine.js` (the space value, the viewer's machine, the existence and home commands and
    their answers, `FIND_HC`, the header's actions), `path-picker.js` (candidates from
    terminal text, `CHECK_LIMIT` 200 and `PICK_LIMIT` 30, the filter, the conversation to
    read, where a pick opens: the tab's editor pane or a file popup), `viewer-popup.js`
    (a file popup's props and overlay, the split of `옆에 두기` and its failure notice, what
    each kind of viewer can do (`featuresOf`), the shared-state key `workbench.popup` and
    the popup to close, and its ways out, `popupExits`), `drafts.js` (the editor pane's
    drafts: their names, what a draft file holds, the next write, the 30-day cleanup, other
    panes' drafts to bring back, what a draft becomes once its file is read), `editor-start.js`
    (an editor pane's key from its props, the tabs it starts with, the cursor lines, the open
    panes of this run).
  - `core/ports/`, what an answer or a refusal from outside means: `remote-results.js`
    (`cksum` marks, refusal kinds, `unavailable`, remote save failures), `write-refusal.js`
    (a refused `writeTextFile` on this computer: changed, permission, large or other).
  - `core/i18n/`, the language and the words: `i18n.js` (`systemLang`, the language from what
    system-lang.js reads, the asking-again delays `askAgainAfter`, the translator `tr`, and
    `wordsOf`, which hands a pure module its `tr`) and the `messages-*.js`
    tables (below).
- `adapters/in/`, the viewer's screens, drawn with `gpui-kit` and `gpui-base`.
  - `viewer/`, the viewer's drawing: `header.js`, `find-bar.js`, `markdown-view.js`,
    `editors.js` (the editor pane's editors: the only viewer module that makes an `EditorState`),
    `code-card.js`, `code-view.js`, `image-view.js`, `tab-strip.js` (the editor pane's row of file
    tabs: titles, the preview's dimmer italics, the unsaved dot, ×, sideways scroll that keeps the active
    tab in sight), and `markdown-document.js`, which keeps the markdown
    rendering's chunk views (`MarkdownChunk`, one nested `View` per chunk).
  - `picker/`, the path picker: `picker-view.js` (`PathPicker`: its state, the reads behind
    it, keys and drawing).
  - `shared/`, what the viewer and the picker both draw: `notice-view.js` (notices and the
    loading arc).
  - `logic/`, the screens' pure calculations, tested like `core/`: `find.js` (the find
    bar's matches, steps, seed, count and the marks beside the editor), `rendered-text.js` (a block's shown text and
    each character's source span), `html-entities.js` (the HTML named entities it decodes), `rendered-find.js` (the rendering's matches, paints,
    keys and the scroll anchor), `markdown-chunks.js`
    (blocks → chunks of about 4000 characters, a chunk's first code card, the per-copy parse
    memo), `code-blocks.js` (fence language → label, colors, shell; wrapped rows and editor
    height; card fill), `image-box.js` (the size a picture is drawn at: fitted to the room,
    and at most 420 high in a markdown document), `picker-size.js` (the path picker card's
    frame, its width in the window and its list's height, at Herdr's zoom), `tab-labels.js` (the
    editor pane's tab titles, same-name files told apart by their folders), `tab-close.js` (the
    tab menu, the tabs still to ask about before a close, and the pane the last tab takes with it),
    `draft-tab.js` (what a tab does about its draft: whole reads while it looks, whether it counts
    as unsaved, the answers the close question takes, the pane's last write),
    `card-pool.js` (which editor each code card gets: the editors of the preview's last document
    taken again by language), `view-life.js` (what a file view and an editor pane let go of
    when they go, and a late link answer's check), `line-aim.js` (the line a file popup's code rows start at, marked).
- `adapters/out/`, the reads, writes and commands that `file-view.js`, `editor-pane.js`, the link
  handler and the screens call. `file-access.js` is every touch of the shown files:
  `accessOf(machine)` gives one access per machine with `read`, `run`, `exists`, `home`,
  `mark` (`cksum`), `copy` (picture bytes), `key` (copy names) and `write` (saves, this
  computer's and another machine's; this computer's through `local-write.js`, which refuses a
  file the user cannot write, or one it could not check). `open-beside.js` hands Herdr's functions to
  core/app/open-file.js `openFile`, which opens a file for a cmd-click and a pick,
  `markdown-image-loader.js` makes the copies of pictures in markdown,
  `listed-extensions.js` reads `extensions.json`, `shell-pane.js` runs `>_`, and
  `system-lang.js` reads the system language for the viewer and the git screens alike, and
  `draft-store.js` writes, reads and cleans the editor pane's drafts in the app home.
- Import direction, `adapters/in` → `core` ← `adapters/out`, checked by oxlint
  (`bun run lint`, `.oxlintrc.json`). Screens may import out adapters directly; out
  adapters never import screens, and import no `gpui-*` (they draw nothing). In `core/`,
  `domain/` imports only `domain/`, `i18n/` and `ports/`, `app/` any of `core/`, and
  `ports/` and `i18n/` only their own folder. `adapters/in/logic/` imports only `core/` and
  `logic/`. `core/` and `adapters/in/logic/` import no bare name (`herdr`, `gpui-*`,
  `node:*`, `fs/promises`): they reach no file, command or Herdr of their own, and the tests
  load them without Herdr. Three `core/app/` functions decide the order of Herdr calls and
  get the calls as an argument, `host`: `openFile` (open-file.js; `open-beside.js` gives it
  Herdr's reads, writes, `exec` and `openOverlay`), `popupExits` (viewer-popup.js) and
  `placeTab` (viewer-tab.js; `file-view.js` gives both Herdr's `run`, `spaces` and the rest).
  The caller runs them, so the file access and the commands are its; the tests give stand-ins. Nothing
  imports a root file (`main.js`, `link.js`). The lint also fails an import cycle
  (`import/no-cycle`, which covers the `*.test.mjs` files too; the folder rules leave them
  out). Each folder's import rules sit whole in one override: a later override that sets the
  same rule for a file replaces the earlier one rather than adding to it.
  `tools/mod-folders.test.mjs` checks what the lint cannot see: a module outside the folders
  above, a test that does not sit beside its module, and a relative import or `new URL`
  that names no file. A relative import in a mod `.js` file is written in its shortest form
  (no `./../`, `a/../b`, `/./` or `//`) and names a shipped mod file: not a `.test.mjs`,
  not `main.js` or `link.js`, never above the mod root. The lint's folder rules match the
  import as written, so they rely on that form. The folders hold the git screens too
  (`adapters/in/panels/`, `tabs/`, `dialogs/`), and `tools/mod-folders.test.mjs` lets 20
  git tests that read several modules sit without a module of their name (`UNPAIRED_TESTS`).
  Two exceptions to the folder rules: `logic/shared-text.js` and `logic/vcs-ops.js` may
  import out adapters (`git-console.js`, `host-failure.js`; `lock.js`), and `file-view.js`,
  `link.js` and `shell-pane.js` import Herdr's `notify` themselves, where every git screen
  goes through `ui.js` `notify(n, t)`.
- The words on screen, in `core/i18n/`, each a `{ en, ko }` table whose keys start with its area:
  `messages-header.js` (`header.`: the switch, buttons, tooltips and the status, among
  them a file popup's `header.beside` and `header.close`),
  `messages-body.js` (`body.`: the notices and the picture error), `messages-alerts.js`
  (`alerts.`: the `>_`, new-tab, remote link, keep-beside, refused-popup and passed-click notifications,
  `alerts.besideFailedTitle`, `alerts.besideFailedBody` and `alerts.popupFailedTitle`), `messages-picker.js`
  (`picker.`: the path picker's placeholder and lines; it borrows `body.unreachable` and
  `body.windows`), `messages-find.js` (`find.`: the find bar's placeholders, count, options,
  errors, replace buttons and tooltips), `messages-editor.js` (`editor.`: the editor pane's line over a large file's
  rows or plain editor). Values go in through `{name}` places.
  The pure modules take `tr` as their last argument; without it `wordsOf` throws.
  `i18n.test.mjs` checks that both languages have the same keys and places and that every
  key is used and every key used exists; for the viewer's modules (`tools/viewer-modules.mjs`:
  the modules `main.js`'s file screens and `link.js` reach, but `core/i18n/` and `core/ports/`) also
  that every call of a function that writes a sentence passes `tr`, and that no Korean screen
  words sit outside the tables. Its rule on Korean particles covers the git tables only.
- `extensions.json` (mod root): the listed extensions in three groups, `markdown`,
  `image`, `code`. It alone says which extensions are markdown, image or code, with which
  colors; a file outside it opens only as text that passes `textViewOf`. The viewer, the
  path picker and the link handler read it under the app home while they run
  (listed-extensions.js, at `<app home>/mods/<name>/extensions.json`). A missing one fails as
  an unreadable one does: a click passes (`failed`), the picker shows the failure, and the
  viewer opens a file only as text that passes `textViewOf`.
- `link.js` (mod root): `handleLink`, the link handler mod.json's `link_handlers` turns on.
  It asks Herdr (`panes`, file-access.js, listed-extensions.js) and leaves the decisions to
  link-target.js and the opening to open-beside.js.

One mod, many screens. For a git screen, `GitTools` in `main.js` is the copy. In `init` it makes the copy's
side of the bus (`subscribe()`, set on the screen as `screen.bus`) and of the write locks
(`lockSide(bus.id)`, set as `screen.locks`), both before the screen's `init`; routes on
`props().view`; gives the screen its language (below) before the screen's `init`; runs
the `nextCommand()` loop and the event loop (a `request` event goes
to the screen's `serve`, and is answered `This screen can't run that git operation.`
when it returns false); beats the locks every 5 s (`cx.timer.every(LOCK_BEAT, …)`);
calls `bus.pump(cx)` in every render; and in `close` stops the bus and releases the
copy's locks (`locks.releaseAll()`) before the screen's own `close`:

| `view` | file | opened as |
|---|---|---|
| `commit` | `view-commit.js` (+ `commit-form.js`) | layout block `changes` |
| `files` | `view-files.js` | layout block `files` |
| `log` | `view-log.js` (+ `log-branches.js`, `log-filters.js`, `log-list.js`, `log-details.js`) | layout block `git-log-panel` in the stack `git-log` (an older layout: the block `git-log`) |
| `log-button` | `view-log-button.js` | layout block `git-log-button` |
| `pr-button` | `view-pr-button.js` | layout block `git-pr-button` (elsewhere drawn by the Log panel) |
| `pr-popup` | `view-pr-popup.js` | popup 620×470, 2px below the PR button and inside the block's right end |
| `panel-tabs` | `view-panel-tabs.js` | the stack `git-log`'s header (the Git panel's tab line) |
| `diff` | `view-diff.js` | Diff popup: dialog 0.8×0.8 of the window, not modal (`openDiffPopup` in `ui.js`); Keep Beside: `pane.split { pane, direction: "right", mod, props }`, then `pane.rename { pane, name }`; Open in New Tab and a dialog's Diff: `tab.new { name, mod, props }` |
| `push` | `view-push.js` | modal dialog 760×480 |
| `rollback` | `view-rollback.js` | modal dialog 520×460 |
| `restore` | `view-restore.js` | modal dialog 760×480 |
| `branch-new` | `view-branch-new.js` (`mode: "delete"`: Delete Branch) | modal dialog 420×214 (delete 420×190) |
| `deleted-branches` | `view-deleted-branches.js` | modal dialog 760×480 |
| `menu` | `view-menu.js` | popup at the pointer, at least 220 wide (or the width asked), wider to fit its longest label up to 560 |
| `icon-sheet` | `view-icon-sheet.js` | `tab.new { name, mod, props }` only (a check screen) |
| `vcs-widget` | `view-vcs-widget.js` | layout block `git-vcs-widget` (elsewhere drawn by the Log panel) |
| `vcs-popup` | `view-vcs-popup.js` (`mode: "abort"`: the question before an abort) | popup 380×520, 2px below the widget part pressed and inside the block's right end (question: modal dialog 420×150) |
| `vcs-ops` | `view-vcs-ops.js` | popup 300 wide, as tall as its rows |
| `status-bar` | `view-status-bar.js` | layout block `status-bar` (26px, the bottom of the window) |
| `system-popup` | `view-system-popup.js` | popup 620 wide, 330 tall with all four rows, over the System item pressed (`pressAbove` in `ui-size.js`, at Herdr's zoom) |
| `status-settings` | `view-status-settings.js` | popup 620×430 over the settings button, or its right edge at the bar's right press |
| `console` | `view-console.js` | layout block `git-console` in the stack `git-log` (`props.panel`); in a layout without it a space tab, one per space |
| `compare-files`, `compare-branches` | `view-compare-files.js`, `view-compare-branches.js` | space tab, one per kind (`space-tabs.js`) |
| `compare-diff` | `view-compare-files.js` | as `diff` |
| `compare-file` | `view-file.js` (the Revision file tab: a commit's file, or a file on disk in a tab kept from before, read only) | `tab.new { name, mod, props }` |
| `revision-tree`, `history`, `update-info` | `view-revision-tree.js`, `view-history-tab.js`, `view-update-info.js` | space tab, one per kind |
| `conflicts` | `view-conflicts.js` | modal dialog 760×460 |
| `merge-revisions` | `view-merge-revisions.js` | modal dialog 1100×680 |
| `smart` | `view-smart.js` | modal dialog 560×440 |
| `stash`, `unstash` | `view-stash.js` (also the Drop and Clear questions), `view-unstash.js` | modal dialogs 520×300 (questions 460×190), 480×260 |
| `merge`, `rebase`, `pull`, `update-project` | `view-merge.js`, `view-rebase.js`, `view-pull.js`, `view-update-project.js` | modal dialogs 560×300, 640×280, 560×230, 520×230 |
| `reset`, `reset-head` | `view-reset.js`, `view-reset-head.js` | modal dialogs 560×390, 520×300 |
| `reword`, `squash`, `drop-commits`, `extract`, `interactive-rebase` | `view-reword.js`, `view-squash.js`, `view-drop-commits.js`, `view-extract.js`, `view-interactive-rebase.js` | modal dialogs 560×340, 560×360, 480×200, by mode, 960×600 |
| `tag`, `rename-branch`, `remote` | `view-tag.js`, `view-rename-branch.js`, `view-remote.js` (`mode: "edit"`, `"add"`: an empty Define Remote that adds; `"remove"`: the question) | modal dialogs 460×190, 460×190, 520×240 (question 420×160) |
| `remotes` | `view-remotes.js` (Git Remotes) | modal dialog 560×360 |
| `patch`, `worktree` | `view-patch.js`, `view-worktree.js` | modal dialogs 560×300, 520×300 (520×420 with `pr`) |
| `create-patch`, `apply-patch` | `view-create-patch.js`, `view-apply-patch.js` (`clipboard: true`: from the clipboard) | modal dialogs 600×560, 600×500 (from the clipboard 600×460) |
| `go-to-hash`, `checkout-ref` | `view-go-to-hash.js`, `view-checkout-ref.js` | popups 320×74, 360×74 |
| `open-commit-panel` | `OpenCommitPanel` in `main.js` | an overlay the launcher opens (`openOverlay {mod, kind: "popup", width: 1, height: 1, props: {view: "open-commit-panel"}}`): runs `layout.select {stack: "panel-body", child: "changes"}` and `layout.show {id: "panel"}`, closes itself in `init` |
| none (`file`, `popup` or an overlay) | `editor-pane.js`, `file-popup.js` (the file screens, `entry-screen.js` `isViewer`) | editor pane beside a conversation: `pane.split {direction: "right", mod, props: {file, space, id, conversation?, editor}}`; editor pane in its own tab: `tab.new {name, space, mod, props: {file, viewerTab: true, editor, handoff?, space?}}`; file popup: dialog 0.8×0.8, `props: {popup: true, file, space, conversation}`; path picker: `mod.open` (`cmd-o`), the `mod.json` overlay |

Every dialog opens with `frame: "none"` (`openDialog` in `ui.js`) and draws its own card
with `dialogFrame` (10px corners, a 1px `border` line, a shadow). The size above is the
most: a form dialog is as tall as what it holds, centered; the dialogs that fill with a
list (`dialogFills` in `ui-size.js`: conflicts, deleted-branches, interactive-rebase,
merge-revisions, restore, push, rollback, smart, create-patch, apply-patch, remotes, and
the Merge Revisions dialog's questions) fill the height they were opened with. An overlay
can't grow once open, so a form dialog opens 80px taller than the height above
(`dialogRoom`, `ERROR_ROOM`): room for git's words under its rows (at most 60px,
`ERROR_BOX`, scrolling past that), so an error never covers the rows or cuts the buttons;
unseen until an error shows, as the card is only as tall as what it holds. The
conflict dialogs' questions are a 460px card over the dialog on a dark veil, as tall as
what it holds.

For a Workbench tab or pane (a screen with `props.root` or `props.folder` and no
`props.overlay`, so never a Diff popup), `main.js`
records the tab's pane with its repository (`claimTab` in `init`, again from `render`
while the record lacks its pane, nothing in `close`; see `git-tools.tabs` below). A screen that finds its pane
there also names it when it has no name yet (`ownPaneRename`): a Diff kept beside after its
file, any other after its tab when the tab is named, so a tab's pane header reads the tab's
name, not the mod's id. `newTab` and `splitPane` name the pane first when `panes()` lists
it right after; a name the pane has stays.

A screen is a plain class: `init(props, cx)`, `render(cx)`, and optionally
`command(name, cx)`, `event(e, cx)`, `close(cx)`, and `serve(e, cx)` (a dialog's request
`{ key, action, args }` for this copy to run; true when it took it). A part a panel embeds
is a class with `init(host, cx)` and `render(cx)`.

Props: every screen takes `view` and `lang` (`"en" | "ko"`: fixes its language).
`commit` and `log` take `folder` and `on` (stay on that
folder); `log` takes `filters` (`{ text, regex, matchCase, branch, user, users, date, path }`;
`user` may be `"me"` or a part of a name or email; `users` is a list of `"me"`, a part
of a name or email, `{ name }` (exactly that author) or `{ text }` (a part), added to
`user`; `date` a preset label (`"Last 24 hours"`, `"Last 7 days"`, English whatever the
language) or `{ since, until }`) and `filterOpen`
(`"branch" | "user" | "date" | "path"`). `diff`: `root, on, path, commit, status`.
`push`: `root, on, owner`. `rollback`: `root, on, files, checked, owner`. `restore`:
`root, on, owner, select, chosen` (`select`: a snapshot's hash to select first).
`branch-new`: `root, on, from, label, name, chosen, owner` or
`mode: "delete", root, on, name, unmerged, chosen, owner`. `deleted-branches`:
`root, on, owner, chosen`. `files`: only `view` (it follows the focused folder). `menu`: `key, items`.
`icon-sheet`: `look` (`"light" | "dark"`: a fixed background).
`owner` is the opening panel copy's bus id (`bus.id`): that copy runs the dialog's
write. `chosen` is true when a Log tab opened with `props.folder` opened the dialog.

Screen openers: `openDiff({ root, on, path, commit, status, oldPath }, { tab, anchor, files })`
(`files`: the list a Diff popup goes through, `diff-nav.js` `openedFrom`; none for one file),
`openRollback({ root, on, files, checked, owner, lang })`,
`openPush({ root, on, owner, lang })`,
`openRestore({ root, on, owner, select, chosen, lang })`,
`openBranchNew({ root, on, from, label, name, chosen, owner, lang })`,
`openBranchDelete({ root, on, name, unmerged, chosen, owner, lang })`,
`openDeletedBranches({ root, on, owner, chosen, lang })` (every caller
passes `lang: this.lang`, or `host.lang` in a part), and in `log-details.js`
`openCommitMenu(host, commit, cx)`, `copyRevision(commit, cx)`,
`checkoutCommit(host, commit, cx)`, `newBranchAt(host, commit)`.

Dialog writes, run by the panel copy named in `owner` from its `serve`:
`servePush(panel, e, cx)` (`view-push.js`, action `push`, args
`{ root, on, force, shown }`: `shown` is the plan on screen, `{ ok, err, branch, remote,
target, top }`), `serveRollback(panel, e, cx)` (`view-rollback.js`, action `rollback`,
args `{ root, on, files, deleteAdded }`; when a snapshot was made it calls
`panel.rolledBack(repo, { snapshot, n })` before the lock is let go, which sets the
Rollback notice), `serveRestore(panel, e, cx)` (`view-restore.js`, action `restore`, args
`{ root, on, snapshot, paths }`), `serveBranch(panel, e, cx)`
(`view-branch-new.js`, actions `branch-create` `{ root, on, name, from, checkout }` and
`branch-delete` `{ root, on, name }`; a delete that removed a branch calls the Log
panel's `noteDeleted(repo, deleted)`), `serveDeletedBranches(panel, e, cx)`
(`view-deleted-branches.js`, action `branches-restore`, args
`{ root, on, branches: [{ name, hash, upstream }] }`; the answer's list of branches not
restored is worded by the panel). The Commit panel serves `push`, `rollback` and
`restore`, the Log panel the three branch actions. A result whose words hold other
sentences (Rollback's and Restore's lists of skipped paths, Push's "the plan moved") is
worded again by the panel in its language before it goes back (`wordRollback`,
`wordRestore`).

**Hosts.** The Commit panel gives `commit-form.js`: `repo` (`{ git, root, on, folder }`
or null), `hasHead`, `included()`, `busy`, `held` (the repository `busy` runs on, which
may no longer be `repo`), `setBusy(work, cx)` (work: `{ key, args? }`, a message key
naming the write) → false when the lock can't be taken,
`writeBlock()`, `bus`, `committed(cx, repo)` (clears Included and reads again only while
the panel still shows `repo`), `refresh(cx)`, `amendChanged(cx)` (Amend was turned on or
off: the panel reads or drops the Last commit group). For
`serveRequest` the Commit panel also has `setBusy(work, cx, repo)` and
`writeFailed(text, cx)`. The Log panel gives its parts: `repo`, `frame` (`logFrame` for the panel's state: what
each part draws while the repository is looked for), `branch` (the one ref
the Commit list is limited to, shared by the Branch tree and the Branch filter),
`setBranch(ref, cx)`, `filterArgs`, `setFilterArgs(args, cx)`, `selected`,
`select(hash, cx)`, `pick(hash, cx)` (the person's own pick: drops a running hash jump),
`beginJump()`, `jumpLive(turn)`, `goTo(hash, cx, turn?)` → `true | false | null` (null:
the jump was dropped), `reload(cx)`, `busy`, `setBusy(work, cx, repo?)` → bool,
`writeBlock()`, `writingHere()` (`busy` while it runs on the shown repository, else null;
its `key` says which button spins), `spoke()` (the language changed),
`shows(repo)`, `failedOn(repo, text, cx)` (a write's failure in the strip, with the
folder name in front when the panel has moved on), `writeFailed(text, cx)`,
`fail(text, cx)`, `error`, `fetch(cx)`,
`listWidth`, `fixed`, `bus`, and `list`, `branches`, `details` (the parts). Parts:
`LogBranches` (`reload`, `command`), `LogFilters`, `LogList` (`reload`, `find`, `goTo`,
`command`, `handle`), `LogDetails` (`show(commit, cx)`, `retry(cx)`, `command`).
Filters are made before the list. Both hosts also give `t` and `lang` (the copy's), and
the Log panel `noteDeleted(repo, deleted)` and `restoredElsewhere(repo, restored)` (the
Deleted Branches dialog brought `[{ name, hash }]` back: a notice for one of them goes); parts word everything with `host.t` at draw
time and never keep `t` in a variable.

**Language.** `system-lang.js` (an out adapter) has `readSystemLang()` → Promise of
`"ko" | "en"`, or null when it isn't known (no window yet, or the command failed, couldn't
start or said nothing), for the git screens and the viewer alike. `main.js` gives each screen `this.t` (`t(key, args)`) and `this.lang`
before its `init`: `props.lang` when set (fixed), else the shared `workbench.lang`, else
English. An unfixed copy then reads the system's language in a `cx.spawn` of its `init`
(`askLang` → `system-lang.js` `readSystemLang`), writes `workbench.lang` when it differs, and when it
differs from its own it swaps `t` and `lang` and redraws (`turnTo`). A null answer (not
known) changes nothing and is asked again after 1, 3 and 10 seconds (`ASK_AGAIN`). In
`render`, an unfixed copy whose language isn't the shared one turns to it in a
`cx.timer.after(0, …)`, so every copy follows the one that read. `main.js` runs the screen's `init`,
`render`, `command`, `event`, `serve` and `close` inside `speakAs(this.t, …)`, so the
shared parts in `ui.js` speak the copy's language while one of those calls runs; in a
click handler or after an `await` they take the screen (`askOwner`, `serveRequest`,
`writeBlock`, `writeName` use `screen.t`) or an optional `tr` argument (`runningText`,
`elsewhereText`, `notRepository`), else English. `openDialog` and `openMenu` put the
language in the props: the caller's `lang`, else the running screen call's, else the
shared one, else English. `openTab` puts none (a tab's props are saved, and a saved
language would outlive a change of the system's), so a tab reads its own.

**`ui.js`** (shared parts): `MOD`, `ROW` (24), `icon(name)`; the language:
`speakAs(t, fn)`, `fixedLang(props)`, `rememberedLang()`, `rememberLang(lang)`,
`sentence(t, msg, text)` (from `i18n.js`); the Icon theme: `darkLook(color?)`
(whether `color`, default `theme().background`, is dark; read once per render),
`darkColor(color)` (true, false, or null when it can't read it), `fileGlyph(path, { dark, size })` and
`folderGlyph(name, { open, size })` (an `image` of the icon, 14px unless said);
`noteBar(id, text, t, { action: { label, onClick, busy, disabled, title }, onDismiss })`
(the notice row; the screen keeps whether it shows); `location()` →
`{ folder, on, space, loading }` (`loading`: no folder yet because Herdr is still reading
the layout one would come from, `focus-repo.js` `layoutLoading`; while a peek is open, the
place it gave before the peek in the same space, else no folder and `loading`); `LOG_NODE`, `logPanelShown()` (true, false, or null without the
node), `peeking()` (whether Herdr's peek is open over the window, `focus-repo.js` `peekOpen`), `toggleLogPanel()`, `openCommitPanel()`; `subscribe()` (a new copy side of the
bus each call), `broadcast(event)`; the write locks: `lockSide(owner)`, `LOCK_BEAT`
(5000), `runningText(label)` (`Another git operation is running: <label>`),
`elsewhereText(label)` (`Another git operation is running in another repository: <label>`),
`writingOn(screen, repo)` (the screen's own write runs on `repo`: only then its spinner
shows), `writeBlock(screen, repo)` (why a write can't start on `repo`: the screen's own
`busy` there, its own write elsewhere as `elsewhereText`, or another copy's lock as
`runningText`; null when it can), `writeName(screen, repo)` (the Progress bar's
short form of the same: the label, or `<label> (another repository)` for the screen's own
write elsewhere; null when a write can start), `readBlocked(screen, repo)` (a write, the screen's or
any copy's, runs on `repo`), `fromRepo(screen, repo, text)` (a failure as the screen
shows it: with `<folder name>: ` in front when the screen no longer shows `repo`),
`workName(work, tr)` (a work `{ key, args? }` worded in tr's language),
`takeWrite(screen, repo, work)` → bool (takes the lock with the work and its words, sets
`screen.busy` to the work and `screen.held`), `releaseWrite(screen)`,
`copyId(key)` (the copy's id for its scratch index: lower-case hex kept in
`localStorage` under `key`, or made for the run without storage), `appCopyId()` (the
same kind of id, one for the app, kept in the shared value `workbench.copy`: for the
screens `newTab` and `splitPane` open, whose props, and so whose `localStorage`, are new
each time; the compare tabs' Get and Get from Revision in Commit details use it);
dialog requests: `ASK_WITHIN` (3000), `askOwner(screen, action, args, who, cx, done)`
(from a dialog; `done(r, cx)` gets `{ ok, err, msg?, moved?, inConsole? }`, or `{ ok: false,
err, unheard: true }` when the owner didn't take it in time; `inConsole`, on a failure, says
whether the Git console has it, and the dialog's strip keeps that: `failureOf`),
`serveRequest(screen, e, label, work, cx, failed?, after?)` (from a panel's `serve`: `label` is a work
`{ key, args? }`; takes the lock on the request's repository with
`setBusy(label, cx, repo)`, runs `work(repo)`, releases,
broadcasts `changed` when the write succeeded or `changed: true`, hands the failure to
`writeFailed` (through `fromRepo` when the panel shows another repository by then; a
success there leaves its strip alone), answers the dialog with git's words, a URL's
credentials hidden and a longer text cut to 4,000 characters (`shareAnswer`): its start
and its end with `omittedText(chars, tr)` (`… 1,234 characters left out …`) on a line
between them, the msg's words hidden and cut with it so the whole answer stays within
4,000, and `inConsole: true` when `inConsole` finds the failure in git's words before
that; `after(repo, r)`, for a write that worked, is awaited after the release and before the
answer, and a function it gives back is started after the answer and awaited by nobody: New
Worktree's space, then its setup); `clip(text, tr)` does the same for a text alone (a failed push's for other
Commit panels);
`scriptedRepo(git, root)` → Promise of
true when `git config --local --type=bool --get gittools.scripted` says `true`;
`openDialog(view, props, { width, height })`, `openTab(view, props, name)`,
`openDiffPopup(view, props)` (the Diff popup, its anchor the pane focused now), `splitPane(args, name)`
(`pane.split`, noting and naming the pane it added as `newTab` does: `pane.rename` to `name` when
`paneRename` finds the pane; a refused rename is ignored; when `panes()` doesn't list the
pane yet, the pane's screen names it from `claimTab`);
`openMenu(bus, items, { width, at, lang })` → Promise of the picked `value` or null (`bus`: the
opening copy's, `this.bus` on a screen, `host.bus` in a Log panel part; `at`: `{ x, y }`
in window coordinates, a mouse event's `position`, passed to `openOverlay` as its `at`),
`answerMenu(bus, key, value)`,
`menuMetrics`; `panelFrame(id, t, { bare })` (a panel's card; `bare`: no corners and no border, for a block the layout gives `bare`), `toolbar`, `spacer`, `row`, `iconButton`, `checkbox`,
`button`, `notice`, `skeleton(t, specs, size)` (the loading skeleton: a screen's
description of its rows, `skeleton.js`, or none for the plain shape; `size`, a
`skeletonSize(id)` the screen keeps, one per list, where the list remembers its measured
height; anything else is an error), `skeletonSize` (from `skeleton.js`), `faded(id, el)`
(`el` at half opacity under a cover, element id `id`, that stops left and right presses:
what waits for its screen's repository, drawn without its tooltips, its `iconButton`s
`inert`: drawn as on, without the hand, the hover or presses), `heldText(value,
placeholder, t, size)` (an input's text, or its placeholder, as plain text: a faded field
takes no keys), `TOOLBAR_PAD`, `TOOLBAR_GAP`, `ICON_BUTTON` (a toolbar's padding and gap and an
`iconButton`'s size, for a screen sharing a toolbar's width out), `notRepository`,
`failure(text, tr, has?)` (a failure as an error strip keeps it, made once where it comes in:
`{ text, shown, inConsole }`, `shared-text.js` `prepared`, a host failure's line in `tr`'s words; `has`, as the panel that ran git
said, or else `inConsole(text)`), `failureOf(tr, r, key?)` (the same for an answer `r`, its
`msg` worded in `tr` and its `inConsole` kept), `shownOnce(text, tr)` (words made ready
the same way with no link: a read's failure, a partial Restore's list), `readFailure(tr, r,
key?)` (`shownOnce` for a read's result), `reworded(said, tr)` (readFailure's words made again in
`tr`'s language when the screen worded them, and any prepared failure's host failure words, for a tab's or a panel's `spoke`), `errorStrip`, `scrollText` (a prepared
failure's shown words, or a string hidden and cut the same way), `notify(n, tr)` (Herdr's,
title and body hidden the same way, the omitted line in `tr`), `shownText(text, tr?)`,
`dialogFrame`, `close`,
`takeEscape(el, onEscape)` (answers Herdr's `overlay.close` on `el`, so Esc runs
`onEscape(cx)` and the overlay stays; only while an inner menu, card or question is open), `textBox`,
`strokePath`, and `WindowedList` (draws only the rows in view, its own wheel handling
and a 6px thumb; `render`, `reveal`, `scrollBy`, `scrollTo`, `drawn(count)` (the rows
drawn: those that fit and one more), `want(margin)` (those rows and `margin` below them),
`nearEnd` (fewer rows held than that), and an
`onWheel(rows, cx)` hook told of every wheel step, moved or not: the Commit list reads a
failed next batch again on it).

**Screens talking to each other.** One small value in Herdr's shared state, key
`workbench.bus` (under the install name), and for the `changed` events every installed
copy hears, `git-tools.bus` (`commonKey`; `ui.js` `broadcast` posts a `changed` there and
the rest on the copy's own); each: `{ seq, era, events: [{ seq, ...event }] }`, the last 8 events. `era` is
made with the first event after the value was empty, so a copy tells numbers that started
over even once they reach or pass the one it handled. `bus.js`
(no herdr) has the pure `KEEP`, `latest`, `era`, `append`, `take`, plus `post(io, event)` and
`makeCopy(io, { id, now })`, where `io` is `{ read, write }` on the shared-state slot
(`ui.js` passes `shared`/`setShared`). `makeCopy` holds everything one copy owns: its
`id`, the number it has handled, its queue, the waiting `next()`, whether it stopped,
whether a pump is scheduled, the menus and requests it waits for and the keys it
answered. Its methods: `next`, `stop`, `pump`, `wait(key)`, `answer(key, value)`,
`request(to, action, args, within)` → `{ key, reply }`, `acked(key)`, `drop(key)`.
`broadcast(event)` and `answerMenu` set the value. Setting it re-renders every shown
copy; each copy's render calls its `bus.pump(cx)`, which on a number it hasn't handled
schedules `cx.timer.after(0, …)` in that copy and hands the new events to its screen's
`event`. A menu answer resolves `openMenu`'s promise only in the copy that opened the
menu, in that copy's own timer. `stop(unanswered)` (from `close`) ends only that copy,
and answers each request it took and hasn't answered with `unanswered`. A copy that
was away for more than 8 events gets `{ type: "changed" }` without a root (read
everything again), and each menu or request it waits for since before the last lost
event ends with null; one it began waiting for after that stays open (each wait keeps
the newest number at the time it began).
Events: `{ type: "diff-moved", to, root, on, path, commit, mark }` each time a Diff popup goes to
another file of its list (only copy `to`, which opened it, takes it, and only while it shows that
repository, `ui.js` `movedHere`: it selects the file's row); `{ type: "read-marks", root, on, by }`
after a copy (`by`) marked files as read or took marks away (`read-state.js`: the Commit panels and
Diffs of that repository read the marks again); `{ type: "changed", root, by? }` after every git write (`by`: the request's key
when a panel ran the write for a dialog; a Rollback notice on `root` ends on any
`changed` there but its own Rollback's, and on one without a root); `{ type: "menu", key, value }`
(a menu's pick, or the answer to a request); `{ type: "request", to, key, until, action,
args }` (only copy `to` takes it, only until `until`, and posts
`{ type: "ack", key }` at once).

**The write lock.** A second value in Herdr's shared state, key `git-tools.lock`:
`{ [lockKey]: { owner, label, work, beat } }`, one record per repository being written to.
`work` is the write as a message key and its values (`{ key: "commit.committing", args: {} }`):
each copy words it in its own language. `label` is the same in the holder's language,
for a copy that reads only the label; a record without `work` (written by such a copy)
is shown by its label. `lock.js` (no herdr) has `BEAT` (5000), `STALE` (15000),
`lockKey({ on, root })` (the JSON of `[on, root]`) and `makeLocks(io, owner, now)` →
`take(repo, label, work?)` → `{ ok } | { ok: false, label, work? }`,
`holder(repo)` → `{ label, work?, mine } | null`,
`release(repo)`, `releaseAll()`, `beat()`. `take` reads and writes in one synchronous
call and refuses while any live record holds the repository, the copy's own included.
The holding copy rewrites its records' `beat` every 5 s while it holds any (most writes
end sooner and never beat); a record not beaten for 15 s is dead and ignored. Only the
holder can release a record. A record that isn't well formed counts as none. Every
screen that writes keeps `busy` (its own write's work; which button spins is told by its
key, never by its words) and `held` (the repository it
holds) and goes through `takeWrite`/`releaseWrite` from its `setBusy`; panels skip their
polls while `holder(repo)` is set and read once it is gone (the Log panel's Refresh,
filter and branch changes and next batch run anyway).

**The language value.** A third value in Herdr's shared state, key `workbench.lang`:
`"en"` or `"ko"`, the system language a copy last read, the git screens' and the viewer's
alike. Written only when it changes (every write redraws every copy).

**More shared values.** `workbench.menu-rows`: the open menu's rows that settled after it opened, `{ key, states }` (a shared value and not an event: the answer can come before the menu's copy has started). `workbench.menus`: how many popup menus `openMenu` has open;
while it isn't 0, `tip(el, text)` in `ui.js` attaches no tooltip, and every screen
attaches its tooltips only through `tip` (`ui-ids.test.mjs` fails on a `.tooltip(` call
anywhere else; the menu screens draw their own). Herdr builds a tooltip once, when the
pointer comes to rest, and keeps it while the element is the same, so `tip(el, text, id)`
takes the element's id where the text can change under a resting pointer (Commit after
Amend Commit, Push naming another branch, every `button` and `iconButton`): it names the
element `<id>~<a short hash of the text>`, and a new text drops the old tooltip and
builds a new one at the next rest. `git-tools.tabs`:
`{ <pane id>: { root, on, claim, mod } }`, the Workbench tabs and the repository each was opened on
(`focus-repo.js`: `noteOpened`, `registerTab`, `whereFocused`). `mod` is the installed name
whose pane it is, written always. Two writers leave it out: the old Git mod under `git-tools`
and copies of this mod under `workbench` that some apps still run. An entry is written by the
copy of its own pane, so one without `mod` is its pane's when that pane's mod is one of those
two names, else `git-tools`'s (`pane-family.js` `ownerOf`, `UNNAMED_OWNERS`), and an entry
counts only for a pane of the mod it is for. The record is also how a Git screen's pane is told from a
viewer's (see "Two kinds of pane" below); `location()` in `ui.js`
follows a recorded pane's repository while it has the focus. `newTab` and `splitPane` put a
key no other screen has in the screen's props (`props.claim`, saved with the tab) and note
the pane `tab.new` or `pane.split` added (`panes()` before and after) under it, when there
is exactly one; they name it too, after the tab or the file. A screen's pane is Herdr's
`props().pane` when there is one, else the pane recorded under its claim, else a guess,
recorded under its claim. A guess never takes a recorded pane, and never goes by the focus: a
viewer is an unrecorded Workbench pane alone in its tab too, and once recorded it would read
as a Git screen. A tab `newTab` opened carries
its name in `props.tabName`, and the guess takes the one unrecorded lone Workbench pane of a
tab of that name (with several, none), never another tab's, and never one
a tab of that name held before `tab.new` (`props.existing`, `focus-repo.js` `panesNamed`): an
editor pane in its own tab of a file of the same name is a lone Workbench pane too. Tabs opened one after
another (Show Changes to Parents) each record their own pane while the focus is on the last.
A Diff kept beside a pane is recorded too: its props carry the pane it was split beside
(`props.beside`), and the guess takes the one unrecorded Workbench pane of that pane's tab,
none when there are several or when that pane is gone, never another
tab's, and never one `splitPane` saw in that tab before the split (`props.existing`): a side
viewer there is a Workbench pane too. A screen with neither (a tab opened by hand with
`tab.new { mod, props }`) guesses nothing. An entry without a claim reads the same and is never
claimed, except by the screen whose claim it holds when it names no mod, which writes it again with
its name (`tabRecorded` counts only an entry that names this installed copy).
No screen takes its pane out when it closes: `close` runs when the app quits too, and a
copy started again with the same props (the app restarted, or a layout switch) finds its
pane by its claim while the pane keeps its id. Panes that closed drop out on the next write.

**Two kinds of pane.** Git screens and viewers are panes of the one installed mod, and
`panes()` gives a mod pane only `pane, mod, tab, title, name, focused, zoomed`, so the
mod's name tells them apart no longer. `pane-family.js` `familyOf` does, from
`git-tools.tabs` alone: a Workbench pane is a Git screen's when that record has an entry for
it of this installed copy's, and a viewer's otherwise. A viewer records nothing: a mod pane
isn't told its own id, and a viewer's guess at it could take a Git Diff or the Console for its
own, or miss a viewer split by hand. Compare Versions and the other one-per-kind tabs
(`space-tabs.js`) and Show Console replace or pick only a Git screen's tab, so an editor pane in its own tab
named like one (`Changes Between old and new.md`, or `Console`) is never closed or picked.
cmd-o (`conversationOf`), a file opened from a terminal (`openTargetOf`), `>_`
(`viewerPaneOf`) and the renaming of an editor pane in its own tab (`ownTab`) take a viewer's pane, so a Git Diff
kept beside a conversation stands for no conversation and takes no file once it has recorded
itself. Until then it reads as a viewer: those four may take it, but nothing closes or
replaces it. The opener records it at once when `panes()` lists it right after
`tab.new` or `pane.split`; else the screen does, from a 0 ms timer its `init` sets and
again from each `render` until the record has it (`main.js` `claimTab`), once `panes()`
lists it.

**A dialog's write.** Push, Rollback, Restore, New Branch and Delete Branch never run a git write
themselves. The dialog calls `askOwner`, which posts a `request` to `props.owner` and
waits for the answer. The owner copy takes it in its own timer, acks it, and runs it with
`serveRequest` as its own write under the lock. When no ack has come 3.25 s after asking
(`ASK_WITHIN` plus 250 ms), the dialog drops the request and says
`Nothing was started: the <Commit panel | Log panel> that opened this dialog didn't respond. Try again.`;
the owner never runs a request after its `until`. A copy takes requests as it draws, and the
Git panel's Log panel behind the Git console isn't drawn: a dialog it opened (its copy id
starts with `log-panel-`, `ui.js` `subscribe`) brings it to the front before asking, as
the dialog's View in Console may have brought the console forward. An answer that never arrives says
`The result didn't reach this dialog. The <who> shows how it ended.`. An owner copy that
closes while it runs a request answers it in `close` (synchronously, `bus.stop(UNKNOWN)`),
and the dialog says
`The result didn't reach this dialog. The <who> closed while git was running; check the repository before trying again.`
and turns its buttons back on; it never says nothing started and never runs it again.
Push carries the
plan on screen (`shown`), and `servePush` reads the plan again and pushes nothing when
it moved (the answer then has `moved: true`). Every other dialog's write is a line of
`SERVE_ACTIONS` in `serve-actions.js`: `"<name>": { work: "<words key>", run: (git, root,
args, panel) => … }`, served by the Commit panel, the Log panel and the VCS widget block
alike: `conflicts-accept`, `conflicts-unresolve`, `conflicts-resolve-simple`,
`conflicts-save` (the result travels as a temporary file's path), `conflicts-keep` (the
same, written to the working file without marking it resolved), `reset`,
`restore-3way`, `patch-create`, `stash-create`, `stash-apply`, `stash-drop`,
`stash-clear`, `branch-create`, `rewrite-reword`, `rewrite-squash`, `rewrite-drop`,
`rewrite-extract`, `rewrite-drop-changes`, `rebase-interactive`, `smart-run`,
`smart-force`, `tag-create`, `branch-rename`, `remote-edit`, `remote-add`, `remote-remove`,
`remote-pull`, `remote-update`, `remote-reset`, `merge-start`, `rebase-start`,
`worktree-fetch` (the pull request's branch, for New Worktree, while the remote is still its repository), `worktree-create`,
`patch-local` (Create Patch's commit, then Patch File Settings on it),
`patch-apply`. A menu item's handler is a line of `ACTIONS` in `view-log.js` (Log
panel), `POPUP_ACTIONS` in `view-vcs-popup.js` (VCS widget popup) or `VCS_ACTIONS` in
`view-vcs-ops.js` (VCS Operations popup).

**Git and pure modules** (in `core/`, `adapters/out/` and `adapters/in/logic/`; no herdr
import, so bun tests each with its `*.test.mjs`; the git ones run against real temporary
repositories):

| file | exports |
|---|---|
| `git.js` | `makeGit(exec, on, { record, wait })` → `git(cwd, args, { timeout, env })` (`cwd` null: git starts where exec starts programs) → `{ ok, code, out, err }` and `git.read` (with the screen's clock `wait(ms, ring) → stop`, a command whose answer hasn't come 5 s past its timeout is given up on: a read is asked once more, then it is `git did not answer in N s.`; an answer takes its ring back), `PARALLEL` (4: the git commands one runner keeps going at once; the rest wait their turn, and one Herdr refuses for too many execs at once is tried again after one of the runner's own ends, five runs at most), `recordWith(fn)` (the recorder for runners made without one), `inConsole(text)` (whether `text` holds the first line of the stderr or the stdout, 10 characters or more, of one of the last 20 failed commands a recorder took, a text over 8,000 characters looked at in its first and last 4,000: an error strip's View in Console, asked once where the failure comes in) |
| `host-failure.js` | `hostFailure(line)` → `{ kind: "unreachable", machine, detail }`, `{ kind: "busy", n }`, `{ kind: "unanswered", seconds }`, `{ kind: "noProgram", program }` or null (one line of Herdr's or hc's words read back, only in the shapes seen: `<machine> is unreachable: cannot reach <machine>: <reason>` after Herdr's API name, or as hc's message without it; `<n> execs are running already`; the runner's own words; `cannot run git: No such file or directory (os error 2)`, or `env` for git; Herdr's with or without a reason, after its API name in backticks or single quotes), `unanswered(seconds)` (the runner's words for an answer that never came, `git did not answer in <seconds> s.`) |
| `git-port.js` | `READ` (the flags of a command that only looks), `chunks(paths, cost?)` (a path list split to fit one command each), `ASK_IN_C` (the C locale for a read told by git's words), `outsideRepo(r)` (whether such a read failed for being outside a repository), `missingFolder(r)` (whether such a read, given the folder with `-C`, failed for the folder not being there) |
| `git-root.js` | `repoRoot(git, folder)` → `{ ok: true, root }` or `{ ok: false, notRepo, gone, err }` (`gone`, one case of `notRepo`: the folder isn't there; git is given the folder with `-C`, never started in it) |
| `read-turns.js` | `readTurns({ stuck, now, most })` → `{ start, ask, again, busy, stuck, use, end, drop }` (a screen's repeated read: going only for `stuck` ms after it starts, a newer one may always start, up to `most` going at once through `ask`, the asks past it kept as one that `again` starts once a read ends; an answer is dropped only when a newer one was used), `pageAt(list, skip, page)` (the list with a page read from `skip` after it, or null when the list no longer ends there: a next page answered twice is placed once), `STUCK` (80 s) |
| `clock.js` | `makeClock(arm, now?)` → `{ wait(ms, ring) → stop, close() }` (the copy's one clock for its git runners: one host timer, `arm` = `cx.timer.after`, set for the soonest deadline and cancelled once no call waits; `wait` throws when the host refuses the timer and none is set; `close` drops every deadline and the timer) |
| `later.js` | `oneTimer()` → `{ after(cx, ms, fn), busy() }` (what render leaves to a timer, one at a time; a refused timer leaves nothing set), `DWELL` (500 ms), `dwell({ now, eachWaits })` → `{ moved, hold(cx, fn), late }` (a followed folder is read at once, or once it has stayed `DWELL` ms when moved to within `DWELL` ms of the move before; with `eachWaits` always the second; `hold` sets one timer for the time left; `late` says a held read lost its timer and the time is up), `GRACE` (300 ms), `grace({ now })` → `{ start(cx, fn), skip, waiting, over, end }` (a wait a screen shows only once it has lasted `GRACE` ms: `start` counts from the first start until `end`, so starting again doesn't push it back, and sets one timer per wait; `skip` makes a wait already shown over at once), `each(...fns)` (calls every fn, also past one whose task or timer the host refuses; the refusal is not thrown on, any other error is once all have run), `spawnOrUndo(cx, undo, body)` (`cx.spawn`; a refused task runs `undo` and is thrown on), `PEEK_LOOK` (1000 ms), `peekHold(peeking, resume)` → `{ hold(cx, ask?), pending }` (asked where a read would start: under a peek the read is put off with its ask, and one timer looks every `PEEK_LOOK` ms, then calls `resume(cx, asks)` once the peek is over; a hold after the peek and before that timer is true too, its ask kept, and resume runs from a 0 ms timer; false with no peek and nothing put off; `pending` says reads are put off: a screen whose own check reads nothing asks `hold` anyway then, so reads left by refused timers are made), `awayHold(away, resume)` → `{ hold(cx, ask?), read(ask?) }` (`peekHold` for the reads a screen makes on its own while nobody can see the window: `read` says a read that answers `ask` starts, so what was put off before it isn't read again; `resume(cx, asks)` gets what is still owed) |
| `folder-watch.js` | `SETTLE` (1 s), `WATCH_GAP` (1 s: the `gap` of the Commit and Files panels' folder watches), `watchSettled(watchFolder, dir, { live, wakes, wake, failed, settle, gap }, cx)` → `{ stop }` (wakes after each change and once more `settle` ms later; with `gap` (default 0: none), a wake after another waits until `gap` ms have passed and the changes and second looks of that time make one wake at its end; `stop` cancels the pending `watchFolder` call at once; a refused second look, a refused gap timer (the next wake comes at once) or a wake that throws keeps the watch going) |
| `head-watch.js` | `POLL` (10 s), `makeHeadWatches({ gitOf, every? })` → `{ listen({ on, root }, { head?, tell, shown? }, cx) → { show(shown, cx), stop, retry, know }, poke(repo?, cx?), pokeRoot(root, cx?), drawn(cx), close() }` (one watch per machine and root, shared by its listeners; reads `rev-parse HEAD` on `poke` and every `every` ms while a listener is shown and the copy was drawn (`drawn`, from its render) since the last timer, none without listeners; a timer finding the copy not drawn reads nothing and sets no timer, and the next `drawn` reads once in a 0 ms timer; a poke with no cx, or a task the host refuses, waits for the next `drawn`; every timer and task is asked of the cx of the call that wants it, and the timer's read ends in `cx.notify()`; `tell(hash, cx)`, cx being the read's task, only when a read that worked names another commit than the listener's `head`, or after `retry()` whatever commit it names; `know(hash)` sets the listener's `head` to the commit its file was read at outside the watch; `pokeRoot` pokes that root's watches on every machine; a poke during a read waits for it and reads once more; a failed read tells nothing) |
| `mod-name.js` | `SHIPPED` (`"workbench"`), `KEPT` (`"git-tools"`: the name repositories and every installed copy's shared values keep), `TITLE` (`"Workbench"`, the name on screen and `mod.json`'s `title`), `modName(stack)` (the name of the folder that holds `mod-name.js` in an Error's stack, else `SHIPPED`), `MOD` (the installed name, read when the module loads), `ASSETS` (`mods/<name>/`), `appFolder(name)` (`workbench`, else `workbench/installed-as/<name>`), `APP_FOLDER` (this one's), `sharedKey(key)` (`<name>.<key>`) and `commonKey(key)` (`git-tools.<key>`, shared by every installed copy) |
| `one-at-a-time.js` | `oneAtATime(run)` → `ask(arg)` (at most one `run` going; a newer ask replaces a waiting one, which resolves undefined without running: Commit details' branch walks while arrowing through the log) |
| `let-go.js` | `letGo(screen)` (a closing copy empties its screen: each field that holds data gets an empty value of its kind, `""` for a string over 1,000 characters, `[]` for an array, a new Map or Set, and for a plain object a copy with its own fields emptied the same way, one level deep; the screen's parts, the objects whose `host` it is, are emptied the same way; numbers, flags, functions and objects of a class stay) |
| `git-status.js` | `readStatus` |
| `file-versions.js` | `WITH_VERSIONS`, `PLAIN_NAMES` (what a diff is asked with to say its files' hashes and modes), `splitRaw(out)` → `{ files: [{ path, version }], patch }`, `readVersions(git, root, files)` → a Map of the working files' versions now, by `fileKey`: one diff against HEAD for the tracked files, one command for the others, nothing written |
| `read-marks.js` | `MARK_MS` (30 days), `MARKS_BYTES` (512 KiB), `AS_HEAD` (a listed file with no difference from HEAD), `fileKey({ status, path })`, `sameVersion(a, b)`, `markable(version)`, `committed(mark, now)`, `readState(mark, now)` → `"read"`, `"changed"` or null, `judge(files, marks, versions, before)` → `{ states, done }` (each listed file's state, and the marks committed), `countRead(files, states)`, `marksIn(text, repo, now)` (the marks file's marks of one repository, null for a text that isn't one), `changeMarks(text, repo, changes, now)` → the file's next text |
| `git-commit.js` | `commit`, `lastMessage`, `headIsPushed` |
| `git-rollback.js` | `rollback` (→ `{ ok, code, out, err, msg?, snapshot, skipped: [{ path, reason, msg }] }`; `snapshot`: the Rollback snapshot's hash or null), `wordRollback(t, r)` (`r.msg` with its list of reasons worded again in `t`'s language), `rollbackAnswer(t, r)` (what a panel serves for Rollback: `r` with its `msg` worded in `t` and `changed`, the list whole for the shared value to cut once), `rollbackNotice(files, r)` (→ `{ snapshot, n }` for the Rollback notice, or null when no snapshot was recorded or every file was skipped) |
| `git-snapshot.js` | `SNAPSHOTS` (`"refs/git-tools/rollback"`), `LIST_LIMIT` (50), `ACTIONS` (`["Rollback", "Reset", "Checkout"]`: the write a snapshot was taken before, its message's first word), `record(git, root, paths, copy)` → `{ ok, code, out, err, snapshot }` (only Rollback calls it), `listSnapshots(git, root)` → `{ ok, code, err, snapshots: [{ hash, time, files: [{ path, status }] }] }` (newest first, `status` `modified` / `added` / `deleted`), `restore(git, root, { snapshot, paths, copy })` → `{ ok, code, out, err, msg?, restored: [path], skipped: [{ path, reason, msg }], stagingSkipped: [{ path, reason, msg }], changed }` (`stagingSkipped`: restored paths whose staging stayed as it is now; `changed`: anything on disk changed, also when git failed partway), `applySnapshot(git, root, { snapshot, copy })` (a snapshot made on another HEAD put back whole and 3-way, the way `git stash apply --index` applies a stash; conflicts left for the Conflicts dialog; changed files HEAD no longer has are written as the snapshot had them instead, in `revived`), `reasonList(skipped, word?)`, `wordRestore(t, r)` (r.msg with the skipped reasons, the staging reasons and a worded cause in t's language) |
| `git-diff.js` | `MAX_ROWS` (5000), `MAX_CHARS` (400000), `parseDiff`, `readDiff` (`oldPath`: a renamed file's path before its commit; `version`: which version of a working file the rows are of), `touchesDiff(changed, root, path)` (whether watched changes can change a working file's diff) |
| `git-push.js` | `PROTECTED` (`["main", "master"]`), `readPushPlan`, `readPushFiles`, `push` |
| `git-log.js` | `readLog`, `readRefsState`, `readGitDir(git, root, { own })` (the common git folder, or with `own` the checkout's own), `refsChanged`, `stateChanged(dir, paths)` (a ref, HEAD, an operation's state files or the index moved), `folderChanged(root, paths)` (whether a change under a folder a panel lists the files of can show there: false only when every path is inside its own `.git/` and `stateChanged` is false; the Commit and Files panels' watches), `resolveCommit`, `shortenMiddle`, `labelRefs`, `formatCommitTime`, `readNotPicked(git, root, branch)` → `{ ok, err, notPicked: [hash] }` (the branch's commits whose change HEAD has no copy of, `git cherry`'s "+") |
| `git-branch.js` | `readBranches` (each local branch's `upstream` and `gone`; git's failure when git can't say which branch or commit HEAD is on), `headBranch(git, root)` → `{ ok, code, out, err, branch }` (the full ref cut, so a tag of the same name doesn't make it `heads/<name>`; `branch` null only on `symbolic-ref -q`'s exit 1, a detached HEAD; any other failure as it came, with no `branch`), `headCommit(git, root, options?)` → `{ ok, code, out, err, hash }` (`options`: the runner's, as `{ env: ASK_IN_C }`; `hash` null only on `rev-parse --verify --quiet`'s exit 1, a repository without commits; any other failure as it came, with no `hash`), `trackedBranch(b)` (its upstream, null when gone), `readTags(git, root)` → `{ ok, code, out, err, tags: [name] }`, `readFavorites(git, root)`, `setFavorite(git, root, ref, on)` (the `gittools.favorite` and `gittools.unfavorite` marks), `readMyBranches(git, root)` → `{ ok, code, out, err, email, mine }` (`mine`: branches holding a commit by `user.email`), `checkout` (git's failure as it came when git can't say whether the local branch is there), `hasRef(git, root, ref)` → `{ ok, code, out, err, found }` (`found` false only on rev-parse's exit 1; any other failure as it came, with no `found`), `isAncestor(git, root, a, b)` → `{ ok, code, out, err, is }` (whether `a` is in `b`'s history; `is` false only on `merge-base --is-ancestor`'s exit 1; any other failure as it came, with no `is`; every such question in the git modules goes through it), `localNameOf(git, root, name)` → `{ ok, code, out, err, local }` (the local branch a remote branch's checkout ends on, `local` null when no remote fits; git's failure as it came when the remotes can't be read), `checkoutRevision`, `checkBranchName`, `createBranch`, `fetchAll`, `remoteRepo(git, root, remote)` → `{ ok, code, out, err, repo }` (the `owner/name` on github.com its address names now, null for one elsewhere; git's failure as it came, code 2 for a remote that isn't defined), `fetchBranch(git, root, { remote, branch, repo })` (that branch alone into `refs/remotes/<remote>/<branch>`, with `--refmap=` so the remote's own refspecs move no local branch and `--no-tags` so no tag comes with it; with `repo`, a remote whose address isn't that repository now is refused before git fetches, `worktree.remoteMoved`; a remote that isn't defined or a name no branch can have is refused before git fetches, `log.notRemoteBranch`; after a failed fetch `ls-remote --exit-code`'s exit 2 means the remote has no such branch: `absent: true`, `worktree.branchGone`; any other failure as it came), `deleteBranch` (git's failure as it came when git can't say whether the branch or HEAD is there; refuses a branch checked out in another worktree before recording, `branches.checkedOutElsewhere`; records the branch first and deletes nothing when that fails; a branch it removed comes back as `deleted: { name, hash, upstream }`, `upstream` `{ remote, merge }` or null, read before `branch -D`; `at`: count from that commit, refuse before recording when the branch is elsewhere, and delete with `update-ref -d refs/heads/<name> <at>` then `config --remove-section branch.<name>`, a section left only a warning in `err`; a failed delete reads the branch again: gone, it is ok with `deleted` like any other, and when that can't be read either the failure has `changed: true` and `deleted`), `unmergedCount(git, root, name, from?)` → `{ ok, n }` (the commits only the branch has, or only `from` has, which `deleteBranch` asks about), `restoreBranch(git, root, { name, hash, upstream })`, `readDeletedBranches(git, root)` → `{ ok, err, branches: [{ name, hash, subject, time, upstream, restorable, reason, msg? }] }` (newest first, at most 50), `restoreBranches(git, root, branches)` → `{ ok, code, out, err, msg?, restored: [{ name, hash }], skipped: [{ name, hash, reason, msg? }], untracked: [{ name, hash, err }] }` (`untracked`: restored branches whose upstream config failed, with git's words) |
| `git-worktree-detach.js` | `spacesInside(workspace, path, on)` → `{ spaces: [name], terminals: [address] }` (the live terminals whose folder, the foreground process's or its own, is the worktree or below it, by their space, or by address for those in no space; only the repository's machine's terminals), `readDetachDelete(git, root, name, { spacesAt })` → `{ ok, target: { name, path, unmerged } }` (the worktree with `refs/heads/<name>` checked out, from `worktree list --porcelain -z`; `target` null when none has it), or the refusal (`branches.worktreeShared`, `branches.worktreeMissing` (`missingFolder` on git's words in C), `branches.worktreeUnreachable`, `branches.worktreeNotThere` (`rev-parse --path-format=absolute --git-common-dir --absolute-git-dir --symbolic-full-name HEAD` there against the repository's common git folder and `refs/heads/<name>`), `branches.worktreeInUse`, `branches.worktreeTerminal`; `spacesAt(path)` asked after every git read), `detachAndDelete(git, root, target, { spacesAt })` (reads again; `branches.worktreeMoved`, `branches.worktreeNewCommits` (any other count), `branches.worktreeOperation` (a merge, cherry-pick or revert there, `readOperation`), `branches.worktreeOperationUnread` (a newline in the worktree's own git folder) or a refusal change nothing; `spacesAt(path)` asked again after the last read; then HEAD detached at its commit only while it points at `refs/heads/<name>` and that branch is still at the commit read (`verify` in the second transaction; moved on: HEAD put back, `branches.worktreeNewCommits` with the count now): three transactions in one `update-ref --no-deref --stdin` handed over by a shell alias from `GITTOOLS_REFS`, run in that worktree's folder, HEAD read again whatever git answered (`branches.worktreeMoved` on another branch, or detached though git refused (exit 128, counted by its `commit: ok` lines) before the transaction that detaches; `branches.detachStuck` when HEAD couldn't be put back on the branch and `branches.detachUnread` when it can't be read, both with `changed: true` and the branch kept; `branches.detachNeedsGit` for git's `unknown command: symref-update`, `branches.detachFailed` with git's words otherwise); the branch's commit is read once before the count (`unmergedCount(…, oid)`) and that one is checked by `verify` and passed on; then `deleteBranch` confirmed only when `target.unmerged`, with `at` that commit; a failed delete read again: the branch gone is ok, `branches.detachedNotDeleted` when detached with the branch there, `branches.detachUnknown` when either can't be read, all with `changed: true`) |
| `asked-deletes.js` | `KEPT` (8), `keepAsked(screen, repo, target)` → the number the Delete Branch dialog sends back, `takeAsked(screen, repo, args)` → `{ ok, target }` once, or `branches.askAgain` for a number the screen didn't give for that repository and branch |
| `head-file.js` | `readHeadFile(git, root, path, { limit? })` → `{ state, text?, head?, err? }` (`state`: `text`, `none` (no file at `path` in HEAD: a new file, a git mv's new name, a folder, a link or submodule), `converted` (the path has the `ident`, `filter` or `working-tree-encoding` attribute, from the working folder or from HEAD, read with `check-attr`: checkout writes other than the blob), `binary`, `notUtf8` (U+FFFD in the blob's text: bytes that aren't UTF-8, or the mark itself), `large` (past `limit` UTF-16 units), `unfetched` (a partial clone lacks the blob or a `.gitattributes` above it, which is not fetched), `nocommit`, `outside` (told with `ASK_IN_C`), `failed` with git's `err`; the blob as stored, LF under `core.autocrlf`), `readHead(git, root)` → `{ ok, hash }` or `{ ok: false, outside, err }`, `headMoved(known, read)` (a read that worked and names another commit), `checkoutConverts(git, root, path, { commit? })` → `{ ok, converts }` or `{ ok: false, err }` (the `ident`, `filter` or `working-tree-encoding` attribute as the working folder's attributes are now, or as `commit` holds them, which git before 2.40 can't tell; `readHeadFile`'s `converted` asks both, Rollback Lines the first) |
| `git-log-filter.js` | `DATE_PRESETS` (`{ label, key, since }`: `label` is the saved English name, `key` the words), `datePreset(label)`, `dateText(t, { dateLabel, since, until })`, `isDate`, `filterArgs` (`users: [{ name } \| { text }]` besides `user`), `isHash`, `readMe`, `userOf`, `readAuthors(git, root)` → `{ ok, err, authors: [{ name, emails }] }`, `matchAuthors(authors, query)`, `readBranchNames`, `repoPath(root, path)` → `{ ok: true, path }` (an absolute path as the Path filter takes it, from the root: `""` for the root itself) or `{ ok: false, reason }` (`invalid`: not an absolute path, or a . or .. part in it; `outside`: not the root or below it) |
| `under-root.js` | `underRoot(root, path)` (the part of an absolute path below a repository root, `""` for the root itself, null outside it: the one rule `inRepo` and `repoPath` follow; paths compared as given, so a link's other name lies elsewhere), `windowsPair(root, path)` (either starts with a drive letter or a share: the pair is compared with `/` for `\` and in one case), `isWindowsPath(path)` |
| `i18n.js` | `LANGS` (`["en", "ko"]`), `pickLang(tags)`, `readAppleLanguages(stdout)`, `readLocaleEnv(stdout)`, `systemLang(platform, read)` (→ `"ko" \| "en"`, or null when it isn't known; `platform` `"macos"`, `"linux"` or `"windows"`, where an empty answer is not known), `GIT_TABLES` (the git screens' areas), `VIEWER_TABLES` (the viewer's, the path picker's and the link handler's: `header`, `body`, `alerts`, `picker`, `find`), `TABLES` (both), `askAgainAfter(attempt)` (ms before asking for the language again: 1, 3 and 10 s, then every 15 s), `wordsOf(tr)` (a viewer module's translator; throws without one), `translator(lang, tables?)` → `t(key, args)` (`t.lang`), `sentence(t, msg, text)`, `formatTime(seconds, lang, now?)`, `formatDateTime(seconds, lang)`, `formatDay(seconds, lang, now?)` (`Today`, `Yesterday` or the date), `formatMonthDay(ms, lang)` (the local month and day: `Dec 19`, `12월 19일`), `formatWeekday(ms, lang)` (the local day of the week, short: `Wed`, `수`) |
| `entry-screen.js` | `OPEN_COMMIT_PANEL` (`"open-commit-panel"`: the `props.view` of the copy that shows the Commit panel and closes itself; the launcher's mark), `isViewer(props)` (whether `main.js` starts the viewer's copy: props with no `view`, none at all included; a `view` it doesn't know is no viewer and draws the "no screen" fallback) |
| `system-open.js` | `systemOpen(kind, target, platform)` → `{ argv }`, `{ url }` or null (`kind` `app`: macOS `open`, Linux `xdg-open`; `reveal`: macOS `open -R`; `address`: macOS `open`, Linux `xdg-open`, Windows `cx.open_url` for http and https; another kind throws), `canOpen(kind, platform)` (whether the platform has a way for it: buttons and menu items without one are left out), `linkOpening(step, platform)` (a `system` or `reveal` link step's way, or `{ unshown }`), `runOpening(way, { exec, openUrl })` → `{ ok: true }` or `{ ok: false, reason, program?, code?, detail }` (`unstarted`: exec refused to start the command; `exit`: a nonzero code, `detail` its stderr's first line; `refused`: `cx.open_url` threw; never rejects, and calls `openUrl` before it waits), `openFailureText`, `openFailedNotice(kind, failure, tr)` (the viewer's notification of a failed opening: the command's words first, else what went wrong) |
| `views.js` | `IMAGE_LIMIT` (20 MiB), `TEXT_LIMIT` (1 MiB), `viewOf` (extension → view and language), `extensionOf`, `groupsOf` (`extensions.json`'s groups), `textViewOf` (UTF-8 with no NUL in the first 4096 bytes: the code view without colors), `blockerOf`, `settledProbe`, `sameProbe` (what a file's probe stops or changes), `imageState`, `blankSvg`, `sourceOnlySvg`, `rendersEmpty`, `switchable`, `editable`, `editorOf` (the editor options), `editedContentOf`, `editedViewOf` (an edited file's view when the disk no longer has one), `opensInTab`, `refreshOf`, `showsLoading`, `waitsForRead`, `PREVIEW_BYTES` (15 KB), `COLOR_BYTES` (100 KB), `colorBytesOf(text, bytes, language, limit?)` (the size of ordinary code that takes as long to color: `bytes`, more with JavaScript words of 100 characters and longer that aren't digits alone), `bodyOf` (an editor pane tab's body: the editor, code rows for preview code past `PREVIEW_BYTES`, an editor without colors for pinned code past `COLOR_BYTES`), `lookOf`, `reusable` (whether the preview tab's editor takes the next file's text), `viewPlan` (which tabs' views a pane makes and drops: the active tab's only) |
| `document.js` | `contentOf`, `failedContentOf`, `noticeFor` (the notices), `labelOf` (the header's label) |
| `history.js` | `start`, `open`, `back`, `canGoBack` (a viewer's own history, no forward) |
| `links.js` | `linkAction` (a link click in the markdown view, remote ones included), `normalize` (the one path form of links, markdown images and the picker's candidates), `isMarkdown`, `folderOf`, `watchedFolder`, `touches` (the watch's decisions), `unshownNotice` |
| `edit-state.js` | `SAVE_LIMIT` (1 MiB), `noEdits`, `typed`, `unsaved`, `putEdit`, `takeEdit` (edits handed to and from an editor pane in its own tab), `diskRead`, `discarded`, `overwritten`, `startSave` (marks the save under way, so typing back to the text read before stays an edit), `saveOf`, `saved`, `unwritten` (a save ended without writing), `overtaken` (a save stopped by a changed disk: the edits stand against what it holds, one typed back during the save included), `writeFailed` (save results and remote save failures), `statusOf`, `barOf` (the header's status), `shownText`, `checkboxToggled` |
| `edit-handoff.js` | `afterHandoff(edits, file, handed)` (a view's edits once `handed` went to a new tab: without it while it is still the view's entry, as they were when typed in since) |
| `markdown-blocks.js` | `parseMarkdown` (markdown → blocks), `literalStart` (a heading or cell that starts like a list stays one line of text), `withFootnoteMarks` |
| `find-query.js` | `queryOf`, `matchesFrom`, `replacementOf`, `replacedText`, `replaceAllSpan`, `spanPieces`, `spanOf` (the find bar's rules: a query with its options, its matches, a replacement and the one span of replace all, made at once or a part at a time) |
| `line-changes.js` | `sameRuns(a, b)` → `[[x, y, length]]` or null (the line diff, under `DIFF_STEPS`), `lineChanges(base, text)` → `{ ranges }` or null (`{ kind, start, end, baseStart, baseEnd }`, kind `added`, `deleted`, `modified` or `whitespace`; line ends and the last newline not compared), `nextChange(ranges, line)`, `prevChange(ranges, line)` (no going round), `rollbackEdit(base, text, ranges, from, to)` → `{ from, to, text }` or null (base lines in the text's own line end; a line's own trailing `\r` kept; an empty text takes the base's last newline) |
| `checkbox.js` | `toggleCheckbox` (turning over a task line's first `[ ]`, `[x]` or `[X]`) |
| `editor-tabs.js` | `noTabs` (a pane's tabs `{ tabs: [{ id, file, pinned }], active, next }`; `pinned: false` is the preview tab, at most one), `tabOf`, `previewTab`, `openPreview(pane, file, held)` (an open file becomes active; else the file takes the preview tab's place under a new id, or a new preview tab at the end; a preview tab `held` says has unsaved edits is pinned where it stands instead), `openPinned` (an open file is pinned where it stands; else a new pinned tab at the end), `pin`, `activate`, `CLOSE_KINDS` (`["this", "others", "right", "all"]`), `closePlan(pane, kind, id, unsaved)` → `{ close, ask }` (an unknown kind throws), `closeTabs` (the next active tab: the nearest to the right, else to the left), `restoreText`, `readRestore` (another version, shape or kind: no tabs) |
| `props-order.js` | `sortedKeys(value)` (a copy whose plain objects, nested ones included, have their keys in code-unit order; arrays keep theirs), `withSortedProps(args)` (a `tab.new` or `pane.split`'s arguments with `props` so sorted: Herdr gives a pane or tab its props back sorted after a restart and names its localStorage by the props' text, so every `tab.new` and `pane.split` of the mod passes through it, which `props-order.test.mjs` checks) |
| `request.js` | `REQUEST_FILE`, `CLEAR_ANSWERS` (answer files older than a minute go), `answerFile(id)`, `OPEN_HOWS` (`"preview"`, `"pin"`), `openingOf({ how, line, column })` (the opening a request carries, checked: an unknown `how`, a line or column that is no whole number of 1 or more, or a column without a line throws), `requestFrom(text, { answered, now, space, spaces, tab })` (null for a request `openingOf` refuses, with no boolean `remember`, or for another Herdr tab than the shown `tab`), `takeRequest` (whether a request's space and tab are the viewer's; a space no longer listed is no viewer's on this computer) |
| `link-target.js` | `LINK_PATTERN` (`.`, `mod.json`'s link rule), `linkOpening` (a cmd-click's conversation: the clicked pane), `linkFile` (the file from `link.path` or `link.raw`), `uriHost`, `wantsHome`, `clickOutcome` (one look on the terminal's machine), `opensElsewhere`, `passNotice` (a passed click's notification), `placeOf(link)` → `{ line, column }` (Herdr's `link.line`, `link.column`; a value that is no whole number of 1 or more is null) |
| `file-probe.js` | `PROBE` (the `sh` script that asks a machine for a file's size, time and first bytes, and whether it is a symbolic link, before anything reads it), `readProbe(stdout)` |
| `image-copies.js` | `FOLDER` (`data/<name>/images`), `COPY`, `REMOTE_COPY`, `REMOTE_COPY_TIMEOUT_MS` (120 s), `PIECE` (4 MiB), `PIECE_SECONDS` (20), `LIST`, `STALE_DAYS` (30), `kindOf`, `sizeOf` (an image's check and size by its first bytes), `copyName`, `olderCopies`, `staleCopies` (the cleanup) |
| `markdown-images.js` | `imagesOf` (the pictures alone on their line), `imageFileOf` (the file each points at) |
| `svg-preview.js` | `PREVIEW_FOLDER` (`data/<name>/previews`), `previewName`, `pictureOf` (an edited svg drawn from a copy) |
| `drafts.js` | `DRAFT_FOLDER` (`data/<name>/drafts`), `KEEP_DAYS` (30), `QUIET_MS` (1000), `MOST_MS` (5000), `DRAFT_CHARS` (400000, the editor's own limit), `DRAFT_BYTES` (1048576: what `readTextFile` reads), `utf8Bytes(text)`, `textHash`, `editorFolder(editor)`, `fileKey(space, file)`, `draftPlace({ editor, space, file })` → `{ folder, key }` or null, `draftName(key, { at, line, seq }, hidden)` (`<key>.<at>-<line>-<seq>.json`, `.hidden.json` once hidden: a name never used again), `idOf(name)` → `{ key, at, line, seq, hidden }` or null, `draftsOf(names, key, hidden)` (newest first: the later time, then the higher number), `ownDraftsOf(names, key)` (shown and hidden together, newest first: what a pane reads as its own), `draftKeys(names)`, `newLine(born, random)` (the make time in 9 base-36 digits, then 8 random of `[0-9a-z]`), `LineIds` (one load's line ids, each made later than the one before), `knows(known, id)` (`known`: `{ <line>: <seq> }`; that line's write at that number or below), `knowing(known, id)`, `knownNames(names, key, known, keep)`, `mayHoldDraft(start, key)` (true unless the pane's starting list answered without the key), `diskMarkOf(text)` → `{ diskHash, diskSize }`, `draftText(fields)` (null: over `DRAFT_CHARS`, a file over `DRAFT_BYTES` or a field it can't keep), `draftOf(json, want)` (null: broken, another `v`, another pane, space or file), `nextWriteAt(first, last)` (1 s after the last input, at most 5 s after the first unwritten one), `GONE` (the shell function telling a path surely not there from one that can't be looked into), `PARTIAL`, `LIST_ALL`, `listedWhole(lines)` (no editor folder or file left unread), `staleDrafts(listing, now)` (not written for 30 days, hidden ones and plain numbered names included), `pickOrphans(drafts, { editor, live })` (other panes' newest, none of `live`), `revivedEdit(draft, text)` → `{ step: "edit" \| "conflict" \| "same" \| "wait", edit? }` (the disk still holds the draft's starting text by its mark: edits; changed or gone: the conflict or deleted status), `draftTime(at)` (`YYYY-MM-DD HH:MM`, local), `draftStep(got, text)` (a draft or a file not read: `{ step: "retry" }`, not none), `orphanCheck(orphan, { live, now })` → `"restore"`, `"live"`, `"gone"` or `"failed"` (at the press of Restore), `draftStatus(status, notice, tr)` (the header's status with the draft's notice), `SweepTurn` (one pane at a time holds the 30-day cleanup; one closed first, a timer refused (`take`), a failed or partial cleanup (`settle`) leaves it to the next pane that asks) |
| `editor-start.js` | `RESTORE_KEY` (`editor-tabs`), `editorId(now, random)`, `editorKeyOf(props)` (the `editor` prop, else an older beside pane's opening id, else an older own-tab pane's props; null for a layout's block or an `editor` prop that is no id), `paneStart(props)` → `{ key, file, handoff, ownTab }` (how an editor pane starts from its props, those of before the `editor` key included), `opensInEditor(props)` (whether a Revision file tab shows a file on disk and offers Open in Editor), `readStored(storage, key)` → `{ text }` or `{ failure }` (a storage not read is not none), `startTabs({ stored, file })` → `{ pane, lines, keeps }` (the restored tabs, an empty restore text included, else the props' file pinned; `keeps` false after a failed read, so nothing is written over it), `keepRestore(storage, kept, text, key)` (the text written, or `kept` when the write failed), `lineOf(text, at)`, `liveKeys(value, run)`, `withLive(value, key, run)`, `withoutLive(value, key)` (the open panes' keys of this run) |
| `terminal-insert.js` | `FIND_ZSH`, `findsZsh` (the zsh looked up on another machine and on this computer under Linux; macOS keeps `/bin/zsh`), `HANDOFF_THERE`, `INSERT_KEY`, `KEY_WAIT_MS`, `PREPARE_WAIT_MS`, `shellFolder` (`>_`'s folder), `shellOf`, `shellState`, `stateOfGet`, `liveShell`, `zshOf`, `openedShell`, `splitOf`, `viewerPaneOf`, `isRemote`, `machineOfAddress`, `handoffOf`, `handoffLook`, `handoffTaken`, `prepareLine`, `keymapOf`, `insertPlan`, `insertText`, `cutOff`, `pressOutcome`, `waitsOf`, `noticeOf` (the shell's state, the commands and the notices) |
| `sent-conversation.js` | `CONVERSATIONS_KEY` (`<name>.conversations`), `OPENINGS_KEY` (`<name>.openings`), `OPENINGS_KEPT` (50), `afterRequest`, `afterStart`, `takeOpening` (each opening counts once), `rememberConversation`, `forgetConversation`, `forgottenTabOf`, `sentConversation` (a tab's sent conversation) |
| `viewer-tab.js` | `tabProps` (with the new pane's `editor` id), `tabName`, `newTabOf`, `viewerTabOf`, `ownTab`, `handoffFile`, `handoffFrom` (an older build's handoff file, taken within 60 s), `placeAfter`, `placeNow`, `placeTab` (where a new tab goes and the commands that put it there), `unplacedNotice` |
| `open-file.js` | `openFile` (opening a file for a cmd-click, a pick and a press in Files: the request with its opening and Herdr tab (the conversation's, else the `tab` given for the click), the wait for an answer and the file popup or the opener's `elsewhere`, run with the Herdr functions it is given; rejects an opening `request.js` `openingOf` refuses before anything is written), `popupOpening` (the file popup's overlay with the line and column), `editorTabOf({ file, space, now, random })` (the `tab.new` of a tab holding an editor pane, with a new editor id), `editorSpace({ on, spaces })` → `{ space }` or null (the space value an editor pane for a machine's file gets) |
| `machine.js` | `spaceValue`, `machineOf` (the viewer's machine), `addressOf`, `EXISTS`, `existingOf`, `HOME_FOLDER`, `homeOf`, `NOT_WRITABLE`, `writableOf` (its answer: exits 0 and 1 only, anything else unknown), `FIND_HC`, `systemOpens(kind, { remote, platform })` (whether Finder or the default app can act on a file: on this computer only, where the platform has a way, `canOpen`; the header and the file menus both ask it), `headerActions({ remote, newTab, beside, close, conversation, platform })` (the header's buttons: those `systemOpens` allows) |
| `path-picker.js` | `CHECK_LIMIT` (200), `PICK_LIMIT` (30), `HISTORY_LINES` (1000), `pathCandidates`, `pathOf`, `resolved`, `existingPaths`, `findPaths`, `filterPaths`, `conversationOf`, `openTargetOf` (where a pick opens: the tab's editor pane or a file popup), `pickedRequest`, `pickedSplit`, `readFailureOf`, `pickerFailureOf` |
| `viewer-popup.js` | `POPUP_KEY` (`<name>.popup`), `popupProps`, `popupOf`, `popupOverlay`, `besideSplit`, `besideFailedNotice`, `popupFailedNotice`, `featuresOf` (what each kind of viewer can do, `editor` among it: a popup makes none), `popupToClose`, `popupExits` (a popup's ways out), `spaceOn(on, { spaces, focused })` → `{ space }` or null (the space a Files panel popup reads a file on machine `on` through; null when no listed space is on `on`), `showsOpened({ opened, shown })` and `shownDiff({ opened, shown, diff })` (the popup's Diff target, only while it shows the file it opened on), `POPUP_CLOSED_KEY` (`<name>.file-popup-closed`) and `closedNote(overlay, escaped, at)` (what a Files panel popup tells the panel as it closes) |
| `pane-family.js` | `GIT_TABS` (`git-tools.tabs`), `UNNAMED_OWNERS` (`git-tools`, `workbench`: the names whose copies leave `mod` out), `ownerOf(entry, pane)` (whose a `git-tools.tabs` entry is: its `mod`, else its pane's mod when that is one of `UNNAMED_OWNERS`, else `git-tools`), `familyOf`, `panesOf` (a pane's kind: a git screen's when `git-tools.tabs` has it for this copy, else a viewer's) |
| `remote-results.js` | `changeMark` (`cksum` marks), `failureOf` (refusal kinds), `unavailable`, `saveFailureOf` (remote save failures) |
| `file-ops.js` | `REASONS` (`invalid`, `exists`, `missing`, `denied`, `unreachable`, `failed`), `validName`, `nameParts`, `freeName` (`name 2.ext`, `name 3.ext` … past the names there, case and Unicode form ignored), `createFile`, `createFolder`, `rename`, `duplicate`, `copyName`, `copyInto` (each with the runner, on this computer or another machine; nothing is ever overwritten: a name taken, a broken link included, leaves the files as they were; `copyInto` refuses a folder pasted into itself or a folder inside it, the folders compared as entries on disk however their paths are written) |
| `file-name.js` | `NAME_USES` (`newFile`, `newFolder`, `rename`, `duplicate`), `FILES_CHANGED` (`"files-changed"`: the bus event a finished name dialog sends, for the Files panel to read the folder again and select the entry), `nameJob(props)` (the props checked, or null), `titleKey(use)`, `fieldOf(job, name)` → `{ value, range }` (the name field and the part selected), `startField(job)`, `proposeField(run, job)` (a duplicate's proposed name, `file-ops.js` `copyName`), `confirmName(run, job, name, announce)` → `{ close: true, path }` or `{ close: false, field?, line? }` (where a failure is shown: under the name field or as the dialog's error line), `failureText(t, failure)` (the name dialog's decisions, without Herdr) |
| `file-trash.js` | `TRASH_INPUTS` (`confirm`, `enter`, `cancel`, `escape`), `trashJob(props)` → `{ path, folder, name }` or null (an absolute path, not `/`), `trashPress(input, { waiting, held })` → "run", "close" or "none" (Cancel and Esc close, the button and Enter move, a held Enter does nothing, nothing while a move runs), `confirmTrash(move, job, announce)` → `{ close: true }` after one `files-changed`, or `{ close: false, line }` (the dialog stays with the failure as its error line), `failureText(t, failure)` (`noTrash`, `missing` and `denied` in their own words, the rest with the detail; the Move to Trash dialog's decisions, without Herdr) |
| `file-clipboard.js` | `OSASCRIPT` (`/usr/bin/osascript`), `WRITE`, `READ` (the JXA scripts; paths go as osascript's arguments, never in a script), `writeFiles(exec, paths)` → `{ ok: true }` or `{ ok: false, reason: "noOsascript" \| "unstarted" \| "failed" \| "partial", detail?, held?, written? }` (absolute paths only, else it throws; reads the clipboard back and writes once more when it doesn't hold the written paths in order, compared in NFC, `partial` after the second with `held` the written paths it holds), `readFiles(exec)` → `{ ok: true, paths }` or `{ ok: false, reason: "noOsascript" \| "unstarted" \| "failed" \| "empty", detail? }` (the clipboard's file URLs as paths, nothing else) |
| `trash.js` | `TRASH` (`/usr/bin/trash`), `trashArgs(path)` → `["-s", path]` (an absolute path only, so a name starting with `-` is never an option; anything else throws), `moveToTrash(exec, path)` → `{ ok: true }` or `{ ok: false, reason: "noTrash" \| "unstarted" \| "missing" \| "denied" \| "failed", detail? }` (no `trash` on this Mac, exec refused with its words, trash's `NSCocoaErrorDomain` `Code=4` or `Code=513`, or another nonzero exit with the words its error quotes, else the first line it wrote) |
| `write-refusal.js` | `NO_PERMISSION`, `refusalOf`, `refusalFailureOf`, `herdrMessageOf` (a refused `writeTextFile` on this computer: changed, permission, large or other) |
| `find.js` | `MATCH_LIMIT` (10,000), `MARK_SLICES` (500), `matchIndex`, `matchAt`, `seedOf`, `findLabel`, `markShares`, `lineCount(text)` (the find bar's matches, steps, seed, count and the marks beside the editor; the lines the editor draws, which the change marks are placed among too) |
| `change-marks.js` | `rangesWithin(ranges, lines)` (the ranges on the first `lines` lines, one over their end cut there, for code rows that draw fewer lines than the text has), `changeMarks(ranges, lines, slices)` → `[{ top, height, kind }]` (the change marks beside the editor, as shares of its height, from `line-changes.js` ranges: a range covers every `MARK_SLICES` slice it touches, a slice holding several kinds is drawn as modified, then added, then whitespace, then deleted, side-by-side slices of one kind are one mark, a deletion is a mark of height 0 never joined; an unknown kind or a range outside `lines` throws) |
| `change-colors.js` | `CHANGE_COLORS` (added `ansi2`, modified `ansi4`, whitespace `ansi3`, deleted `muted`), `changeColor(t, kind)` (a change mark's theme color; an unknown kind throws) |
| `find-turns.js` | `TURN_MS` (20 ms), `WATCH_MS` (1000 ms), `SLOW_KEPT` (32), `findTurns({ now, memory })` → `{ find(cx, { source, query, limit, replacement, replacementText }, report), drop() }` (find split into 0 ms timer turns of `TURN_MS`, a new find dropping the one going; `source` a string or an array of strings each searched on its own; with `replacement` and the text it was read from the replace all span is made in the same turns; reports `progress`, `done`, `empty`, `invalid`, `vague`, `slow` and `refused`. Each turn is watched by a `WATCH_MS` timer: a turn Herdr cuts ends the search as `slow`, and `memory` (the host's find memory, shared by its bars) keeps the pattern with its options, or with the replacement as typed when the cut came while making it, the last `SLOW_KEPT` of them, none run again while it lives) |
| `rendered-text.js` | `visibleOf` (a block's shown text and each character's source span), `labelOf` |
| `html-entities.js` | `namedEntity` (the HTML named entities it decodes) |
| `rendered-find.js` | `BLOCK_GAP`, `ITEM_GAP`, `ROW_HEIGHT`, `renderedTextOf` (with `texts`, each TextView's shown text, which the find bar searches each on its own, and `text`, them joined by line breaks, where the matches sit), `renderedMatches` (the matches of that search inside one TextView each), `highlightsOf`, `blockAt`, `anchorOf`, `matchY`, `changedTops`, `textStartOf`, `cellKey`, `cellSource`, `footnoteKey`, `headingSource`, `inlineSource`, `partKey` (the rendering's matches, paints, keys and the scroll anchor) |
| `markdown-chunks.js` | `CHUNK_SIZE` (about 4000 characters), `chunksOf`, `codeCountOf` (a chunk's first code card), `sizeOf`, `parseMemo`, `parsedOf` (the per-copy parse memo) |
| `code-blocks.js` | `codeLanguageOf` (fence language → label, colors, shell), `wrappedRows`, `editorRows`, `cardFill` |
| `card-pool.js` | `cardPlan(held, spare, blocks)` → `{ cards, release }` (each code block keeps its card when its fence language and code are unchanged, else takes a free editor of its syntax language, the view's own before one the pane kept, else a new one; the editors no block takes are released), `CardEditors` (an editor pane's card editors: `make`, `park(editors, look)` when the preview tab's view goes, `spareFor(look)`, which releases those of another look, `drop()` when the pane goes), `editorsFor(pool, held, blocks, look, optionsOf, takeSpare)` (the plan carried out: `set_value`, `release`, `make`; the parked editors only with `takeSpare`, the preview tab's view, so another tab's read leaves them) |
| `view-life.js` | `letGoView(view)` (a file view that goes stops its folder watch and its rows' paint, empties its parse memo and kept texts, and gives its parts inert callbacks), `askLink(view)` → `{ turn, file }` and `stillAsked(view, ask, shown)` (a remote link's late answer acts only while the view is not gone, is the one its host shows, shows that file and followed no link since), `releasePane(pane, cx)` (an editor pane that goes disposes every view and releases the editors left in its slots and the parked card editors) |
| `line-aim.js` | `popupStart(props)` → `{ line, column }` or null (a file popup's line, checked by `request.js` `openingOf`), `aimedRows({ line, count, fit })` → `{ mark, top }` (the line's row, the last one past the end, in the middle of the view as far as the first and last screenful allow) |
| `image-box.js` | `MAX_HEIGHT` (420), `fitted`, `imageBoxOf` (the size a picture is drawn at) |
| `picker-size.js` | `PICKER_WIDTH` (640), `PICKER_MIN_WIDTH` (240), `PICKER_SIDE`, `PICKER_HEIGHT_SHARE` (0.8), `CARD_PAD`, `CARD_GAP`, `INPUT_HEIGHT`, `ROW`, `LIST_MAX`, `pickerWidthOf`, `listHeightOf` (the path picker card's frame, its width in the window and its list's height, at Herdr's zoom) |
| `messages-<area>.js` | `en` and `ko` (one file per area, see "Words") |
| `files-data.js` | `PER_FOLDER` (500), `TOTAL` (5000), `SEARCH_LIMIT` (20000), `readFolder(exec, folder, { on, platform, limit, room })` → `{ ok, entries: [{ name, dir }], limited, gone, denied, err }` (`denied`: there but without permission to list or enter it; `sh` only), `readMarks(exec, folder, { on })` → `{ ok, repo: { root, prefix } \| null, marks: { [path]: mark }, err }` (key `""`: the folder itself is inside an untracked or ignored folder), `readMark(exec, root, path, { on })` → `{ ok, mark, err }` (one file's mark, `path` from the repository's root; null: clean, ignored or not the repository's), `readSearchList(exec, folder, { on, platform, limit })` → `{ ok, repo, files: [path], limited, err }` (at most `limit` files, inside a repository or not; no submodules), `roomFor(loaded, path, total?)` (a folder's share of `TOTAL`) |
| `file-git.js` | `readFileGit(exec, file, { on })` → `{ ok: true, root, path, mark }` or `{ ok: false, err }` (the repository an editor tab's file is in and its git mark, for the tab menu's Show Diff and Show History: `root` null outside a repository, in a folder gone, or when git names the root by another path than the file's; not ok when git could not be asked), `fileRepo(git, file)` → `{ ok: true, root, path }` or `{ ok: false, err }` (the same root and path through a given git runner, for the change marks of an editor tab), `workTreeFile(git, root, path, head)` → `{ ok: true, plain }` or `{ ok: false, err }` (whether git knows the file on disk to be a regular file: in the index, with no `skip-worktree` or `assume-unchanged` (`ls-files -v` tag `H`), and `git diff-index` against `head` listing it with mode `100644` or `100755` on disk or not at all; a link, a path out of the index or gone, anything else is not plain and gets no change marks) |
| `files-tree.js` | `markLookup(marks)` → `{ mark(path), dot(folder) }`, `SEARCH_SHOWN` (200), `rankSearch(files, query, { limit })` → `{ items: [{ path, name, dir }], limited }`, `visibleRows(entries, open, failed?)` → `[{ path, name, folder, depth, open, loading? }]` (a `loading` row under an open folder neither read nor in `failed`), `keepPressed(read, now, open)` → Map (a refresh's folder reads with the unfolded folders read meanwhile; none below a folder that failed), `pressLands(folders, open, path)` → boolean (an unfolded folder's read goes in only while it is open and every folder above it read fine), `failureKey({ folder, error })` → string, `stripFailure(failures, closed)` → `{ show, closed }` (the first folder read failure not closed by hand), `pressFailure(failure, closed)` → `{ show, closed }` (an unfolded folder's failure shows and leaves the closed ones), `moveKey(rows, current, key)` → `{ current, expand, collapse, open }` (skips `loading` rows; `open`: the file Enter opens), `pressOf(row, press, { platform, popupOpen })` → `"toggle"`, `"preview"`, `"pin"` (a double-click's second press on a file), `"beside"` (Cmd held on a file on macOS, Ctrl on Windows and Linux) or null (a double-click's second press on a file while this panel's popup is open, a `loading` row), `TWICE_MS` (400), `repeatedOpen(last, next)` → boolean (the same file the same way within `TWICE_MS`), `LETTER` (a mark's letter; the marks Show Diff opens), `diffTarget({ repoRoot, prefix, on, path, mark })` → the Diff tab's file or null, `searchShown({ root, gone, rootError })` → boolean (the search box is drawn), `focusTarget({ keysAt, shown })` → `"query"` or `"tree"` (where Herdr's `focus` puts the keyboard: the tree while the search box isn't drawn), `rowFacts({ on, platform, folder, diff, beside, repo, relative, clipboard })` → the facts the file menus (`file-menus.js` `menuItems`) are built from (`null`: not read yet, listed off), `openTo(path)` → the folders to open for a row to show, outermost first, `changedAt(e, { root, on })` → `{ path, open }` or null (a `files-changed` note for this panel's machine and root: the path to select and the folders to open on the way, outermost first) |
| `file-edit.js` | `EDIT_CHARS` (400000: the longest text the Revision file tab draws in an editor), `SHOW_LINES` (20000), `SHOW_CHARS` (400000: what code rows show at most), `joinPath(root, path)` (in the root's own separator), `touchesFile(changed, root, path, { repo })` (whether a watch batch can change the file, or with `repo` its git mark), `NOTES` (the message keys said in place of the text), `readOf(text)` → `{ kind: "gone" \| "binary" \| "text", lock: null \| "notUtf8" \| "tooLong" }`, `readRefusal(error)` → `"tooLarge"` or `"unreadable"`, `readStep(state, answer)` → `"same"`, `"text"`, `{ note }` or `{ unread }` (what a read changes on screen), `headerMarks(marks)` → the Revision file tab header's marks in order, `keyboardOf({ first, fresh, had })` (whether a new body takes the keyboard), `saveKey(platform)` → `{ keystroke, label }` (Cmd+S on macOS, Ctrl+S elsewhere), `codeLines(text, { lines, chars })` → `{ lines, cut }` (no line ends, a CRLF one included), `lineStart(text, line)` (never past the end), `reloadEdit(old, next, cursor)` → `{ start, end, text, cursor }` or null (a new text as one stretch replaced, the cursor following its line) |
| `editor-keys.js` | `EDITOR_CONTEXT` (`WorkbenchEditor`: the key context of an editor pane's file view), `EDITOR_ACTIONS` (`find`, `replace`, `findNext`, `findPrevious`, `closeFind`, `save`, `nextChange`, `prevChange`, `rollbackLines`: the actions the bindings send to the view's root), `editorKeys(platform)` → `[{ keystroke, action, context }]` for `cx.bind_keys` (the find and change keys of the platform's command modifier, which is its save key's: macOS cmd-F, cmd-R, cmd-G and F3, shift-F3, Esc, ctrl-alt-shift-down, ctrl-alt-shift-up, cmd-alt-z; Windows and Linux ctrl-F, ctrl-R, F3, shift-F3, Esc, ctrl-alt-shift-down, ctrl-alt-shift-up, ctrl-alt-z; and the save key from `saveKey`, each under `WorkbenchEditor` and `WorkbenchEditor > Input`; no `cmd-w`, which Herdr takes, and no `cmd-shift-g`, the Git panel's), `keyLabel(keystroke, platform)` (`⇧F3` on macOS, `Shift+F3` elsewhere), `findKeyLabels(platform)` → `{ previous, next, close }` (the keys the find bar's tooltips name), `keyStep(action, { findOpen, popup, edits })` → `"open-find"`, `"open-replace"` (only in a view that edits), `"find-next"`, `"find-previous"`, `"close-find"`, `"close-popup"`, `"save"`, `"next-change"`, `"prev-change"` (outside a popup), `"rollback-lines"` (in a view that edits, outside a popup) or `"none"` (what the root does with an action; none is passed on) |
| `draft-store.js` | `writeDraft(host, fields, { id, known })` → `{ written: true, id }`, `{ written: false, unfit: true }` or `{ written: false, failure }` (under the name of `id`, with no listing first, then the drafts `known` knows deleted when the folder lists; `known` null deletes nothing), `readDraft(host, { editor, space, file })` → `{ draft, id }`, `{ draft: null }` or `{ failure }` (the newest that is a draft of them, shown and hidden together, a hidden one shown again; a folder that can't be listed is a failure), `dropDraft(host, { editor, space, file }, { known })` → `{ dropped: true }` or `{ failure }` (the known ones only, hidden ones too), `listDraftKeys(host, editor)` → `{ keys }` or `{ failure }` (the files the pane has drafts of, at its start), `readOffered(host, { editor, space, file, id })` → `{ draft }` or `{ failure }`, `dropOffered(host, { editor, space, file, id })` → `{ dropped: true }` or `{ failure }` (that draft and its line's earlier ones), `hideOffered(host, { editor, space, file, id })` → `{ hidden: true }` or `{ failure }` (the same range renamed, its time kept: out of every `orphanDrafts`, still the pane's own and swept after 30 days), `sweepDrafts(host, now)` → `{ removed }` or `{ failure }`, with `partial: true` when a folder could not be listed, `orphanDrafts(host, { editor, space, file, live })` → `{ orphans }` (each with its `id`; `partial: true` likewise) or `{ failure }`, `DraftLine(host, place, { line, now })` (one tab's writes and drops one at a time and in order, only the last one asked during another running next; `know(id)` adds a draft shown or found equal to the disk; `last(fields)` writes at once under the next number, waiting for nothing and deleting nothing, for the pane's close, and skips the step waiting and any asked after; a line's write times never go back) (`host`: `exec`, `readTextFile`, `writeTextFile`, `appHome`) |
| `local-write.js` | `writeLocal(host, path, text, expected, { platform })` → `{ saved: true }`, `{ saved: false, disk }` or `{ saved: false, failure }` (this computer's save: a file the user cannot write is refused for permission before `writeTextFile`, which would write over it, and one the check could not tell about as `unchecked`; a Windows window writes without the check) (`host`: `exec`, `readTextFile`, `writeTextFile`) |
| `editor-language.js` | `editorLanguage(name)` (the extension the Revision file tab hands the editor: the file's own, or a close syntax's for a language the editor lacks), `colorsFor(name, text, limit)` (the same, or `txt` when the text's long words would take longer to color than `limit` bytes of code: the Revision file tab and the file beside the Revision tree) |
| `tab-labels.js` | `tabLabels(files)` → `[{ name, hint }]` (an editor pane's tab titles: `hint` is null for a name no other tab has, else the shortest end of the folder path that tells same-name files apart, `/` at the root, `.` for a bare name), `tabTitleColor(t, { shown, pinned })` (a title's theme color: a kept tab's `foreground` shown, else `muted`; the preview tab's `muted` shown, else `dim`) |
| `tab-close.js` | `TAB_FILE_ACTIONS` (the tab menu's picks `file-actions.js` `runFileAction` carries out: Copy Path, Select File in Files Panel, Finder, the default app, Show Diff, Show History), `tabMenu(pane, id, tr, { remote, platform }, { diff, repo })` → `[{ label, value, disabled, rule? }]` (a tab's right-press menu for ui.js `openMenu`, in `file-menus.js`'s `tab` order: the five closes, Copy Path, Keep Tab Open, Select File in Files Panel, Finder, the default app, Show Diff, Show History; a close with no tab to take is disabled, Keep Tab Open is on for the preview tab only, Finder and the default app are there for a file on this computer only, and Show Diff and Show History are always there, on only once the file's git facts say so), `liveMenu(rowsOf)` → `{ rows(), open(update), settle(facts) }` (the rows a menu opens with, sent again with the facts read later, a tab's git facts or the Files panel's clipboard, once the menu is open and they are read, whichever comes first), `askedAfter(pane, ask, unsaved)` → `{ close, ask }` (after the first asked tab is answered for: the rest still held, clean ones to close at once and unsaved ones to ask about in order), `besideProps(props)` (whether an editor pane was split beside a conversation), `pressOf({ focused, panes })` → `{ tab, pane }` (the Herdr tab of a press and its one pane of this mod, or pane null), `paneToClose({ props, press, panes })` → a pane id or null (the pane the last tab's close takes with it: only a beside pane, only while its Herdr tab holds another pane, and only when that tab's one pane of this mod, git screens counted, is the same as at the press) |
| `file-menus.js` | `ACTIONS` (each file action's text key and when it shows), `MENUS` (`row`, `background`, `tab`, `body`: the order, with lines), `menuItems(menu, facts, handled)` (an action Finder, the default app, the file clipboard or the trash needs is left out for a file on another machine), `labeled(items, tr)` |
| `editor-clipboard.js` | `BODY_ACTIONS` (`cut`, `copyText`, `pasteText`), `bodyFacts({ range, editable, clip })` (what the editor body's menu turns on, by the file menus' own rules: cut and paste only where the editor can be edited), `bodyStep(action, { text, pressed, range, editable, clip })` (the text to put and replace for a pick, or why it does nothing: an item off, a text that is not the one at the press, a range outside it; ranges in UTF-16 units, a reversed one read forward), `pressRange(before, after)` (the selection a right press works on: the one before the press when the press is inside it, ends included, else the one the press left; null when the press left none) |
| `file-actions.js` | `FILE_ACTIONS` (the action ids a screen handles: what `menuItems` shows), `runFileAction(value, target, host, cx)` (one path for the Files panel and the editor pane; an id not in the list or no path is refused before anything runs, Finder, the default app or Move to Trash for a file on another machine answers `unavailable`, Move to Trash only opens the confirmation, Copy writes the path to the file clipboard, and Paste reads it again, copies into the folder picked or beside the file picked and announces the first copy; Copy and Paste outside a macOS window or for another machine answer `unavailable` too), `failureText(value, failure, tr)` (Show History's `outside` and `invalid`, and the file clipboard's and Paste's failures, in words of their own) |
| `draft-tab.js` | `DRAFT_STATES` (`looking`, `read`, `unread`), `probeFor({ opened, state, probed })` (null, a whole read, while the tab has not read its draft), `tabUnsaved({ state, edited, start, key })` (edits, or a draft not read yet that may be on disk: `mayHoldDraft`), `answerable(choice, state)` (only `cancel` until the asked tab has looked for its draft), `lookTold(before, after)` (the pane hears of a first look that ends and of a later one that reads), `Landed` (the draft known on disk, unknown once a write or drop is handed to the line), `lastWrite({ entry, landed })` (whether the pane's close writes the edits once more) |
| `icon-theme.js` | `THEME_ROOT` (`"mods/workbench/icons/theme"`), `DEFAULT_FILE_ICON` (`"file"`), `DEFAULT_FOLDER_ICON` (`"folder"`), `DEFAULT_DISABLED_PACKS` (`["ANGULAR"]`), `DEFAULT_EXCLUDE` (`["Zeit Now Ignore"]`), `ICON_MEMO_MAX` (`2048`, the paths and folder names a theme remembers, the least recently looked up going first), `makeIconTheme({ fileRules, folderRules, disabledPacks, exclude, root, memoMax })` → `{ fileIcon, folderIcon, warm, stats }`, and the shared `fileIcon(path, { dark })`, `folderIcon(name, { open })` → the icon's path, `fileIconPath(icon, { dark, root })` (an icon name's file, its `_dark` variant on a dark background when it has one), `warmIcons()` (compiles the shared rules; `main.js` init) |
| `icon-theme-data.js` | generated: `SOURCE`, `FILE_RULES`, `FOLDER_RULES` (`{ name, pattern, priority, icon, pack? }`, in source order), `DARK_FILE_ICONS`, `CLOSED_ONLY_FOLDER_ICONS`, `SKIPPED_RULES` |
| `git-show.js` | `readCommit`, `readLastCommit(git, root, { known })` → `{ ok, err, hash, subject, files, same }` (`hash` null without a commit; `same`: HEAD is still `known`, nothing else read), `readContaining` |
| `graph.js` | `layoutGraph(commits, carry)`, `graphWindow({ widest, listWidth, others, left })` → `{ room, left, max }`, `lineReach(row, x)` → px (the most one of a row's lines spans sideways), `linesIn(row, from, to, { x, reach, hide })` → line indexes (a row's lines that touch the px range, by their left end, less the hidden ones), `fitLabels(labels, room, { char, pad, gap, most })` → `{ shown, rest }` (`rest` 0 when not even `+N` fits), `reachableFrom(commits, start, { firstParent, through })` → Set (the hashes `start` reaches by the lines the graph draws), `collapseLinear(commits, { firstParent, through })` (the commits shown with linear branches folded: one parent, one child and no Ref label is left out), `longEdges(rows, { long, part })` → Map (with long edges off, where a line of `long` rows or more is cut and an arrow marks each cut) |
| `tree.js` | `buildRows(items, { grouped, collapsed, compact })`, `folderKeys`, `parentIndex`, `checkState`, `toggleIncluded`, `keepIncluded` |
| `bus.js` | `KEEP`, `latest`, `era`, `append`, `take`, `post`, `makeCopy` |
| `lock.js` | `BEAT`, `STALE`, `lockKey`, `sameRepo(a, b)` (same machine and root; false when either has no root), `writeTarget(screen, shown)` (where a write asked on `shown` goes: the screen's `writeRepo()`, the repository it has found for the folder the focus is on, when that is `shown`; else null), `repoName(root)` (the root's last folder name), `makeLocks` |
| `git-operation.js` | `readOperation(git, root, { status, ongoing })` (`ongoing`: with no operation in progress no `git status` runs, and the answer tells no conflicts and no `head`; the VCS widget's), `runOperation(git, root, { type, … })` (merge, rebase, checkout-rebase, cherry-pick, revert), `continueOperation(git, root, { kind, … })`, `abortOperation(git, root, { kind })`, `skipOperation(git, root, { kind })` (with `kind`, only that operation: another one in progress is refused quietly), `settle` → `outcome` `done` · `stopped` · `empty` · `refused` · `failed`, `MERGE_OPTIONS`, `REBASE_OPTIONS` (the options the Merge and Rebase dialogs offer, as git spells them), `requestProblem(request)` (the refusal `runOperation` would give before running anything, or null), `operationName(op, { step })` → `{ key, args }` ("Merging main", for the VCS widget and the Commit panel), `authorOf(lines)` (a rebase's `author-script` lines → its `GIT_AUTHOR_*` values), `conflictsLeft(n)` (the refusal while n files are in conflict) |
| `pick-notes.js` | `pickNotes(type, commits, r)` → `[{ title, body, level }]` (the notifications a Cherry-Pick or Revert Commit ends with), `commitsOf(request)` → `[{ hash, subject }]`, `noteText(t, note)` |
| `git-conflict.js`, `merge-chunks.js` | the three versions, accepting a side, saving a result, undoing a resolution, resolving simple conflicts; the chunks, decisions and result text |
| `conflicts-model.js`, `merge-revisions-model.js` | what the two conflict dialogs show and allow |
| `git-blocked.js` | `blockedBy(git, root, request)` (the local changes in the way of a request, a checkout's `{ name, remote }` or `{ revision }` among them; `ok` false with git's words when git can't say where a checkout goes or which files the request writes), `checkoutTarget(git, root, { name, remote })` → `{ ok, code, out, err, target }` (where a checkout goes, `target` null when there is no such branch; git's failure as it came, with no `target`, when git can't answer), `checkoutBranch` and `checkoutRevisionOf` (refused with the files in the way) |
| `git-smart-stash.js` | `smartRunWith(git, root, { request, run, now })` (a request run with the local changes stashed before it and brought back after), `smartMessage` (the stash's message), `SMART_MARK` (the `gittools.smart-stash` mark a stopped request leaves), `readSmartMark` and `settleSmartStash` (the read that brings a stopped request's changes back) |
| `git-smart.js` | `forceCheckout`, `SMART_RUNS` (the requests Smart runs itself, by type), `smartRun` (`smartRunWith` with the request run by its type), the other exports of `git-blocked.js` and `git-smart-stash.js` again (one place for screens to take Smart from) |
| `git-stash.js`, `git-reset.js`, `git-rewrite.js`, `rebase-plan.js`, `git-changes.js` | stash; reset and the record before a hard one; history edits through one rebase plan (`editCheck`, `readEditFacts`); file-level revert and cherry-pick |
| `git-remote.js`, `git-refs.js`, `git-heads.js` | pull, update, Update Project (git's failure as it came, not `remote.trackedGone` or `remote.diverged`, when git can't say where a branch is or whether it is behind), the Update Info range (a failure when the changed files can't be counted), `pullRemoteBranch(git, root, { name, options })` (a remote branch's Pull into; git's failure as it came when the remotes can't be read); tags, branch names, remotes, Push Tag; what the VCS widget shows and keeps of a folder it left (`faceOf`), the popup's rows (`popupRows`), where ↑ ↓ go among them (`popupStep`) and the branch a row's menu is about (`popupTarget`) |
| `git-compare.js`, `git-revision.js`, `git-worktree.js` | comparisons, patches, Get from, Show Changes to Parents (`parentDiffs`); a revision's files, history, child commits; new worktrees (the location Herdr uses for a worktree it makes: `worktreesRoot` from Herdr's settings.json, a drive or share (`\\server\share`) path only for a Windows machine, the "/" of a home at the top of a disk (`/`, `H:/`) kept; `worktreeFolder`, named after the main repository (`repositoryName`, also the setup event's `label`); `setupFacts`, read in the setup step outside the write lock: the setup event's `label` and the branch the new checkout's HEAD has (none when a hook detached it, the one asked for when HEAD can't be read), `<project>` for `<project>/.bare`; `worktreePath` with `pathSlug`, Herdr's slug (its hash name for `.` and `..` too), worked out at once from the branch, a taken name suggested all the same for git to refuse; a typed location taken from `/`, a drive or a share without asking the machine (`fullPath`), `path` coming back as the folder git made where a machine that isn't Windows takes a drive or share path as a folder inside the repository; a branch of the new name there after a failed add said to be in the repository, not who made it, with the upstream git saved for it (`worktree.leftTracking`, `worktree.leftBranch`, `changed`); a worktree git made before it failed (a hook) reported made, with git's words (`worktree.madeWithError`, the `worktree list` before and after compared: a new one at the location asked for, on the branch or the detached HEAD asked for); a remote branch with New branch off checked out as a detached HEAD at its commit (`--detach`), no local branch made or checked out; a new branch from a remote branch made with `--no-track`, or with `--track` when `upstream: { remote, branch }` names that remote branch, `remote.<remote>.fetch` set for that one command so a clone of one branch takes it too, any other `upstream` refused (`worktree.badUpstream`); a local branch without New branch checked to be there right before, else refused, `worktree.sourceGone`: git would take a tag or a remote's branch of that name; `sourceOnRemote(git, root, { remote, branch, headRepo })` → `{ ok, source, apart, tracks }`, where a pull request's worktree starts: the local branch of that name with `apart` `{ ahead, behind }` (or `{ err }`) and `tracks`, its upstream when that isn't the pull request's branch (`{ remote, branch }`, `remote` null for a local one; `{ err }` when git can't say; else null), else the remote branch, `worktree.notFetched` when that isn't there) and Checkout Tag or Revision |
| `worktree-setup.js` | the setup step after New Worktree (`runWorktreeSetup`), started once the new space is open and the dialog answered, awaited by nobody: Herdr's `plugins.json` read from `herdrFolders` (`$XDG_CONFIG_HOME/herdr`, else `~/.config/herdr`), nothing for no file, one `worktree.setupSkipped` warning for one that can't be read or isn't a list; each `worktree.created` command of a plugin whose `enabled` is `true` and whose platforms (the hook's, else the plugin's) name this system (platforms that aren't a list of strings run nowhere), all started together, each one exec of `/bin/sh` that makes the plugin's state folder and becomes `env -u <HERDR_CALL_VARS>… <plugin variables and the event JSON>… <command>` in its `plugin_root`, for at most `SETUP_TIMEOUT` (5 minutes, exec's timeout); the config folder is named, not made; a non-zero exit, a run past the time or a command that can't start is a `worktree.setupFailed` warning naming the plugin, shown as soon as that command ends, with the end of its output (only its last 4,096 characters hidden, a cut first line dropped, then cut to 400), or `worktree.setupExitCut` when that output reached exec's 8 MiB or its last line is longer than those 4,096; megabytes of output are counted over several steps (`pause`); the environment's values are split on NUL and must be four; Windows or an environment that can't be read is one `worktree.setupSkipped` warning; `folderPart(id)` (Herdr's folder name for a plugin id) and `sha256Hex(text)` |
| `git-patch.js` | `readPatchFiles(text)` (pure: a patch's files, statuses and names as `git apply -p1` takes them), `applyPatch(git, root, { file, paths })` (checked files only, always named with `--include`, in parts when there are many; a 3-way retry; conflicts from `ls-files -u`), `READ_LIMIT`, `readMayBeCut(text)` (the 1 MiB read limit in UTF-8 bytes), `homePath(typed, home)` (a leading `~` or `~/` as that machine's home), `changesCommit(git, root, { paths, message })` (a commit of the checked local changes on HEAD, no ref) |
| `git-console.js`, `log-menus.js`, `log-select.js`, `log-options.js`, `branch-order.js`, `vcs-ops.js`, `ui-icons.js` | console records, with a URL's credentials hidden (`hideCredentials`, found from each "://", its @ looked for in its user part only and its scheme read back once; in its query, the value of a parameter whose name holds token, secret, passw, pwd, key, signature, credential or auth, or is sig, pass or pw, its %XX decoded to tell; a ? or ; that starts no parameter is the secret's; a query in a query's URL goes on; `hideUrl` for a URL given whole, a quote in it the URL's own), and a text cut to its two ends (`cutMiddle`, `keepEnds`, and `hideEnds`, which cuts first and hides what it keeps, what a cut leaves of a URL's user part or of a secret in its query too, and counts the gap in git's characters); the Log panel's menus; picking commits; graph and view options; branch order and favorites (the widget popup's favorites first), the Branch tree's rows (`treeRows`, a tag's row made when asked for) and which remote a remote branch is of (`remoteOf`: the longest remote that fits, as a remote's own name may hold slashes); the VCS Operations popup's items and the widget its Branches… opens with (the Log panel's own only on the same repository and machine); UI icons |
| `ui-size.js`, `focus-repo.js` | `textWidth`, `menuWidth`, `menuChecks`, `menuStates`, `MENU_TEXT`, `HINT_TEXT`, `MENU_GAP`, `MENU_CHECK`, `CHIP`, `chipWidth(label, value, narrow)` (a Log filter button's estimated px, its `x` included), `foldFilters(room, { keep, least, chips, gap, more, tail, box })` → `{ shown, least, toggles, tail }` (how many filter buttons stay in the row, the search box's least width there, and whether its toggles and Clear all filters stay in the row), `WIDGET`, `widgetWidth({ name, behind, ahead, progress })` (the VCS widget's estimated px), `TAB_BAND` (the tab bar row's bottom 35px, where the Git button and the VCS widget sit as the tab bar's own buttons do), `GIT_BUTTON` (the Git button's sizes and the row's right padding), `gitButtonWidth()` (the px those take: `layout.mjs` `BUTTON_WIDTH` holds it), `belowSpot`, `pressSpot`, `pressAbove(e, { width, height, edge, zoom })` (the Status bar popups' top left in window px: the popup's right edge on the pressed element's, its left edge on it for `edge` `"left"`, or its right edge at the press for `edge` `"press"`, 2 px above it, the size taken off times `zoom`), `zoomOf(settings)` (Herdr's zoom, 1 when unset or not above 0), `sideOf`, `dialogFills`, `dialogRoom`, `ERROR_BOX`, `ERROR_ROOM`, `widgetBlockWidth`; `whereFocused`, `peekOpen({ focused, layout })` (whether the keyboard is in a terminal over the layout, Herdr's peek: `focused()` with no pane names a terminal no block of the layout holds, hidden ones and stack children included since `layout()` leaves the layout's options out, floating blocks not; `layout` is a function, called only then), `layoutLoading({ space, machines })` (whether a missing folder is only Herdr still reading a layout: the active space's machine `loading`, or with no active space any machine `loading` or none listed), `newPanes`, `rememberTab`, `noteOpened(record, { before, after, props })` → `{ added, record }` (the new panes' ids, and the record with the pane noted under `props.claim` when they hold exactly one), `isTabScreen`, `registerTab` (→ `{ pane, record }`, `record` null when nothing changes), `paneRename(added, name)` → `{ pane, name }` for `pane.rename` when the new panes' ids hold exactly one and the name isn't empty, else null, `ownPaneRename(props, pane, panes, tabs)` → the same for a screen naming the pane it found, only while `panes()` lists that pane with no name: a Diff kept beside (`props.beside`) after its file, any other after its tab when the tab is named, else null, `panesNamed(panes, tabs, name)` (the panes of this mod in tabs called `name`, which `newTab` keeps out of its screen's guess) |
| `console-wrap.js` | `wrapJob(rows, width, ...earlier)` (the console's rows cut a part at a time: `shown`, each command and output cut into pieces that fit a list `width` layout px wide, a command's later pieces with `more: true` and, under its time and place on a row of their own, `alone: true`, a row that fits the same object; `from` and `shift`, the row each piece came from as `from - shift`; `at`, where in that row's text it starts, -1 for a command's own row of time and place; `done`; given an earlier wrap of the same width whose rows these still have, the log read again, it takes the pieces cut of them), `wrapSome(job, budget)` (one part: rows cut until about `budget`, `SLICE` by default, was spent, the characters cut and `ROW_COST` for each row shown), `wrapTurn(job, now)` (parts until `TURN` ms passed, one at least), `wrapRows(rows, width)` → `{ rows, from, at, shift }` (all at once), `cutText(text, cols)` → `{ starts, ends }` or null when it fits, `wrapText(text, cols)` (after the last space that fits, else where the columns run out, never inside a drawn character: a surrogate pair, a mark (Unicode category M), a Hangul jamo written apart, a joined emoji, a flag), `lastSpace(s, from, end)`, `textColumns(text)` (a wide character two), `commandColumns(row, width)` (null when the time and place leave fewer than 8), `outputColumns(width)`, `rowOf(wrap, k)`, `firstOf(wrap, row)`, `pieceAt(wrap, row, offset)` (the piece holding that character of the row, to keep it at the top), `recordAt(rows, i)` → `[id, n]` (the command at or before a row and how far after it) and `rowAtRecord(rows, [id, n])` (that row again in another read, -1 with its record gone), `place(row)` (a command's `[repository (machine)]`), and the row's layout `TEXT_SIZE`, `COLUMN`, `PAD`, `INDENT`, `GAP` that `view-console.js` draws with |
| `git-panel.js` | `gitPanel(tree)` → `{ id, stack, hidden, log, console, active }` or null (the Git panel in Herdr's `layout()`: the stack `git-log` with its children found by the screen they show, or an older layout's Log panel block; `active` is the child Herdr shows: the stack's `active` while that child is there and not hidden, else its first child not hidden), `logInFront(tree)` (whether the Log panel shows: false behind the console, null with no Log panel), `pickSteps(tree, view)` → the `layout.select` that brings `"log"` or `"console"` to the front of the stack, and `layout.show` of that child when it is hidden itself (`[]` for an older layout's block, null with no place for it; the tab line picks with it), `showSteps(tree, view)` → `pickSteps` and then `layout.show` of the panel, or null when the layout has no place for it (the console opens as a space tab), `consoleEndFor(e, { panel, tab, space })` → `"own"` for the console a `console-end` brought forward, `"end"` for a space tab's console that doesn't know its tab (to its end only), else null, `panelTabs(tree)` → `{ id, tabs, active }` for the tab line |
| `log-frame.js` | `logFrame({ repo, notRepo, read })` → `{ columns, waiting, empty }` (what the Log panel draws while it looks for the folder's repository: `columns`, the three columns, unless the folder is outside any repository; `waiting`, no repository yet, so the filter rows are faded and Fetch and Go to Hash off; `empty`, the search ended without a repository, so no skeleton), `inRepo({ folder, on }, repo)` (the folder is the repository's root or below it, on the same machine, by `under-root.js` `underRoot`: a move the Log panel doesn't draw at once) |
| `log-path.js` | `LOG_PATH` (`"log-path"`: the bus event Show History sends), `LOG_PATH_MS` (10 s: how long a request waits to be taken), `logPathRequest({ root, on, path }, { space, now, key })` → `{ ok: true, event }` (with `key`, which tells the request from every other) or `{ ok: false, reason }` (`repoPath`'s), `logPathAction(e, here)` → `{ act }` (`ignore`, also for the request `here.taken` names, `wait`, `other`, `refused` with `repoPath`'s reason, `apply` with the Path filter's `path`: what one Log panel does with the event, only the Log panel of the window that asked), `withPath(values, path)` (the filter row's values with that Path filter) |
| `files-reveal.js` | `FILES_REVEAL` (`"files-reveal"`: the bus event Select File in Files Panel sends), `FILES_REVEAL_MS` (10 s: how long a request waits to be taken), `revealRequest({ on, path }, { space, now, key })` → `{ ok: true, event }` (with `key`, which tells the request from every other) or `{ ok: false, reason: "invalid" }`, `revealAction(e, here)` → `{ act }` (`ignore`, also for the request `here.taken` names, `wait`, `outside`, `apply` with the `path` to select and the folders to `open`: what one Files panel does with the event, only the Files panel of the window that asked; a file on another machine than the panel's is `outside`) |
| `left-request.js` | `takenType(type)` (`"<type>-taken"`), `tookEvent(e)` → `{ type: takenType(e.type), key }` (the event a panel posts once it acted on the request `e`), `takenAlready(e, taken)` (whether `e` is the request whose key the panel acted on last; never for one with no key), `leftFor(events, type, space)` → the newest request of `type` for that window among the events the bus keeps that no copy took, or null (what a Log panel or Files panel started after the request was posted takes; `panel-requests.js` `waitingRequest` reads the bus for it) |
| `files-shown.js` | `SHOWN` (the Files panel's fields drawn as they are), `shownOf(panel)` (those, and the rows in view with their git marks and dots, how many rows there are and where the list is scrolled to; while searching the results in view and the list's state instead), compared with `commit-shown.js` `sameShown`: a read that ends with what the last frame drew asks for no redraw |
| `commit-shown.js` | `SHOWN` (the Commit panel's fields render, the rows and the commit form draw from), `shownOf(panel)` (those fields as they are, and `reading`: whether a read runs), `sameShown(a, b)` (field by field by content; false when either is missing), `same(a, b)` (content equality: plain objects, arrays, Sets in any order, Maps; functions and class instances only equal themselves): a read that ends with what the last frame drew asks for no redraw |
| `commit-included.js` | `INCLUDED_FROM` (the Commit panel's fields its Included files and locked rows come from: `changes`, `unversioned`, `picked`, `locked`), `includedCache()` → `{ on(panel), included(panel), isLocked(panel, row) }` (the checked paths, picked and locked together; the checked files of both groups in list order; whether the operation staged every path of a row), each kept until one of those fields holds another object, the row's answer by row: a frame during a merge that staged thousands of files doesn't go over them all again. What it keeps sits in the cache's own fields (lists, sets, a WeakMap, no plain object) and its methods read `this`, so a closed panel's `letGo` empties it too |
| `recent.js` | `keepRecent(map, key, value, limit)` (the newest last; past `limit` the oldest go: what a panel keeps of the folders it left), `takeRecent(map, key)` (taken out as it is used), `moveRecent(map, from, kept, to, limit)` (a move: the folder come back to is taken out before the one left goes in, so `limit` folders are kept besides the one shown), `newestKept(map, test)` (the newest value kept that `test` takes, left in the map: the Log panel's view of a repository kept on another of its folders), `firstBatch({ commits, seen, through }, batch)` → the Commit list's first `batch` commits, or null under No Merges with merges left out past one batch (where they end in git's order is lost) |
| `reread.js` | `readsShort({ fresh, moved, rowsView, view, noMerges, collapsed, searching })` → whether a read again may stop short of as far as the list was read: only a read from the top over rows of the same view, with No Merges and Collapse Linear Branches off and no live Go to Hash search; `rereadCount(depth, deepest, batch)` → how many commits the Commit list reads when read again over the same view: whole batches down to the `depth`th row, at least one, never past whole batches of `deepest` (the most git gave the list in this view; a `depth` past the rows held but within it reads to `depth`) |
| `shared-text.js` | `SHARED_CHARS` (4000), `SHOWN_CHARS` (100000), `shareText(text, mark, max?)` (a failure's text for a shared value: a URL's credentials hidden and the text within `max`; a longer one cut to its two ends first, then hidden, `hideEnds`, and so is one hiding takes over `max`, its gap counted in git's characters), `shareAnswer(err, msg, mark, max?)` → `{ err, msg? }` (a dialog's answer: the msg's key kept, its words hidden and cut with err so all of it fits in `max`; err cut once, as it came), `shownUrl(url, mark)` (a URL given whole, a remote's: as shownText, a quote in it the URL's own), `shownText(text, mark)` and `shownNote(n, mark)` (git's words and a notification as a screen shows them: shareText within `SHOWN_CHARS`; a notification's title or body prepared already goes as its shown words), `prepared(text, inConsole, mark, t?)` → `{ text, shown, inConsole, base?, reword? }` (an error strip's failure, made once where it comes in: the words whole, as shown, and whether the Git console has them, exactly as told; with `t`, each line of the shown words that is all a host failure, `host-failure.js`, in `t`'s words, and then `base`, the shown words before that, and `reword(t)`, one function for all, the same failure in another language from `base`) |
| `diff-colors.js` | `DARK_ROW` (0.12: a row's lightness on a dark background), `LIGHT_ROW` (0.92: on a light one), `rowColor(color, dark)` → `#rrggbb` (a Diff tab row: `color`'s hue at full saturation and that lightness; a gray stays gray; null for what isn't `#rgb`, `#rrggbb`, `#rrggbbaa` or `rgb(…)`) |
| `diff-popup.js` | `POPUP_SIZE` (0.8: the Diff popup's share of the window's width and height), `anchorPane({ focused, panes })` → the focused pane as `panes()` lists it, or null (the pane Keep Beside splits), `popupOverlay(view, props, { anchor, lang })` → the `openOverlay` spec (a dialog, not modal, `POPUP_SIZE` each way, the props with `view`, `anchor` and `lang`), `movedProps(props)` (the props without `overlay`, `anchor`, `lang` and `files`), `diffProps(target)` → a file's Diff screen props `{ root, on, path, commit, status, oldPath }` (what openDiff and a file popup's Diff button open), `besideSplit(props, panes)` → `{ pane, direction: "right", mod, props }` with `beside` the anchor, or null once the anchor is gone, `fileName(props)` → the file's name (`""` without a path), `newTabOf(props)` → `{ view, props, name }` (`fileName`), `strayPress(press)` (a click's second press or later: a double-click's), `popupExits(host)` → `{ keepBeside, toTab, close }`, each given the click and returning whether it did anything (Keep Beside splits, passing `fileName` for the pane's name, then closes, or posts `besideFailed` and stays; Open in New Tab opens the tab then closes; `host.props` is read at the press; once one has moved or closed the popup, or for a stray press, none does anything) |
| `diff-nav.js` | `changesOf(rows)` → `[{ from, to, line }]` (a diff's changes: the rows of the first and last added or deleted line of each run, and its line in the new file), `nextChange(changes, now, { top, fit, still }, dir)` → an index or null (from the change it is at while it is in view or nobody scrolled since, else from the first row in view), `landing(change, { top, fit })` → the first row to show, `nearestChange(changes, line)` → an index or -1, `pressEnd(armed, dir, { held, file })` → `{ armed, go }` (past the last change: say so, then go; never for a key held down), `endWords(dir, path, marks)` → the message key and its values, `FILES_MOST` (2000: the most files a popup carries), `filesProp(base, list)` → the popup's `files` `{ by, total, first, at, list }` or null with no other file to go to (`list`: `{ total, at, target(i), by }`; each file with its path and only what differs from the one opened), `withFiles(base, list)` → the popup's props with them, `openedFrom(rows, isOpened, target, by)` → that `list` for a screen's file rows, `movedRow(rows, e, belongs)` → the row a `diff-moved` event is about, or -1, `fileProps(base, files)` → the props of the file shown, `workingFiles(base, files)` → the list's files that are no commit's, `stepFile(files, dir)` → where the next or previous file is, or null, `nextUnread(files, isRead)` → where the first unread file after this one is, else the next, or null, `filePlace(files)` → `{ at, total }` counted from 1, `navAction(keystroke, platform)` → `"next-change"`, `"prev-change"`, `"next-file"`, `"prev-file"`, `"toggle-read"` or null, `navLabels(platform)` → each one's key as its tooltip writes it |
| `diff-syntax.js` | `diffSyntax(path)` → a language's rules (by the file's `editorLanguage`; by the extension for a language that borrows another's editor syntax but reads differently, such as Swift or TOML), or null for a language without rules, `paintJob(syntax, rows)` → a Diff tab paint, or null without rules (each side of a hunk read on its own from the hunk's start; a context row gets the new side's colors), `paintSome(job, budget)` → true once every row has its colors (whole rows until `budget` characters are read), `KINDS` (`plain`, `keyword`, `string`, `comment`, `function`, `type`, `number`, `constant`), `pieceStart(n)`, `pieceKind(n)` (a row's colors: one number per piece, where it starts and its kind), `layers(text, colors, from, to)` → the columns `from`..`to` of a colored row as one text per kind (`{ kind, text }`), each from column `from` with the other kinds' characters as spaces, for drawing over each other; null when a character outside printable ASCII has another piece after it in view, `LONG_LINE` (4,000: a longer line stays one color and leaves its side as it was), `SLICE` (8,000: `paintSome`'s budget, one timer turn) |
| `skeleton.js` | `HEIGHT` (720: the height a list fills before its column is measured), `ROOM` (24: the empty end of a bar that takes a row's rest), `LEAD` (the fixed places `slot`, `check`, `icon`, `file`, `mark`, `dot`: their width and what stands in for them), `skeletonRows(specs, { height })` → `[{ height, left, right, gap, pieces }]` (a skeleton list's rows from a screen's description of its real rows, as many as the height shows plus one; `ui.js` `skeleton` draws them), `skeletonCount(specs, height)` (that many rows without the pieces: a new height redraws only when it changes), `skeletonFills(specs)` (whether a section fills, so the height is measured), `skeletonSize(id)` (what a screen keeps for one list: the element id and the measured height), `checkSize(size)` (the size when it came from `skeletonSize` or is left out, else an error naming what it got) |
| `popup-press.js` | `SAME_PRESS` (200 ms: a press this soon after the popup's answer is the press that closed it), `popupPress({ now })` → `{ opened, closed(shown), showing, opens }` (whether a press on the control that opened a popup opens it or only closes it; a popup whose answer never comes costs one press) |
| `hand-over.js` | `handOver(key, value)`, `takeOver(key)` (what an opener has read, handed to the popup it opens without copying it; one slot, emptied when taken) |
| `facts-cache.js` | `CACHE_MAX` (32: the sets of commits kept), `factsKey(repo, hashes)` (the repository, its machine and the commits in their order; null with none), `factsCache(max)` → `{ get(key, refs), put(key, refs, facts), clear(), size() }` (edit facts kept per key at the refs' state they were read at; another state or none known finds nothing; only facts that were read are kept; past `max` the one used longest ago goes), `menuFacts(kept)` → `{ now(), first(facts), done(facts), late() }` (what a commit menu's items get while the facts are read: kept facts at once, else waiting, then the first facts, then the whole; `late()` after 3 s stops the waiting and keeps what is known), `sameFacts(a, b)` (equal but for git's own words) |
| `status-items.js` | `STATUS_ITEMS` (the Status bar's item table, in drawing order: each item's `id`, its `section` and whether it is `shown` when nothing is saved; all fourteen shown), `SECTIONS` (`agent`, `git`, `system`), `itemShown(item, saved)` (the saved true or false for the item's id, else its default) |
| `status-port.js` | `statusPort(given)` → `given` once its members are functions (`snapshot`, `exec`, `now` and `settings`; `readFile`, `workspace`, `home` and `wait`, the copy's clock, may be null or left out), else a TypeError naming the member (the Status bar's port: what its readers may ask of Herdr; `settings()` holds the items' choices by id and the account folders' `accounts`) |
| `status-system.js` | `SYSTEM_SCRIPT` (iostat, vm_stat, sysctl and df in one `sh -c`, each part after a line naming it and before one with its exit code), `readSystem(port)` → `{ at, cpu, memory, pressure, disk }` (one exec, 10 s timeout; an exec that can't start fails all four with `status.cantRun`), `systemOf(stdout)` → the four readings, each `{ ok: true, value }` or `{ ok: false, msg }` (`status.failed`, `status.unreadable` or `status.noAnswer`, naming the command; memory needs vm_stat and sysctl) |
| `status-read.js` | `DRAWN_SECTIONS` (the Sections with a reader: `agent`, `git`, `system`), `sectionsOn(snapshot)` (those of them the bar draws and the Settings popup lists on the platform of Herdr's `window()`: `system` on macOS only; none with no window), `statusItems(kept, port, git?)` → every item of the table with its state (the Git Section's as `git` gives them, on any platform, the pr item's with `why` when hidden for a reason; `none`, also for an item outside `sectionsOn`, `shown` with its value, `failed` with its reason and the value read before, `stale` with its value and age; an Agent item only for the Active session read, a failure before any value on the model item alone; the limits item by its own read, `failed` when that failed and `stale` once the agent fetched the limits longer ago than `LIMITS_STALE_MS`), `keepReading(kept, reading)` (the last value and failure per System item, when the last read asked, and `series`: the CPU share and memory share of the last `SERIES` good reads, oldest first), `systemKept(kept)` (the System part alone, `{ asked, last, fail, series }`, which the System popup is handed), `keepAgent(kept, state)` (the agent read's state kept), `readStatus(port, kept)` (what is due read: the Active session's agent, then the System Section in one exec), `dueRead(kept, port, busySince)` (only while the window shows and no read younger than `STUCK_MS` goes: the agent at once when the Active session changed, the System Section on macOS with one of its items on, each every `FAST_MS` in front, `SLOW_MS` behind), `FAST_MS` (5 s), `SLOW_MS` (30 s), `STALE_MS` (65 s), `STUCK_MS` (30 s), `SERIES` (24: two minutes of reads every `FAST_MS`), `ages(items)` (whether the items can draw otherwise as time goes with nothing read: a System or Agent value shown or stale, an Agent value dim after a failed read; never a Git state) |
| `status-settings.js` | `STATUS_KEY` (`statusItems`: the key of the app-wide `settings.json` the choices of which items show are saved under), `NO_CHOICES`, `choicesOf(value)` (the table's ids given true or false, or null when value isn't an object), `takeSettings(read, before)` → `{ choices, reason }` (a read of the settings file `missing`: every item at its default; `ok`: its choices; `broken`: the defaults and `status.settings.broken` naming the file; a key that isn't an object: the defaults and `status.settings.keyBroken` naming the file and the key; `error`: what was taken before; any other state throws), `choose(choices, id, on)` (one item on or off, the rest kept; an id not in the table throws), `savedWith(saved, presses)` (the presses over the choices the file holds, or null when what it holds isn't an object of choices), `withPending(choices, presses)` (what the bar shows: the presses not saved yet over the choices), `unsent(presses, sent)` (the presses a save of `sent` leaves to save: those pressed again to another choice), `shownOf(choices, ids)` (whether each of those items shows by the choices, at its default with none), `FOLDERS_KEY` (`accountFolders`: the key the account folders added and removed are saved under, `{ add, remove }`), `NO_FOLDERS`, `foldersOf(value)` → `{ folders, dropped }` (the folder paths under `add` and `remove`, each once, and how many values weren't one; null when value isn't an object), `takeFolders(read, before)` → `{ folders, reason }` (the same four outcomes: `missing` and `broken` no folders chosen, `error` what was taken before; `status.folders.notObject` for a key that isn't an object, `status.folders.dropped` when values were left out), `withoutFolder(folders, row)`, `withFolder(folders, row)` (back, also when removed by a path linked to it), `addedFolder(folders, path)`, `forgotFolder(folders, path)` (one change each; undefined once nothing is added or removed, so the key leaves the file) |
| `status-face.js` | `faceOf(item, t)` → `{ id, icon, image?, iconColor?, parts?, badge?, text, cells, tone, dim, tip }` or null for a hidden item (the Git items without a meter: the branch, the commits to push and to pull as `parts` each after its arrow, an operation in progress named by `operationName` with its icon in `ansi3`, a pull request as `#number` with its icon in its state's color (open `done`, draft `dim`, merged `ansi5` with the merge icon, closed `ansi1`) and its checks as a `badge` (passed `done`, failed `ansi1`, running `working`, none `dim`; none when they couldn't be read); the value as text, the meter's lit cells, `warn` from 85% CPU, over 90% disk, at warning pressure, from 90% of the auto-compact point and in a cache's last fifth, `bad` at critical pressure, dim when failed or stale (never the limits while they have a value), the tooltip or the failure's reason (after the tooltip of a branch or an operation read before, whose text may be cut); the model item draws Herdr's icon for the agent's program, `image` when in its own colors; tokens with list-price dollars and the prices' date; the limits as `7d 87%` (the share left of the 7-day window, else of the longest there is) with another window after it from 25% left (`7d 60% · 5h 18%`), the meter the shown window's share left, `warn` from 25% and `bad` from 10% left of the window with the least left, the tooltip every window's share left from the shown one with its reset by local day against the clock the values were read by (`readAt`, not the fetch time, which may be ahead) (`06:59`, `tomorrow 06:59`, `Dec 19 06:59`; a reset already passed `left before the 06:59 reset`), the plan and how long ago the agent fetched them, said once when stale; a Codex session's cache as how long ago its last response came, `3m ago`), `STATUS_ICONS` (each item's Phosphor file), `SETTINGS_ICON` (the settings button's Phosphor file, `sliders-horizontal`), `BEHIND_ICON` (the arrow before the commits to pull), `MERGED_ICON` (a merged pull request's), `CI_ICONS` (the checks' badge: `pass`, `fail`, `pending`, `none`), `CELLS` (6), `TONE_COLORS` (`warn` `ansi3`, `bad` `ansi1`), `gb(bytes)` (GiB with one decimal, none when whole), `percent(share)`, `leftPercent(used)` (a limit's whole percent left, 0 to 100, both screens'), `limitTone(left)` (a limit's color by it: `warn` from 25%, `bad` from 10% left), `ago(ms)` (how long ago in a few characters: `45s`, `3m`, `16h`, `2d`), `ageSpan(ms, t)` (the same written out: `16 hours`, `16시간`), `ageWords(ms, t)` (how long ago a value was read); every age goes by one rule: whole seconds under a minute, minutes under an hour, hours under a day, else days, `compact(n)` (tokens in a few characters: `950`, `121K`, `1.2M`), `grouped(n)` (digits in groups of three), `dollars(n)` (`$1,234.50`), `clock(ms)` (`HH:MM`), `daysAhead(at, now)` (local days from now's day to at's, by local midnights: the limits tooltip's and the Agent popup's reset days) |
| `status-held.js` | `keepFaces(kind, key, faces)` (the faces a read of this visit drew for an agent or a folder, kept as plain values without the tooltip, the newest of its kind), `heldFaces(kind, key)` → the faces kept for it, as `heldOf` draws them, or null when none are kept (the bar then holds the faces of its frame before); `heldOf(faces)` → copies at full strength, without a tooltip and marked inert (no press); `forgetHeld()`, `HELD_MAX` (8 per kind, the one drawn longest ago dropped first), `HELD_KINDS` (`agent`, `git`); an unknown kind throws. Module state, shared by every copy of the bar |
| `status-git.js` | `gitStates(heads, op, last)` → `{ states: { branch, sync, operation }, last }` (the Git Section's states from what the Status bar's VCS widget read, decided by `widgetFace`: the branch or a detached HEAD's short commit, the commits to push and to pull when either is not 0, an operation in progress in place of both; a failed read dim with git's first line as `status.gitFailed` and `last`, the values read before in that repository; no repository: all none) |
| `status-pr.js` | `readPr({ exec, git, root }, accounts)` → `{ kind: "shown", pr: { number, state, ci, url }, owner, login }`, `{ kind: "none", reason, args }` or `{ kind: "failed", detail }` (the branch's pull request on GitHub under its name on the remote it tracks, else `origin`: an open one before the newest; gh on this computer through `sh -c` with the repository named, `gh api --hostname github.com --include` GETs only; the reason by the shell's 127 (`noGh`), gh's exit 4 (`signedOut`), GitHub's 401, 403 but the rate limit, and 404 for every account gh lists on github.com (`noAccess`), an address not on github.com or no such remote (`notGithub`), an empty list (`noPr`), a detached HEAD (`noBranch`); another account's token read by the shell from `gh auth token` into `GH_TOKEN`, never an argument; the account that answered first for the owner next time), `ciOf(runs, status)` (`fail`, `pending`, `pass` or `none` from the check runs and the commit statuses; null when fewer runs were read than GitHub counts and none of them failed), `prKey(widget)`, `keepPr(kept, key, result, now)`, `prDue(kept, key, now, busySince)` (at once for a new folder, repository or branch, then every `PR_MS`, never while a read younger than `PR_STUCK_MS` goes), `prState(kept, key)` (the pr item's state; none with `why` `{ key, args }`), `prReason(kept, key)` (that reason alone, for the Settings popup), `PR_REASONS`, `PR_MS` (60 s), `PR_STUCK_MS` (2 min) |
| `github.js` | `HOST` (`github.com`), `NO_GH` (127), `NO_TOKEN` (97) and `SIGNED_OUT` (4) (the exit codes of a gh run that say why), `firstLine(text)`, `ghWords(stderr)` (why gh failed, past its notices, or ""), `githubRepo(url)` → `{ owner, name }` or null (git's URL and scp-like forms, github.com only), `repoName(url)` → the same as `owner/name`, or null, `gh(exec, login, args, { tail })` → `{ code, stdout, stderr }` or `{ unstarted }` (gh as that account, null for the active one, its token from `gh auth token` in `GH_TOKEN`; `tail`: only the last so many bytes of its output, after an empty line when that is all of it), `accountsOf(exec)` → `{ logins, active }`, `{ gone: "noGh" }` or `{ failed }`, `errorWords(error)`, `jsonOf(text)` (the value, or null), `refusal(r, login, answer)` → `{ failed, signIn, gone }` or null (why a run of gh brought nothing: not started, no gh, no token, 401), `graphql(exec, login, as, query, vars)` (one GraphQL request: its data and errors, or why there is no answer), `FAILED_RUNS` (the conclusions of a check run that failed) |
| `blockers-read.js` | `readBlockers({ exec }, { repo, number, login })` → `{ kind: "read", as, threads, checks, moreThreads, moreChecks, partial }`, `{ kind: "noGh" }` or `{ kind: "failed", detail, signIn }` (one GraphQL request, as that account: the open conversations with their comments and the failed checks of the last commit, each check with its run's `id`, null for a commit status, and whether it is GitHub Actions'; `as`: the account gh ran as; `more…`: past what one answer holds; `partial`: why some of it is missing, or null) |
| `check-read.js` | `readCheck({ exec }, { repo, login, as, id, actions }, before)` → `{ notes: { ok: true, list, more }, log: { ok: true, lines, cut } }`, each half `{ ok: false, detail, signIn, gone }` when it couldn't be read (one check's annotations and the end of its log, `lines` null without one; `before`: an earlier answer, of which what was read isn't asked for again) |
| `check-log.js` | `LOG_LINES` (100), `LINE_MAX` (300), `logPart(text, clipped)` → `{ lines: [{ text, error }], cut }` (the lines of a log that are shown), `checkTold(answer)` → `{ notes, log }` (what is shown of a check's own words and copied) |
| `blockers.js` | `drawnText(text, br)`, `shownText(text)`, `shownLine(text)` (without the characters that draw nothing), `hasBlockers(row)`, `placeText(thread)`, `fixText({ pr, checks, threads }, t)` (the text to copy; a check's `told` is `checkTold`'s, for one that is open) |
| `pr-read.js` | `PR_LIST_MS` (60 s), `PR_LIST_STUCK_MS` (2 min), `readPrs({ exec, now }, { full })` (one GraphQL request an account, the accounts at once; `full`: also the requests to teams and the pull requests reviewed; a failed account's `signIn` is true for GitHub's 401 or a token gh lacks; `full` also asks, in a request of its own, for the account's teams and those each request asks: an account's `teams`, `{ ok: true, mine: { list, partial? }, asked: { list, partial? } }` or `{ ok: false, detail }`; a pull request's `headRepo` is the repository its branch is in, null for a fork since deleted), `keepPrs(kept, read)` (an account that failed keeps its earlier lists, a search answered in part the pull requests its answer lacks; `teams`: `{ mine, asked, failed }`, kept through reads that don't ask or fail), `prsDue(kept, now, busySince)` |
| `pr-list.js` | `PR_GROUPS` (`turn`, `waiting`, `draft`, `team`, `bot`), `teamGroup(key)` (the id of a team's group, which `prModel` puts before `team`), `PR_LISTS` (the searches), `PR_PAGE` (50), `prSearch(name, who)` (a search's words, for `@me` or a login), `HIDDEN_MAX` (200), `prModel(kept, { hidden, account, now })` → `{ state, detail, turn, all, stale, accounts, groups, over, partial, hidden }` (each pull request once, by its address, with one reason; `turn` and `all` over every account; `over` the searches past their page; `partial` while an account wasn't asked for everything; an account's `count` is null when it was never read), `changedHidden(hidden, kept)` (the entries read with a newer update since), `capHidden(hidden, kept)` (`HIDDEN_MAX` at most, those not listed going first) |
| `worktree-places.js` | `PLACES_TIMEOUT` (10 s), `readPlaces(exec, on, folders)` → `{ ok: true, folders: [{ folder, gone, common, top, branch, upstream, unread }], repos: [{ common, root, remotes: [{ name, repo }], worktrees: [{ path, branch, upstream }] }] }` or `{ ok: false, err }` (one `sh -c` on the machine, its answer NUL-ended so any path comes whole; a repository git couldn't list whole is missing from `repos` while its folders name it; `branch` is the folder's own HEAD's, null when detached, or with `unread` when git couldn't say) |
| `pr-worktree.js` | `spaceTerminals({ terminals, panes, spaces })` → `[{ address, on, folder }]` (the live ones the spaces show, the space in front first), `agentTerminals({ terminals, agents })` → `[{ address, on, folder, status, name }]` (the live ones that report a state, in a space or not), `agentsIn(tree, now)` (a worktree's agents, the most urgent first; `now`: a Map by address of `agentTerminals`'), `foldersOf({ focus, terminals, agents })` → `[{ on, folders }]`, `placesOf({ focus, terminals, agents, answers })` → the repositories with their worktrees, each worktree told whether the followed folder is in it, whether a space's terminal is and the addresses of the agents in it, `checkoutOf(worktrees, { top, branch })` (which of them a folder is in, or null), `sameRepository(a, b)` (two `owner/name`, case aside), `treesByBranch(places)` → a Map by branch name, `worktreeOf(pr, places, trees)`, `homeOf(pr, places)` → `{ root, on, remote }` (where a worktree of it can be made) or null, `judgeWork(answer, wanted, terminals)` → `{ kind: "terminal", address }` or `{ kind }` alone: `"new"`, `"gone"`, `"moved"`, `"unread"` |
| `blocker-rows.js` | `BAR_H`, `LINE_H`, `COMMENT`, `LOG` (px), `logRuns(lines)` → `[{ text, error }]` (neighbors of one kind as one text), `openAtFirst(read)` (the key of the line open from the start, or null), `toldOf(asked)` → `{ reading, answer, words }` (an open check's), `picked(read, out)` → `{ checks, threads, n }`, `blockersNote(state, login, t)`, `insteadOfBlockers(state, login, t)`, `blockerLines(read, { open, told, heights, url, login, t })` (the Blockers view's lines with their heights, a comment's or a log's guessed until it is measured), `isStop(line)`, `openEnd(lines, i)`, `endShown(lines, key, scroll, room)` (the scroll that shows an open check's end), `openShown(lines, i, scroll, room)`, `stopFrom(lines, at, by)`, `stopNear(lines, i)`, `readOn(lines, at, by, scroll, room)` (the next page of a long comment or log, or null), `measured(lines, key, height, scroll)` (the scroll that keeps what is read in place), `threadTip(thread, t)` |
| `pr-rows.js` | `PR_POPUP` (620×470), `HEAD_H`, `STRIP_H`, `GROUP_H`, `ROW_H`, `TITLE`, `COLUMNS` (px), `PR_LIST_KEY` (`prList`), `NO_LIST`, `takePrList(value)` → `{ hidden, folded, account }`, `isFolded(folded, id)`, `hidePr(url, updatedAt)`, `showPr(url)`, `showChanged(changed)` (without those entries, one hidden again since aside), `foldAs(id, shut)`, `pickAccount(login)` (each a change to make to the choices, so it can be made again over what the file holds), `reasonText(reason, t)`, `REASON_COLORS`, `ageOf(updatedAt, now, t)`, `failedText(accounts, t)`, `teamLabels(teams, t)` (a Map by key of what teams shown together are called), `treeLabel(tree, t)` (what a row says of its worktree), `rowPlaces(lines, places, before)` → `{ trees }`, a Map by address of `{ tree, home }` (`worktreeOf` and, with none, `homeOf`), or `before`, the last answer, while neither the places nor the rows changed, `rowTip(row, t, tree, agents)`, `NARROW` (900), `isNarrow(viewportWidth, zoom)`, `prFace(model, { t, counted, narrow })` → `{ label, count, dim, tip }` or null for no button, `faceWidth(face)`, `insteadOf(model, { only, reading, t })` → `{ text, busy, failed }` (the words in the list's place, and whether they are of a failed read) or null, `prLines(model, { only, folded, whole, t })` (the popup's lines with their heights), `linesView(lines, scroll, room)` (those in view), `lineTop(lines, i)`, `lineShown(lines, i, scroll, room)` (whether line i is in view), `lineNear(lines, i)` (the line that stands for one gone from there), `revealLine(lines, i, scroll, room)`, `stepLine(lines, at, by)`, `menuSpot(at, size, box)` (a menu's place inside the popup) |
| `claude-models.js` | `modelName(model)` (`claude-opus-5-5` → `Opus 5.5`, an id it doesn't know as it is), `windowOf(model, requested)` → `{ window, compactAt, idleFrom }` or null (Claude Code's model rules: Fable, Sonnet 5 and later, Haiku 5.5 and Opus 4.7 and later 1M compacting near 365K and, idle, from 200K, Opus 4.6 and Sonnet 4.6 1M only as `[1m]`, other Claude models 200K, Mythos none), `PRICES_AS_OF` (the day of the list prices), `tokenCount(value)` (a usage field's tokens: a finite positive number, else 0), `tokensOf(usage)` → `{ input, write5m, write1h, read, output }` (a write not split by lifetime counts as 5-minute), `costOf(model, usage)` → dollars at list prices, US-only inference 1.1 times, Haiku 5.5's dearer prices over a 100K prompt, or null for a model without a price or a fast-mode request, `priceRules()` → `{ pattern, prices, long, longPrompt, usOnly }` (the prices and rules `costOf` goes by, as plain data, for the session helper that prices requests in node) |
| `active-session.js` | `followAgent(memory, { focused, agents, spaces })` → `{ memory, agent }` (the Active session: the focused pane's agent, a layout terminal block's by its terminal, else the agent focused last in the same space, which `memory` keeps per space; none once its pane closes or it moves to another space; a space no longer listed is forgotten; the same `memory` object when nothing changed), `agentKind(agent)` → the agent reader table key the agent is read by, or null |
| `agent-readers.js` | `AGENT_READERS` (the agent reader table, one frozen entry per agent whose records are read: `key` Herdr's `Program.key` and the readers' kind, `app` its own report, `name`, `short` (before an account row's name while the agent's icon is missing), `folder` (how its account folders' names start), `holds` (the folders under one that hold its records; the first marks an added folder), `remote` (read on another machine), `limits` `account`, `record` or null, `dir` and `finds` (`tty` by the note it writes per terminal, `cwd` by the process's folder and start, a guess) for an agent of Pi's session format, `db` (the database under the home) and `finds` (`db`) for one that keeps its sessions in SQLite, `summary` (This session sums it up), `tagged` (Today's session rows name it); Claude Code, Codex, Pi, omp and OpenCode, the last three with `folder` null), `ACCOUNT_READERS` (the entries with account folders, for `agent-accounts.js` and `usage-index.js`), `readerByKey(key)` → the entry or null, `readerOf(agent)` → the entry by the program's key, else by the agent's report, or null |
| `agent-accounts.js` | `ACCOUNTS_SCRIPT` (one `sh -c` that lists the home's folders named as an agent reader table entry's `folder` (`.claude*`, `.codex*`) and the added ones with their real paths and those of their `sessions/` and `projects/`, and the removed ones' real paths), `readAccounts(port, home, saved)` → `{ ok: true, accounts }` or `{ ok: false, msg }` (`status.accountsFailed`; one exec, 10 s timeout; `saved`: `{ add, remove }` of absolute paths), `accountsFrom(stdout, saved)` → `[{ kind, path, real, sessions, projects }]` (the account folders: a Claude one holds `sessions/` or `projects/`, a Codex one `sessions/`, by the table's `holds`; a found folder's kind by its name, an added one's by what it holds; removed by path or real path; one per real path, the first in name order), `listFolders(port, home, saved)` → `{ ok: true, rows }` or the same failure (the Settings popup's list from the same exec), `folderRows(stdout, saved)` → `[{ path, real, kind, how, on, removedBy }]` (each folder with records once by its real path, `found` or `added`, off when removed; then an added folder gone or without records and a removed one gone; `removedBy` the removed paths that name it), `checkFolder(port, home, saved, picked)` → `{ ok: true, outcome }` (`added`, `noRecords` without `sessions/` or `projects/`, or `same` with the folder of the list that has its real path) or the same failure, `isFolderPath(path)` (absolute, no tab or line break) |
| `claude-remote.js` | `readRemoteAgent(port, state, agent, machine)` → the state `readAgent` gives, with its machine set, no limits and a record of the last answer alone (one exec of `REMOTE_SCRIPT` on the machine, `on` and a `REMOTE_MS` timeout, also by the copy's clock `port.wait`; the session file named by the terminal's foreground pid in the machine's folders named as the table's Claude Code `folder` (`~/.claude*`), one per real path, the one updated last; its record found by session id under `projects/`; of the record's last `RECORD_MAX` bytes (its last `LOOK_BACK` when those hold `ANSWER_LINES` candidates or fewer) only the newest `ANSWER_LINES` candidates of the one session sh picked, with their requests, for `answerOf`; `status.remoteFailed` with Herdr's reason in one line, `status.remoteSlow` past `REMOTE_MS`, its late answer dropped, `status.remoteBusy` while an exec is still out; the record unreadable there or a candidate that came over short fails too; a failure keeps what was read before), `REMOTE_SCRIPT`, `REMOTE_MS` (5 s) |
| `claude-session.js` | `pidOf(terminals, address)` (the foreground pid Herdr's `terminals()` gives for the terminal, else null), `projectFolder(cwd)` (every character but letters and digits a dash), `findSession(port, accounts, pid)` → `{ ok: true, session }` (`{ account, sessionId, cwd, version, path }` from the Claude account folder whose `sessions/<pid>.json` names the pid, else null) or `{ ok: false, msg }` (`status.recordFailed`), `readRecord(port, path, record, { max })` → `{ ok: true, chunk }` (`{ inode, size, from, text }`, the bytes added since `record` read, its last `max` at most, or null without a file) or `{ ok: false, msg }` (one exec of tail in sh; fewer bytes than the size it told fail too), `takeRecord(record, chunk)` (tokens and list-price dollars of the responses counted once by message and request id, synthetic and sidechain lines out, null dollars once one has no price; `since`, when the count starts if not at the record's start; the last response's model, effort, version, context and its request's start and cache TTL; the last requests' starts, cache TTLs and the model and effort each named in its `params`), `askedModel(record)` → `{ model, effort }` (the newest request read that names its model: the session's model before its first response) or null, `answerLife(one)` → `5m`, `1h` or null (the cache lifetime a response tells when its request line isn't among the last `REQUESTS_MAX` (16) read: what it asked for, else the write split's kind; `takeLine` assumes `5m` for null, the session summary leaves it unknown), `lookBack(port, path, record, before, { back })` → `{ ok: true, record }` or `{ ok: false, msg, record }` (for a record read past its start with no response, once: the last response of the `back` bytes before where its first read started, one cut by that start included, the counts starting at it, `looked` set; none found: `before`'s last response on the same file unless it was cut short below where `before` ended, nothing counted; failed: that response as `fallback`, which the Agent items draw dim and the next look falls back on), `ANSWER_SH` (the sh, here and in `claude-remote.js`, that lists the newest lines that may be a main-thread response, newest first, with their request lines, and exits 3 when the scan fails), `ANSWER_LINES` (4 lines a look), `ANSWER_LINE` (1 MiB, the longest line handed over), `REQUEST_LINE` (64 KiB, the longest request line handed over), `ANSWER_BYTES` (4 MiB, the most one exec prints of them), `answerOf(lines)` (the newest line `JSON.parse` and `isAnswer` take for a main-thread response with its request line; unknown when a newer one can't be parsed or wasn't handed over, or older candidates are left, or the next one is cut by the start of the bytes looked through (`@@cut`: its bytes there are not handed over); failed when any line of the batch came out with other bytes than awk counted (`@@short`, counted in sh with `wc -c`), before any response is picked; else done), one exec a look, `RECORD_MAX` (512 KiB), `LOOK_BACK` (16 MiB), `utf8Length(text)` (the bytes a text takes in UTF-8, what a record's offset counts in) |
| `codex-session.js` | `openRollouts(port, pid)` → `{ ok: true, paths }` or `{ ok: false, msg }` (`status.recordFailed`; one exec of lsof in sh, the `rollout-*.jsonl` files the process holds open, none once it is gone; a failure without lsof), `accountOf(accounts, path)` (the first Codex account folder whose `sessions/` real path holds the rollout, so a folder linked to another's counts once), `readHeads(port, paths)` (one exec: each rollout's first line and last `turn_context` line), `headOf(first, turnLine)` → `{ cli, id, version, turn }` or null before a `session_meta` is written, `findRollout(port, accounts, pid, heads)` → `{ ok: true, session, heads }` (`{ account, path, id, version, turn }` for the one rollout with `source` "cli" held open under a Codex account folder, else null; first lines read once per rollout) or a failure, `readRollout(port, path, record)` (`readRecord`'s), `takeRollout(record, chunk)` (the last `turn_context`'s model and effort, the last response's model, the last `token_count`'s session total, context, window and time, and its `rate_limits`), `CODEX_PLANS` (a plan id → the name Codex shows), `planName(id)` (that name, else the id), `limitsOf(limits)` → `{ windows: [{ id, used, resetsAt }], plan, fetchedAt }` (shortest window first, named by length, `5h`, `7d`; `plan` by `planName`) or null |
| `claude-limits.js` | `usageFile(home, account, real)` (the account folder's `.claude.json`: `~/.claude.json` for `~/.claude`, inside any other, taken in `real` when given), `readLimits(port, file)` → `{ ok: true, limits }` or `{ ok: false, msg }` (one exec of awk in sh printing only the top-level `cachedUsageUtilization` and `oauthAccount`, 10 s timeout; `status.limitsNoFile` without the file, `status.limitsFailed` when it can't be read, else `limitsOf`'s), `limitsOf(found, file)` → `{ windows: [{ id, used, resetsAt }], scoped: [{ id, model, used, resetsAt }], plan, fetchedAt }` (the 5-hour and 7-day shares used, a window Claude Code gives none for left out; `scoped` the 7-day limits of one model from `utilization.limits`, `kind` `weekly_scoped` with a model's name and a numeric `percent`, none without the list and an entry of another shape left out, apart from `windows` so the Status bar's limits item doesn't show them; the plan's display name or null) or a failure (`status.limitsNoKey` without the cache, `status.limitsShape` without a fetch time or any window), `LIMITS_MS` (1 min: how often the limits are read again), `WINDOW_IDS` (the windows' ids, shortest first), `LIMITS_STALE_MS` |
| `status-agent.js` | `noteFocus(kept, port)` (the Active session's memory brought up to date on each draw, the same `kept` when unchanged), `activeAgent(kept, port)` → the Active session's agent in a space Herdr lists, read or not, else null, `machineOf(port, agent)` (the machine of the agent's space, null for this computer), `programOf(agent)` (the program Herdr says the terminal runs: `program.key` with `app`, as two programs Herdr's table doesn't list share the key `program` (`agent` for agents), and with `program.name` when such a one reports no `app`; null with no agent), `sameAgent(state, agent)` (the same terminal and program, what the bar draws and reads by), `readsNow(state, agent, port)` (whether a read state's program, kind and pid are still the agent's terminal's, checked by a press on an Agent item), `readAgent(port, state, agent)` → `{ address, program, kind, accounts, pid, session, record, limits, at, fail }` (the account folders every `ACCOUNTS_MS` or when the choices change; the foreground pid from `terminals()`, no session without one; the session file; the session's account limits every `LIMITS_MS` or at once for another account, their failure kept apart in `limits.fail` with the limits read before; the record's new bytes; a failure keeps what was read before; for a Codex agent lsof, the first lines of rollouts not met before, then the rollout's new bytes; a Claude Code agent of another machine is read by `claude-remote.js` instead; an agent the table doesn't read, or doesn't read on its machine, gets `{ address, kind, unread: true, name, machine, pid, last, … }` with no command run and no file read, `last` the read before it, which the next read of that terminal goes on from), `AGENT_READS` (each table key's `read`, `values` and, when read on another machine, `remote`), `limitsFailure(state)` (the failed limits read of the session's account, a Codex session's failed rollout read, else null), `agentValues(state, agent, now)` → `{ model, context, cache, tokens, limits, version }` or null without a session (for an unread state the model alone, `{ name, model: null, effort: null, agent: null, icon, tint }`; for a Claude Code session with no response read, the model and effort its newest request asked for (`askedModel`), else the name alone in that shape, with no context, cache or tokens; the model's name, effort and Herdr's icon for the program; the context against the model's window; the cache's TTL, end and time left; tokens and list-price dollars with `since` and the prices' date; the account's limits with their age and the plan; the CLI version; a Codex session's cache as how long ago its last response came, its context with no compact point, its tokens with no price and the limits its rollout carried; no tokens or limits for a Claude Code agent of another machine; for an omp agent no account folders, `pi-session.js`'s find with the foreground `argv` Herdr gives, the record's new bytes and, when a first read past the start leaves the model, the level or the context untold, `lookBackPi`, `unrecorded` (`{ why: "off" }` or `{ why: "profile", profile }`) when the argv tells that no record of its own will be found, `waiting` while a process runs with no record told, so the model item shows the name alone and a press opens This session, unread on Windows; its model with the provider, else the name alone, the context against `claude-models.js`'s window for the model of the response it is from, the cache as Codex's, the tokens with no price and `noCost` (the tooltip's neutral line), no limits and no version; for an OpenCode agent `opencode-session.js`'s find with the foreground `argv`, its pick kept per terminal and pid in the state's `picks` (`picks[kind][address][pid]`, so a suspended agent and another started in its terminal keep one each; carried across agents, also through a failed read, dropped for a terminal Herdr no longer lists and for a pid the find no longer lists in `alive` unless it is its terminal's foreground, `neighbour` set and `since` cleared on the pick of every pid the read saw crowding the folder as a terminal's foreground or a pick's pid, the reading terminal's own suspended agent too, one made for a foreground with none) and handed back that terminal's next read, `unrecorded` (`{ why: "crowded", count }`, `{ why: "noSqlite" }`, `{ why: "elsewhere", flag }` or `{ why: "archived" }`) and `waiting` while none is picked, unread on Windows; its values as omp's, the window for the model of the response the context is from; for a Pi agent `pi-guess.js`'s find with the foreground `argv`, its pick kept per terminal and pid as an OpenCode agent's, `unrecorded` (`{ why: "off" }`, `{ why: "elsewhere", flag: "--session-dir" }` or `{ why: "crowded", count }`) and `waiting` while none is picked, then the record read as omp's with Pi's context, unread on Windows; its values as omp's), `ACCOUNTS_MS` (10 min) |
| `system-rows.js` | `systemRows(items, series, t, total, pointed)` → `{ head: { title, detail, read }, rows }` (the System popup: the Mac and its memory once read, `total` being `memoryTotal`'s, shown with the Memory item off too; a row per System item the Status bar would draw, `{ id, title, height, big, rest, share, line, chart, tone, dim, note, failed }`: the value large and the words after it, the share its bar measures, the swap's or the disk's line with a bar of its own, the CPU and memory history, `pointed` (`{ id, back, now }`, counted from the newest) lit in its chart and read out in the header, dim with the failed read's reason or a stale value's age; tone and dim from `faceOf`), `memoryTotal(kept)` (the memory the last good System read found, or null), `systemPopupSize(ids)` (620 px wide, as tall as the header and those items' rows), `POPUP_W`, `HEAD_H` |
| `node-helper.js` | `runHelper(port, script, args, { on, ms })` → `{ ok: true, value }` or `{ ok: false, why, msg }` (one exec of `sh -c` that looks for node and runs the script with `node -e`, here or on the machine `on`; `value` the JSON object of the last line printed; `why` `noNode` when sh finds no node, `busy` while a run is still out on that machine, `slow` past `ms` by the copy's clock `port.wait` with Herdr's timeout 2 s later and its late answer dropped, `failed` for a rejected exec, a non-zero exit, no JSON object or more than `OUTPUT_MAX` characters), `checkNode(port, on)` → `{ ok: true }` or the same failure (whether node runs there, 5 s), `helperBusy(on)`, `HELPER_MS` (20 s), `OUTPUT_MAX` (64 KiB), `NO_NODE` |
| `session-helper.js` | `SESSION_SCRIPT` (the node script: a Claude Code record and its `subagents/*.jsonl` read whole, line by line; each response once by message and request id across them, synthetic lines out; one JSON line back, `missing` without a record, `same` when the records' inode, sizes and times match the stamp given), `SUMMARY_RULES` (`priceRules()`, the lists' sizes and `requests`, `claude-session.js` `REQUESTS_MAX`: how many request lines back a response's `requestRef` is looked up; the script's second argument), `SUMMARY_SCRIPTS` (the helper script of each agent reader table entry with `summary`, by key: `claude` `SESSION_SCRIPT`, `codex` `codex-summary.js` `CODEX_SCRIPT`, `omp` `pi-summary.js` `OMP_SCRIPT`, `opencode` `opencode-summary.js` `OPENCODE_SCRIPT`), `summaryTarget(state, name?)` → `{ path, on, address, kind }` or `{ none: msg }` (no session, a record not found; `status.agent.noRecordYet` for omp without a record, an omp record path taken without `.jsonl` (its `--session` file), `status.agent.recordOff` with the name for `unrecorded` `off`, `status.agent.otherProfile` with the name and profile for `profile`, `status.agent.otherInput` with the name for `stdin`, `status.agent.crowded` with the name and count for `crowded`, `status.agent.noSqlite` with the name for `noSqlite`, `status.agent.elsewhere` with the name and flag for `elsewhere`, `status.agent.archived` with the name for `archived`, `status.agent.forks` with the name and count for `forks`, the session `id` with the database path for an entry with `db`; `status.agent.unread` with the agent's name for an entry without `summary` and an unread state: `name`, Herdr's for the program, else the table's), `sameTarget(a, b)` (the same record path, session id and kind on the same machine), `summaryDue(kept, target, now)` (never run, another record, `REREAD_MS` since the last run, `BUSY_MS` after a busy one), `readSummary(port, target, kept)` → `{ target, at, stamp, summary, missing, fail, why }` (one `runHelper` of the target's kind's script within `SUMMARY_MS`, none and a failure for a kind without one; a failure or unchanged records keep the summary before; the summary's `recent.at` set to when the answer came, by this computer's clock, and a remote summary's `cacheFrom` moved by the same difference), `takeSummary(value)` → the summary or null for another shape (`requests`, `unit` `cost` or `tokens` (what `recent` counts), `per` requests a bar and at most `BARS` `bars`, each the largest cache write and the largest output among its requests (`PEAK_KINDS`, each `[tokens, time, right after a compaction]`, the first when tied), with each bar's first and last request time and count (`spans`), `writes` and `outputs` the `TOP` requests with the most of that kind, none for a kind with none, most first, each with its time, kinds, tokens, money or null, whether a compaction came right before and whether it wrote the cache again after it went cold (`cold`, by the cold hint's own test), `first` and `last` request times, `context` the last request sent, `window` the model's context window when the record names it, else null, `recent` the main thread's sum a minute for the hour before the run (the script's fourth argument, else node's clock), `totals` by kind, `costs` the money by `COST_KINDS` when every request had a price, `main` and `sub`, the last compactions and how many, `known` whether the main thread's requests name each kind (`input`, `write`, `read`, `output`) so a kind they don't name isn't drawn as none, `knownAll` the same over every request counted, sub-agents' too (`known`'s when a helper gives none), `model` the last request's, `ttl` and `cacheFrom` its cache lifetime (`5m` or `1h`, null when the record tells none) and when that cache starts to count (its request line's start, else its time; a whole ms a Date can hold), by the Status bar's rule (`claude-session.js` `takeLine`, `answerLife`), `requested` the model it asked for, `rewrite` what writing its context to the cache again costs at each lifetime on its own terms, or null without a list price (these four Claude Code's only, else null), `hints`: the cache gone cold, a request that starts past its predecessor's known lifetime from that one's start writing more than it reads, with its tokens and the writes' price), `REREAD_MS` (30 s), `BUSY_MS` (2 s), `SUMMARY_MS` (20 s), `BARS` (60), `TOP` (3), `COST_KINDS` (`input`, `write` both cache lifetimes, `read`, `output`: how the helper splits a request's money), `PEAK_KINDS` (`write`, `output`: the kinds a bar holds the largest of) |
| `summary-shape.js` | `SHAPE_SCRIPT` (node source each summary helper puts in its own script: `shapeOf(main, after, coldAt, priced, rules, now)` → `{ per, bars, spans, writes, outputs, minutes }` from the main thread's requests in order, so every agent's summary has one shape for the bars, the two lists and the last hour) |
| `codex-summary.js` | `CODEX_SCRIPT` (the node script for a Codex session's rollout, read whole, line by line, or its `.jsonl.zst` copy, streamed, when `node` reads zstd, else a failure with the reason; a request a `token_usage_record`, or, with no record left without its `token_count`, a `token_count` whose running totals grew past the last ones with input or output in its usage (totals that drop are a new start); Codex writes a request's record before its `token_count`, so one that grew is matched to the record before it with the same usage, and one that matches none of those left counts none and lets them go; input without the cached and the cache-written tokens, which `input_tokens` holds; compactions the `compacted` lines; the context now the `total_tokens` of the last record or `token_count` that has one, apart from the requests (Codex writes a `token_count` of its estimate after a compaction), the `token_count` lines being those `takeRollout` takes the Agent Section's context from; the window that line's, a record's from its turn's `task_started`, else null; one JSON line back in `takeSummary`'s shape, in tokens, with no money, no cold cache and no sub-agents; a kind `known` when the usage names its field, `cache_write_input_tokens` for the writes) |
| `pi-session.js` | `FIND_SCRIPT` (one `sh -c`: `ps -o tty=` and the agent folder's `terminal-sessions/<tty, every / a dash>`; ps exiting 1 with no output is a process gone, any other failure exits 4; a folder above the breadcrumb that can't be searched exits 3; on a process's first find `lsof -a -d 0`, `@@stdin` when its standard input isn't that tty), `unrecordedBy(argv)` (`{ why: "off" }` for `--no-session` or `--no-session=<value>`, `{ why: "profile", profile }` for a `--profile` (or `--profile=`) other than `default`, before any `--`, a word a flag of `TAKES_ANY_WORD` takes as its value skipped, `--plan` read both as taking the next word and as not, else null), `findPiSession(port, reader, home, pid, cwd, argv, { known })` → `{ ok: true, session, unrecorded? }` (`{ path }` or null: the process gone, a breadcrumb of another folder, `fresh`, no `cwd`, or none; with `unrecorded` and no exec when the argv tells the breadcrumb isn't this run's, `{ why: "stdin" }` when its standard input does; `known`: a session of this process was found before, so its input isn't looked at) or `{ ok: false, msg }` (`status.recordFailed`, one exec, 10 s timeout; an unreadable breadcrumb, one `head` fails to read or ps that can't run fails), `fromCrumb(lines, cwd, real)` (the note's folder and the terminal's the same as given or as `real`'s resolved folders), `readPiRecord(port, path, record, { max })` (`readRecord`'s with one byte more for a read past what `record` read: `lineStart` when that byte is a newline), `takePiRecord(record, chunk, kind)` (every model call's tokens counted, abandoned branches too, `model_usage` entries and task results' `details.usage` too, with `since` and `whole`; the first line of a read past the start dropped unless `lineStart`; the last response's model and provider, its thinking level else the last change's (an unset one, `null`, clears it), its time; the context and `contextModel`, the model it is from, both null after a compaction or a `reset_boundary`, for Pi a `context_edit` too; for Pi every line parsed into `tree` (id → parent, reset, context, model) and `leaf`, the context the active branch's: the last response on the path from the last entry up its parents, null for a compaction or `context_edit` there or no response, the file-order value when the path leaves the bytes read, unknown (for `lookBackPi`) when a read past the start holds no whole entry; `toldEffort` and `toldContext`, whether the bytes read set the level and the context), `toolUsage(message)` (a tool result's `usage`, else a task result's `details.usage`), `usageTokens(usage)` (`totalTokens`, else the parts and orchestration's added), `LOOK_LINES` (4, the last candidate lines taken, beside the last response, the last line that sets the level and the last that tells or clears the context when older), `LOOK_LINE` (1 MiB), `lookBackPi(port, path, record, { back, kind })` → `{ ok, record }` (once, after a first read past the start that left the model, the level or the context untold: each looked for on its own, newest line first, in the `LOOK_BACK` bytes before it and the line it starts inside, read to its end: the model and time of the last response, the level of the last level change or response naming one, the context of the last response telling one, unknown when a compaction or reset is newer; no tokens added, `looked` set; a line it can't read leaves what it still looks for unknown; a failed read (`tail` or `awk`) fails, `looked` unset), `contextOf(message, kind)` (omp's: the snapshot's `promptTokens`, else `contextTokens`, else what was sent, less `historyRewriteTokensRemoved`; Pi's: `totalTokens`, else input, output, cache read and write, null for 0; null for an aborted or failed response) |
| `pi-summary.js` | `OMP_SCRIPT` and `PI_SCRIPT` (the node script with `KIND` set: an omp or Pi record read whole, line by line; a request every call with usage (assistant messages, aborted ones too, usage and `model_usage` entries, compaction and branch summaries, tool results' own `usage`), every branch of the tree; a task result's `details.usage` in the totals and in `sub` (its requests the sum of `details.results[].requests`, else one a result, else one), not in `main`, the bars or the lists; a request's tokens its `totalTokens`, else its parts, orchestration's in its kinds; `cacheWrite1h` as `write1h`, the rest of `cacheWrite` as `write5m`; the context the agent's own (`pi-session.js` `contextOf`), null after a compaction, a `reset_boundary` or, for Pi, a `context_edit` until the next response; for Pi the active branch's, as `takePiRecord`'s; a compaction's `post` its `tokensAfter`; `model` the model of the response the context is from, for the window; a kind `known` when a call's usage names its field; one JSON line back in `takeSummary`'s shape, in tokens, with no money, no cold cache, no sub-agent files and `window` null) |
| `session-guess.js` | `PROCS_SCRIPT` (one `sh -c` with the pid and the program's name: the pid's `etime`, this user's processes whose `comm`, less its folder, is the name, their folders by `lsof -a -d cwd` under `LC_ALL=C.UTF-8` (else it prints bytes outside ASCII as `\xNN`, with no locale set too), their `etime` and `args`; `@@none` when the pid is gone, exit 4 when ps fails, 3 without lsof), `procsOf(stdout)`, `planGuess(procs, pid, before, { named, isNamed, continued, now, writes, also })` → `{ gone }`, `{ fail }` (no folder for the pid), `{ crowded }` (the find's answer beside another process of the agent in the folder or one with no folder: `unrecorded` `{ why: "crowded", count }`, `seen`, `alive` (the agent's pids), a pick with `since` null and `neighbour` true; not while a named session is the one picked; a process in `also`, the folder an opened record's header names, crowds too; `writes` takes a neighbour's entry of `procsOf`) or `{ me, seen, alive, neighbour, since }` (`neighbour` once another was seen, before a pick too; `since` the pick's, else 0 continued, else the start less a second), `failedGuess(failed, procs, pid, before, options)` (the answer of a find that failed after its processes were listed: `failed` with `seen`, `alive` and, beside another process, the pick that remembers it) |
| `pi-guess.js` | `piFolder(cwd)` (Pi's session folder name: the path without its leading separator, `/`, `\` and `:` dashes, two dashes each side), `PI_CANDIDATES` (8), `HEADER_MAX` (16 KiB), `STAT_BATCH` (256), `FILES_SCRIPT` (one `sh -c`: a kept record's `stat` and first line, or `@@gone`, exit 5 when a folder above a kept record that isn't there can't be searched; `@@nofolder`, exit 5 for a folder it can't read or search; else `find -H` (a session folder that is a symlink read through it, a `.jsonl` link to a file taken by the file's time) `-print0 \| xargs -0 -r -n <batch> stat -L`, GNU `-c` or BSD `-f` chosen by `stat -c %Y /`, the time to the nanosecond (`%.9Y`, `%.9Fm`) when `stat` prints a fraction for `/`, else whole seconds, sorted newest first, the `PI_CANDIDATES` newest, each with its first line, and with an id the first lines of all, newest first, one `head -n 1` a batch, of which those that, JSON's spaces taken out, hold `"id":"<id>` or a backslash, then `@@exact` and no older batch once one holds the whole id, unless run not to stop; with no session folder given (a print run's record named by path), the kept record alone; any stderr fails, exit 4, so an unreadable first line isn't skipped, and a first line longer than `HEADER_MAX` fails too), `piArgv(words)` → `{ off, dir, session, sessionId, fork, continued, resume, print }` (Pi 1.2.0's `parseArgs`: a flag's value the next word whatever it is, `--name=value` an unknown flag, nothing after `--`; `print` as `resolveAppMode` tells it: `--mode json`, or `-p` without `--mode rpc`), `filesOf(stdout)`, `findPiGuess(port, reader, home, pid, argv, kept, now, { batch })` → `{ ok: true, session, pick, seen, alive, unrecorded? }` (`unrecorded` `{ why: "off" }` or `{ why: "elsewhere", flag: "--session-dir" }` with no exec, `{ why: "crowded", count }` by `planGuess`, a named record standing beside another Pi only once found (the records read before the crowd is judged); `--session`'s path as Pi's `resolvePath` reads it (`~`, `~/`, a `file://` URL decoded), its folder the session folder from then on; an id by the parsed headers' `id` (when the whole id the text held is no parsed `id`, the first lines are read once more without stopping), exact first, else the one it starts, none of several (`--session-id` exact only); the kept record while it is the named one or one of the run's folder (`cwd`: an opened record's header's, else the process's), a newer one written after the first pick while no neighbour was seen and the run isn't a print run, else the named record (none until a path or whole id is written), else for `--continue`'s first pick the newest record of the session folder with a header, any `cwd`, kept as `continued`, not `named`, so another Pi crowds it, else the newest of the folder whose header's `cwd` is the process's folder changed at or after `since`, times compared as `stat` told them; `pick` `{ pid, since, session, neighbour, from, named, continued, cwd }`; an opened record's header `cwd` is `planGuess`'s `also`) or `{ ok: false, msg }` (`status.recordFailed`: ps, stat, a first line or the folder unreadable) |
| `opencode-session.js` | `argvOf(words)` → `{ command, session, fork, continued, server, worktree, archived }` (OpenCode 2.5.1's arguments read as its parser reads them: inline values of long and short flags (`-s=<id>`), letters joined (`-cs <id>`), a boolean's literal word (`--fork false`) and `--no-<flag>`, the global flags on any level, the first word not an option the subcommand), `writesSessions(args, { argv, cwd })` (whether a neighbour may write sessions, by Herdr's `argv` when it is a terminal's foreground process, else by the args ps printed: false only for a command that writes none right after the program word, and in ps's text not when a word that is no flag follows it and a name in the path of `cwd` starts with it and a space, `session list` and `session export` among them, `api` and `session import` not), `QUERY_SCRIPT` (one `sh -c`: `@@nosqlite` without sqlite3, `@@nodb` without the database, exit 5 for a database in a folder it can't search, else `sqlite3 -init /dev/null -readonly -bail -batch` with a `BUSY_MS` (300 ms) busy timeout), `familyStamp(id)` (the SQL stamp both readers compare: the session's id and time, its family's count, newest time and token columns' sum, the family's messages' and parts' count, newest time and last seq), `sessionSql({ id, source, dirs, since, pinned, follow, known })` (one statement: with `follow`, the newest top-level unarchived session of the folder updated since `since` and later than the pinned one; else the pinned one (the named one at first) while it is the named one, a fork of `source` or a top-level unarchived session of the folder, else the named one, else with `source` the one session whose `fork_session_id` is `source` made since `since`, in any folder, archived or not (`{ forks }` for several), else the newest top-level unarchived session of the folder updated since `since`; its family by `parent_id`, any depth; its stamp, and when the stamp isn't `known` its model, the context of the last response with tokens after the last finished compaction and before the revert's message, that response's model and time, and the family's token columns summed), `takeRow(row)`, `findOpenCodeSession(port, reader, home, pid, argv, kept, now, argvs)` → `{ ok: true, session, record?, pick, seen?, alive?, unrecorded? }` (`session` `{ path, id }` or null; the TUI's `--continue` over its `--session`, `run`'s and `mini`'s `--session` over their `--continue`, `--fork` naming none but its `--session` the fork's source; `run` following no later session; `seen` the pids of the other OpenCode processes crowding the folder (a folder `lsof` doesn't name counts); `record` only when the stamp changed; `pick` `{ pid, since, session, neighbour }` for the next read: a pid's `since` its start (0 for `--continue`, a second later once `--session`'s is picked, as ps tells whole seconds), kept while the pid runs, reset while a neighbour runs so its session is never kept; `neighbour` set once another OpenCode is seen in the folder, before a session is picked too, which stops following a later session for that pid (`session-guess.js` `planGuess`, which Pi's find shares); `unrecorded` `{ why: "crowded", count }` beside another OpenCode in the folder, `{ why: "noSqlite" }`, `{ why: "elsewhere", flag }` for `--server` or `run --worktree`, `{ why: "archived" }` for a new session of `run --archived` with no `--session`, with no exec, or with `--continue` and none to go on from, `{ why: "forks", count }` for several forks of the session named; crowded with a named session only while it is the one picked) or `{ ok: false, msg }` (`status.recordFailed`: ps failing, lsof missing, a locked or unreadable database or one it can't reach), `BUSY_MS` |
| `opencode-summary.js` | `OPENCODE_SCRIPT` (the node script: one `sqlite3 -readonly` of the session's stamp (`familyStamp`), `same` when it matches, else one of its rows: assistant messages and compactions in order, requests the messages and compactions' own calls with tokens, sub-agents' by the same rule, a finished compaction marking the next bar, revert or not (the context alone stops at the revert's message), a fork's messages copied from its parent kept for the context but not counted as its requests or compactions, output with reasoning, cache writes as `write5m`; a kind `known` when a counted request of the session (not a fork's copy, not one with all-zero tokens) names it, `knownAll` when one of the sub-agents' counted requests does too (read from the messages, as the sessions' columns hold 0 for a field never written); the totals the session's token columns, `sub` the sessions under it with their requests; the context as `opencode-session.js`'s; a database it can't reach fails, one not there is `missing`; one JSON line back in `takeSummary`'s shape, in tokens, with no money, no cold cache and `window` null) |
| `usage-index.js` | `INDEX_SCRIPT` (the node script: every Claude Code record under the account folders' `projects/` and every Codex rollout under their `sessions/` and `archived_sessions/`, `.jsonl.zst` too when node has zstd; each file read from where the last run stopped while it keeps its inode and doesn't shrink, a renamed one (same inode, same session in its name) from the old place; a Claude response once across every record by a 53-bit hash of message and request id, a Codex rollout by what its running totals grew past the highest counted for its session id; a Claude session's account the one folder holding `session-env/<id>`, kept once found, a Codex one's by `creator_account_id` matched to a folder's `auth.json`; sums by session and local day kept when the records go, and apart from them tokens by agent, local day and model id (a Claude response's `message.model`, a Codex token count's last `turn_context` model in its rollout, none after one naming none, while none is known a `thread_settings_applied` event's `thread_settings.model` (a sub-agent's rollout writes one before the running total it carries over and its first `turn_context`), kept with the rollout's place so a run going on mid-file knows it; `""` for none; ids cut to `MODEL_MAX`, own properties only), an agent's models of a day adding up to its sessions' tokens of that day; the file kept in the format before models (`v: 1`), only added to (`m`, `lent`, a Codex entry's model with the place it holds for), so a build before models reads it and counts on (what it counts is Unknown model); an index such a build made going on as it is (places, keys, Codex totals, sums, start, limits); each run first reading and counting the new records in that build's order and budget, a Codex rollout's `turn_context` lines (and, while no model is known, its `thread_settings_applied` lines) found by their mark and only the last one before a `token_count` line or a chunk's end parsed, so the two builds count the same sums when a run reads the same bytes (the budget is wall time, so a run that stops elsewhere, on a slower or busier computer as from one build to the other, can put a Codex session's growth on another rollout's day or miss a record deleted before the next run: a known limit), then with the budget left (none when the run is asked to leave it to later runs, `LEND_LATER`: the lent state is then left as it is and the index behind) lending what the old index counted its models once by reading each of its files up to its place into a table of their own (a Claude response only if its key was among the old index's keys, once; a Codex session up to the old index's total, files by modification time, oldest first; a file that fails to be read, or the compressed copy of a rollout moved to one that fails to be looked at, tried again for `LEND_TRIES` (3) runs; its progress measured by the bytes it had to read when it began, `lent.bytes`, so it never goes back while the records stay; a model split that can be off when one Codex session wrote several rollouts or a record changed before it was lent, a known limit), cut down to the old share of an agent and day, the rest Unknown model (also what a rollout the old index stopped in grew before it was lent the model at that place), then folded into the models and dropped; at most `INDEX_BUDGET_MS` of reading a run, at least one chunk; the index written whole under a temporary name and renamed; `unreadable` the paths this run couldn't read, a file failing in both readings one; one JSON line back, cut to `OUTPUT_MAX` only while too long, step by step: the rows of a Claude folder off the list dropped (no card), the folders given named by their place in the list (`folder`, which `readUsage` turns back into the path), each model row naming one id, the least used names summed into the rest, then the accounts no folder holds dropped from the end (today's lists, the days and the folders' Codex limits alone can still be too long), `broken` for a file it didn't write, which it leaves), `INDEX_RULES` (`priceRules()`, `nameRules().families` (the model rows go by `modelName`'s names), `TODAY_ROWS`, `USAGE_DAYS`, `MODEL_ROWS`, `MODEL_IDS`, `MODEL_MAX`, `ACCOUNT_ROWS`, `LEND_TRIES` and `OUTPUT_MAX`), `MODEL_ROWS` (40, the model names the summary lists), `MODEL_IDS` (6, the ids a model row names), `MODEL_MAX` (120, the characters of an id kept), `ACCOUNT_ROWS` (64, the account rows at most), `LEND_TRIES` (3, the runs a file of the lent reading may fail to be read before its share is left to Unknown model), `MODEL_SPANS` (today, 7 days, 30 days, all), `USAGE_DAYS` (30, the days the summary sums a day each for Today's chart), `readUsage(port, file, accounts, kept, { lend })` → `{ at, usage, fail, why }` (one `runHelper` on this computer within `INDEX_MS`; a failure keeps the sums before; `why` `broken` too; `lend` false, for a tab with no sums to draw, passes `LEND_LATER`), `usageDue(kept, now)` (never run, `BEHIND_MS` while the index is behind, `BUSY_MS` after a busy run, else `USAGE_MS`), `takeUsage(value)` → the sums or null for another shape (`done`, `started`, `began` and `since` (node's local dates of the start and of the first day counted), `today` and `ends` (node's local date and when that day ends, ms), `total`, `days` a sum a day, today last, at most `USAGE_DAYS` and none before the first day counted, without a Claude Code folder off the list, `progress`, `skipped`, `unreadable`, `size`, today's sessions and projects with how many more, the account rows for the limits, at most `ACCOUNT_ROWS`: folders, then accounts not in the list, a Claude folder no longer in it with its path and Codex accounts no folder holds that used tokens and have limits; the model rows, tokens by agent and model over every session counted: the ids of one name in a row (`ids`, at most `MODEL_IDS`, the most used first as `model`), at most `MODEL_ROWS` rows by 30 days' then all tokens, an agent's other names in one row with how many (`rest`), its tokens of no model (`model` null)), `accountLimits(port, home, accounts, kept, now)` (each Claude account's limits by `claude-limits.js`, again after `LIMITS_MS`, a failure keeping the last), `INDEX_FILE`, `LEND_LATER` (the index script's lend argument that leaves the lent reading to later runs), `INDEX_BUDGET_MS` (10 s), `INDEX_MS` (20 s), `USAGE_MS` (60 s), `BEHIND_MS` (0.5 s), `BUSY_MS` (2 s), `TODAY_ROWS` (6) |
| `agent-popup-model.js` | `agentHead(items)` → `{ name, effort, agent, icon, tint, version, tokens, cost }` or null (what the popup's header shows of the bar's Agent items, a failed item's last value too), `popupHead(head, summary, t)` → `{ title, detail, total, tip }` (the summary's tokens and money once there is one; tip: the money at API list prices), `headSummary(view)` (the summary the header sums up: one the popup read itself, or the kept one it was opened with only while This session shows, else null for the bar's), `openingTab(tab)` (the tab a popup opens on: `props.tab` when one of `AGENT_TABS`, `session` without one, a TypeError for another value), `agentTabs(tab, noNode, t)` (all off without node), `nextRun(view, now)` → "usage", "limits", "node", "summary" or null (the usage index while Today or Accounts shows and it is due or a good run's sums are of a day that has ended by the helper's clock (`ends`), a failed run waiting from its end, the Claude accounts' limits when Accounts opens after Today's run, a node check when no record of this computer tells, the summary only while This session shows and it is due; the summary once, due or not, when `view.recheck.summary`: the popup recalled it at opening), `sessionModel(view, t, now)` → a line (node missing, no record, a failure, no record yet), `{ kind: "skeleton", shape: "session" }` before anything is read, or the summary's parts in tokens, money only in tooltips (`note` a failure after the summary, its reason as `tip`; `context` the context now out of the window, the summary's `window`, with the compaction point as a mark and about how much is left before it, `unknown` for either not known; `cache` kept or expired by the summary's `ttl` from its `cacheFrom`, an estimate, with the minutes left, unknown without a lifetime, the input's hit rate, the cost of writing the context again in its tooltip; `fresh` the new tokens by `FRESH_KINDS`, the cache's reads apart in `read` with their share of all tokens; a kind the summary's `known` says the record doesn't name is `not recorded` with no share, bars or rows, never 0; `chart` a row a `PEAK_KINDS` kind on its own scale, bars after a compaction marked, the one under the pointer (`view.bar`, `{ row, i }`) read out in the axis's place, the sub-agents apart; `lists` the `TOP_ROWS` (3) largest writes with a short why (in full in the row's tooltip) and outputs with a bar of the first's share, without request numbers; `turn` when the minutes left change), `pastTime(at, now, t)` and `dayWord(n, t)` (every past time of the popup: the clock today, else the local day's word and the clock, never a month or a day of the month), `todayModel(view, t, now)` → a line (node missing, the index unreadable), a skeleton (`shape` `"today"`, `"accounts"` for `accountsModel`) before any sums, or in tokens: today's (`state` `tokens`, `none` only when the index is whole, every record read and the last run good, else `unknown`) with its tooltip of the agents counted and today's dollars at API list prices and the tokens without a list price they leave out, the average of up to 7 days before with yesterday's in its tooltip, a bar a day (a day with none `empty`) with today's lit and the one under the pointer read out with its dollars, the projects and sessions as the index ranks them (`title`, `count`, `tip` the total; a row's `prefix`, `name`, `tag` the agent's short name when tagged, `sub` the start for a session whose name another row has, `right` its tokens, `tip` its folder in full (`view.home` as `~`) and facts), the note that some records weren't read first, then how far the index is behind or the failure, with the failure and the counts as `noteTip`, `accountsModel(view, t, now)` → a line, or the limits (none for `Another account` past `OTHER_CARD_MS`, the longest of `WINDOW_IDS`; a card an account: its agent as `kind`, its name without the agent's, its plan, how old the values are only past `LIMITS_STALE_MS`, the agent, name, plan and age in full as its tooltip, why the last read failed, under values read before too; its window rows, a model's own 7-day limit after the 7-day window by the model's name, each with its name in a word, the share left (`leftPercent`, as the Status bar shows it) and its bar's fill and color (`limitTone`), the reset by its day (`resetTime`), the forecast (`forecastOf`: the share left by the reset, the time it runs out, or that it may have already, by the pace up to `fetchedAt`, none before `PACE.from` of the window had gone) with its words in the row only when it runs out, and the whole reading as its tooltip; past its reset a dash, `reset` and the share left before in the tooltip) and the sums in one table of tokens by agent and model (`modelTable(models, t)`: `USAGE_SPANS`, the index's `MODEL_SPANS`; ids of one `modelName` one row, an id it doesn't know as it is; by 30 days' tokens, then all; an agent's models unused in 30 days and the ids past the index's limit in `Other models`, its tokens of no model in `Unknown model`, both after every model, an agent's together; a row's agent as `kind`, the name after the agent's short name (`named`) for a row drawn without the agent's icon, the agent's name and the ids, the models or why as its tooltip (`tip`); tokens, a dash for none; no money), and the notes under it (`{ start, none, notes }`: the count's start and the first day left from before it, both the helper's dates (`began`, `since`) compared and written as they are, what the dash means when one shows, compressed records skipped, files unreadable), and its turn (the first time after now a card drawn changes by the clock: a row's forecast's running out, else its reset; the mod's next local midnight while a row shows a reset time; the first moment its values are older than `LIMITS_STALE_MS`; null for none), `resetTime(at, now, t)` (a limit's reset by the local day: today, tomorrow, a weekday up to `WEEKDAY_DAYS` (6) ahead, else the date), `bytesWords(n)`, `money(n)` (`<$0.01` under a cent), `AGENT_POPUP` (560 × 470 px), `TOP_ROWS` (3), `AGENT_TABS`, `FRESH_KINDS` (`write`, `output`, `input`: the new tokens' kinds, in the band's order); the memory a popup leaves the next one (module state, plain data only): `rememberSession(kept)` and `recallSession(target)` (readSummary's answer per target, the least recently used past `KEPT_SESSIONS` (8) dropped; only an answer with a summary, kept without a failure after it; one with none forgets its target), `rememberUsage({ folders, accounts, usage, limits })` and `recallUsage()` (Today's and Accounts' last answer with sums and no failure, one entry, with the limits kept apart: the last read's without failures, for the folders chosen and each account folder's real path, also after an index run that failed), `forgetLimits(folders, accounts)` (drops those of an account folder not found now or found with another real path), `keptLimits(folders, accounts)` (those limits for the folders chosen and the accounts found now, with or without an index answer kept, to stand before a popup's first limits read), `usageShown(view, folders, now)` → `{ usage, limits }` (this popup's answer, else the recalled one, each only for the folders chosen now and while the day of its sums lasts (`ends`); a failed run before any sums shows the recalled ones with its reason), `nextMarksAsk()`, `rememberMarks(programs, ask)` and `agentMarks()` (the agents' icons from Herdr's `knownAgents()`, by program key, `{ icon, tint }`; an answer to an ask older than the one kept is dropped, and a popup closed before its answer keeps nothing), `sameFolders`, `sameAccounts`, `forgetPopupMemory()` (for tests); the keys' decisions: `stepTab(tabs, dir)` (the next tab not off, ← `-1` or → `1`, null at an end; a TypeError for another dir), `chartLanes(body)` → `[{ row, count }]` (the rows of bars a body draws: This session's kinds with bars, Today's days as row null; `[]` without), `startBar(lanes)` (the newest bar of the first row), `NO_WALK`, `walkOn(state, lanes)` (the chart's `{ pointer, walk, last }` kept on the bars drawn: a pointer off them null, the walk brought into its row, both null without rows), `litBar(state)` (the walk's bar when the keys came last and there is a walk, else the pointer's, else the walk's), `pointAt(state, bar)` (the pointer came onto bar), `pointOff(state, row)` (the pointer left a row of bars, This session's kind or null for Today's days: no pointer only when the pointer's bar is in that row; a bar's own leave isn't taken, so the gap between bars keeps the last one lit), `walkKey(state, lanes, keystroke)` (the state after a chart key, null for a key not taken: ↓ starts on the bar lit or `startBar`, `BAR_KEYS` move from the bar lit, ↑ from the first row ends the walk), `chartKeysTip(lanes, t)` (the tooltip's keys line, null without rows), `walkedLane(lanes, bar)` (its row's index, the first row's when that row has no bars now, -1 without rows), `walkedBar(lanes, bar)` (bar in that row, its index brought into the row; null without rows or bar), `BAR_KEYS` and `stepBar(lanes, bar, key)` (from `walkedBar`'s: ←/→ one bar, Home/End the row's ends, ↑/↓ the other row's same column, no wrapping; from no bar the start; a TypeError for another key) |
| `status-settings-rows.js` | `settingsModel(items, choices, t, drawn?)` → `{ head: { title, detail }, sections }` (the Settings popup: the count of the listed items that are on; the Sections among `drawn` (`DRAWN_SECTIONS` by default) in the bar's order, each `{ id, title, rows }` with a row `{ id, title, on, why }` per item of the table in its order, `why` the reason an item's reader gives for hiding it, or null), `SETTINGS_POPUP` (620 × 430 px), `foldersModel(list, home, t)` → `{ title, about, local, add, empty, rows }` (the account folders' block: a row `{ id, row, shown, kind, tag, on, forget }` per folder, its path from the home as `~`, its agent's name, for an added one that it was added or has no records, `forget` the tooltip of an added one's ×, else null; `empty` the line while looking, for none or for a failure), `addedAt(before, now, list)` (the row in `list` of the folder added between the account folders `before` and `now`, or -1), `settingsNote(t, home, { reason, failed, nothing })` and `folderNote(t, home, { reason, note })` → `{ text, tip }` or null (the note under the header and the one over the folders; a save that failed for what the reason says is told without it) |

Each of these files' header says what it exports and why.

`log-list.js` works out each row's graph once when its commits arrive (its lines, their
`lineReach` and its width `5 + 5 + 14 × cols` px). On each render it takes the widest row in
view for `graphWindow` (the graph part's room, at most half the list and no more than the
row's padding, gaps and columns leave, and how far it may scroll), draws only the lines `linesIn` the visible range, and fits each row's labels
with `fitLabels` (kept until the room changes). Commit details draws the message with
`gpui-kit`'s `list` (one item per line, only the items in view) and a
`Scrollbar.vertical` over it.

Every git module function takes `git` and the repository root and returns a result
instead of throwing. Each file's top comment has the details.

**Commands** (`workbench.<name>`, for keys and scripts; they reach shown copies only).
A command that changes a repository runs only where it can't reach the person's own
work: in a copy opened with `props.folder` (a dialog: opened from one, `chosen`), or for
a repository with `git config --local gittools.scripted true` (`scriptedRepo`, asked
when the command arrives). Elsewhere it does nothing. Commands that only move, fold,
filter or read run everywhere.

- `refresh`: Commit panel, Log panel, Diff tab, Push dialog. `focus` (Herdr's, sent because
  `mod.json` has `"focusable": true`: when `pane.go` hands a shown copy the keyboard, and
  again when a popup over that copy closes): Commit panel, Log panel, Diff tab, Rollback,
  Restore and Deleted Branches dialogs, Files panel (the keyboard goes back where it last
  was, the search box or the tree), Revision file tab (its editor, else the tab), Compare Files tab and
  Revision Tree tab (their file list); a screen with no keyboard handle of its own (VCS
  widget, Git button, the Git panel's tab line, Console, History, Update Info and Compare
  Branches tabs) does nothing with it.
- Commit panel: `commit-group-by-directory`, `commit-expand-all`, `commit-collapse-all`,
  `commit-up`, `commit-down`, `commit-left`, `commit-right`, `commit-toggle`,
  `commit-show-diff`, `commit-rollback` (opens the dialog), `commit-restore` (opens the
  Restore dialog; every shown Commit panel does). Only in a copy opened with
  `props.folder`: `commit`, `commit-and-push`, `commit-amend`, `commit-message`.
- Restore dialog: `restore-next`, `restore-prev` (the snapshot), `restore-toggle-all`,
  `restore-cancel`, and `restore-run` only for a repository with
  `git config --local gittools.scripted true` or in a dialog a Commit panel tab opened
  with `props.folder` opened.
- Rollback dialog: `rollback-up`, `rollback-down`, `rollback-left`, `rollback-right`,
  `rollback-toggle`, `rollback-delete-added`, `rollback-group-by-directory`,
  `rollback-expand-all`, `rollback-collapse-all`. No command runs the rollback.
- Diff tab: `diff-up`, `diff-down`, `diff-page-up`, `diff-page-down`, `diff-top`,
  `diff-end`, `diff-left`, `diff-right`, `diff-next-change`, `diff-prev-change`, `diff-toggle-read` (a working file), and in a popup
  opened from a list `diff-next-file`, `diff-prev-file`. A Diff popup, a diff kept beside and every
  Diff tab in view take them.
- Push dialog, only for a repository with `git config --local gittools.scripted true`:
  `push-run`, `push-force`, `push-menu`, `push-next`, `push-prev`, `push-all`,
  `push-cancel`.
- Commit list: `log-next`, `log-prev`, `log-top`, `log-end`, `log-page-down`,
  `log-page-up`, `log-focus`, `log-fetch`, `log-restore-branch` (the deleted-branch
  notice's Restore; with the guard above, like `log-fetch`).
- Branch tree: `branches-next`, `branches-prev`, `branches-page-down`,
  `branches-page-up`, `branches-top`, `branches-end`, `branches-left`, `branches-right`,
  `branches-toggle`, `branches-menu`, `branches-checkout`, `branches-new-from`,
  `branches-new`, `branches-delete`, `branches-deleted` (opens the Deleted Branches
  dialog), `branches-fetch`, `branches-expand-all`,
  `branches-collapse-all`, `branches-focus`, `branches-filter-focus`,
  `branches-filter:<text>`. `branches-checkout` and `branches-delete` need the guard
  above, and so does `details-checkout-revision`.
- Commit details: `details-next`, `details-prev`, `details-left`, `details-right`,
  `details-open`, `details-menu`, `details-expand-all`, `details-collapse-all`,
  `details-focus`, `details-commit-menu`, `details-copy-revision`,
  `details-checkout-revision`, `details-new-branch`.
- New Branch and Delete Branch dialogs: `branch-new-toggle-checkout` and
  `branch-dialog-cancel` anywhere; `branch-new-create`, `branch-new-name:<text>` and
  `branch-delete-confirm` with the guard above.
- `vcs-ops` (`cmd-shift-v`): opens the VCS Operations popup from the copy `takesVcsOps`
  picks. `new-worktree` (`cmd-shift-n`): runs its New Worktree… from that copy. `commit-stash`, `commit-unstash`: open the Stash and Unstash dialogs. The git
  operations have no commands that write; they run from the screens only.
- Deleted Branches dialog: `refresh`, `deleted-branches-toggle-all`,
  `deleted-branches-cancel` anywhere; `deleted-branches-run` with the guard above.
- The Files panel takes no commands but `focus`.
- The viewer's (`<name>.show`, `<name>.click`, from the picker, the link handler and the
  viewer itself) are under "The viewer's Herdr functions" below.

**Herdr and UI functions used.** `herdr`: `exec`, `run` (`layout.toggle`,
`layout.select`, `layout.show`, `tab.new`, `pane.split`, `pane.rename`), `props`, `nextCommand`, `theme`, `settings`,
`layout`, `spaces`, `panes`, `focused`, `watchFolder`, `readTextFile` (the File tab's file, the Conflicts dialog's working-tree file, the Status bar's Claude Code `sessions/<pid>.json`,
Apply Patch's patch file, the viewer's shown file, the mod's `extensions.json`,
the opener's `request.json` and `answer-<id>`, the viewer's `request.json`, handoff file and svg preview,
New Worktree's Herdr `settings.json` and `plugins.json`, and the app
home's `console.jsonl`, `settings.json` and `read-marks.json`),
`writeTextFile` (the editor pane's save and drafts, and the copy a save on another machine hands `hc`),
`appHome`,
`openOverlay` (with `at` for the Push dialog's ▾ menu), `closeOverlay`, the app action
`overlay.close` (Esc; answered with `on_action`), `shared`,
`setShared` (keys `workbench.bus`, `git-tools.bus`, `workbench.copy`, `workbench.file-popup-closed`, `git-tools.lock`, `workbench.lang`,
`workbench.menu-rows`, `workbench.menus`, `git-tools.tabs`, `workbench.popup`, `workbench.conversations`,
`workbench.openings` and `workbench.editors`), `window` (its `platform`, for reading the system language, the
Files panel's folder reads, which items the file menus list, Reveal in Finder and whether a file on another machine can be saved) and `settings().dark` (Herdr's look, for
the dark icon variants only when the theme's color can't be read). Also
`localStorage` (keys `commit.grouped`, `commit.copy`, `log.branches`,
`log.details`, `editor-tabs`), `cx.timer.after`, `cx.timer.every`, `cx.focus_handle` and
`cx.write_to_clipboard`.
`gpui-kit`: `View`, `div`, `svg`, `image` (the Icon theme), `list`, `PathBuilder`
(`PathBuilder.stroke`), `window.paint_path`. `gpui-base`: `h_flex`, `v_flex`, `Textarea`,
`TextareaState`, `Input`, `InputState`, `Popover`, `Scrollbar`, `Editor` and
`EditorState` (the editor pane's editors, the Revision file tab's, and Merge Revisions' and the revision tree's). No shipped mod is used.

**The viewer's Herdr functions.** `herdr`: `props`, `readTextFile`, `writeTextFile`, `nextCommand`, `home`,
`appHome`, `theme`, `settings`, `exec`, `watchFolder`, `run`, `spaces`, `focused`,
`panes`, `hc`, `notify`, `shared`, `setShared`, `machines`, `openOverlay`, `closeOverlay`
(`readTextFile` and `exec` also with `{on: <machine>}`); `cx.spawn`, `cx.timer.every`, `cx.timer.after`, `cx.notify`
(also `cx.notify(entity)` for a chunk view), `cx.new` with `entity.release()`,
`cx.write_to_clipboard`, `cx.focus_handle`, `cx.sleep`, `cx.stop_propagation`. `gpui-kit`:
`View`, `div`, `image`, `svg`, `PathBuilder`, `Background`. `gpui-base`: `v_flex`, `h_flex`,
`TextView.markdown`, `Editor`, `EditorState`, `InputState`, `Input`, `ScrollHandle`. Node:
`fs/promises` `readFile`.
Command for scripts: `workbench.show`. Herdr commands the mod runs: `pane.split`,
`tab.new`, `tab.move`, `tab.select`, `tab.rename`, `workbench.show` from the picker
and the link handler, and `workbench.click`, which a viewer sends itself for a click inside
the markdown rendering (Watch out); hc: `get`, `keys`, `send`, `read`. The link handler is the
`handleLink` export of `link.js` (Herdr 0.1.17 or newer). The viewer also reads the
window's `platform` (`window()`), for the language and for what the header and links can
open (system-open.js), and runs `cx.open_url` for a web link on Windows.

**Art.** Directly under `mods/workbench/icons/`, the mod's own line icons (`currentColor`
strokes, no fill, drawn in the text color through `svg`): `spinner`, `checkbox-all` and
`checkbox-some` (24px viewBox: the git screens' spinner, and the Commit panel checkbox's tick
and dash; the tick is also a menu's check mark), `beside` (16px viewBox: the Diff popup's
Keep Beside and the file popup's `옆에 두기`, one file for both), `previous-change`, `next-change`,
`previous-file` and `next-file` (16px viewBox: the Diff header's arrows); the viewer's
`new-tab.svg`, `default-app.svg`, `finder.svg` (header, 14px), `copy.svg`, `check.svg`,
`terminal.svg` (cards, 16px), 16×16, `checkbox-check.svg` (a checked box's mark, 10×10 with a
1.8 stroke), and `viewer-spinner.svg` (the viewer's turning arc: 16px in the viewer, 14px in
the picker, turned by `.spin(800)`), drawn with `svg("mods/<name>/icons/<file>.svg")`. The
viewer's "rendering | source" switch is two text cells, with no icon. Every other button and menu icon is a UI icon in
`mods/workbench/icons/ui/`: Atom Material Icons by Elior "Mallowigi" Boukhobza, MIT License, from
`AtomMaterialUI/a-file-icon-idea` at commit `12c2ce7a0dd4c00f92437034417d44dfbc8f7976`
(plugin 210.0.2), the source's bytes at their path below `common/src/main/resources/`,
with the source's `LICENSE` and a `NOTICE.md`. `ui-icons.js` names each file and says
whether it keeps its colors or takes the text color.

The Icon theme in `mods/workbench/icons/theme/`: Atom Material Icons by Elior
"Mallowigi" Boukhobza, MIT License, from `AtomMaterialUI/iconGenerator` at commit
`90e051eecb393c6380be18a1941c3096170c15d6` (the rules and icons of
Atom Material Icons 210.0.2). `files/` (1,797 SVGs, 48 of them the `_dark` variants),
`folders/` (351) and `foldersOpen/` (351), the source's `LICENSE`
verbatim and a `NOTICE.md` (source, commit, plugin version, what was changed), plus the
rules in `icon-theme-data.js`: 1,779 file rules and 346 folder rules, with their lookup
hints. 2,502 files, about 5.6 MB. The SVGs are the source's with their XML comments (the license header repeated
in each) removed. Individual icons depict third-party logos and marks, which stay with
their owners.

### Launcher: `mods/workbench-commit/`

`mod.json`: `{ "place": "none", "title": "Workbench Commit", "overlay": { "kind": "popup", "width": 1, "height": 1 } }`.
`cmd-k` (`mod.open:workbench-commit`) opens it; it shows nothing of its own. A mod command
reaches shown copies only, and no single app command both selects a stack child and shows
its hidden parent, so the key opens this mod, which opens the main mod's `OpenCommitPanel`
copy and closes itself. `main.js`: in `init`, nothing while `checking()` (`herdr-app check`
runs `init` for real); otherwise, from `cx.timer.after(0, …)` and a `cx.spawn` in it (an
`exec` started in the `init` of a copy another mod's key opened was seen to get no answer),
it reads `appHome()/mods/*/` with `fs/promises` `readdir` and `readFile` for the folders
that hold the main mod's mark (`MAIN_MARK`), picks one (`pickMain`), runs
`openOverlay({ mod, kind: "popup", width: 1, height: 1, props: { view: "open-commit-panel" } })`,
and closes its own overlay whatever happened. With no main mod it notifies
`Workbench is not installed` / `No mod in Herdr's mods folder is Workbench, so the Commit panel
was not opened.` (warning) and opens nothing: a mod of the shipped name that isn't this one
must not be opened in its place. An error notifies `Workbench` /
`The Commit panel was not opened: <error>` (error). Its words are English only. Its own
install name comes from `new Error().stack` (`nameIn`).

`pick-main.js` (no Herdr imports; `install.mjs` takes the same marks from it, and
`pick-main.test.mjs` tests it, also against the repository's main mod: its mark is there, it
names the launcher's view, and `SHIPPED` is `MAIN`): `MAIN` (`workbench`), `LAUNCHER`
(`workbench-commit`), `COMMIT_VIEW` (`open-commit-panel`), `MAIN_MARK` and `LAUNCHER_MARK`
(a file only that mod holds and a line only it has: the gallery renames a mod's folder and
the paths that name it, never the files inside), `hasMark(text, mark)` (the line, whole),
`nameIn(stack, file)`, `suffixOf(name, shipped)`, `COMMIT_PANEL_VIEW` (`commit`, the
`props.view` of the layout's `changes` block, which `layout.mjs` takes from here),
`modsShown(tree, view)` (every `content.mod` of `layout()`, headers and floating blocks too;
with `view`, only blocks whose `props.view` is that), `byName` (names in order, a
number at the end as a number; no `localeCompare`, whose options need `Intl`), and
`pickMain(marked, { self, layout })`: the marked folders by name, narrowed, each rule only
when it leaves one at least, to the ones whose block in the current layout shows the Commit
panel, as the focus event goes to that copy, then to the ones the layout has any other
block of, then to the one whose suffix is the launcher's (`workbench-2` for `workbench-commit-2`); the first wins,
null with none. The lint's QuickJS rules cover it as they cover the main mod, but it may
import Herdr's `notify`; `tools/mod-folders.test.mjs` keeps its modules at its root, its
test beside its module and its imports inside it.

### Rollback snapshots

A Rollback snapshot is a commit object kept under the private ref
`refs/git-tools/rollback` with its reflog; it is no branch or tag, so no Commit list
read, Branch tree, branch list, tag list or push reaches it. `git-rollback.js`
`rollback` calls `git-snapshot.js` `record` after sorting out the paths it will skip and
before its first write, under the Rollback's write lock:

1. `rev-parse --absolute-git-dir`; the temporary index is
   `<git dir>/git-tools-rollback-index-<copy>`. `<copy>` is the id of the Commit panel copy
   that runs the Rollback (or Restore): 20 random lower-case hex digits made once and kept
   in that copy's `localStorage` (`commit.copy`), or made for the run when there is no
   storage. A compare tab's Get and Get from Revision in Commit details take the app's
   id instead (`appCopyId`, the shared value `workbench.copy`): a tab's props carry a
   new claim each time it opens, and `localStorage` is kept per props, so an id kept there
   would be new, and leave one more file, each time. Copies of another Herdr app have other ids, so none of them writes this file;
   copies of one app that share the storage take turns under the write lock. `record`
   and `restore` take the id as an argument and refuse anything but lower-case hex, and
   a missing id, before any git call:
   `This copy of Workbench has no id to name its scratch index with.` The file without an
   id (`git-tools-rollback-index`) is never read or written.
2. With `GIT_INDEX_FILE` set to it: `read-tree HEAD` (`read-tree --empty` without a
   commit), `update-index --add --remove -- <paths>` (the working tree's content, a
   link, or nothing), `write-tree`.
3. Outside the recorded paths the tree must be HEAD (`diff-tree -r --name-only`, or
   `ls-tree -r --name-only` without a commit). Otherwise nothing is recorded or rolled
   back:
   `The recorded files changed while they were being recorded (<path>); another rollback may be running on this repository. Try again.`
4. With a commit, the staging, in the same temporary index: `ls-files -s -z -- <paths>`
   on the real index, then `read-tree HEAD`, `update-index --force-remove` for the paths
   the index lacks (a staged deletion), `update-index --add --cacheinfo` for each staged
   entry, `write-tree`, the same check as step 3, and
   `commit-tree --no-gpg-sign <tree> -p HEAD -m "Index of Rollback: N files" -m "Copy <copy>"`.
   A path in a conflict (stages 1 to 3) stays as HEAD has it here and is named in the
   snapshot's message as a line `Conflict: <path as a JSON string>`. A path the index
   only announces (`git add -N`, intent-to-add) looks like an empty file staged in
   `ls-files -s`; `diff-files --raw -z` on the real index tells it apart (status `A`,
   which no entry git really holds can have). It is left out of this tree, as if the
   index lacked it, and named after the conflict lines as `Intent: <path as a JSON string>`.
5. `commit-tree --no-gpg-sign <tree> -p HEAD -p <staging commit> -m "Rollback: N files" -m "After <hash>" -m "Copy <copy>"`
   (`<hash>`: the snapshot the ref points at, none for the first; then the `Conflict:`
   and `Intent:` lines; no parent and no staging without a
   commit), then `update-ref --create-reflog -m … refs/git-tools/rollback <commit>`. The
   body makes a rollback of the same state in the same second another commit (one after
   another in a copy, or two apps' copies that read the same snapshot before theirs), so
   the reflog gains an entry for each. Both with
   `-c user.name=git-tools -c user.email=git-tools@localhost`, so a repository with no
   user set still rolls back; no config is written.
6. The temporary index is emptied (`read-tree --empty`: 65 bytes in a SHA-1 repository,
   89 in a SHA-256 one), also after a failure.

So a snapshot's diff against its first parent is what the rollback threw away, and its
second parent holds what was staged. The list is
`log -g --max-count=50 --format=%x01%H %ct --name-status --no-renames --root --diff-merges=first-parent -z refs/git-tools/rollback --`
(git 2.31 or later: with two parents `--name-status` lists nothing otherwise; one call; when it fails, `rev-parse -q --verify` tells a missing ref, an empty list,
from git failing). A second call, `log --no-walk=unsorted --format=%x01%H --name-status
--no-renames -z` on the listed snapshots' second parents, adds the files that had only
their staging changed: their working copy was as HEAD had it, so the first diff doesn't
name them. It is read word by word between NULs: a status is always followed by
its path, so a path holding `\x01`, a tab or a line break is one path. A type change
counts as `modified`.

`restore` decides per path, the first reason that applies:

| condition | reason |
|---|---|
| the snapshot and its parent have the same entry | `it isn't in this rollback` |
| the index flags it `assume-unchanged` or `skip-worktree` | `git is told not to watch this file (assume-unchanged or skip-worktree); clear that flag to restore it` |
| HEAD's entry now differs from the snapshot's parent's | `HEAD has another version of it now` |
| an added file the index has now | `git tracks a file at this path now` |
| a modified or deleted file whose working tree differs from HEAD | `it was changed after the rollback` |
| an added file git refused to write | `something is there on disk now` |
| a modified or deleted file git left neither as HEAD nor as the snapshot has it when it failed partway | `git failed while writing it: it is neither as HEAD has it nor as it was before the rollback` |

Modified and deleted files are written with
`--literal-pathspecs restore -q --worktree --source=<snapshot> -- <paths>` (the index
untouched here; the staging follows, below). When that call fails, its paths are read again (`diff --name-only <snapshot>`
and against HEAD): those the disk holds as the snapshot has them count as restored, the
ones git left half-way are listed with their reason, and the result says the repository
changed. Added files are written one path per call with `checkout-index -- <path>`
from the temporary index holding only those paths (`update-index --add --cacheinfo`),
never `--force`, so git refuses whatever is at the path or a folder above it, under any
spelling the disk takes as the same name. For each refused path,
`ls-files -o -z -- ':(literal,icase)<path>'…` (the real index) lists the untracked files
there under the names the disk holds, its folders included; only a path listed exactly as
asked has that name (`dir/new.txt` on disk is not `Dir/new.txt`). A plain pathspec would
lend its own spelling to the folders it names. For those, `update-index -q --refresh` then `diff-files
--name-only -z -- <paths>`, both on the temporary index, say whether git would record the
file as the snapshot has it: content after the repository's line-ending conversion and
filters, and the executable bit as `core.fileMode` counts it. A file that matches counts
as restored and is not written; anything else (another content or mode, a folder, a
link, a failed call) stays skipped. The temporary index is emptied afterwards. Each file
written counts as restored, and once one is written the result says the repository
changed even when a git call after it fails; so does a write that ends without a result
(`checkout-index` timed out, code -1), which may have written the file. A failure after skipped paths comes with its own key
(`restore.failedNotAll`: git's words, then the list). Whether the
working tree matches HEAD is `diff --name-only HEAD` with `-c diff.autoRefreshIndex=true`
(not a read: it may rewrite the index's timestamps, never its entries). The snapshot
argument must be 40 or 64 hex digits, or git is not called (`No rollback to restore from.`).

Then the staging of the restored paths: `cat-file commit <snapshot>` gives its parents and
its `Conflict:` and `Intent:` lines; `ls-tree` of the first parent, of HEAD and of the
second parent give each path's entry then, now and as staged; `ls-files -s` and
`diff-files --raw` give the index now. A path that was in a conflict is listed
`it was in a conflict, and a conflict can't be brought back`. A path whose staged entry
equals the first parent's needs nothing. A path named `Intent:` is announced again with
`--literal-pathspecs add -N -f -- <path>` (`-f` for a file announced past `.gitignore`)
where the index holds nothing for it now, or HEAD's entry (removed first); one announced
already needs nothing. Otherwise, when the index holds the snapshot's staged entry
already nothing is written; when it holds HEAD's entry now (none where HEAD lacks the
path), `update-index --force-remove` (staged as deleted or not at all) or
`update-index --add --cacheinfo` puts the staged entry back; anything else is listed
`something else is staged for it now` and left. These lists come after the skipped
paths, under `Restored without their staging:` (`restore.stagingNotAll`, or
`restore.notAllStaging` with both lists). The index is written in batches, each one
call that writes all of it or nothing; when reading the index or a write fails, the
paths of that batch and the ones after it are listed `git failed before staging it`, the
result is a failure with git's code, and its sentence ends with git's words, or
`restore.stagingSilent` as the result's `msg.cause` when git said nothing
(`restore.stagingNotAllFailed`, or `restore.notAllStagingFailed` with both lists); the
files stay restored and batches written before stay written. A snapshot with one parent
leaves the index alone.

Retention is git's reflog expiry. A snapshot the ref no longer points at goes 30 days
later, when `gc` runs (the default of `gc.reflogExpireUnreachable`). The newest snapshot
stays as long as the ref points at it. The mod deletes none and has no setting for it.

### Deleted branches

Every Delete records the branch before `branch -D`, in the reflog of the private ref
`refs/git-tools/deleted-branches` (`git-branch.js`, under the Delete's write lock; see
`docs/adr/0003-deleted-branches-in-a-reflog.md`). First, a branch another worktree has
checked out (`for-each-ref --format=%(refname)%00%(worktreepath) refs/heads/`, git 2.23
or later) is refused with nothing recorded:
`Cannot delete branch '<name>': it is checked out in the worktree at <path>.`, which the
screens answer with the Delete Branch dialog's worktree question (`git-worktree-detach.js`):
its Detach and Delete detaches the worktree and then comes back here, confirmed
when the question named commits only the branch has. Then:

1. Where the ref rests: the commit it is on while `merge-base --is-ancestor <it> HEAD`
   says HEAD still reaches it; otherwise the root of HEAD's first-parent history
   (`rev-list --first-parent --max-parents=0 HEAD`), or of the branch's own history when
   HEAD has no commit.
2. `update-ref --create-reflog -m "deleted <name>" refs/git-tools/deleted-branches <hash>`
   (`deleted <name> <remote> <merge>` when it tracks a branch; `%`, spaces and control
   characters in each field written `%XX`), then the same back to the resting commit
   with `-m parked`. git adds no entry for a move to the commit the ref is already on, so
   when the branch is on that very commit, the ref first steps aside to a commit with no
   parent made from the branch's tree (`commit-tree -m "git-tools: deleted-branches"`,
   made with `-c user.name=git-tools -c user.email=git-tools@localhost`), also
   `parked`. No config is written.
3. When recording fails, the branch is not deleted
   (`Branch '<name>' was not deleted: it couldn't be recorded to restore later. <git's words>`).
   When a move fails after the ref has moved, the ref is moved back to the resting
   commit (`parked`) first, so the step-aside commit doesn't stay in `git log --all`.

The deleted commit is then in that reflog only: `git log --all`, the branch list and the
tag list don't show it, and `gc --prune=now` keeps it. The ref is outside `refs/heads/`,
so every worktree shares it, and `push --all` and clone don't carry it (`push --mirror`
carries the ref, not its reflog). The list is
`log -g --date=unix --format=%H%x00%gd%x00%gs%x00%s refs/git-tools/deleted-branches --`
and `for-each-ref refs/heads/`: the `deleted …` entries, newest first, one per name and
hash, at most 50; a name that is a local branch at the same hash now is left out, one at
another hash is listed with `restorable: false` and
`a branch of this name exists now at another commit`. Restore makes each branch with
`update-ref refs/heads/<name> <hash> ""` and its upstream config, as the notice's Restore
does; a name taken by then is skipped (`a branch of this name exists now`). Whether a
branch was made is what `update-ref` answered: a branch made whose `git config` then
fails counts as restored and is listed with git's words under
`Restored without their upstream:` (`branches.notAllUpstream`, or
`branches.notAllRestoredUpstream` with skipped ones too). The notice's Restore of one
branch shows such a config failure as git's words in the error strip.

Retention is git's reflog expiry: a deleted commit is one the ref no longer reaches, so
it goes 30 days later when `gc` runs (`gc.reflogExpireUnreachable`). The mod expires
nothing and has no setting for it.

### Icon theme

`icon-theme.js` (no herdr) picks icons the way the plugin does: among the rules whose
pattern matches the **whole** name (`^(?:pattern)$`), the one with the highest
priority; on a tie the one first in the source. A pattern holding `/` is matched against
the repository-relative path with a `/` in front (75 file rules, e.g. tests folders).
Rules of the `ANGULAR` pack are left out (the plugin's default). Examples: `package.json`
is NPM (100) over JSON (1), `a.test.ts` Test TypeScript over TypeScript. Each rule in
`icon-theme-data.js` carries hints the generator read from its pattern: `names` (every whole
name it can match), `exts` (every last extension, when each match ends in `.` and an
extension holding no `.` or `/`), `sure` (`.*\.ext$`: the extension alone decides),
`needles` (runs of plain characters one of which any match holds), `path` and `rank` (its
place in rank order). The mod never reads a pattern: once, on the first lookup or
`warmIcons()`, it files each rule in rank order under its names and extensions, and a rule
with neither (80 file rules, 3 folder rules, and any rule written by hand) is tried for
every name, after the needles check. A lookup tries, in rank order, only the rules filed
under the name and its last extension plus those, each with its own `^(?:pattern)$`, made
the first time it is needed. Over the source's example names a first lookup runs 0.9 regular expressions on
average, 7 at most. The last 2,048 paths (file) and names (folder) looked up are remembered
(`ICON_MEMO_MAX`, the least recently looked up going first: the memo lives as long as the
mod), so a redraw runs the rules only for a name not drawn lately. `dark` and `open` pick from the remembered
icon: `<icon>_dark.svg` where the theme has one, `foldersOpen/<icon>.svg` (closed for
`plastic`, which has no open one). `makeIconTheme({ exclude })` makes a copy without the
named rules, the place for an icon that draws wrong; left out, it is `DEFAULT_EXCLUDE`,
the rules the shared theme goes without (`Zeit Now Ignore`: a near-black icon with no
`_dark` twin, unseen on a dark background).

`tools/gen-icon-theme.mjs <iconGenerator folder> [mod folder]` (node, no dependencies,
never downloads) builds `icons/theme/` and `icon-theme-data.js` from the source unpacked
at the pinned commit (`git archive` or GitHub's tarball; its head comment has both
commands). It refuses another version (the two rule files' SHA-256 are pinned), leaves out
the four `<type>` rules (IDE file types, not names) and rules whose icon is missing
(`Groovyfile`), replaces the source patterns listed in `PATTERN_FIXES`
(`tools/icon-pattern-fixes.mjs`: 34 file rules and 8 folder rules whose pattern misses a
name the rule itself lists, such as `Skill`'s `^skills?\.md$`, which becomes
`^(skills?|SKILLS?)\.md$` for `SKILL.md`; each replacement still takes every name the
source pattern took, and a rule that misses only names that are the mistake keeps the
source's pattern), adds each rule's
lookup hints and rank, and writes the same bytes for the same input (hint lists sorted by
code point). It stops when a listed rule is not in the source exactly once, its source pattern is not the
one written there, its kind is neither `file` nor `folder`, or the rule is left out.
`ICON_THEME_SOURCE=<folder> bun tools/gen-icon-theme.test.mjs` regenerates into a
temporary folder and compares every byte; without the variable it prints `skip: …`
and `ok`.

### Words

Every word on screen comes from `t(key, args)`. The tables are `messages-<area>.js`, each
exporting `en` and `ko` with the same keys, keys starting `<area>.`, placeholders
`{name}` the same in both. An English value that changes with a count is
`{ one, other }` (`one` when `args.n === 1`); Korean has one form. `t` of a missing key
returns the key itself, so a missing word shows. A git module that writes its own sentence
keeps its English `err` (or a skipped path's `reason`) and adds
`msg: { key, args }` with a literal key; screens show `sentence(this.t, r.msg, r.err)`,
and git's own words have no `msg`. `i18n.test.mjs` finds every table, checks keys,
placeholders and empty values, and checks that every literal key in the mod's source
(`msg: { key: "…"`, `t("…")`) is in a table.

The Korean uses the terms Korean developer tools use (커밋, 푸시, 롤백, 복원, 브랜치, 리비전, 페치,
체크아웃); the rest is worded in the same voice. In the tables, `one / other` are the two
English forms and ⏎ is a line break.

The git operations' words aren't copied below; their tables are the source:
`messages-ops.js` (operation in progress), `messages-conflicts.js` (both conflict
dialogs), `messages-smart.js`, `messages-stash.js`, `messages-merge.js` (Merge and Rebase
dialogs), `messages-remote.js` (Pull, Update Project, Update Info), `messages-pick.js`,
`messages-reset.js`, `messages-rewrite.js` and `messages-interactive.js` (history edits),
`messages-refs.js` (tags, branch names, remotes), `messages-compare.js`,
`messages-revision.js` (repository at revision, history, patch), `messages-patch.js`
(Create Patch, Apply Patch, Git Remotes), `messages-worktree.js`,
`messages-graph.js` (graph and view options), `messages-branch-tree.js`,
`messages-vcs.js` (VCS widget), `messages-vcs-ops.js`, `messages-console.js` and
`messages-status.js` (Status bar) and `messages-prs.js` (PR button and popup); new keys
of the older areas (the Log panel's menus in `messages-log.js` and `messages-branches.js`,
Restore's `Reset` and `Checkout` records in `messages-restore.js`) are there too. The
Korean names are the ones Korean developer tools give the same actions (`현재 브랜치를
여기로 재설정…`, `다음으로 스쿼시…`, `여기부터 대화식으로 리베이스…`); Cherry-Pick stays
in English.

The viewer's words aren't copied below either; the side viewer's sections above quote the
Korean, and its tables are the source: `messages-header.js` (`header.`: the switch, buttons,
tooltips and the status, among them a viewer popup's `header.beside` and `header.close`),
`messages-body.js` (`body.`: the notices and the picture error), `messages-alerts.js`
(`alerts.`: the notifications), `messages-picker.js` (`picker.`: the path picker's
placeholder and lines) and `messages-find.js` (`find.`: the find bar). Their values are all
plain strings (`VIEWER_TABLES`).

`messages-ui.js`

| key | English | Korean |
|---|---|---|
| `ui.notRepository` | `{folder} is not in a git repository.` | `{folder} 폴더는 git 저장소 안에 있지 않습니다.` |
| `ui.folderGone` | `{folder} no longer exists.` | `{folder} 폴더가 더 이상 없습니다.` |
| `ui.thisFolder` | `This folder` | `이 폴더` |
| `ui.loading` | `Loading…` | `로드 중…` |
| `ui.running` | `Another git operation is running: {label}` | `다른 git 작업이 실행 중입니다: {label}` |
| `ui.runningElsewhere` | `Another git operation is running in another repository: {label}` | `다른 저장소에서 git 작업이 실행 중입니다: {label}` |
| `ui.anotherRepository` | `{label} (another repository)` | `{label} (다른 저장소)` |
| `ui.commitPanel` | `Commit panel` | `커밋 패널` |
| `ui.logPanel` | `Log panel` | `로그 패널` |
| `ui.notTaken` | `Nothing was started: the {who} that opened this dialog didn't respond. Try again.` | `아무것도 시작하지 않았습니다. 이 창을 연 {who}에서 응답이 없었습니다. 다시 시도하세요.` |
| `ui.lostWhileRunning` | `The result didn't reach this dialog. The {who} closed while git was running; check the repository before trying again.` | `git 실행 중에 {who} 쪽이 닫혀 이 창에서 결과를 받지 못했습니다. 다시 시도하기 전에 저장소를 확인하세요.` |
| `ui.lostShownThere` | `The result didn't reach this dialog. The {who} shows how it ended.` | `이 창에서는 작업 결과를 받지 못했습니다. {who}에서 결과를 확인하세요.` |
| `ui.noRepository` | `No repository to work in.` | `작업할 저장소가 없습니다.` |
| `ui.gitFailed` | `git failed.` | `git이 실패했습니다.` |
| `ui.omitted` | `… {n} characters left out …` | `… {n}자 생략 …` |
| `ui.hostUnreachable` | `Can't reach {machine}.` | `{machine} 기계에 연결할 수 없습니다.` |
| `ui.hostBusy` | `Herdr is running too many commands at once. Try again in a moment.` | `Herdr에서 한꺼번에 도는 명령이 너무 많아 시작하지 못했습니다. 잠시 뒤 다시 시도하세요.` |
| `ui.hostUnanswered` | `git didn't answer in {seconds} s.` | `git이 {seconds}초 동안 답하지 않았습니다.` |
| `ui.hostNoProgram` | `Couldn't start git: git isn't installed there, or the folder is gone.` | `git을 시작하지 못했습니다: git이 설치되어 있지 않거나 폴더가 없습니다.` |
| `ui.cantServe` | `This screen can't run that git operation.` | `이 화면은 그 git 작업을 실행할 수 없습니다.` |
| `ui.noScreen` | `Workbench has no screen called "{view}".` | `Workbench에 "{view}" 화면이 없습니다.` |
| `ui.settingsUnreadable` | `{file} isn't one JSON object, so it was left as it is: fix or remove it to save settings again.` | `{file} 파일이 JSON 객체 하나가 아니어서 그대로 두었습니다. 설정을 다시 저장하려면 이 파일을 고치거나 지우세요.` |
| `ui.marksUnreadable` | `{file} isn't a file of read marks, so it was left as it is and nothing was marked: fix or remove it.` | `{file} 파일이 읽음 표시를 담은 파일이 아니어서 그대로 두었고, 표시는 저장하지 않았습니다. 이 파일을 고치거나 지우세요.` |
| `ui.marksNotSaved` | `The read mark wasn't saved: {reason}` | `읽음 표시를 저장하지 못했습니다: {reason}` |
| `ui.marksUntold` | `Files not marked as read, as their content couldn't be told: {n}` | `내용을 확인할 수 없어 읽음으로 표시하지 못한 파일: {n}개` |
| `ui.dismiss` | `Dismiss` | `닫기` |
| `ui.close` | `Close` | `닫기` |

`messages-commit.js`

| key | English | Korean |
|---|---|---|
| `commit.changes` | `Changes` | `변경` |
| `commit.unversioned` | `Unversioned Files` | `버전이 없는 파일` |
| `commit.files` | `1 file / {n} files` | `{n}개 파일` |
| `commit.noChanges` | `No changes` | `변경 사항 없음` |
| `commit.refresh` | `Refresh` | `새로고침` |
| `commit.rollback` | `Rollback…` | `롤백…` |
| `commit.showDiff` | `Show Diff` | `Diff 표시` |
| `commit.markRead` | `Mark as Read` | `읽음으로 표시` |
| `commit.markUnread` | `Mark as Unread` | `읽음 표시 해제` |
| `commit.changedSinceRead` | `Changed since you read it` | `읽은 뒤 바뀜` |
| `commit.read` | `{n} read` | `{n}개 읽음` |
| `commit.viewOptions` | `View Options` | `보기 옵션` |
| `commit.groupByDirectory` | `Group By: Directory` | `그룹화 기준: 디렉터리` |
| `commit.expandAll` | `Expand All` | `모두 펼치기` |
| `commit.collapseAll` | `Collapse All` | `모두 접기` |
| `commit.gitLog` | `Git Log` | `Git 로그` |
| `commit.amend` | `Amend` | `수정` |
| `commit.messagePlaceholder` | `Commit Message` | `커밋 메시지` |
| `commit.commit` | `Commit` | `커밋` |
| `commit.commitTitle` | `Commit (⌘Enter)` | `커밋(⌘Enter)` |
| `commit.commitAndPush` | `Commit and Push…` | `커밋 및 푸시…` |
| `commit.commitAndPushTitle` | `Commit, then review and push` | `커밋한 뒤 검토하고 푸시` |
| `commit.amendCommit` | `Amend Commit` | `커밋 수정` |
| `commit.amendCommitTitle` | `Amend Commit (⌘Enter)` | `커밋 수정(⌘Enter)` |
| `commit.amendCommitAndPush` | `Amend Commit and Push…` | `커밋 수정 및 푸시…` |
| `commit.amendCommitAndPushTitle` | `Amend the last commit, then review and push` | `마지막 커밋을 수정한 뒤 검토하고 푸시` |
| `commit.committing` | `Committing…` | `커밋 중…` |
| `commit.amending` | `Amending…` | `수정 중…` |
| `commit.notRepository` | `Not in a git repository` | `git 저장소 안에 있지 않습니다` |
| `commit.selectFiles` | `Select files to commit` | `커밋할 파일을 선택하세요` |
| `commit.specifyMessage` | `Specify a commit message` | `커밋 메시지를 입력하세요` |
| `commit.noCommitsToAmend` | `No commits to amend yet` | `아직 수정할 커밋이 없습니다` |
| `commit.amendWarning` | `The last commit is already pushed: after amending it, the next push needs Force Push.` | `마지막 커밋은 이미 푸시했습니다. 수정하면 다음 푸시 때 '푸시 강제 실행'을 사용해야 합니다.` |
| `commit.detachedWarning` | `HEAD is detached: a commit made here is on no branch. Create a branch to keep it.` | `HEAD가 분리되어 있습니다. 여기서 만든 커밋은 어느 브랜치에도 없습니다. 보존하려면 브랜치를 만드세요.` |
| `commit.commitFailed` | `git commit failed.` | `git commit이 실패했습니다.` |
| `commit.noMessage` | `Specify a commit message.` | `커밋 메시지를 입력하세요.` |
| `commit.noFiles` | `No files to commit.` | `커밋할 파일이 없습니다.` |
| `commit.stillRegistered` | `These files are still registered for commit (git rm --cached failed: {reason}): {files}` | `git rm --cached 실패로 다음 파일이 아직 커밋 대상으로 남아 있습니다: {files} (원인: {reason})` |
| `commit.stillRegisteredAfter` | `{output}⏎⏎These files are still registered for commit (git rm --cached failed: {reason}): {files}` | `{output}⏎⏎git rm --cached 실패로 다음 파일이 아직 커밋 대상으로 남아 있습니다: {files} (원인: {reason})` |
| `commit.noCommitsYet` | `No commits yet.` | `아직 커밋이 없습니다.` |
| `commit.forEachRefFailed` | `git for-each-ref failed` | `git for-each-ref가 실패했습니다` |
| `commit.statusFailed` | `git status failed` | `git status가 실패했습니다` |

`messages-log.js`

| key | English | Korean |
|---|---|---|
| `log.noCommit` | `No commit {text}` | `{text} 커밋이 없습니다` |
| `log.noUser` | `git has no user.name or user.email set.` | `git에 user.name도 user.email도 설정되어 있지 않습니다.` |
| `log.notRemoteBranch` | `'{name}' is not a remote branch.` | `원격 브랜치가 아닙니다: '{name}'.` |
| `log.notLocalBranch` | `'{name}' is not a local branch.` | `로컬 브랜치가 아닙니다: '{name}'.` |
| `log.enterBranchName` | `Enter a branch name.` | `브랜치 이름을 입력하세요.` |
| `log.invalidBranchName` | `'{name}' is not a valid branch name.` | `올바른 브랜치 이름이 아닙니다: '{name}'.` |
| `log.branchExists` | `Branch '{name}' already exists.` | `'{name}' 브랜치가 이미 있습니다.` |
| `log.branchUnder` | `'{name}' is taken: branch '{existing}' exists under it.` | `'{name}' 이름은 사용할 수 없습니다: 그 아래에 '{existing}' 브랜치가 있습니다.` |
| `log.branchAbove` | `Branch '{existing}' exists, so nothing can be named '{existing}/…'.` | `'{existing}' 브랜치가 있으므로 '{existing}/…' 이름은 쓸 수 없습니다.` |
| `log.notBranchOrCommit` | `'{from}' is not a branch or a commit.` | `브랜치나 커밋이 아닙니다: '{from}'.` |
| `log.notFullRef` | `'{from}' is not a full ref name or commit hash.` | `전체 ref 이름이나 커밋 해시가 아닙니다: '{from}'.` |
| `log.onlyLocalDelete` | `'{name}' is not a local branch. Only local branches can be deleted.` | `로컬 브랜치가 아닙니다: '{name}'. 로컬 브랜치만 삭제할 수 있습니다.` |
| `log.deleteCurrent` | `Cannot delete the current branch '{name}'.` | `'{name}' 브랜치는 현재 브랜치라서 삭제할 수 없습니다.` |
| `log.unmerged` | `Branch '{name}' has {n} unmerged commit that would be lost. / Branch '{name}' has {n} unmerged commits that would be lost.` | `'{name}' 브랜치를 삭제하면 아직 병합하지 않은 커밋 {n}개가 사라집니다.` |
| `log.configFailed` | `git config {key} failed.` | `git config {key} 명령이 실패했습니다.` |
| `log.last24Hours` | `Last 24 hours` | `지난 24시간` |
| `log.last7Days` | `Last 7 days` | `지난 7일` |
| `log.dateFrom` | `From {since}` | `{since}부터` |
| `log.dateUntil` | `Until {until}` | `{until}까지` |
| `log.dateRange` | `{since} – {until}` | `{since} – {until}` |
| `log.checkingOut` | `Checking out…` | `체크아웃 중…` |
| `log.deleting` | `Deleting…` | `삭제 중…` |
| `log.fetching` | `Fetching…` | `페치 중…` |
| `log.restoring` | `Restoring…` | `복원 중…` |
| `log.local` | `Local` | `로컬` |
| `log.remote` | `Remote` | `원격` |
| `log.headCurrent` | `HEAD (Current Branch)` | `HEAD(현재 브랜치)` |
| `log.filterBranches` | `Filter branches` | `브랜치 필터` |
| `log.selectLocalToDelete` | `Select a local branch to delete` | `삭제할 로컬 브랜치 선택` |
| `log.remoteNoDelete` | `Remote branches can't be deleted here` | `여기서는 원격 브랜치를 삭제할 수 없습니다` |
| `log.currentNoDelete` | `The current branch can't be deleted` | `현재 브랜치는 삭제할 수 없습니다` |
| `log.checkout` | `Checkout` | `체크아웃` |
| `log.alreadyCheckedOut` | `Already checked out` | `이미 체크아웃되어 있습니다` |
| `log.newBranchFrom` | `New Branch from '{name}'…` | `'{name}'에서 새 브랜치…` |
| `log.delete` | `Delete` | `삭제` |
| `log.newBranch` | `New Branch…` | `새 브랜치…` |
| `log.deleteBranch` | `Delete '{name}'` | `'{name}' 삭제` |
| `log.fetch` | `Fetch` | `페치` |
| `log.expandAll` | `Expand All` | `모두 펼치기` |
| `log.collapseAll` | `Collapse All` | `모두 접기` |
| `log.noBranchesMatch` | `No branches match` | `일치하는 브랜치 없음` |
| `log.noCommits` | `No commits yet` | `아직 커밋이 없습니다` |
| `log.noMatchingCommits` | `No commits matching filters` | `필터와 일치하는 커밋 없음` |
| `log.textOrHash` | `Text or hash` | `텍스트 또는 해시` |
| `log.regex` | `Regex` | `정규식` |
| `log.matchCase` | `Match Case` | `대/소문자 구분` |
| `log.branch` | `Branch` | `브랜치` |
| `log.date` | `Date` | `날짜` |
| `log.path` | `Path` | `경로` |
| `log.clearFilter` | `Clear the {label} filter` | `{label} 필터 지우기` |
| `log.clearAllFilters` | `Clear all filters` | `모든 필터 지우기` |
| `log.moreFilters` | `More filters` | `필터 더 보기` |
| `log.commitNotFound` | `Commit {text} not found.` | `{text} 커밋을 찾을 수 없습니다.` |
| `log.commitFiltered` | `Commit {text} doesn't match the filters in use.` | `{text} 커밋이 사용 중인 필터와 일치하지 않습니다.` |
| `log.commitNowhere` | `Commit {text} is not on any branch or tag.` | `{text} 커밋이 어느 브랜치나 태그에도 없습니다.` |
| `log.searchBranches` | `Search branches` | `브랜치 검색` |
| `log.detached` | `detached` | `분리됨` |
| `log.noMatchingBranches` | `No matching branches` | `일치하는 브랜치 없음` |
| `log.fromDate` | `From: YYYY-MM-DD` | `시작: YYYY-MM-DD` |
| `log.toDate` | `To: YYYY-MM-DD` | `끝: YYYY-MM-DD` |
| `log.enterApplies` | `Enter applies` | `Enter로 적용` |
| `log.dateNeeded` | `Type a start date, an end date or both.` | `시작 날짜나 종료 날짜, 또는 둘 다 입력하세요.` |
| `log.dateFormat` | `Dates are written YYYY-MM-DD.` | `날짜는 YYYY-MM-DD 형식으로 입력합니다.` |
| `log.dateOrder` | `The start date is after the end date.` | `시작 날짜가 종료 날짜보다 뒤입니다.` |
| `log.pathFromRoot` | `Path from the repository root` | `저장소 루트부터의 경로` |
| `log.pathHint` | `A file or a folder. Enter applies` | `파일 또는 폴더. Enter로 적용` |
| `log.selectCommit` | `Select commit to view changes` | `변경 사항을 확인할 커밋 선택` |
| `log.files` | `{n} file / {n} files` | `{n}개 파일` |
| `log.noChanges` | `No changes` | `변경 사항 없음` |
| `log.renamedFrom` | `{path} (renamed from {from})` | `{path} ({from}에서 이름 변경됨)` |
| `log.committedBy` | `Committed by {who} · {date}` | `커밋한 사람: {who} · {date}` |
| `log.readingBranches` | `Reading branches…` | `브랜치 읽는 중…` |
| `log.branchesUnread` | `Branches could not be read.` | `브랜치를 읽을 수 없습니다.` |
| `log.inNoBranch` | `Not in any branch` | `어느 브랜치에도 없음` |
| `log.inBranches` | `In {n} branch: {list} / In {n} branches: {list}` | `브랜치 {n}개에 포함: {list}` |
| `log.listAndMore` | `{list} and {more} more` | `{list} 외 {more}개` |
| `log.showDiff` | `Show Diff` | `Diff 표시` |
| `log.copyRevision` | `Copy Revision Number` | `리비전 번호 복사` |
| `log.checkoutRevision` | `Checkout Revision` | `리비전 체크아웃` |
| `log.title` | `Log` | `로그` |
| `log.refresh` | `Refresh` | `새로고침` |
| `log.hide` | `Hide` | `숨기기` |

`messages-filters.js`

| key | English | Korean |
|---|---|---|
| `filters.user` | `User` | `사용자` |
| `filters.me` | `me` | `나` |
| `filters.meNotSet` | `not set in git` | `git에 설정되지 않음` |
| `filters.userPlaceholder` | `Name or email` | `이름 또는 이메일` |
| `filters.loading` | `Loading…` | `로드 중…` |
| `filters.noUsers` | `No matching users` | `일치하는 사용자 없음` |
| `filters.typed` | `contains` | `포함` |
| `filters.userHint` | `Enter checks a row or adds the text` | `Enter로 항목 선택 또는 검색어 추가` |
| `filters.users` | `{n} user / {n} users` | `사용자 {n}명` |

`messages-branches.js`

| key | English | Korean |
|---|---|---|
| `branches.deleted` | `Deleted branch '{name}' ({hash}).` | `삭제된 브랜치: '{name}' ({hash})` |
| `branches.restore` | `Restore` | `복원` |
| `branches.unknownCommit` | `Branch '{name}' can't be restored: its commit isn't known.` | `어느 커밋을 가리켰는지 알 수 없어 '{name}' 브랜치를 복원할 수 없습니다.` |
| `branches.notRecorded` | `Branch '{name}' was not deleted: it couldn't be recorded to restore later. {err}` | `나중에 복원할 기록을 남기지 못해 '{name}' 브랜치를 삭제하지 않았습니다. {err}` |
| `branches.checkedOutElsewhere` | `Cannot delete branch '{name}': it is checked out in the worktree at {path}.` | `'{name}' 브랜치는 {path} 워크트리에서 체크아웃되어 있어 삭제할 수 없습니다.` |
| `branches.worktreeAsk` | `'{name}' is checked out in the worktree at {path}. Detach that worktree (its files stay as they are) and delete the branch?` | `'{name}' 브랜치는 {path} 워크트리에서 체크아웃되어 있습니다. 파일은 그대로 두고 이 워크트리의 HEAD를 분리한 뒤 브랜치를 삭제하시겠습니까?` |
| `branches.detachAndDelete` | `Detach and Delete` | `HEAD 분리 후 브랜치 삭제` |
| `branches.worktreeUnmerged` | `1 commit on '{name}' is on no other branch or tag. Deleted Branches can restore the branch for about 30 days. / {n} commits on '{name}' are on no other branch or tag. Deleted Branches can restore the branch for about 30 days.` | `'{name}'의 커밋 {n}개는 다른 브랜치나 태그에 없습니다. 삭제된 브랜치에서 약 30일 동안 브랜치를 복원할 수 있습니다.` |
| `branches.worktreeShared` | `Cannot delete branch '{name}': it is checked out in more than one worktree: {paths}.` | `'{name}' 브랜치는 두 개 이상의 워크트리에서 체크아웃되어 있어 삭제할 수 없습니다. 경로: {paths}` |
| `branches.worktreeMissing` | `Cannot delete branch '{name}': the folder of the worktree at {path} isn't there.` | `{path} 워크트리 폴더가 없어 '{name}' 브랜치를 삭제할 수 없습니다.` |
| `branches.worktreeUnreachable` | `Cannot delete branch '{name}': the worktree at {path} couldn't be read: {err}` | `{path} 워크트리를 읽지 못해 '{name}' 브랜치를 삭제할 수 없습니다: {err}` |
| `branches.worktreeNotThere` | `Cannot delete branch '{name}': git in the folder at {path} doesn't see the branch checked out there.` | `'{name}' 브랜치를 삭제할 수 없습니다. {path} 폴더에서 git으로 확인한 체크아웃 정보가 이 브랜치와 일치하지 않습니다.` |
| `branches.worktreeTerminal` | `Cannot delete branch '{name}': a terminal is in the worktree at {path}. End it or leave that folder first.` | `터미널에서 {path} 워크트리를 사용 중이라 '{name}' 브랜치를 삭제할 수 없습니다. 터미널을 종료하거나 해당 폴더 밖으로 이동한 뒤 다시 삭제하세요.` |
| `branches.worktreeInUse` | `Cannot delete branch '{name}': space {spaces} has a terminal in the worktree at {path}. Close that space first. / Cannot delete branch '{name}': spaces {spaces} have terminals in the worktree at {path}. Close those spaces first.` | `{spaces} space의 터미널에서 {path} 워크트리를 사용 중이라 '{name}' 브랜치를 삭제할 수 없습니다. 먼저 해당 space를 닫으세요.` |
| `branches.worktreeMoved` | `Nothing was deleted: branch '{name}' is no longer checked out in the worktree at {path}.` | `{path} 워크트리에서는 더 이상 '{name}' 브랜치가 체크아웃된 상태가 아닙니다. 아무것도 삭제하지 않았습니다.` |
| `branches.worktreeNewCommits` | `Nothing was deleted: branch '{name}' has 1 unmerged commit now. / Nothing was deleted: branch '{name}' has {n} unmerged commits now.` | `아무것도 삭제하지 않았습니다. 이제 '{name}' 브랜치에는 아직 병합하지 않은 커밋이 {n}개 있습니다.` |
| `branches.worktreeBusy` | `Nothing was deleted: another git operation is running in the worktree at {path}: {label}` | `{path} 워크트리에서 다른 git 작업이 실행 중이라 아무것도 삭제하지 않았습니다. 작업: {label}` |
| `branches.askAgain` | `Nothing was deleted: the panel that asked no longer has this question. Delete the branch again.` | `패널에서 이전 삭제 확인 요청을 찾을 수 없어 아무것도 삭제하지 않았습니다. 브랜치 삭제를 다시 시도하세요.` |
| `branches.detachFailed` | `Nothing was deleted: git couldn't detach the worktree at {path}: {err}` | `git이 {path} 워크트리의 HEAD를 분리하지 못해 아무것도 삭제하지 않았습니다: {err}` |
| `branches.detachedNotDeleted` | `The worktree at {path} is on a detached HEAD now, but branch '{name}' was not deleted: {err} Check out branch '{name}' there again to put it back.` | `{path} 워크트리의 HEAD는 분리됐지만 '{name}' 브랜치는 삭제하지 못했습니다. 되돌리려면 이 워크트리에서 '{name}' 브랜치를 다시 체크아웃하세요. 오류: {err}` |
| `branches.detachUnknown` | `The worktree at {path} was detached, but whether branch '{name}' was deleted couldn't be read: {err}` | `{path} 워크트리의 HEAD는 분리했지만 '{name}' 브랜치가 삭제됐는지는 확인하지 못했습니다: {err}` |
| `branches.detachUnread` | `Branch '{name}' was not deleted: whether the worktree at {path} is on a detached HEAD now couldn't be read: {err}` | `'{name}' 브랜치는 삭제하지 않았습니다. {path} 워크트리의 HEAD가 분리됐는지는 확인하지 못했습니다: {err}` |
| `branches.detachStuck` | `Branch '{name}' was not deleted, and the worktree at {path} couldn't be put back on it: {err} Check out branch '{name}' there again to put it back.` | `'{name}' 브랜치는 삭제하지 않았지만 {path} 워크트리의 HEAD를 원래 브랜치로 되돌리지 못했습니다. 이 워크트리에서 '{name}' 브랜치를 다시 체크아웃하세요. 오류: {err}` |
| `branches.detachNeedsGit` | `Nothing was deleted: detaching the worktree at {path} needs git 2.46 or later.` | `아무것도 삭제하지 않았습니다. {path} 워크트리의 HEAD를 분리하려면 git 2.46 이상이 필요합니다.` |
| `branches.worktreeOperation` | `Nothing was deleted: a {kind} is in progress in the worktree at {path}. Finish or abort it first.` | `{path} 워크트리에서 {kind} 작업이 진행 중이라 아무것도 삭제하지 않았습니다. 먼저 작업을 끝내거나 중단하세요.` |
| `branches.worktreeOperationUnread` | `Nothing was deleted: whether a merge, cherry-pick or revert is in progress in the worktree at {path} couldn't be read, as its git folder's path has a line break.` | `아무것도 삭제하지 않았습니다. {path} 워크트리의 git 폴더 경로에 줄바꿈이 있어 merge, cherry-pick, revert 중 하나가 진행 중인지 확인하지 못했습니다.` |
| `branches.worktreeDetached` | `Detached the worktree at {path} and deleted branch '{name}'.` | `{path} 워크트리의 HEAD를 분리하고 '{name}' 브랜치를 삭제했습니다.` |
| `branches.nameTaken` | `a branch of this name exists now at another commit` | `같은 이름의 브랜치가 현재 다른 커밋을 가리킵니다` |
| `branches.skipExists` | `a branch of this name exists now` | `같은 이름의 브랜치가 지금 있습니다` |
| `branches.notAllRestored` | `Restored 1 branch. Not restored:⏎{list} / Restored {n} branches. Not restored:⏎{list}` | `브랜치 {n}개를 복원했습니다. 복원하지 않은 브랜치:⏎{list}` |
| `branches.notAllUpstream` | `Restored 1 branch. Restored without their upstream:⏎{untracked} / Restored {n} branches. Restored without their upstream:⏎{untracked}` | `브랜치 {n}개를 복원했습니다. 추적 브랜치 없이 복원한 브랜치:⏎{untracked}` |
| `branches.notAllRestoredUpstream` | `Restored 1 branch. Not restored:⏎{list}⏎Restored without their upstream:⏎{untracked} / Restored {n} branches. Not restored:⏎{list}⏎Restored without their upstream:⏎{untracked}` | `브랜치 {n}개를 복원했습니다. 복원하지 않은 브랜치:⏎{list}⏎추적 브랜치 없이 복원한 브랜치:⏎{untracked}` |
| `branches.openDeleted` | `Deleted Branches…` | `삭제된 브랜치…` |
| `branches.dialogTitle` | `Deleted Branches` | `삭제된 브랜치` |
| `branches.keptNote` | `Deleted branches are kept for about 30 days.` | `삭제된 브랜치는 약 30일 동안 보관됩니다.` |
| `branches.noneKept` | `No deleted branches are kept in this repository.` | `이 저장소에는 삭제 후 보관 중인 브랜치가 없습니다.` |
| `branches.checked` | `1 branch checked / {n} branches checked` | `브랜치 {n}개 선택됨` |
| `branches.noneChecked` | `No branches checked` | `선택한 브랜치 없음` |
| `branches.restoring` | `Restoring branches…` | `브랜치 복원 중…` |
| `branches.restored` | `Restored 1 branch. / Restored {n} branches.` | `브랜치 {n}개를 복원했습니다.` |

`messages-dialogs.js`

| key | English | Korean |
|---|---|---|
| `dialogs.gitCommandFailed` | `{command} failed` | `{command} 명령이 실패했습니다` |
| `dialogs.cancel` | `Cancel` | `취소` |
| `dialogs.files` | `1 file / {n} files` | `{n}개 파일` |
| `dialogs.push.title` | `Push Commits` | `커밋 푸시` |
| `dialogs.push.push` | `Push` | `푸시` |
| `dialogs.push.pushing` | `Pushing…` | `푸시 중…` |
| `dialogs.push.forcePushing` | `Force Pushing…` | `푸시 강제 실행 중…` |
| `dialogs.push.force` | `Force Push` | `푸시 강제 실행` |
| `dialogs.push.forceHelp` | `Overwrites the remote branch, unless someone pushed to it since your last fetch (--force-with-lease)` | `마지막 페치 뒤에 다른 사람이 푸시하지 않았다면 원격 브랜치를 덮어씁니다(--force-with-lease)` |
| `dialogs.push.protectedHint` | `Protected branch` | `보호된 브랜치` |
| `dialogs.push.forceProtected` | `Force Push is not allowed on the protected branch "{name}"` | `보호된 브랜치 "{name}"에는 푸시 강제 실행을 할 수 없습니다` |
| `dialogs.push.more` | `More push options` | `추가 푸시 옵션` |
| `dialogs.push.pushTo` | `Push {branch} to {remote}/{target}` | `{branch}을(를) {remote}/{target}(으)로 푸시` |
| `dialogs.push.pushingTo` | `Pushing to {remote}…` | `{remote}(으)로 푸시 중…` |
| `dialogs.push.pushingToRemote` | `Pushing to the remote…` | `원격으로 푸시 중…` |
| `dialogs.push.willTrack` | `{branch} will track {remote}/{target}` | `{branch} 브랜치가 {remote}/{target} 브랜치를 추적합니다` |
| `dialogs.push.new` | `New` | `신규` |
| `dialogs.push.commits` | `1 commit / {n} commits` | `{n}개 커밋` |
| `dialogs.push.manyCommits` | `{n}+ commits` | `{n}+개 커밋` |
| `dialogs.push.noRepository` | `No repository to push` | `푸시할 저장소 없음` |
| `dialogs.push.noRepositoryDot` | `No repository to push.` | `푸시할 저장소가 없습니다.` |
| `dialogs.push.noCommits` | `No commits to push` | `푸시할 커밋 없음` |
| `dialogs.push.noFiles` | `No files changed` | `변경된 파일 없음` |
| `dialogs.push.failed` | `git push failed.` | `git push가 실패했습니다.` |
| `dialogs.push.moved` | `Nothing was pushed: {why}. Check the commits shown and push again.` | `아무것도 푸시하지 않았습니다: {why}. 표시된 커밋을 확인하고 다시 푸시하세요.` |
| `dialogs.push.movedUnread` | `the plan could not be read` | `푸시 계획을 읽을 수 없습니다` |
| `dialogs.push.movedSomething` | `there is something to push now` | `이제 푸시할 것이 있습니다` |
| `dialogs.push.movedBranch` | `the current branch is {branch} now` | `지금은 {branch} 브랜치입니다` |
| `dialogs.push.movedDetached` | `the current branch is a detached HEAD now` | `이제 HEAD가 브랜치에서 분리된 상태입니다` |
| `dialogs.push.movedTarget` | `it goes to {remote}/{target} now` | `이제 {remote}/{target} 브랜치로 푸시됩니다` |
| `dialogs.push.movedTop` | `the newest commit to push is a different one now` | `푸시할 최신 커밋이 바뀌었습니다` |
| `dialogs.push.detached` | `HEAD is detached: check out a branch to push.` | `HEAD가 분리되어 있습니다. 푸시하려면 브랜치를 체크아웃하세요.` |
| `dialogs.push.noHead` | `git could not read HEAD.` | `git이 HEAD를 읽지 못했습니다.` |
| `dialogs.push.noRemoteList` | `git could not list the remotes.` | `git이 원격 목록을 읽지 못했습니다.` |
| `dialogs.push.noRemote` | `This repository has no remote. Add one first: git remote add origin <url>` | `이 저장소에는 원격이 없습니다. 먼저 원격을 추가하세요: git remote add origin <url>` |
| `dialogs.push.upstreamUndefined` | `The upstream remote "{remote}" of {branch} is not defined.` | `{branch} 브랜치의 업스트림으로 지정한 "{remote}" 원격이 없습니다.` |
| `dialogs.push.noOrigin` | `{branch} has no upstream branch and there is no remote named "origin".` | `{branch}에 업스트림 브랜치가 없고 "origin"이라는 원격도 없습니다.` |
| `dialogs.push.protected` | `Force Push is not allowed on the protected branch "{name}".` | `보호된 브랜치 "{name}"에는 푸시 강제 실행을 할 수 없습니다.` |
| `dialogs.branch.newTitle` | `Create Branch from {label}` | `{label}에서 브랜치 생성` |
| `dialogs.branch.namePlaceholder` | `New branch name` | `새 브랜치 이름` |
| `dialogs.branch.checkout` | `Checkout branch` | `브랜치 체크아웃` |
| `dialogs.branch.create` | `Create` | `생성` |
| `dialogs.branch.creating` | `Creating branch…` | `브랜치 생성 중…` |
| `dialogs.branch.deleteTitle` | `Delete Branch` | `브랜치 삭제` |
| `dialogs.branch.delete` | `Delete` | `삭제` |
| `dialogs.branch.unmergedLost` | `1 unmerged commit on '{name}' will be lost. / {n} unmerged commits on '{name}' will be lost.` | `'{name}'에서 병합되지 않은 커밋 {n}개가 사라집니다.` |
| `dialogs.branch.noOtherHas` | `No other branch or tag has it. / No other branch or tag has them.` | `다른 브랜치나 태그에는 없는 커밋입니다.` |
| `dialogs.diff.noFile` | `No file to show.` | `표시할 파일이 없습니다.` |
| `dialogs.diff.unreadable` | `git could not read the diff.` | `git이 Diff를 읽지 못했습니다.` |
| `dialogs.diff.noFileTab` | `This tab has no file to show.` | `이 탭에는 표시할 파일이 없습니다.` |
| `dialogs.diff.workingTree` | `Working Tree` | `작업 트리` |
| `dialogs.diff.refresh` | `Refresh` | `새로고침` |
| `dialogs.diff.cantShow` | `Can't show this diff.` | `이 Diff를 표시할 수 없습니다.` |
| `dialogs.diff.binary` | `Binary file` | `바이너리 파일` |
| `dialogs.diff.identical` | `Contents are identical` | `내용이 동일합니다` |
| `dialogs.diff.renamedFrom` | `renamed from {from}` | `{from}에서 이름 변경됨` |
| `dialogs.diff.renamedOnly` | `Renamed only: contents are identical` | `이름만 바뀌었습니다. 내용은 동일합니다` |
| `dialogs.diff.empty` | `Empty file` | `빈 파일` |
| `dialogs.diff.cutLines` | `This diff is too large to show in full: it stops after {n} lines.` | `Diff가 너무 커서 전부 표시할 수 없습니다. {n}줄까지만 표시합니다.` |
| `dialogs.diff.cutChars` | `This diff is too large to show in full: it stops after {n} characters.` | `Diff가 너무 커서 전부 표시할 수 없습니다. {n}자까지만 표시합니다.` |
| `dialogs.diff.keepBeside` | `Keep Beside` | `옆에 두기` |
| `dialogs.diff.newTab` | `Open in New Tab` | `새 탭으로 열기` |
| `dialogs.diff.besideFailed` | `Can't keep the diff beside` | `Diff를 옆에 둘 수 없습니다` |
| `dialogs.diff.anchorGone` | `The pane that had the focus when the diff opened is closed. Open in New Tab still works.` | `Diff를 열 때 포커스가 있던 pane이 닫혔습니다. 새 탭으로는 열 수 있습니다.` |
| `dialogs.diff.nextChange` | `Next Change ({key})` | `다음 변경 ({key})` |
| `dialogs.diff.previousChange` | `Previous Change ({key})` | `이전 변경 ({key})` |
| `dialogs.diff.nextFile` | `Next File ({key})` | `다음 파일 ({key})` |
| `dialogs.diff.previousFile` | `Previous File ({key})` | `이전 파일 ({key})` |
| `dialogs.diff.againNext` | `Press again to go to the next file: {name}` | `한 번 더 누르면 다음 파일로 갑니다: {name}` |
| `dialogs.diff.againPrevious` | `Press again to go to the previous file: {name}` | `한 번 더 누르면 이전 파일로 갑니다: {name}` |
| `dialogs.diff.againRead` | `Press again to mark as read and go to the next file: {name}` | `한 번 더 누르면 읽음으로 표시하고 다음 파일로 갑니다: {name}` |
| `dialogs.diff.againReadHere` | `Press again to mark as read` | `한 번 더 누르면 읽음으로 표시합니다` |
| `dialogs.diff.markRead` | `Mark as Read ({key})` | `읽음으로 표시 ({key})` |
| `dialogs.diff.markUnread` | `Mark as Unread ({key})` | `읽음 표시 해제 ({key})` |
| `dialogs.diff.lastChange` | `This is the last change` | `마지막 변경입니다` |
| `dialogs.diff.firstChange` | `This is the first change` | `첫 변경입니다` |
| `dialogs.rollback.title` | `Rollback Changes` | `변경 내용 롤백` |
| `dialogs.rollback.run` | `Rollback` | `롤백` |
| `dialogs.rollback.running` | `Rolling back…` | `롤백 중…` |
| `dialogs.rollback.restoreLater` | `Rolled-back files can be brought back later with Restore Rolled-Back Changes…` | `롤백한 파일은 나중에 롤백된 변경 내용 복원…으로 되살릴 수 있습니다.` |
| `dialogs.rollback.changes` | `Changes` | `변경` |
| `dialogs.rollback.groupByDirectory` | `Group By: Directory` | `그룹화 기준: 디렉터리` |
| `dialogs.rollback.expandAll` | `Expand All` | `모두 펼치기` |
| `dialogs.rollback.collapseAll` | `Collapse All` | `모두 접기` |
| `dialogs.rollback.deleteAdded` | `Delete local copies of added files` | `추가된 파일의 로컬 복사본 삭제` |
| `dialogs.rollback.noChanges` | `No changes to roll back` | `롤백할 변경 사항 없음` |
| `dialogs.rollback.noFilesChecked` | `No files checked` | `선택한 파일 없음` |
| `dialogs.rollback.noRepository` | `No repository to roll back in.` | `롤백할 저장소가 없습니다.` |
| `dialogs.rollback.noFiles` | `No files to roll back.` | `롤백할 파일이 없습니다.` |
| `dialogs.rollback.countModified` | `{n} modified` | `{n}개 수정됨` |
| `dialogs.rollback.countAdded` | `{n} added` | `{n}개 추가됨` |
| `dialogs.rollback.countDeleted` | `{n} deleted` | `{n}개 삭제됨` |
| `dialogs.rollback.countConflict` | `{n} conflicting` | `{n}개 충돌` |
| `dialogs.rollback.skipOnDisk` | `something else is there on disk` | `디스크의 이 경로에 다른 항목이 있습니다` |
| `dialogs.rollback.skipOnDiskNotPutBack` | `something else is there on disk; its index could not be put back as it was` | `디스크의 이 경로에 다른 항목이 있습니다. 인덱스를 원래대로 되돌리지 못했습니다` |
| `dialogs.rollback.skipUnchecked` | `git failed before it could check it` | `파일을 확인하기 전에 git 명령이 실패했습니다` |
| `dialogs.rollback.skipUncheckedNotPutBack` | `git failed before it could check it; its index could not be put back as it was` | `파일을 확인하기 전에 git 명령이 실패했습니다. 인덱스를 원래대로 되돌리지 못했습니다` |
| `dialogs.rollback.skipFlagged` | `git is told not to watch this file (assume-unchanged or skip-worktree); clear that flag to roll it back` | `git이 이 파일의 변경을 확인하지 않도록 설정되어 있습니다(assume-unchanged 또는 skip-worktree). 롤백하려면 해당 설정을 해제하세요` |
| `dialogs.rollback.skipFolder` | `a folder is there now` | `지금 그 자리에 폴더가 있습니다` |
| `dialogs.rollback.skipUntracked` | `a file git doesn't track is there` | `지금 그 자리에 git이 추적하지 않는 파일이 있습니다` |
| `dialogs.rollback.skipUntrackedAt` | `a file git doesn't track is there at {at}` | `지금 {at}에 git이 추적하지 않는 파일이 있습니다` |
| `dialogs.rollback.skipTrackedAt` | `a file git tracks is there at {at}` | `지금 {at}에 git이 추적하는 파일이 있습니다` |
| `dialogs.rollback.notRolledBack` | `Not rolled back, to keep what is there now:⏎{list}` | `현재 상태를 유지하려고 롤백하지 않은 파일:⏎{list}` |
| `dialogs.rollback.failedNotRolledBack` | `{err}⏎Not rolled back, to keep what is there now:⏎{list}` | `{err}⏎현재 상태를 유지하려고 롤백하지 않은 파일:⏎{list}` |
| `dialogs.rollback.indexLost` | `The index could not be put back as it was for:⏎{paths}⏎{err}` | `다음 파일의 인덱스를 원래대로 되돌리지 못했습니다:⏎{paths}⏎{err}` |
| `dialogs.rollback.failedIndexLost` | `{gitErr}⏎The index could not be put back as it was for:⏎{paths}⏎{err}` | `{gitErr}⏎다음 파일의 인덱스를 원래대로 되돌리지 못했습니다:⏎{paths}⏎{err}` |

`messages-restore.js`

| key | English | Korean |
|---|---|---|
| `restore.button` | `Restore Rolled-Back Changes…` | `롤백된 변경 내용 복원…` |
| `restore.title` | `Restore Rolled-Back Changes` | `롤백된 변경 내용 복원` |
| `restore.none` | `Nothing has been rolled back in this repository.` | `이 저장소에서 롤백한 적이 없습니다.` |
| `restore.files` | `1 file / {n} files` | `{n}개 파일` |
| `restore.close` | `Close` | `닫기` |
| `restore.run` | `Restore` | `복원` |
| `restore.running` | `Restoring…` | `복원 중…` |
| `restore.hint` | `Files changed since the rollback are left as they are.` | `롤백한 뒤에 바뀐 파일은 그대로 둡니다.` |
| `restore.noFiles` | `No files checked` | `선택한 파일 없음` |
| `restore.restored` | `Restored 1 file. / Restored {n} files.` | `{n}개 파일을 복원했습니다.` |
| `restore.notAll` | `Restored 1 file. Not restored, to keep what is there now:⏎{list} / Restored {n} files. Not restored, to keep what is there now:⏎{list}` | `{n}개 파일을 복원했습니다. 현재 상태를 유지하려고 복원하지 않은 파일:⏎{list}` |
| `restore.rolledBack` | `Rolled back 1 file. / Rolled back {n} files.` | `{n}개 파일을 롤백했습니다.` |
| `restore.open` | `Restore…` | `복원…` |
| `restore.noSnapshot` | `No rollback to restore from.` | `복원할 롤백 기록이 없습니다.` |
| `restore.notRecorded` | `Nothing was rolled back: the rollback couldn't be recorded first.⏎{err}` | `롤백을 먼저 기록하지 못해 아무것도 롤백하지 않았습니다.⏎{err}` |
| `restore.recordChanged` | `The recorded files changed while they were being recorded ({path}); another rollback may be running on this repository. Try again.` | `기록하는 동안 기록할 파일이 바뀌었습니다({path}). 이 저장소에서 다른 롤백이 실행 중일 수 있습니다. 다시 시도하세요.` |
| `restore.noCopy` | `This copy of Workbench has no id to name its scratch index with.` | `이 Workbench 사본에는 임시 인덱스의 이름에 쓸 식별자가 없습니다.` |
| `restore.skipNotIn` | `it isn't in this rollback` | `이 롤백에 없는 파일입니다` |
| `restore.skipFlagged` | `git is told not to watch this file (assume-unchanged or skip-worktree); clear that flag to restore it` | `git이 이 파일의 변경을 확인하지 않도록 설정되어 있습니다(assume-unchanged 또는 skip-worktree). 복원하려면 해당 설정을 해제하세요` |
| `restore.skipHeadMoved` | `HEAD has another version of it now` | `지금 HEAD에 다른 버전이 있습니다` |
| `restore.skipChanged` | `it was changed after the rollback` | `롤백한 뒤에 변경되었습니다` |
| `restore.skipTracked` | `git tracks a file at this path now` | `지금 git이 이 경로의 파일을 추적합니다` |
| `restore.skipTaken` | `something is there on disk now` | `디스크의 이 경로에 다른 항목이 있습니다` |
| `restore.skipBroken` | `git failed while writing it: it is neither as HEAD has it nor as it was before the rollback` | `git이 파일을 쓰다가 실패했습니다. 현재 파일 내용은 HEAD 버전과도, 롤백 직전 버전과도 다릅니다` |
| `restore.failedNotAll` | `{err}⏎Not restored, to keep what is there now:⏎{list}` | `{err}⏎현재 상태를 유지하려고 복원하지 않은 파일:⏎{list}` |
| `restore.notRestored` | `Not restored, to keep what is there now:⏎{list}` | `현재 상태를 유지하려고 복원하지 않은 파일:⏎{list}` |
| `restore.stagingNotAll` | `Restored 1 file. Restored without their staging:⏎{staged} / Restored {n} files. Restored without their staging:⏎{staged}` | `{n}개 파일을 복원했습니다. 스테이징은 복원하지 않은 파일:⏎{staged}` |
| `restore.notAllStaging` | `Restored 1 file. Not restored, to keep what is there now:⏎{list}⏎Restored without their staging:⏎{staged} / Restored {n} files. Not restored, to keep what is there now:⏎{list}⏎Restored without their staging:⏎{staged}` | `{n}개 파일을 복원했습니다. 현재 상태를 유지하려고 복원하지 않은 파일:⏎{list}⏎스테이징은 복원하지 않은 파일:⏎{staged}` |
| `restore.stagingChanged` | `something else is staged for it now` | `지금 다른 내용이 스테이징되어 있습니다` |
| `restore.stagingConflict` | `it was in a conflict, and a conflict can't be brought back` | `충돌 중이던 파일이라 충돌 상태는 복원하지 못합니다` |
| `restore.stagingFailed` | `git failed before staging it` | `스테이징하기 전에 git이 실패했습니다` |
| `restore.stagingSilent` | `git failed while staging, without a message.` | `스테이징하던 중 git이 아무 메시지 없이 실패했습니다.` |
| `restore.stagingNotAllFailed` | `Restored 1 file. Restored without their staging:⏎{staged}⏎{err} / Restored {n} files. Restored without their staging:⏎{staged}⏎{err}` | `{n}개 파일을 복원했습니다. 스테이징은 복원하지 않은 파일:⏎{staged}⏎{err}` |
| `restore.notAllStagingFailed` | `Restored 1 file. Not restored, to keep what is there now:⏎{list}⏎Restored without their staging:⏎{staged}⏎{err} / Restored {n} files. Not restored, to keep what is there now:⏎{list}⏎Restored without their staging:⏎{staged}⏎{err}` | `{n}개 파일을 복원했습니다. 현재 상태를 유지하려고 복원하지 않은 파일:⏎{list}⏎스테이징은 복원하지 않은 파일:⏎{staged}⏎{err}` |

`messages-files.js`

| key | English | Korean |
|---|---|---|
| `files.title` | `Files` | `파일` |
| `files.noFolder` | `No folder` | `폴더 없음` |
| `files.empty` | `No files` | `파일 없음` |
| `files.denied` | `{folder} can't be read: no permission.` | `{folder} 폴더를 읽을 권한이 없습니다.` |
| `files.limited` | `File list limited to {perFolder} entries per folder and {total} total` | `파일 목록은 폴더당 {perFolder}개, 전체 {total}개까지만 보입니다` |
| `files.mark.modified` | `Modified` | `수정됨` |
| `files.mark.added` | `Added` | `추가됨` |
| `files.mark.deleted` | `Deleted` | `삭제됨` |
| `files.mark.conflict` | `Conflict` | `충돌` |
| `files.mark.ignored` | `Ignored` | `무시됨` |
| `files.changedInside` | `Changed files inside` | `안에 바뀐 파일이 있음` |
| `files.search` | `Search files` | `파일 검색` |
| `files.noMatches` | `No matching files` | `일치하는 파일 없음` |
| `files.moreMatches` | `Showing the first {n} matches` | `일치하는 파일 중 처음 {n}개만 보입니다` |
| `files.searchLimited` | `Searched only the first {n} files in this folder` | `이 폴더의 처음 {n}개 파일에서만 찾았습니다` |
| `files.showDiff` | `Compare with Same Repository Version` | `동일한 저장소 버전과 비교` |
| `files.copyPath` | `Copy Path` | `경로 복사` |
| `files.copyRelativePath` | `Copy Relative Path` | `상대 경로 복사` |
| `files.showHistory` | `Show History` | `기록 표시` |
| `files.newFile` | `New File…` | `새 파일…` |
| `files.newFolder` | `New Directory…` | `새 디렉터리…` |
| `files.copy` | `Copy` | `복사` |
| `files.paste` | `Paste` | `붙여넣기` |
| `files.rename` | `Rename…` | `이름 변경…` |
| `files.duplicate` | `Duplicate…` | `복제…` |
| `files.trash` | `Move to Trash…` | `휴지통으로 이동…` |
| `files.name.newFile` | `New File` | `새 파일` |
| `files.name.newFolder` | `New Directory` | `새 디렉터리` |
| `files.name.rename` | `Rename` | `이름 변경` |
| `files.name.duplicate` | `Duplicate` | `복제` |
| `files.name.field` | `Name` | `이름` |
| `files.name.confirm` | `OK` | `확인` |
| `files.trash.title` | `Move to Trash` | `휴지통으로 이동` |
| `files.trash.body` | `Move '{name}' to the Trash?` | `'{name}' 항목을 휴지통으로 이동하시겠습니까?` |
| `files.trash.folder` | `The directory and everything in it go to the Trash.` | `디렉터리와 그 안의 모든 항목이 함께 휴지통으로 이동합니다.` |
| `files.trash.confirm` | `Move to Trash` | `휴지통으로 이동` |
| `files.fail.exists` | `'{name}' already exists.` | `'{name}' 항목이 이미 있습니다.` |
| `files.fail.invalid` | `This name can't be used.` | `이 이름은 쓸 수 없습니다.` |
| `files.fail.missing` | `The file is no longer there.` | `파일이 더 이상 없습니다.` |
| `files.fail.denied` | `No permission.` | `권한이 없습니다.` |
| `files.fail.unreachable` | `The machine is out of reach.` | `기계에 연결할 수 없습니다.` |
| `files.fail.failed` | `Failed: {detail}` | `실패했습니다: {detail}` |
| `files.fail.historyOutside` | `The file is outside the repository.` | `파일이 저장소 밖에 있습니다.` |
| `files.fail.historyInvalid` | `Show History can't use this path.` | `기록 표시에 이 경로를 쓸 수 없습니다.` |
| `files.fail.clipboardEmpty` | `The clipboard holds no files to paste.` | `클립보드에 붙여넣을 파일이 없습니다.` |
| `files.fail.clipboardPartial` | `Only {held} of {written} files reached the clipboard. Copy again.` | `파일 {written}개 중 {held}개만 클립보드에 들어갔습니다. 다시 복사하세요.` |
| `files.fail.noClipboard` | `This computer has no file clipboard (osascript is missing).` | `이 컴퓨터에서는 파일 클립보드를 쓸 수 없습니다(osascript 없음).` |
| `files.fail.pasteInside` | `A directory can't be pasted into itself.` | `디렉터리를 자기 안에 붙여넣을 수 없습니다.` |
| `files.reveal.outside` | `The file is outside the folder the Files panel shows.` | `이 파일은 파일 패널에 표시된 폴더 밖에 있습니다.` |
| `files.fail.noTrash` | `This Mac can't move files to the Trash (macOS 15 or later is needed).` | `이 Mac에서는 휴지통으로 이동할 수 없습니다(macOS 15 이상 필요).` |
| `files.revealFailed` | `Finder could not show this file.` | `Finder에서 이 파일을 보여 주지 못했습니다.` |
| `files.openBeside` | `Open in Right Split` | `오른쪽 분할에서 열기` |
| `files.openInNewTab` | `Open in New Tab` | `새 탭으로 열기` |
| `files.besideNone` | `No pane has the focus to open the file beside. Open in New Tab still works.` | `포커스가 있는 pane이 없어 파일을 옆에 열 수 없습니다. 새 탭으로는 열 수 있습니다.` |
| `files.popup.readOnly` | `Read only` | `읽기 전용` |
| `files.popup.besideFailed` | `Can't keep the file beside` | `파일을 옆에 둘 수 없습니다` |
| `files.popup.anchorGone` | `The pane that had the focus when the file opened is closed. Open in New Tab still works.` | `파일을 열 때 포커스가 있던 pane이 닫혔습니다. 새 탭으로는 열 수 있습니다.` |
| `files.read.gone` | `This file is no longer available` | `이 파일을 더 이상 열 수 없습니다` |
| `files.read.binary` | `Binary file · no text to show` | `이진 파일 · 보여 줄 텍스트 없음` |
| `files.read.tooLarge` | `This file is over 1 MiB and can't be opened` | `1 MiB가 넘는 파일이라 열 수 없습니다` |
| `files.read.unreadable` | `This file can't be read` | `이 파일을 읽을 수 없습니다` |
| `files.read.cutLines` | `Showing the first {n} lines of this file` | `이 파일의 처음 {n}줄만 보입니다` |
| `files.read.cutChars` | `Showing the first {n} characters of this file` | `이 파일의 처음 {n}자만 보입니다` |
| `files.edit.save` | `Save` | `저장` |
| `files.edit.saveTip` | `Save ({key})` (`⌘S` on macOS, `Ctrl+S` elsewhere) | `저장({key})` |
| `files.edit.unsaved` | `Unsaved` | `저장 안 됨` |
| `files.edit.unread` | `Can't read the file on disk` | `디스크의 파일을 읽을 수 없음` |
| `files.edit.unreadLarge` | `The file on disk is over 1 MiB` | `디스크의 파일이 1 MiB를 넘음` |
| `files.edit.gone` | `Deleted on disk` | `디스크에서 삭제됨` |
| `files.edit.changed` | `The file changed on disk. Overwrite it with your edits, or reload it from disk and drop them.` | `디스크의 파일이 바뀌었습니다. 편집한 내용으로 덮어쓰거나, 편집을 버리고 디스크에서 다시 읽으세요.` |
| `files.edit.deleted` | `The file was deleted on disk. Your edits are kept.` | `디스크에서 파일이 삭제되었습니다. 편집한 내용은 남아 있습니다.` |
| `files.edit.overwrite` | `Overwrite` | `덮어쓰기` |
| `files.edit.reload` | `Reload from Disk` | `디스크에서 다시 읽기` |
| `files.edit.saveAgain` | `Save Again` | `다시 저장` |
| `files.edit.lock.notUtf8` | `Read only · not UTF-8 text` | `읽기 전용 · UTF-8 텍스트가 아님` |
| `files.edit.lock.tooLong` | `Read only · over {n} characters` | `읽기 전용 · {n}자 초과` |
| `files.edit.lock.window` | `Read only · another machine's files can't be saved from a Windows window` | `읽기 전용 · Windows 창에서는 다른 기계의 파일을 저장할 수 없음` |
| `files.edit.lock.machine` | `Read only · this machine's files can't be saved` | `읽기 전용 · 이 기계의 파일은 저장할 수 없음` |
| `files.edit.failure.permission` | `Not saved: no permission to write this file. Your edits are kept.` | `저장하지 못했습니다: 이 파일에 쓸 권한이 없습니다. 편집한 내용은 남아 있습니다.` |
| `files.edit.failure.unreadable` | `Not saved: the file there can't be read. Your edits are kept.` | `저장할 위치의 파일을 읽을 수 없어 저장하지 못했습니다. 편집한 내용은 남아 있습니다.` |
| `files.edit.failure.large` | `Not saved: over 1 MiB. Your edits are kept.` | `저장하지 못했습니다: 1 MiB가 넘습니다. 편집한 내용은 남아 있습니다.` |
| `files.edit.failure.machine` | `Not saved: this machine's files can't be saved. Your edits are kept.` | `저장하지 못했습니다: 이 기계의 파일은 저장할 수 없습니다. 편집한 내용은 남아 있습니다.` |
| `files.edit.failure.unreachable` | `Not saved: the machine is out of reach. Your edits are kept.` | `저장하지 못했습니다: 기계에 연결할 수 없습니다. 편집한 내용은 남아 있습니다.` |
| `files.edit.failure.other` | `Not saved. Your edits are kept.` | `저장하지 못했습니다. 편집한 내용은 남아 있습니다.` |

### Checks: `package.json`, `.oxlintrc.json`, `tools/`

- `package.json`, `bun.lock`: the development tools, not the mod. Scripts `lint`
  (`oxlint --deny-warnings`), `test` (`bun tools/check.mjs`) and `check` (`bun run lint &&
  bun tools/check.mjs`); one dev dependency, `oxlint` 1.95.0, the repository's only
  dependency. `bun.lock` is committed and `node_modules/` is ignored; `bun install` once
  first.
- `.oxlintrc.json`: the lint rules, warnings failing. Besides the import direction above,
  every `.js` under `mods/workbench/` and `mods/workbench-commit/` fails on a global QuickJS lacks (`setTimeout`,
  `setInterval`, `Intl`, `navigator`, `process`), also through `globalThis`, `self` or
  `window` (`checkGlobalObject`) and when destructured from `globalThis`
  (`no-restricted-properties`), and on `Promise.race` (written as such: `globalThis.Promise.race`
  is not caught).
- `tools/`: `check.mjs`, the full offline check: every `*.test.mjs` outside `node_modules/` and
  `icons/` (one that imports `node:test` under the runner, `bun test ./file`
  or `node --test`, any other as a script), then `herdr-app check` on every folder under
  `mods/`, then the render budget; one line per step (`PASS`, `FAIL` or `skipped`), exit 1 when a
  step fails. Each test file runs with an empty `TMPDIR` of its own and fails when it leaves
  anything there (the line names it). Without `herdr-app` on `PATH` the two Herdr steps are skipped, not failed.
  `render-budget.mjs [mod-dir]` draws a 67 KB document in `herdr-app check` on a temporary
  copy of the mod and fails when a `render()` is interrupted or a draw takes more than
  `LIMIT_MS`: 25 when unset or empty, else a positive whole number of milliseconds, or it
  exits 2 before measuring. The copy follows links, `mod-dir` itself included, so a linked
  `mod-dir` or `main.js` is never written to. It needs `herdr-app` on `PATH`. Both run under `bun` or `node`.
  Its parts: the column, the largest chunk, 50 tabs, dense code rows under a one-letter query,
  one long row at both ends, `change-rows`, the same dense rows under `const` with 500 change
  marks under 501 find marks, and `tab-rows`, rows scrolled right past thousands of matches
  behind tens of thousands of tabs, drawn without colors so the draw is the find's paint,
  `status-bar`, `status-bar-codex` and `status-bar-remote`, the Status bar with its Agent items for a
  Claude Code session, for a Codex session and for a Claude Code session on another machine (no
  tokens or limits, two items failed), its Git items and its System items, `status-bar-held`, the
  Status bar's own `render()` the frame after the focus moved from another agent and folder the
  bar drew before (the widget letting that folder go and the reads of the targets now scheduled:
  the visit before settled first, its catch-up timer rung and the choices read), the Agent and Git
  faces kept for the targets in front drawn in place of reads not answered yet, the memory full (no
  budget line unless it left the visit before, scheduled the widget's catch-up and the agent's read,
  and the faces drawn are the ones kept for the targets now, which differ from every other target's), `system-popup`, the System popup
  with its four rows, `pr-popup`, the PR popup with 200 pull requests in open groups, most of them teams' with long names, each with a worktree and four agents in it, one title whole with the keyboard on it and that row's menu open (no budget line unless that row and a team's header are drawn and every row drawn has its worktree), `pr-blockers`, its Blockers view with 100 failed checks, one open with 100 annotations and a log of 100 lines as long as they get, and 100 open conversations of 50 long comments each, one as long as GitHub takes, `agent-popup`, `agent-popup-today` and `agent-popup-accounts`, the Agent
  popup's three tabs at their fullest, `agent-popup-codex`, This session for a Codex session at its fullest in tokens, with the pointer on a bar of This session's chart and of Today's days, Accounts with more limits' cards than the tab is tall over `MODEL_ROWS` model rows with each agent's other and unknown ones,
  `agent-popup-skeleton-session`, `agent-popup-skeleton-today` and
  `agent-popup-skeleton-accounts`, each tab's faint blocks alone (a render() draws one tab; a model that answers anything but that tab's skeleton prints no budget line, so the run fails), `status-settings`, the Settings popup with every Section listed, all fourteen items, and twelve account folders, and `diff-popup`, `diff-popup-band` and
  `diff-popup-long`, the Diff popup's own `render()` over a 5,000-line diff opened from a list of 6,000 files, 2,000 of them carried: a change on every other row, one change over every row, and
  4,000-character lines scrolled to their middle (no budget line unless the change it is at is in view, the file is drawn as read and the line under the diff shows where the scene has it), `commit-panel` and `commit-panel-tree`, the Commit panel's own
  `render()` over 2,000 changed files, flat and by directory, each read or changed since (no budget line unless both marks are in view).
  `mod-folders.test.mjs`, the folder rules (Mod above) and the launcher's;
  `viewer-modules.mjs`, the viewer's modules, for the tests whose rules are the viewer's
  alone; `docs.test.mjs`, the facts this file copies from the code. `temp-dir.mjs`, `tempDir(prefix)`:
  the tests' and tools' temporary folders, removed however the process ends.

### Programs, network and files outside the mod folder

- **Programs the mod runs**, through `exec`, on the space's machine when it has one:
  `git`, and `env` when a call sets a variable (`env GIT_TERMINAL_PROMPT=0 git …` for
  push and fetch, `env LC_ALL=C git rev-parse …` for the read that finds the repository a
  folder is in, so a computer set to another language still says `not a git repository`). git subcommands: `rev-parse`, `status`, `add --intent-to-add`,
  `commit`, `rm`, `log`, `for-each-ref`, `checkout`, `restore --staged`,
  `checkout-index` (never `--force`), `update-index` (`--force-remove`, `--cacheinfo`,
  `--unresolve`), `diff-files`, `hash-object` (without `-w`),
  `ls-tree`, `ls-files`, `diff` (also `--no-index` against `/dev/null`), `diff-tree`,
  `rev-list`, `show`, `show-ref`, `symbolic-ref`, `config --get` (reads only; also
  `config --local --type=bool --get gittools.scripted`), `remote`, `check-ref-format`,
  `branch`, `fetch`, `push`; for Rollback snapshots and Restore also `read-tree`,
  `update-index --add --remove`, `--add --cacheinfo` and `-q --refresh`, `write-tree`,
  `checkout-index` and `diff-files` (these five only on the temporary index
  `GIT_INDEX_FILE`), `ls-files -o`,
  `commit-tree --no-gpg-sign`, `update-ref --create-reflog refs/git-tools/rollback`,
  `restore -q --worktree --source=<snapshot>`, `log -g`, `rev-list --parents`; for a
  deleted branch's Restore `update-ref refs/heads/<name> <hash> ""` and
  `config -- branch.<name>.remote|merge <value>`; for a snapshot's staging
  `ls-files -s` and `diff-files --raw` (on the real index), and for putting it back
  `cat-file commit`, `ls-tree` and, on the real index, `update-index --force-remove`,
  `--add --cacheinfo` and `add -N -f`; for deleted-branch records
  `for-each-ref --format=%(refname)%00%(worktreepath)`, `merge-base --is-ancestor`, `rev-list --first-parent --max-parents=0`,
  `update-ref --create-reflog refs/git-tools/deleted-branches`, `commit-tree` (the
  step-aside commit) and `log -g` on that ref; for the Last commit group
  `rev-parse -q --verify HEAD^{commit}`; for the Files panel
  `rev-parse --show-toplevel --show-prefix`,
  `status --porcelain=v2 -z --no-renames --ignored=matching --untracked-files=normal`
  and `ls-files -z --cached`, `--others --exclude-standard` and `--deleted`, with
  `config -z -f .gitmodules --get-regexp` and `ls-files -z --stage` on the paths it
  names (submodules); for the User popup
  `log --use-mailmap --format=%aN%x00%aE`. Every read carries `--no-optional-locks -c core.fsmonitor=false -c diff.autoRefreshIndex=false -c log.showSignature=false`
  (the last so a signed commit's verification lines never lead what `log` or `show` prints);
  the snapshot's commits and reflog and the step-aside commit carry
  `-c user.name=git-tools -c user.email=git-tools@localhost`,
  and Restore's one comparison with HEAD `-c diff.autoRefreshIndex=true`.
- **For the Files panel**, on the space's machine: `sh -c` with a short script that lists
  one folder (stopping one past the limit; a folder it may not list or enter is answered
  with its own exit code) and one that walks a folder outside a
  repository for the search (stopping past 20,000 files). For a folder on a Windows
  computer, `powershell -NoProfile -Command` with `Get-ChildItem` instead (also when a
  space's machine has no `sh`). Reveal in Finder runs `open -R <path>` on this computer, on macOS only,
  and Open in Associated Application `open <path>` (macOS) or `xdg-open <path>` (Linux). The
  name dialog runs one `sh -c` script on the files' machine (core/app/file-ops.js): `[ -e ]`
  and `[ -L ]` on the new path, ending with nothing done when anything is there, then
  `: > <path>` under `set -C` (New File…), `mkdir` (New Directory…), `ln -nP` and `rm` of the
  old name, or `mv -T` (GNU) / `mv -h` (macOS) for a folder or where no hard link can be made
  (Rename…), or (Duplicate…, after one script that lists the folder for the name it proposes;
  Paste, for each file after one such script) for a folder `mkdir -m 700`, `cp -RP <source>/. .`
  inside it and `chmod`, for anything else `cp -RP` into a `mktemp -d` folder of its own beside
  the new path, `ln -nP` from there and the removal of that folder (on a disk without hard
  links `ln -sn` for a link, a `set -C` empty file then `cat` and `chmod` for a file). That `cat`, and a rename by
  an `mv` with neither `-T` nor `-h` (busybox), first read the folder with `ls -ldn` and `id -u`, and stop with
  nothing done in a folder other accounts can change (`file-ops.js` `sharing`). Move to Trash… runs `/usr/bin/trash -s <path>` on this
  computer (macOS 15 or later). Copy and Paste run `/usr/bin/osascript -l JavaScript -e <script>
  [<path>…]` on this computer, the paths as the script's arguments: Copy one write and one read
  (two of each when the read finds another number of files), Paste and a menu with Paste one
  read. An editor
  tab's menu finds the file's repository and reads its mark as the Files panel does
  (`rev-parse`, then `status` on that one path).
- **For an editor pane's save**: before each save `sh -c 'test -e "$1"
  && ! test -w "$1"'` on the file, on this computer or on the machine there. For another
  machine, on this computer: `sh -c` making
  `data/workbench/remote-saves` in the app home
  (`umask 077`, `chmod 700`, older copies than 10 minutes deleted), then
  `sh -c 'exec hc file write --on <machine> <path> < <copy>'` (`hc` from the PATH, else
  `~/.local/bin/hc`) and `rm -f <copy>`. A file on this computer is then written with
  `writeTextFile`.
- **For Apply Patch's `~` path**, once per dialog: `printenv HOME` on the space's machine
  when it has one, Herdr's `home()` on this computer.
- **To read the system language**, on the computer the window is on (never a space's
  machine): `defaults read -g AppleLanguages` on macOS, and on Linux
  `sh -c 'printf "%s\n%s\n%s\n" "$LC_ALL" "$LC_MESSAGES" "$LANG"'`, and on Windows
  `powershell -NoProfile -Command "(Get-UICulture).Name"`. Once per screen when
  it opens, and again after 1, 3 and 10 seconds while the answer isn't known; 5 s
  timeout.
  Branch and remote names go after `--end-of-options` (or as full `refs/heads/…` names),
  so a branch called `-f` or a remote called `--force` stays a name.
- **For the Status bar**, on macOS, always on this computer (no `on`): each read is one
  `exec("/bin/sh", ["-c", SYSTEM_SCRIPT], { timeout: 10000 })` running `iostat -n 0 -c 2 -w 1`,
  `vm_stat`, `sysctl -n hw.memsize kern.memorystatus_vm_pressure_level vm.swapusage` and
  `df -k /System/Volumes/Data`, each between `printf '@@<name>\n'` and
  `printf '\n@@exit %s\n' "$?"`, with its stderr in its stdout. A read takes about 1.1 s, as
  iostat's second sample comes a second after the first. When it reads: "Status bar" under How
  it behaves.
- **For the Agent Section**, on any OS, each `exec` a `/bin/sh -c` script with a 10 s timeout:
  `ACCOUNTS_SCRIPT` (`cd`, `pwd -P`, `printf` over the home's `.claude*` and `.codex*` and the
  added folders), the record's new bytes (`ls -iL`, `wc -c`, `tail -c`, `head -c`), the last answer
  before them when they hold none (`ls -iL`, `tail -c`, `head -c`, `awk`, one run), the account's
  usage keys (`awk` over `.claude.json`), and for Codex `lsof -p <pid> -Fn` (a failure without
  `lsof`) and the rollouts' first lines (`head -n 1`, `grep -F` for the last `turn_context`,
  `tail -n 1`). For Claude Code on another machine, `REMOTE_SCRIPT` there with `on` and a 5 s
  timeout: `sed`, `grep`, `awk`, `wc -c`, `tail -c`, `head`, `tr`, some KB back (one session's newest 4
  answer lines and their requests, at most 4 MiB); the last answer is looked for in the record's
  last 512 KiB, else its last 16 MiB, in the same run.
  When it reads: "Status bar"
  under How it behaves.
- **For the Status bar's Pull request item**, always on this computer (no `on`): each call one
  `exec("sh", ["-c", GH_SCRIPT, "sh", "github.com", <login or "">, …args], { timeout: 20000 })`.
  The script exits 127 when `command -v gh` finds none; for another account it reads
  `gh auth token --hostname github.com --user <login>` into `GH_TOKEN` (exit 97 when that
  fails); then `exec gh`. The arguments: `api --hostname github.com --include <path> --jq
  <fields>`, GETs of `repos/<owner>/<name>/pulls?head=<owner>:<branch>&state=all&per_page=10`,
  `repos/<owner>/<name>/commits/<sha>/check-runs?per_page=100` (the first page only) and `repos/<owner>/<name>/commits/<sha>/status`; and
  `auth status --hostname github.com --json hosts`. The remote's
  address comes from `git remote get-url` on the space's machine. When it reads: "Status bar"
  under How it behaves.
- **For the PR button and popup**, on this computer, by the same `GH_SCRIPT` and 20 s timeout:
  `auth status --hostname github.com --json hosts`, then for each account `api graphql --hostname
  github.com -f query=<query>`, one query that searches (50 newest each) for the open pull requests
  the account opened, is asked by name to review and is assigned to, and in a full read those that
  ask it or a team of its and those it reviewed. A full read sends one more such query for each account beside it: `viewer { organizations { teams(userLogins: [<login>]) } }`
  and the `reviewRequests` of the same search for requests, of which it takes the teams (100 at most of each). The Blockers view sends one: `-f owner=<owner> -f name=<name> -F number=<n> -f query=<query>`,
  the pull request's `reviewThreads` (100) with their `comments` (50) and its last commit's `statusCheckRollup` (100). None holds a mutation. A check opened there sends two GETs:
  `api --hostname github.com repos/<owner>/<name>/check-runs/<id>/annotations?per_page=100 --jq <fields>` and, for GitHub Actions', `api --hostname github.com
  repos/<owner>/<name>/actions/jobs/<id>/logs --allow-escape-sequences`, once more without that flag when gh doesn't know it. The log's script is `GH_SCRIPT` but for its last
  line: gh's output goes through `tail -c 262144`, after an empty line that tells a whole log from a cut one, and the script exits with gh's own code. And on each machine a space has a terminal
  or an agent is on, `exec("sh", ["-c", PLACES_SCRIPT, "sh", …folders], { on, timeout: 10000 })`: for each folder `git rev-parse
  --path-format=absolute --git-common-dir` and `--show-toplevel`, and once a repository `git remote -v`,
  `git config -z --get-regexp` on the branches' upstreams and `git worktree list --porcelain -z`, with
  `GIT_OPTIONAL_LOCKS=0`; it exits 127 without git. When it reads: "PR button and
  PR popup" under How it behaves.
- **For the Agent popup**, `/bin/sh -c` that runs `command -v node` and then `node -e <script>`
  with the script and its arguments (a JSON line back, at most 64 KiB): This session's on the
  session's machine, the usage index's and the node check on this computer. Node with
  `zlib.zstdDecompressSync` reads `.jsonl.zst` rollouts; without it they are skipped and counted.
- **git 2.37 or later** (`--since-as-filter` for the Date filter; `--end-of-options`
  needs 2.24). With an older git on a space's machine, the Date filter fails with git's
  error and branch and push actions fail too.
- **For the git operations**, also: `merge`, `rebase` (and `rebase -i` with
  `GIT_SEQUENCE_EDITOR` writing Workbench's todo list and, beside it, the file its `exec`
  lines load their messages and paths from), `cherry-pick` (also `--no-commit`
  on a scratch index `<git dir>/git-tools-changes-index`), `revert`, `pull`, `stash`
  (`push`, `list`, `apply`, `pop`, `drop`, `clear`, `branch`), `reset` (`--soft`,
  `--mixed`, `--hard`, `--keep`), `tag`, `branch -m`, `branch --set-upstream-to`,
  `remote rename|set-url|remove`, `worktree add`, `cherry`, `diff --output`, `restore
  --pathspec-from-file` (inside the rebase's `exec` lines), `update-index --unresolve`
  and `checkout -m`, `config
  --get-all|--add|--unset-all|--fixed-value --unset` on `gittools.*` keys, and
  `git grep --no-index` to read the operation's state files; `remote add --end-of-options
  <name> <url>`; for patches `apply --check`, `apply` and `apply --3way` (with `--include`
  per checked path) and `ls-files -u -z`, and for Create Patch `read-tree`, `update-index
  --add --remove`, `write-tree` on the temporary index `<git dir>/git-tools-patch-index`
  (emptied after) and `commit-tree --no-gpg-sign` with the same `user.name`/`user.email`
  as the snapshots. `merge`, `rebase`, `pull` and Update Project's merge or rebase carry
  `--no-autostash`; every commit with a message carries `--cleanup=whitespace` (a rebase's
  continue `-c commit.cleanup=whitespace`). Continuing and rewriting run
  with `GIT_EDITOR=true`. Saving a merge result on another machine runs `sh` there with
  `mktemp`, `cp -p`, `printf … >>` and `mv`.
- **For the viewer**: `sh` (with `stat`, `head`, `od`, `cp`, `touch`, `mkdir`), `rm`, `mkdir`, `touch`,
  `sleep` (also the link handler's wait), and `/bin/zsh` in the shell pane; to open a file
  or an address, `open` and `open -R` on macOS, `xdg-open` on Linux (system-open.js); for the
  language, what "To read the system language" above says. For another
  machine it runs there `sh` (with `stat`, `head`, `od`, `uname`, `printf`) and `cksum`,
  for `>_` also `sh -l -c` (the zsh lookup), `sh` with `mkdir`, `chmod`, `printf` (the
  handoff file), `rm` and that machine's zsh in the shell pane,
  and on this computer `sh` with `hc` (`hc file write --on`, `hc exec --on … cat`, the `hc` on
  `PATH`, else `~/.local/bin/hc`), `mkdir`, `chmod`, `find`, `mv`.
- **Network**: `git fetch --all --prune` (every remote; Fetch buttons and
  `log-fetch`/`branches-fetch`), `git fetch --prune <remote>` (Update Project and Reset to
  the Remote Branch: only the current branch's tracked remote, none when it tracks a local
  branch), `git fetch <remote>` (Pull, Update,
  Checkout and Update, an edited remote with Fetch from the remote), `git fetch <remote>
  +refs/heads/<branch>:refs/remotes/<remote>/<branch>` (New Worktree for a pull request, and
  `git ls-remote --exit-code <remote> refs/heads/<branch>` when it fails), `git pull`, and `git
  push` (Push and Force Push,
  `--force-with-lease=refs/heads/<target>:<last seen hash>` for Force Push,
  `--set-upstream` when the branch has none, `<hash>:refs/heads/<target>` for Push All up
  to Here, `refs/tags/<tag>:refs/tags/<tag>` for Push Tag). All run with
  `GIT_TERMINAL_PROMPT=0`. Nothing else reaches the network; a bare `--force`, `-f` or
  `+refspec` is never passed.
- **Writes to repositories**: only through the buttons and menu items above (commit,
  rollback, restore, checkout, branch create, delete and restore, fetch, push, and the git
  operations). `reset --hard` runs only for a Hard reset and Reset to the Remote Branch,
  and `checkout --force` only for Force Checkout, each after recording the local changes
  under `refs/git-tools/rollback` (`Reset: N files`, `Checkout: N files`); without the
  record it doesn't run, and `checkout --force` doesn't run either while it would write
  over an untracked file. The repository's local config gets `gittools.favorite`,
  `gittools.unfavorite` and `gittools.smart-stash`. Each Rollback adds a
  snapshot commit (and, with a commit, its staging commit) and a reflog entry under
  `refs/git-tools/rollback`; each Delete adds a `deleted …` and a `parked` entry (and,
  when the branch is on the ref's commit, a step-aside commit) under
  `refs/git-tools/deleted-branches`. Each Rollback leaves the
  emptied file `<git dir>/git-tools-rollback-index-<copy>` (65 bytes in a SHA-1
  repository, 89 in a SHA-256 one) in the git folder, one for each Commit panel copy that
  rolled back or restored there, and one for the app's id once a compare tab's Get or
  Get from Revision ran there. A history edit writes `rebase-merge/gittools-vars` in
  the git folder while its rebase runs or is stopped (the new messages and the picked
  paths, as shell assignments); git removes it with that folder when the rebase ends.
  Restore
  writes working-tree files and the index entries of the paths it restored. git config
  is written only by a deleted branch's Restore, putting back that branch's
  `branch.<name>.remote` and `.merge`. The Files panel writes nothing.
- **Outside the mod folder**: the clipboard (Copy Revision Number, Copy Path, Copy
  Relative Path, Create Patch to the clipboard, a code card's copy, the PR popup's Copy Link,
  Copy Branch Name and Copy What to Fix, the Files panel's Copy), thirteen keys of the app
  home's `shared.json` (through `setShared`): `workbench.bus` (the last 8 events),
  `git-tools.bus` (the last 8 repository changes, every installed copy's),
  `workbench.copy` (the app's scratch index id, `appCopyId`), `workbench.file-popup-closed` (the
  last popup of the Files panel's that closed: its overlay id, whether Esc closed it, when), `git-tools.lock` (`{}` when nothing writes), `workbench.lang` (`"en"` or `"ko"`),
  `workbench.menu-rows` (the open menu's settled rows), `workbench.menus` (the open menus' count), `git-tools.tabs` (the Workbench tabs'
  panes and repositories; a closed pane's entry stays until the next write),
  `workbench.popup` (the file popup showing: its overlay id), `workbench.conversations`
  (per tab, the conversation that last sent its viewers a file), `workbench.openings`
  (the editor panes' openings, latest last) and `workbench.editors` (the open editor panes'
  keys, each with the run it started in), `localStorage`, and the app home's `workbench/` folder:
  `console.jsonl` (at most 512 KiB), `settings.json`, `read-marks.json` (`MARKS_BYTES` at most), and a `git-tools-result.XXXXXXXX`
  file (mode 0600) while a merge result is saved or a clipboard patch is applied, removed
  after. Installed under another name, the mod writes that name in place of `workbench` in
  those keys but the three `git-tools.` ones, and keeps its files in
  `workbench/installed-as/<name>/` and `data/<name>/` (`mod-name.js`). Create Patch to a file writes where the person says, on the space's machine. The
  mod reads the clipboard only for Apply Patch from Clipboard, the editor body menu and the Files
  panel's menus (its file URLs only).
  The usage index's helper writes `workbench/usage-index.json` in the app home, in node; the mod
  never writes it.
  Besides its own files in the app home (`console.jsonl`, `settings.json` and `read-marks.json`), the mod
  reads a file directly only for the File tab's file, the Status bar's Claude Code `sessions/<pid>.json`, the
  Conflicts dialog's working-tree file, Apply Patch's patch file, the viewer's shown file,
  the mod's `extensions.json`, the opener's `request.json` and `answer-<id>`,
  the viewer's `request.json`, handoff file and svg preview and
  New Worktree's Herdr `settings.json` and `plugins.json`
  (`readTextFile`, the git screens' up to 1 MiB), and writes one only for the editor pane's
  save (with `writeTextFile` on this computer, through `hc` on another
  machine) and the viewer's own files below; `watchFolder` watches the repository root and
  its git folder, the Files panel's folder, and the shown file's folder of an editor pane on
  this computer.
  The viewer's files, all under the app home's `data/<name>/` (`data/workbench/`):
  `request.json` (`{"id","file","at","space","conversation","tab"}`, from `open-beside.js` for a
  cmd-click or a pick), `answer-<id>`,
  `images/<path hash>-<bytes>-<modified>.<kind>` (copies of images and of
  pictures in markdown, mode 600; for another machine the hash is of `<machine>:<path>`, and
  `<copy>.<pid>.part` holds the bytes while they arrive; one a killed copy left is swept
  with the copies), `previews/` (edited svg sources, same names, folder mode
  700), `handoff-<id>.json` (`{"id","file","at","edit"}`, deleted by the tab that reads
  it), `shell/<terminal>.txt` (the command for `>_` to a shell on this computer, folder mode
  700, deleted by the shell's widget as it reads it), `shell/<terminal>.keymap` (a prepare
  line's mark and its zsh's keymap, written there, deleted by the viewer once it reads it after that
  line's command is taken; one a prepare line not taken left is written over by the next),
  and `remote-saves/<ms>-<random>.txt` (the text of a save
  to another machine, folder mode 700, deleted when the write ends; one older than 10
  minutes, left by a quit, goes at the next remote save). A copy or preview is deleted when a newer one of the same file replaces it, or when
  not shown for 30 days. The viewer reads whichever file it is asked to show and writes the
  file it saves, on its machine. On another machine `>_` writes
  `~/.cache/workbench/shell/<terminal>.txt` there instead (folder mode 700 and file mode
  600, both set on every write, deleted the same way), and its prepare line
  `~/.cache/workbench/shell/<terminal>.keymap` beside it (read and deleted the same way);
  nothing of it lands in this computer's data folder.
- **`install.mjs`** runs `herdr-app --version`, `herdr-app status`, `herdr-app check`,
  `herdr-app do layout.clone` (first time) and `herdr-app do layout.switch`, and writes in
  the app home: `mods/workbench/` and `mods/workbench-commit/` (only the files that differ,
  and it removes what the repository's mod no longer has), `workbench/settings.json` and
  `workbench/console.jsonl` (copied from `git-tools/` when missing), `layouts/workbench.json`,
  the `link_handlers` of other personal layouts (only renaming `side-viewer`), and
  `keys.json` (only added to, and an older install's exact `cmd-o` replaced). Each file is
  written whole to a hidden file next to it and renamed over it (`replaceFile`). It writes
  `workbench/built-layout.sha256`, the note of the layout it wrote. A
  `layouts/workbench.json` it didn't write is first copied to
  `workbench/old-layouts/<UTC time>/`. With `--remove-old` it moves `mods/git-tools` and
  `mods/side-viewer`, once nothing names them, under `workbench/old-mods/`.

## Watch out

**Scrolling and long lists**

- `overflow_y_scrollbar()` wraps its element. Given only `max_h(...)`, the area inside
  the wrapper grows with its content, the wrapper clips it, and the wheel finds nothing
  to scroll (no bar shows either). This cut the Branch popup off at 280px and git's
  errors at 108px. A list gets a height in px (the Branch popup: rows × 26, at most
  260) and a text that should grow up to a limit uses `scrollText` in `ui.js`: a plain
  `max_h(...).overflow_y_scroll()` with `Scrollbar.vertical(id)` laid over it.
- The Branch popup draws only the rows in view (`WindowedList`): a repository can have
  thousands of branches, and every render would build them all.
- Herdr stops a render that runs past about 50 ms and leaves the last frame under a strip
  `This view could not be re-rendered; showing the last version that worked / interrupted`
  (`herdr-app check` on herdr-app 0.1.15: 45 ms passes, 55 ms is stopped). Mods run in
  QuickJS, where making 30,000 small objects alone takes about 90 ms. So a render's work
  must follow the rows in view, never the size of the repository: the Branch tree's rows
  are made when what they show changes (a read, the filter, a fold, a favorite, a
  setting; a timer when the language changes), never in `render`, and a tag's row only
  when it is drawn (`branch-order.js` `treeRows`). `readTags` reads names alone, one split
  of git's output. The VCS widget popup keeps its rows until the answer, the search text,
  a fold or the language changes, and a folded group only counts. Measured in QuickJS on
  a repository with 32,056 refs (30,300 tags, 1,557 remote branches): every row as an
  object, tags included, 155–183 ms; without the tag rows 25–44 ms; the 30 rows in view
  under 1 ms. Tags as `{ name, hash }` objects 105 ms, names alone 2–4 ms.
- A preview stands in only until its own full read lands: `LogList.awaited` holds that
  turn and the full read clears it. The `loading` flag can't say this, since reading
  the next batch sets it again, and a late preview would then replace the full rows
  under a batch counted from them. `LogList.leading` is the same for the preview of a list read
  again, apart from `awaited` because a panel left meanwhile still keeps that list (`keep`).
  `log-wait.test.mjs` covers the order of answers of a list read again, not of a first look:
  change `preview`, `fetch` and `reload` together.
- The preview read of the Commit list (`readLog` with `tags: false`) is for the first look,
  and for a read again only where `leads` and `quicker` hold: anywhere else it would take
  something from the person, or cost a small repository a `git log` for nothing. It lacks the commits that only tags reach, so nothing is counted or read on
  from it (`--skip` on the full list would land elsewhere), and an empty preview shows
  nothing: the full read decides between `No commits yet` and commits that hang on tags.
  Measured on a repository with 29,686 tags: 1,078 ms in full, 142 ms without tags.
- git writes `# branch.head (detached)` for a detached HEAD and for a branch someone
  named `(detached)`: on that one branch the warning shows too.

**Copies and who owns the work**

- Every place the mod shows (panel, dialog, popup, tab) is a separate copy with its own
  `View` instance. Whether copies share the mod's modules depends on the Herdr build:
  0.1.15's app home `AGENTS.md` says module code runs once and is shared by copies
  (observed: a Commit panel and a Log panel reported the same module), while 0.1.13
  gave each copy its own modules (a `Map` at module level in `ui.js` was empty in the
  popup). So module level holds only constants and pure functions, and anything a copy
  owns lives on its instance: one copy's state at module level is either missing in
  the other copies (separate modules) or trampled by them (shared). Nothing is handed
  between copies through module variables or `globalThis`.
- Never hand a promise or callback to another copy. Whatever the receiving code starts
  then (an `exec`, `cx.spawn`, a timer) belongs to the copy whose call it runs in, and
  when that copy closes the work is dropped, neither resolved nor rejected. A dialog
  that told a panel "changed" and closed left the panel's read hanging with its
  `loading` flag on, and every read after it blocked; a popup menu's pick never ran.
  Hence the `shared` bus: each copy takes events in its own render, in its own timer.
  `{ owner: <another view> }` is refused by the platform.
- The bus's per-copy bookkeeping (handled number, queue, waiting `next()`, stopped,
  scheduled pump, open menus, answered keys) is `bus.js` `makeCopy`, made once per copy
  in `main.js` `init`. With it at module level and modules shared, the 1×1 popup that
  `cmd-k` opens closing itself stopped every copy's pump, and a menu's answer could
  settle in whichever copy pumped first. `openMenu` therefore takes the opening copy's
  `bus`, and a pick settles in that copy's own timer.
- Every event costs one write of `shared.json` and one re-render of the whole window,
  so events go out only after git writes or a person's own action and carry nothing
  large.
- `close(cx)` gets 250 ms, and isn't called when a copy crashes or is killed. `main.js`
  releases the copy's locks first, synchronously, before the screen's own `close`.
- Herdr's Esc is its `overlay.close` action, bound to escape over an overlay. It comes
  before any `on_key_down` and closes the top dialog or popup: a key handler can't stop it,
  only an element holding the keyboard that answers the action (`on_action`). Workbench
  answers it only while an inner menu, card or question is open (`takeEscape` in `ui.js`),
  so Esc on a dialog itself still closes it, even while it waits. git goes on, but nothing
  after the closed copy's current `await` runs: no `changed`, no error shown, no lock
  released. Hence a dialog only asks (`askOwner`) and the panel copy that opened it runs
  the write. A panel copy lives long, so its locks rarely go without being released.

**The write lock**

- It only keeps Workbench from *starting* a second write on a repository. It isn't git's
  own lock: git (`index.lock`) still refuses on its own, and a terminal's `git` in the
  same repository isn't held up. git's refusal then shows as git's words in the error
  strip.
- A copy that goes without `close` (a crash) leaves its record. It stops beating, and 15 s
  after the last beat the record counts as dead and anyone may write. The buttons come
  back on at the next redraw after that (a 10 s check, a click), not exactly at 15 s.
  Between those, git's own lock is what stops a clash.
- A copy that was stalled for longer than 15 s has lost its record: `beat()` doesn't
  revive a dead one.
- A record whose beat lies more than 15 s in the future (the clock was set back) counts
  as dead too, so it can't hold a repository for that long. The holder's own next beat
  writes the time again however far ahead its record lies, so a live holder keeps the
  repository. Between the clock going back by more than 15 s and that beat (up to 5 s),
  another screen can start a write there; git's own lock still refuses one that
  overlaps.
- Every take, release and beat writes `shared.json` and redraws every copy. Beats happen
  only while a write runs longer than 5 s, so a quiet window writes nothing.
- Records are keyed by machine and root as JSON (`[on, root]`): the same folder on two
  machines is two repositories.

**Rendering**

- Inside `render`, `cx.notify()` throws and `cx.spawn` runs its function's first part
  during the render. Anything a render starts goes through `cx.timer.after`.
- A field with the same name as a method hides the method (the Commit panel's checked
  set is `picked` because `included()` is what the form calls).
- `herdr-app check` renders the mod with no props: it loads the files and draws an empty
  viewer. Every Git screen block keeps its `props.view` (`tools/docs.test.mjs` checks the
  shipped layout and the one `layout.mjs` builds), so only a viewer's block can have none. A screen's own render errors only show in `herdr-app status` once
  it is on screen.
- `herdr-app check` writes `gpui-kit.d.ts` and `jsconfig.json` into the folder it checks;
  `.gitignore` leaves them out.
- `herdr-app shot` returns the last frame drawn. With the screen locked or the display
  asleep it is an old picture. Compare two shots before trusting one.
- `v_virtual_list` can't hold handlers inside a row, so every list of rows is a
  `WindowedList`. The commit message is the exception: its lines wrap, so their heights
  are known only once drawn, and it is `gpui-kit`'s `list` (no handlers needed). Its
  scroll position belongs to its id, so the id carries the commit's hash and the item
  count.
- The app runtime's `toLocaleString` doesn't group digits; the Diff tab and the Push
  dialog write `5,000` and `1,000+` themselves.
- A `WindowedList` thumb drag ends at a release inside the list or at the next press
  anywhere: a move event doesn't say whether the button is still down, and a release
  outside the list never arrives.
- The graph part's width is the widest row *in view*, so it changes while scrolling up
  and down; the sideways position is kept and clamped to what the rows in view need.
  There is no text measuring in a mod: label widths are estimated at 6.5px a character
  (above the font's average), so a label counted as fitting does fit.
- An `agent-desktop` sideways wheel (line steps) doesn't reach Herdr as a sideways
  scroll (the Diff tab's doesn't either); pixel scroll events do.

**Commands and scripts**

- A `workbench.<command>` reaches every shown copy at once and can't say which one it
  means. So: the commit commands only act in a copy opened with `props.folder` (never the
  side panel that follows the person's work), the push commands only for a repository
  with `gittools.scripted` set to true, and no command runs a rollback. The Branch tree,
  Commit details and branch dialog commands that change the repository
  (`branches-checkout`, `branches-delete`, `details-checkout-revision`, `log-fetch`,
  `branches-fetch`, `branch-new-create`, `branch-new-name:`, `branch-delete-confirm`)
  act in a Log tab
  opened with `props.folder` (and the dialogs it opened) or for a repository with
  `gittools.scripted`. The Log panel asks `scriptedRepo` when the command arrives, since
  it may have moved to another repository since its last read.
- Write commands also respect the write lock: a scripted `branches-checkout` while a
  commit runs does nothing, like the button.
- A Log panel command that writes, or opens a dialog that writes (`log-fetch`,
  `branches-fetch`, `branches-checkout`, `branches-delete`, `branches-new`,
  `branches-new-from`, `details-checkout-revision`, `details-new-branch`), does what its
  menu item does after a move: nothing until the panel's search answers. It is checked when
  it arrives and again when it runs, so one that arrived before the search answered does
  nothing even if the search answers while the panel reads whether the repository takes
  scripts. `log-restore-branch` goes to the repository the branch was deleted from.
- A hidden copy gets no commands. `cmd-k` therefore can't be a mod command: no single
  app command selects a stack child and shows its hidden parent
  (`layout.show {id: "changes"}` answers ok and changes nothing while `panel` is hidden),
  so the key runs `mod.open:workbench-commit`, the launcher, whose 1×1 popup opens the main
  mod's 1×1 `open-commit-panel` popup (Launcher above), which does `layout.select` +
  `layout.show`, posts `{ type: "commit-focus", space }` and closes in `init`. Showing a
  panel gives it no keys: Herdr hands a focusable mod the keyboard only on `pane.go` (and
  sends `"focus"` when a popup over a copy closes), so the Commit panel of the window
  showing `space` focuses its list when it takes the event in its own timer, after the
  popup has closed. Commit in the VCS widget and the VCS Operations popup, and Fixup… /
  Squash Into…, open the panel the same way (`ui.js` `openCommitPanel`).
- In a command name the text after `:` arrives as typed (`branches-filter:<text>`).
- `overlay.close` closes the topmost overlay, toasts included. Saving any file of the mod
  (and so an `install.mjs` that changes one) restarts every copy: open dialogs close and
  what screens held (checks, a typed message, filters) starts over.
- Each of those reloads ties up about 23 MB of the JS heap all mods share (256 MB) until
  Herdr is restarted, with the panels on a big repository: the old module code and what
  the old copies held stay, and a reload doesn't call their `close`. Files written in one
  burst are one reload. After about ten, every mod's view shows `This view could not be
  re-rendered … Null"null"`, and `herdr-app status` doesn't list it. While working on the
  mod, restart Herdr now and then.
- The app's JS engine frees no reference cycles: garbage that points at itself stays until
  Herdr is restarted, with all it holds. So code that runs again and again makes none.
  Recursion is a function of the module that is handed what it needs (`tree.js`
  `walkRows`, `branch-order.js` `levelRows`, `files-tree.js` `walkOpen`, `view-vcs-ops.js`
  `openGroup`), never a closure that calls itself: that one keeps every row it made (with
  the Commit panel up, one pull that changed 9,000 files left 20 MB). `git.js`'s runner has
  no `read` that closes over the runner, and its clock holds nothing of an answer (a call
  takes its ring back once git answers): raced against the answer with `Promise.race`, the
  clock kept each answer until it rang.
- Herdr takes at most 1,024 unfinished host tasks for every mod together: past that,
  `cx.sleep`, `cx.timer.after`, `exec` and `cx.spawn` throw at once ("… exceeded the
  per-runtime outstanding host task limit of 1024"), and a pending `watchFolder` call
  counts too. So each copy's git calls share one timer (`clock.js`; a timer, since a
  cancelled one gives its place back and a `cx.sleep` can't be cancelled), a folder's watch
  is cancelled when the screen leaves the folder (`folder-watch.js`), the panels read a folder
  moved to right after another only once they have stayed on it 500 ms (`later.js` `dwell`), and what a screen set for a
  timer or a task (a move to take up, `loading`, a write lock, the bus's pump) goes back when
  Herdr refuses it, so the next render tries again instead of the screen staying stuck.
- A closed screen stays as well (it and its handlers point at each other), so a closing
  copy empties it: `main.js` `close` calls `letGo(screen)` after the screen's own `close`,
  then drops its props. `letGo` empties a plain object one level deep and keeps objects of a
  class, so a screen that holds big values deeper lets them go in its own `close` and keeps
  nothing a read brings after it: the VCS popup its `made.heads`, Merge Revisions its
  `file.state`, Create Patch and Apply Patch their `CheckedFiles`.
  Closing a Log tab on a big repository gives back about 7 of its 11 MB. node frees
  cycles, so neither rule shows in a node test: measure in QuickJS.
- `herdr-app status` lists overlays by mod name only.

**Its installed name**

- A string the mod gives Herdr as its own name or path is built from `mod-name.js`
  (`MOD`, `ASSETS`, `APP_FOLDER`, `sharedKey`, `commonKey`), never written out: under
  another name a literal `"workbench"` opens the other installed copy's dialogs and menus
  (or none, once that copy is gone), and the Git panel's tab line, which looks for its
  children by `content.mod`, comes up empty. `mod-name.test.mjs` fails on a string with
  `git-tools` in it that isn't one of the kept ones (`KEPT` and the repository names), and
  loads copies of the mod named `workbench` and `workbench-2` side by side, `ui.js` on a
  stand-in for the app's modules.
- What every installed copy shares goes through `commonKey`, never `sharedKey`: with a
  lock of its own, a copy under another name writes to a repository the other is writing
  to; with a tab record of its own, its panels take the space's folder while the other's
  Diff tab has the focus; with changes on its own bus only, the other's comparison tabs
  miss its commits.
- The name is that of the folder the files really are in: a `mods/workbench` that links to
  `~/dotfiles/workbench-mod` reads `workbench-mod`, a name Herdr doesn't know the mod by
  (README).
- The name comes from the stack's path, so moving `mod-name.js` changes what it looks for
  (`HERE` in the file); the copy test fails when the two part.
- `KEPT` keeps `git-tools` in what repositories hold and in the three common keys, so
  snapshots, parked branches, the write lock, the tab record and repository changes are
  the same for every installed copy; the console records and settings an older install
  kept in the app home's `git-tools/` are copied once by the install (`carryAppFiles`).

**Git**

- Paths always go with `--literal-pathspecs` or `:(literal)`: `app/[id]/page.tsx`, `*.ts`
  or `:x` must never match other files.
- `exec` has no stdin, so paths are arguments. Rollback splits them into calls of at
  most 1,000 paths and 60,000 bytes; Commit passes all checked paths in one call, so
  checking a very large number of files can hit the system's argument-length limit.
- `exec` has no env option: variables go through `env`. It stops a command after 30 s
  unless told: fetch waits up to 5 min; each call of Rollback, Restore and Apply Patch
  2 min; every other command that may write (commit, push, checkout, a new or deleted
  branch, a tag, a stash, …) 10 min (`git.js`), since hooks and the network may take that long and git stopped halfway may
  leave a ref half written or a lock behind. Its output is capped at 8 MiB.
- Reads must not write under `.git` (`git-port.js` `READ`), or the folder watch wakes the next
  read and the panel reads forever.
- A commit refused by git (a hook, a merge in progress) takes back the
  `add --intent-to-add` of the paths this commit added to the index (it checks the index
  with `ls-files --cached` first), never entries someone else staged meanwhile; after a
  timeout or a lost machine it doesn't, because the commit may have gone through.
- Names that look like options: `git checkout -f` would throw changes away. A ref or
  remote name never sits where git reads options: `--end-of-options`, full
  `refs/heads/…` names, or a hash checked with `rev-parse --verify`.
- The current branch is read as the full `refs/heads/…` name and cut there:
  `symbolic-ref --short` answers `heads/main` when a tag `main` also exists, which
  would push the wrong ref and miss that `main` is Protected.
- `git status` runs with `--no-renames`, so a staged rename lists as a delete and an add.
  Commit details uses rename detection and hands the old path to the Diff tab, which
  compares the two files themselves (`git diff <parent>:<old path> <commit>:<path>`):
  nothing depends on git pairing them again. A working file's diff asks about one path
  with `--no-renames`, so the added half of a rename there is the whole file.
- Rollback decides untrack-or-restore from HEAD at the time of the rollback (`ls-tree`),
  not from the list the dialog was opened with.
- `checkout HEAD -- f` removes a folder `f` (its files staged or not), overwrites an
  untracked `f`, and for `a/b` replaces whatever is at `a`, all without asking. Rollback
  uses it only for a file git finds on disk three ways: in the index, not `D` in
  `diff-files --raw` (`D` also covers a folder at the path or a link above it), and not
  in `ls-files --deleted` (which takes a folder or another spelling at the path for the
  file). Any one of them calling a path missing makes it a deleted file. A deleted file
  first gets HEAD's index entry (`restore --staged --source=HEAD`, the disk untouched),
  then is written by `checkout-index` without `--force`, which refuses when anything is at
  the path or a folder above it isn't a folder, under whatever spelling the disk folds to
  it. Which names are one place is the disk's to say (case, `Σ`/`ς`, `ſ`/`S`, `ß`/`ẞ`,
  NFC/NFD, other systems' rules) and git can't be asked it without reading the disk, so
  names are never folded: no `icase`, no lowering, no normalizing.
- `diff-files` passes over without a look an entry flagged assume-unchanged
  (`update-index --assume-unchanged`, or any entry staged while `core.ignoreStat` is on)
  or skip-worktree, so the disk under such an entry can't be checked. Before any write,
  `ls-files -v` names the flagged ones (a lower-case tag, or `S`), and those paths are
  skipped: no `restore`, `checkout`, `checkout-index`, `update-index` or `rm` names them.
  If that call fails, nothing is written. Flagged is what `ls-files -v` says then: a
  tracked file a sparse checkout left out, made again on disk, shows `H` (git clears its
  `skip-worktree` when it finds the file there), so Rollback takes it back to HEAD like
  any modified file and the index keeps it without the flag.
- Where `checkout-index` refuses, the path's index goes back as it was:
  `update-index --force-remove` for a staged deletion, `update-index --cacheinfo` for a
  staged change, `update-index --unresolve` for a conflict (git keeps its sides when
  `restore --staged` resolves it; checked with git 2.54.0, Apple Git-157). With
  `core.ignoreStat` on, `update-index --cacheinfo` puts `assume-unchanged` on the entry it
  writes, so a staged change whose flag was cleared by hand comes back flagged.
  `checkout-index`'s exit says neither which path failed nor how far it got:
  `cannot create directory` stops the whole call, `already exists` goes on. So
  after a failure the paths still counted as missing are tried again, halved when a call
  wrote nothing; a path no longer missing counts as written only if `hash-object` gives
  HEAD's object and the mode `diff-files --raw` sees on disk is HEAD's, so the kind and
  the executable bit match too (two of the call's names the disk folds into one place:
  the second finds the first one's file). A link or a submodule there is taken by its
  mode alone. With `core.fileMode=false`, `diff-files` doesn't report the executable bit,
  so two deleted names the disk folds into one place, with the same content in HEAD and
  only the executable bit apart, are both counted as rolled back after one file is
  written: the other's staging becomes HEAD's and its executable bit isn't on disk.
  Nothing on disk is removed or overwritten by it.
- A deleted file whose writing git didn't confirm, because a git call failed on the way
  (`hash-object` through a failing clean filter, say), is skipped like one refused
  (`git failed before it could check it`) and its index goes back as it was. Where
  putting an index back fails, the other paths are still put back, that path's reason
  ends `; its index could not be put back as it was`, and err lists those paths under
  `The index could not be put back as it was for:` after the first failure's words.
- Checking and writing are separate git calls. If another program changes a path between
  them (a file there turns into a folder of files, say), the `checkout HEAD` for a path
  found on disk can overwrite or remove what is there now. git offers no call that checks
  and writes at once without `--force`, so this stays.
- Before any of that git is asked about the same spelling (`ls-files --cached` and
  `--others`, ignored files included, at the path and at each folder above it, one depth
  per call: `ls-files -- ':(literal)a' ':(exclude,literal)a/'` names only an entry called
  exactly `a`). A folder of files at `f`, or a file or link at `a` for `a/b`, skips the
  path with a reason that names it. This also keeps `restore --staged` from dropping a
  staged file `a`, or the staged files of a folder `f`, from the index.
- A file git sees at the path is that file. With the deletion not staged, an untracked
  `f.txt` where the index has `F.txt`, on a disk that folds case, is `F.txt` modified to
  git and the Commit panel, and Rollback overwrites it. Two tracked names the disk takes
  as one (`F` and `f`, from a repository made where case counts) are one file on disk:
  rolling back `f` writes HEAD's `f` there, even with `F` flagged and skipped. Paths are
  taken as git lists them (`git status`); a name HEAD doesn't list exactly goes to
  `checkout`, which refuses it.
- New Branch from a row passes the full ref (`refs/heads/…`, `refs/remotes/…`) or, for
  a detached HEAD or a commit, the full hash, never the short name: a tag or a local
  branch may share it. `createBranch` takes only those. A ref must exist under exactly
  that name (`show-ref --verify`): `rev-parse` would read a gone `refs/heads/x` as a
  branch called `refs/heads/x` and take `refs/heads/x~1`. A hash must come back whole
  from `rev-parse --verify`: in a SHA-256 repository 40 characters are only a prefix.
- A Diff tab opened as unversioned checks whether git tracks the file now; if it does,
  it compares with HEAD.
- "Unmerged" for Delete is Workbench's own count (commits no other branch, remote branch,
  tag or HEAD reaches), so a pushed branch goes without a question; `git branch -D`
  then deletes it.
- Protected applies to the branch name and the target's name: a local `work` that tracks
  `origin/main` can't be force pushed either.
- Search and User share one pattern syntax and one case switch in git (`--grep`,
  `--author`): both are extended regular expressions, plain text is escaped. The regex is
  git's, not Java's.
- `--until=<day>` means that day at the current time; a bare day gets `23:59:59` (and
  the start `00:00:00`).
- The start date is `--since-as-filter` (git 2.37), not `--since`: `--since` stops the
  walk at the first commit older than the date, and misses later-dated commits behind it
  when dates go backwards in history. `--since-as-filter` walks the whole history, so a
  Date filter on a very large repository is slower.
- Since git 2.48 a fetch can create `origin/HEAD`. It's a pointer, not a branch: every
  list leaves out a symbolic ref or a remote name ending in `/HEAD`.
- Credentials and GPG: the mod has no place to type a password, passphrase or GPG PIN.
  Push and fetch run with `GIT_TERMINAL_PROMPT=0`, so a remote that asks fails with
  the credential hint, then git's words, instead of waiting. Commit sets nothing of the kind: what a signing
  setup does there depends on its own pinentry.

**Panels**

- A column drag that ends outside the Log panel doesn't end; the next press inside it
  does.
- The Log panel skips its 10 s check while hidden or behind the Git console (Herdr keeps a
  hidden copy's timers running, and a stack's child behind another keeps its copy) and
  catches up when shown.
- A panel moving to another repository is noticed in `render`, which can't start
  anything: the move happens in a `cx.timer.after(0, …)` of that copy. Starting the
  read from render throws at its `cx.notify()` and leaves the Log panel loading. The
  Commit panel takes up what it shows in `render` itself (the rows it kept for that
  folder, none built), so its first frame there isn't the folder left; stopping the old
  watches and reading wait for the timer.
- After a popup menu over the Log panel closes, the panel focuses its Commit list itself as
  soon as the menu answers, without waiting for Herdr's `"focus"` for the closed popup,
  which puts the keys there too.
- Commit details hides below 930px of panel width with the default columns. In a
  1024px-wide window with the sidebar open the Log panel is about 735px, so it isn't
  shown.
- A copy behind another tab stays alive, timers and watch included. The Diff tab's watch
  and 10 s timer only mark such a tab stale: `render` sets `drawn`, a wake without it
  reads nothing, and the next `render` starts the read in a timer. Every read ends in
  `cx.notify()`, so a tab on screen is drawn again and its next wake reads. The first
  wake of a tab nobody draws also stops its watch (the pending `watchFolder` call is
  cancelled); the read when it is drawn again starts the watch again.
- A watch batch names absolute paths. One that isn't under the root as git spells it
  (the root itself, another spelling) can't be judged and counts as a change.
- `localStorage` is per copy and kept across restarts; copies of the same mod with the
  same props share it.
- `watchFolder` only works on this computer: spaces on other machines rely on the 10 s
  timers.

**Setup**

- The `workbench` layout is a copy of Herdr's `main`: it doesn't follow Herdr updates. Run
  `node install.mjs` again after one. Edits made by hand to `workbench.json` are lost then,
  except its `link_handlers`. A `workbench.json` that isn't JSON stops the install, unchanged.
- The nodes and top-level keys the old `workbench.json` had and the rebuild doesn't (another
  mod's block, say) are named on stderr, not carried over.
- `workbench.json` keeps the `cloned_from` of the first install and its `link_handlers`.
- `layout.clone` copies clicks (an open side panel, sizes) into the `workbench` layout.
- The key section is `layout:workbench`, not `global`: in other layouts these node ids
  don't exist. `cmd-shift-l` (Herdr's `layout.switch`) moves to the next layout; with
  more than two layouts, press it until `main` shows. Herdr's own Changes is unchanged
  there.
- `install.mjs` writes `layouts/workbench.json` and `keys.json` to a temporary file and
  renames it over the old one. Herdr reads the renamed `workbench.json` as it reads an
  edited one (the install switches to it right after).
- `layouts/.state/<name>.json` disappears when nothing differs from the layout file; that
  is not an error.

**Rollback snapshots and Restore**

- The newest snapshot shows as one commit (`Rollback: N files`, author `git-tools`) in
  commands that look at every ref, like `git log --all` or a GUI's full graph, the way
  `git stash` does. The Commit list, Branch tree and Push never show it. Snapshots live
  in this clone only: they are not pushed or fetched.
- The temporary index file is emptied, not deleted: git has no command that deletes a
  file and the mod runs only `git` in repositories (`update-ref -d` on it is refused as a
  broken ref). Each Commit panel copy has its own, `<git dir>/git-tools-rollback-index-<copy>`
  (its id from `localStorage`, `commit.copy`), reused by every snapshot and Restore it
  runs there: a repository keeps one small file per id that rolled back or restored in
  it. Copies with the same props share their storage and so one id and one file; a copy
  without storage makes a new id each run, so it leaves one more file per run. The
  compare tabs and Get from Revision share the app's one id (`workbench.copy`) and its
  file.
- The file is per copy because the write lock is per Herdr app (shared state): two apps
  on different machines rolling back the same repository at the same moment would
  otherwise write one file between each other's steps and record the wrong tree. With
  their own files they don't meet; copies of one app share an id only when they share
  storage or take the app's id, and then the lock makes them take turns. Two apps can still hold the same id
  when Herdr's app home is copied to another computer or kept in sync between two: if such apps roll back the same repository at the same
  moment, their snapshots can get mixed up. The tree is still checked outside
  the recorded paths (it must be HEAD), and a mismatch stops the Rollback with
  `The recorded files changed while they were being recorded (<path>); another rollback may be running on this repository. Try again.`
- What the snapshot can't see: a file changed by another program between the snapshot
  and the rollback's own writes (the same short gap Rollback has between its check
  and its write).
- Without `--create-reflog` git keeps no reflog for a ref outside `refs/heads` and HEAD,
  and the list would hold one snapshot.
- `exec` has no stdin, so `mktree` can't be fed; the snapshot's tree comes from the
  temporary index.
- Reading "does the working tree match HEAD" with the read flags
  (`diff.autoRefreshIndex=false`) reported files the Rollback had just written (only
  their timestamps differ) as changed. Restore's comparison refreshes the index, which can
  rewrite its timestamps; entries, modes and stages stay.
- Two paths a snapshot records can still end up as they were: a deleted file the disk
  refuses while Rollback writes it (another spelling is there), and an added file rolled
  back with `Delete local copies of added files` off (untracked, its file stays). Restore
  skips the first as changed. The second counts as restored while git would record it
  as the snapshot has it; once edited, it is skipped. Nothing is overwritten.
- Restore's "changed since" is the disk when it starts. A file another program edits
  between the check and the write (tens of ms to about 100 ms for a few files) is
  overwritten. No single git call checks and writes together: git's own checkout has
  the same gap. Rollback has the same kind of gap.
- Restoring many added files on another machine is one `checkout-index` call per file:
  one call with several paths stops at the first refusal.
- The Rollback notice's `N` is the files sent less the ones skipped; when git fails
  halfway it can be larger than what was rolled back.
- The Rollback dialog's footer says files can be brought back with Restore
  Rolled-Back Changes…: their content and their staging come back, except the staging
  of a path staged otherwise since or one that was in a conflict.
- A file only announced with `git add -N` comes back announced (` A`) only from a
  snapshot that names it in an `Intent:` line. A snapshot made before snapshots carried
  those lines holds it as an empty file staged, and from that one it comes back as an
  empty content staged (`AM`), which a plain `git commit` would commit empty. A file
  announced but missing from disk when the rollback runs can't be told apart either
  (`diff-files` shows it deleted, not `A`).
- A submodule path (a gitlink) rolled back has only its index entry taken back to HEAD;
  the submodule's checkout stays as it was, so Restore skips it with
  `it was changed after the rollback`, and its staged commit doesn't come back. The
  reason's words don't fit what happened.
- When the index write fails partway, the batches written before stay; the result names
  the paths whose staging wasn't written, and git's words.
- The newest snapshot's second parent (its staging) shows in `git log --all` too, as a
  commit `Index of Rollback: N files`.

**Deleted branch**

- The branch comes back with `update-ref refs/heads/<name> <hash> ""` (the empty old
  value means "only if it doesn't exist"), not `git branch`: `git branch` refuses a name
  like `-f`, which Delete can delete. The upstream is read before `branch -D`, which
  drops the branch's config section.
- If setting the upstream fails after the branch was made, the branch stays and git's
  words show; it isn't deleted again. When `.remote` was set and `.merge` failed,
  `branch.<name>.remote` stays set alone.
- The notice under the Log panel names only the last deleted branch, and only on that
  Log panel copy; every one is in the Deleted Branches dialog.
- `git log --all --decorate` shows `refs/git-tools/deleted-branches` on the first commit
  of HEAD's history; no deleted commit shows. In a repository whose HEAD has no commit
  yet the ref rests on the deleted branch's first commit, which `git log --all` can show.
- Records live in that clone and are dropped by git's reflog expiry (about 30 days); the
  list shows the newest 50. A repository missing a recorded commit object (damaged) can
  make the whole list fail with git's words.
- Detaching the worktree of a branch being deleted is refused while a Herdr terminal is in
  it, judged by the folder Herdr reports for the terminal and its foreground process as
  given: a folder reached through a link (`/tmp` for `/private/tmp`) is not seen as
  inside, and a shell whose folder Herdr hasn't updated yet is judged by the old one. The
  second write lock is the worktree's path as git lists it; a screen that names the same
  folder by another path (a link) has another lock.
- The locks hold back only this mod's writes; another git client or a hook changing the same
  worktree at the same moment is not stopped. A commit on the branch just before the detach
  stops it (`branches.worktreeNewCommits`), but these are not caught: another client detaching
  HEAD at the same commit first when the answer to the mod's own detach is lost too (the branch
  is still deleted); the folder swapped for another
  clone on the same branch and commit after the last look (that clone is detached); another worktree renaming the branch
  after the first transaction (the put-back points HEAD at a branch name that's gone and says
  nothing changed); the put-back's removal of `refs/git-tools/detaching/<name>` failing twice
  (not reported, and the next detach is refused with "reference already exists"); a commit on
  the branch between recording and deleting it (the branch stays, but the record at the older
  commit stays too and Deleted Branches lists it); another client checking the branch out in
  some worktree between the detach and the delete (`update-ref -d` doesn't refuse it as
  `branch -D` does); and another client deleting the branch
  between the detach and the delete (a success with nothing recorded, so the Restore notice
  doesn't change).
- The detach is three ref transactions in one `git update-ref` run (git can't check a
  symbolic HEAD and replace it in one): HEAD moves from the branch to a ref of the mod's own,
  then is detached, then that ref goes. Another client switching the worktree between the
  first two (microseconds) would have its branch detached. A git stopped between them leaves
  HEAD on `refs/git-tools/detaching/<name>`; the mod puts the branch back when it sees that.
  An `am` in progress is not refused: its Continue then commits to the detached HEAD.
- A branch checked out in another worktree is refused before it is recorded. But while
  any worktree, this clone's own included, is rebasing or bisecting that branch on a
  detached HEAD, the branch is neither the current branch (HEAD is detached) nor shown
  as checked out (`%(worktreepath)` is empty), so it is recorded and then git refuses
  to delete it. The list leaves that record out while the branch is at that
  commit; once the branch moves, the record shows as
  `a branch of this name exists now at another commit`, though it was never deleted.
- When recording fails partway and moving the ref back fails too, the ref stays where it
  was: on the step-aside commit, which `git log --all` shows until the next Delete
  moves the ref again. When the move back after a `deleted …` entry fails, that entry
  stays in the reflog of a branch that wasn't deleted, as above.

**User filter**

- Names are as `.mailmap` maps them, because git's `--author` matches the mapped name
  (checked with git 2.54: `^Raw <` stops matching once mapped), and the filter passes
  `--use-mailmap` so a repository with `log.mailmap` off matches the same way. The Commit
  list and Commit details show the mapped names too (`%aN %aE`, and `%cN %cE` for the
  committer), and so does the Push dialog's commit list (`%aN`), so the popup and the
  lists name people alike.
- In the app, Enter in the User popup's input (checking the row under the arrows, or
  adding typed letters) also made the `Popover` ask to close, while a click on a row
  didn't; which part asks isn't known. The popup refuses a close that comes within
  500 ms of an Enter unless Escape or a press outside the popup (its button included)
  came after the Enter, and reopens when the close was reported before the Enter's
  `submit`; either way the input gets the keyboard back.
- A checked name is `--author=^<name with regex characters escaped> <`. git has one case
  switch (`--regexp-ignore-case`) for `--grep` and `--author`. With only names checked
  (no text searched, nothing typed in the popup) it is off, so checking `bob` matches
  `bob` alone. It is on while a text is searched with Match Case off, or letters typed in
  the popup are in force with no Match Case text, and then checking `bob` also matches
  `Bob`. The text and the typed letters match as without a checked name, letters outside
  ASCII in any case too where git runs in a UTF-8 locale.
- An author with an empty name is left out of the list (it can't be picked by name); a
  typed email still matches.
- The last list per repository is kept on the Log panel copy's instance (`authorsSeen`,
  8 repositories), never at module level.

**Language**

- Screens word everything at draw time with `this.t(key, args)` and never keep `t` in a
  variable; text made ahead (Branch tree rows, the Commit list's times, Commit details'
  meta line) is kept with its language and made again when the language changes.
- `InputState` and `TextareaState` take their placeholder only when made. When a copy's
  language changes, the inputs (`log-filters.js`, `log-branches.js`, `view-files.js`,
  the VCS widget popup's search) and the message box (`commit-form.js`) are made again
  outside render, in a timer, carrying the typed text over; the Compare tab's filter
  inputs (User, Date, Path) are made again in its `spoke(cx)`, which `main.js` calls
  outside render. A read failure a tab or a panel worded itself is worded again there too
  (`ui.js` `reworded`). The old state isn't released (a handler may still hold it). Dialogs
  need none of this: they open with a fixed language (`props.lang`).
- `speakAs` only holds during a screen call from `main.js`. A click handler or the code
  after an `await` is outside it: pass `screen.t` or `tr`, or the shared parts speak
  English. A dialog or menu opened there needs `lang: this.lang`, or it opens in the
  system's language (it differs only in a copy opened with `props.lang`).
- Values that are saved or passed in props stay English whatever the language (the date
  presets `"Last 24 hours"`, `"Last 7 days"`); the button's words come from `dateText`.
- The write lock carries the running write as a message key (`work`), and each copy
  words it in its own language: a Korean copy's commit reads `Committing…` in a copy
  opened with `props.lang: "en"`. A screen turns its own spinner on by the key
  (`writingHere()?.key === "log.deleting"`), never by the words. The lock's `label` (the
  holder's words) is only for a copy that reads no key, which shows it as it is.
- Commit details' text is made again when the language changes in the screen's
  `spoke(cx)`, which `main.js` calls right after replacing `t`; the Icon theme's rules
  are compiled in `main.js` init (`warmIcons`), not in the first row's render.
- The system language is read on the window's computer only. Windows, Linux and an
  English macOS were not checked on a real machine (the Korean macOS was). On Windows
  it is unchecked whether `exec` finds `powershell` on the PATH, what the output's form
  and encoding are (`ko-KR` and a line break is assumed), whether PowerShell answers
  within the 5 s timeout (a later ask tries again), and whether the display language,
  not the region format, is the one a person expects.
- No `Intl` in the app's runtime and `toLocale*` ignore the language: `formatTime`,
  `formatDateTime` and `formatDay` write both forms by hand.

**Files panel**

- The panel takes the keyboard when a row or the search box is pressed, takes it back to
  the tree as soon as a row menu answers, and on Herdr's `"focus"` (`pane.go` onto the
  panel, or a popup over it closed) goes back where it last had it, the search box or the
  tree (`keysAt`).
- A failed git read keeps the marks it had and shows nothing: the Commit panel shows
  git's words, and a machine without git would show an error every 10 s.
- While searching, the search list is read again at most once per 10 s, counted from
  when the last list came in: outside a repository it is a walk of up to 20,000 files,
  which a watch event shouldn't start each time. With the 10 s timer the gap can be
  10 to 20 s.
- Inside a repository git gives all tracked files in one answer and all new files in
  another, which are then cut at 20,000. Each answer takes a path's length plus one
  byte per file, so with paths of 60 bytes on average, more than about 140,000 tracked
  (or new) files pass `exec`'s 8 MiB output limit; that, or the call's time limit, may
  make the list fail (untested).
- Submodules are found from the paths `.gitmodules` names. A gitlink `.gitmodules`
  doesn't name (a nested repository added without `.gitmodules`, or a `.gitmodules` that
  is broken or deleted from the working tree) isn't left out and shows in the search as
  a file.
- A refresh's reads take the place of a folder's read only when the refresh read that
  folder: a folder folded and unfolded again while a refresh runs may show the
  refresh's older entries until the next refresh.
- The `Loading…` row shows only while an unfolded folder has no read yet; a folder read
  quickly may never show it.
- When a folder is cut at 500 entries, the ones kept are the first the system listed,
  not the first by name.
- The file popup, the editor pane and the Revision file tab read through `readTextFile`,
  which stops at 1 MiB: a bigger file says it can't be opened. `writeTextFile` refuses over
  1 MiB too: a text that grows past it while edited can't be saved (the status says so).
- Whether Herdr's `readTextFile` refuses bytes that weren't UTF-8 or reads them as U+FFFD
  wasn't seen (`herdr-app check` runs no async read).
- Herdr gives a mod no way to keep a tab or a pane from closing: unsaved edits in a File
  tab go with it, without a question.
- On Windows the folder lists and the search walk go through PowerShell and were not
  checked on a real machine; whether the walk follows folder links there is unknown, and
  Copy Path uses `\` only when the folder is written with `\` alone. A folder without
  permission there isn't told apart: PowerShell's own words show as the error.

**Icon theme**

- Herdr runs mods in QuickJS, whose regular expressions refuse more than 255 capture
  groups (`too many captures`) and run a long alternation slowly: each rule has its own
  expression, and a lookup runs only the few the name could match. The Icon sheet's
  toolbar shows the lookup's speed in QuickJS (node: filing the rules about 2 ms,
  3,000 new paths about 12 ms, again under 1 ms).
- Reading the rules' patterns at a mod's start (a small regex reader, to file them by name
  and extension) is too slow in QuickJS: on an Intel Mac it goes past Herdr's limit for one
  call (`interrupted` in `init`). So the generator reads them and ships the result; the mod
  only files what it is given.
- Herdr stops a script call that runs too long (`workbench did not load: interrupted`):
  3,000 first lookups in one call did, in the Icon sheet's `init`. The sheet times them
  in steps on `cx.timer.after(0, …)`, each at most 16 lookups and none started after
  4 ms. Filing the rules is one step that can't be cut (the same work every copy does
  once in `main.js`). A screen that looks up names itself asks only for the rows in view.
- The theme adds 2,502 files, about 5.6 MB, to the mod folder; `install.mjs` copies the
  folder whole. The source SVGs are not minified, and no minifier is used (it would be a
  dependency).
- Rules match the whole name, and a rule with `/` sees the repository-relative path, not
  an absolute one: a rule never matches on a folder outside the repository.
- Changed-file folders use the theme's folder icons; the Branch tree's folders stay plain
  outlines.
- The dark variants follow the color the rows are painted on, not Herdr's look setting:
  `darkLook(color)` is the color's relative luminance under about 0.179, where white and
  black ink have the same contrast with it (the `_dark` icons are light ink, the base
  ones dark ink), so a mid grey such as `#a0a0a0` keeps the base icons
  (`theme().background` unless a color is given; the Push and Restore dialogs give
  `theme().popover`, the color their lists sit on; the Rollback dialog's list is painted
  with `theme().background`, so it gives that). Judged from
  `settings().dark`, panels drawn light with `appearance` set to `light` showed the
  `_dark` icons (light grey), which disappeared. Only a color it can't read (not `#hex`
  or `rgb()`) falls back to `settings().dark`.
- An icon that draws wrong goes back to the plain icon by naming its rule in
  `DEFAULT_EXCLUDE` (`icon-theme.js`); the generated files are never edited by hand.

**Status bar**

- Start a bar's first read, and its first read of the settings file, from `cx.timer.after(0)`,
  never from `init`: a read started from `init` as the layout is switched back to has had no
  answer at all, and while it counts as going no other read starts. `FIRST_LOOK` makes it again
  once, and `LAST_LOOK` stops waiting for the settings file, so a bar whose two reads of it never
  answer still reads. Set the timers a bar starts with through `startTimers`: one Herdr refuses is
  asked for again by a later draw (`keepTimers`).
- The System popup, the Agent popup and the Settings popup share one `popupPress`: a popup
  opened by the press that closed another gets no answer to its first call. The Settings popup
  reads the file, and the Agent popup starts its first run, from a timer for the same reason.
- Don't save from the Settings popup, and don't open the folder picker from it: it closes on Esc
  or a press outside while a save or the picker would still wait, and a closed copy runs nothing
  after its next await. It asks the bar that opened it (`status-save`, `status-add-folder`), with
  no promise or callback between the copies.
- Don't read `terminals()` while drawing the bar: a draw that reads it is redrawn on every
  terminal's change. The port's `workspace` reads it only when a read asks for a pid.
- Don't wait on a remote `exec` or a node helper with `Promise.race`: the app's engine kept the
  winner's value until the loser settled. Resolve one promise from the copy's clock and from the
  answer, and keep the machine busy until the `exec` really settles, so no second one starts.
- Don't read a record, a rollout or a `.claude.json` whole in the mod: they pass `readTextFile`'s
  1 MiB and the heap every mod shares. Read the tail and what was added in `sh`, print only the
  two keys with `awk`, and leave whole records to a node helper that prints a summary.
- Don't find a remote record by the folder name made from its cwd: `sh` can't make Claude
  Code's name for a cwd that isn't ASCII. Find `projects/*/<session id>.jsonl`.
- Count a Claude Code response once by message id and request id: it is written as one line
  per content block. Leave out `<synthetic>` lines and sidechain lines from the bar's counts.
- Don't copy the widget's rules into the Git Section: the bar hosts a `VcsWidget` as a
  `WidgetHost` and `gitStates` goes by `widgetFace`, so the bar and the widget block never say
  different things.
- Don't put another gh account's token in gh's arguments, and don't run `gh auth switch`:
  `GH_SCRIPT` reads it with `gh auth token --user` into `GH_TOKEN`, and the active account is
  the one the person's own terminals use.
- Tell the pull request's reasons apart by exit codes and HTTP status (`gh api --include`), not
  by gh's words. A private repository answers 404 to an account that can't see it, so 404 counts
  as turned away; a 403 with `x-ratelimit-remaining: 0` is a failure, not a reason.
- Leave the Settings popup's reason line to the bars' reads (`latestGitStates`): the popup runs
  no gh of its own.
- Let the PR button's copy read, save and open for the PR popup: a popup's copy runs nothing after
  its next await once it has closed, so a save it made itself could be lost.
- Take the followed folder for the PR popup's marks before the popup opens, with the VCS widget's own
  `location()`: an open popup may hold the focus, and a second rule for it would name another branch than the widget.
- Tell which worktree a terminal is in by git's top folder, not by the path: a worktree may lie inside
  another one's folder.
- Read the agents for the PR popup's dots on its timer, not in `render()`: a render that reads `terminals()` is drawn again on every
  terminal's change.
- Read a pull request's worktree again when Go to Work is pressed: the popup may show what was read
  minutes ago, and the folder may be on other work by now.
- Don't show the PR button's number before the settings file has answered: hidden pull requests
  would count until then. Three failed tries are enough, or it would never show. Nor a 0 for a read
  that failed, on the button, in Your turn or in the account menu.
- Tell a refused sign-in by the JSON GitHub answers in place of data (`message` and `status`, which
  `gh api` prints to stdout as it came) and by the exit code for a missing token, not by gh's words.
- Skip the lines of gh's stderr that start with `! ` when showing why it failed (`ghWords`): they are notices, such as the day a token
  expires, and stand before the reason.
- Don't take a pull request's absence from the lists for its closing: an account signed out, a search
  that failed and one past its page look the same. Only a newer update ends a hiding.
- Copy only what the person could see: take out the characters that draw nothing where a comment is read, so the Blockers view and
  the copied text hold the same words. An agent acts on what it is handed.
- Take a log through `tail` in the shell, since a whole one may be over what `exec` returns, and carry gh's exit code round the pipe: a
  pipe ends with `tail`'s, and a failed read would look like a log that holds GitHub's error answer.
- Pass `--allow-escape-sequences` for a log: without it gh prints nothing of one with the terminal's colors in it and exits 1.
- Go over only the lines of a log that are shown, and only the start of each: a log may hold one line of 150,000 letters, and all mods share a thread.
- Don't ask for annotations with the pull request's checks: with many checks GitHub takes several seconds to answer. Read them for the check that is opened.
- Bind Tab in the PR popup's own key context (`cx.bind_keys`): it doesn't reach a popup's
  `on_key_down`. Give the popup that context only while Tab opens the account menu, so it stays the
  window's own otherwise.
- The PR popup's rows have several heights, so it keeps its own scroll (`linesView`), not
  `WindowedList`, which takes one height for all.
- Check the choices before any read: until this copy has read the file every item counts as on,
  so the tick reads nothing, the widget is `quiet` and gh waits for `choicesRead`.
- Keep the four commands in one `exec`: Herdr runs at most 16 at once for every screen, and
  the Git screens need theirs.
- Don't give the System popup a read of its own: it shows the bar's (`latestKept`), so the four
  commands don't run twice. That holds because the copies share the module; where they don't,
  the popup shows only the values it opened with, dim after 65 s.
- iostat's first sample is the average since boot: the read uses the second. On APFS, df's
  Used column is the Data volume's alone, so disk use is the container's size less what is
  available. `top` is not used: one sample takes 2 to 3 s and its used memory counts the file
  cache.
- What a bar keeps stays the same size however long it runs (the last values and failures, 24
  shares per chart): it runs as long as the layout shows, out of the one heap of 256 MB every
  mod shares.

### Editor pane, path picker and link handler

Platform:

- A mod gets a cmd-click on terminal text only as a link handler, from Herdr 0.1.17 on, and
  only in a layout whose root `"link_handlers"` names it. The first time Herdr sees a mod
  with link rules on a personal layout, it adds the mod to that layout's list; the layouts
  Herdr ships (`main`, `terminals`, `win98`) are read-only, so one of them is cloned first
  (`herdr-app do layout.clone --name <name>` makes `<name>-copy` and shows it). A mod someone took out
  of the list is added back by hand.
- Herdr hands no bare file name (`RECIPE.md`, `c.json:3`) to a link handler: a cmd-click on
  one opens Herdr's own file preview (Herdr 0.1.20), never the editor pane; the path picker
  lists it. A path with a particle stuck to its end
  (`/tmp/notes/plan.md에서`) reaches the handler as every file path does, and `linkFile`
  drops the particle with the path picker's `pathOf`: a word the picker takes for a path, a click opens.
- Herdr gives `link.path` only for a path on this computer it resolved; a remote path, an
  unresolved one or a non-UTF-8 one comes as `link.raw` with `link.path` null, so the
  handler resolves it itself from `source.cwd` and that machine's home, and checks it there.
  A missing path also reaches the handler, hence the existence check.
- Every file path reaches the handler, a folder or a `pdf` too, so a click on one costs a
  probe on the terminal's machine before it passes on. Only an `unshown` path is probed; a
  listed one keeps the cheaper existence check.
- A link handler starts without a view, so it has no `cx` to sleep with: its 50 ms waits
  are `exec("sleep", ["0.05"])` on this computer. Herdr gives it 30 seconds to answer.
- `<mod>.<command>` reaches showing copies only, and says nothing about whether one took
  it. So the viewer answers by creating `answer-<id>` with `writeTextFile(path, text, null)`
  (new files only), and `open-beside.js` takes that name itself before opening a viewer
  popup, so a viewer that wakes late cannot take the file as well.
- A mod can't import JSON and has no `import.meta.url`: the viewer reads
  `mods/<installed name>/extensions.json` under `appHome()` while it runs (`ASSETS` in
  mod-name.js). A mod whose folder isn't found there opens a file only as text that passes
  `textViewOf`, and its clicks and picker fail (`extensions.json` above). The icon paths go
  by the same folder name.
- `fs/promises` has no `stat`, so size, modified time and the first 4096 bytes come from one
  `exec("sh", …)` before anything is read.
- No `setTimeout`: the 15-second recheck is `cx.timer.every`.
- `EditorState` can't be created while drawing; it is made when the text arrives and
  released when the content is replaced. Its colors are fixed when it is made.
- `TextView.markdown` needs a new element id to draw new text.
- Herdr 0.1.18 stops a `render()` that runs past 50 ms (its gpui-shell's render budget; an
  event handler or a task gets 500 ms) and keeps the last drawing under "This view could not
  be re-rendered; showing the last version that worked" with `interrupted` as the reason.
  Herdr draws every mod again whenever spaces, agents, terminals, focus or shared state
  change, and one `render()` over a whole document, parse included, took 14 to 22 ms for a
  22 KB document with 45 pictures in `herdr-app check` and was stopped every time for the
  same document three times over; in the app, beside busy agents, it was stopped for the
  22 KB one. So the markdown rendering is drawn in chunks of about 4000 characters
  (markdown-chunks.js), each a nested view that draws only its own blocks and only when the
  text, the parse, its code cards, the language or the theme change or one of its pictures
  arrives (markdown-document.js); the viewer's own `render()` draws only the title and the
  footnotes, and the text is
  parsed once, outside `render()`, shared by the drawing, the code cards and the picture copies. In
  `herdr-app check` the largest chunk draws in 0 to 2 ms and the viewer's column in 0 to 1 ms,
  for that document and for one three times as long. A single block larger than a chunk (a
  very long table) is still drawn in one call.
- A nested view is made with `cx.new`, told to draw with `cx.notify(entity)` and released
  only outside drawing, and in Herdr 0.1.18 only from calls that trace back to the viewer's
  own init: its event handlers and its tasks. One made from work a `render()` woke (a promise
  it settled, even after a `cx.sleep`) is refused when mounted with "this Entity has been
  released and can no longer be mounted", and `cx.notify(entity)` from there says "expects a
  live Entity from the current application" (seen in the app with a probe view). So every
  redraw the viewer asks for goes through `redraw`, which brings the chunk views up to date
  first, and `render()` only mounts them; a view that still can't be mounted is drawn inline,
  slower but whole. A click inside a chunk runs in the chunk's call: `cx.notify()` there
  draws the chunk, not the viewer, and a task started there belongs to the chunk and ends
  with it. So the work for a link, a checkbox or `>_` waits in the document and the chunk
  sends `workbench.click`, which every showing copy's command loop hears; the one with work
  waiting runs it there, with its own `cx`.
- Images are drawn from copies under the app home, on the report that Herdr draws images
  only from there. Only files whose first bytes are an image's are copied.
- `watchFolder` reports subfolders too on macOS, and real paths (`/private/tmp` for `/tmp`):
  batches are matched by path ending. Watching the home folder or `/` would report every
  change under them, so a file there is left to the 15-second check.
- In a layout that gives panes a header (the shipped `pane` mod), its split, zoom and close
  buttons show only while the pointer is on the header, at its right end, one row above the
  viewer's own buttons. A viewer closed there is gone with its history; the next cmd-click
  opens a new one.
- `herdr-app check` draws once, with no file and an empty shared state, so it only ever
  sees the English `No file to open.` It does not finish async work either, so what a save failure really says was never seen
  through it. Another screen can only be checked with a temporary copy whose first scene is
  changed; nothing after a read or a click is covered by check.
- Language names the editor knows are not documented, except `markdown` (or `md`).
  `toml`, `swift`, `kotlin`, `scss`, `xml` and `html` are guesses (`html` was only found
  in Herdr's binary, its colors not seen on screen); an unknown name draws without colors,
  never an error. Herdr 0.1.18's binary holds a JavaScript syntax (`source.js`) and none
  for TypeScript, so `ts`, `tsx`, `mts`, `cts` and JSX use JavaScript's: type syntax it
  doesn't know (`interface`, `declare`, `name?: T`) gets few colors, a `.d.ts` file most
  of all.
- `EditorState.new` can't run while drawing ("cannot run during render"): every editor,
  code cards' too, is made after a read or inside an event.
- cmd+S: with `"focusable": true`, a `track_focus` handle and `on_key_down` on the root,
  `cmd-s` arrives as `"cmd-s"` whether the root or the editor inside it has the keyboard, and
  the editor gets no `s` (seen in the app). Herdr's keys and menu don't take cmd+S. The view
  binds it with `cx.bind_keys` under `WorkbenchEditor` and `WorkbenchEditor > Input`
  (editor-keys.js): the binding gets the key before the editor, and no `s` is typed (seen in
  the app). The key is the window's platform's (`saveKey`), `ctrl-s` on Windows and Linux.
- cmd+W never reaches a mod while keys.json's `global` binds it: neither a `cx.bind_keys`
  binding in the editor's context or the pane root's (with `cx.propagate()` too) nor a
  keys.json `mod:<name>` binding heard it, and the Herdr tab closed; `cmd-e` in the same
  `mod:` section arrived (seen in the app). The menu bar showing and running keys.json's
  keys is the likely cause, not confirmed. So the view doesn't bind `cmd-w`.
- cmd+F is not like cmd+S: the code editor (key context `Input`) keeps `cmd-f` from the
  root's `on_key_down`, and a keys.json `mod:workbench` binding to a `workbench.*`
  command never reaches `nextCommand()` either (both seen in the app). `cx.bind_keys` with
  the context `<root context> > Input` wins over the editor's own binding and the action climbs
  to the root's `on_action` (seen in the app: a test mod bound so got cmd-F, cmd-R, cmd-G,
  shift-cmd-G, F3, shift-F3 and Esc at its root's `on_action` with the keyboard in the editor and
  on the root, nothing typed in the editor, and the menu bar took none, Herdr 0.1.21). Such a
  binding also wins over a layout's key: `cmd-shift-g` bound so took the key from the
  `layout:<name>` toggle, so the view doesn't bind it, and the Git panel keeps it. Esc goes the same way: Herdr closes a popup
  on Esc before `on_key_down` hears it, so the bar's Esc is a binding too. No handler calls
  `cx.propagate()`: an action no element takes goes to Herdr as the app command of its name,
  which shows `unknown command` (seen in the app). So with the bar shut Esc closes a popup
  itself (its host's `escape`) and does nothing in an editor pane, and cmd+F and the save
  key with nothing to do do nothing (editor-keys.js `keyStep`). The
  keymap is the app's and keeps the bindings until Herdr quits; each load of the mod binds
  them again, which changes nothing.
- One regex `exec` can't be split: a pattern that backtracks without end (`(a+)+$` on 24 a's
  followed by `!`, `\w*y` on an 8,000-character word) holds its step until Herdr cuts it at about 0.5 s, every
  mod's screen frozen meanwhile, and a cut step runs no `catch` or `finally`. A timer set before
  the step still rings, late (1,549 ms for one set at 1,000), so find-turns.js sets its watch
  before each turn and takes a ring with the turn still open as a cut (Herdr 0.1.21). The first
  freeze can't be avoided; the bar only keeps that pattern from running again.
- A replacement is read (`replacementOf`) in the press, before any watched turn: one of
  hundreds of thousands of characters holds that press a moment. The slow memory keeps a cut
  replacement as typed, not its tokens serialized, which would add as much again.
- `replace()` on a colored editor colors the whole editor again however small the span: 79–108
  ms at 15 KB, 301–383 ms at 50 KB, 555–806 ms at 100 KB of JavaScript, 3–6 ms for 400 KB
  without colors (Herdr 0.1.21). It is native, so the step isn't cut inside it, but JS after it
  in the same step can be, so `put` calls it last and leaves the rest to a timer set before.
  Replace All is one `replace()` of one span for the same reason, and one cmd+Z undoes it.
  `replace()` changes a `readonly` editor's text too, so the replace row hangs on
  `features.edit`, not on the editor.
- No script call sets a scroll offset: `ScrollHandle.scroll_to_item(i)` only reveals the
  scroll area's i-th direct child with the least scroll, and the chunks are that column's
  children, too tall to aim with. So the find bar puts an invisible absolute box in the
  scroll area, as tall as the view and centered on the match (rendered-find.js `anchorOf`),
  and reveals it: a child exactly as tall as the view is revealed only by lining up with it
  (seen in the app). Its place comes from what the rendering reports with `on_size_change`:
  the title, every document block (each drawn in a box with its own id), each item of a
  list that is a document block, and the footnotes. Those are window pixels, Herdr's zoom
  times the pixels a script writes, which the scroll counts in, so they are divided by
  `settings().zoom` (file-view.js `layoutOf`); at zoom 0.9 the match drifted further up the
  further down it was (seen in the app). Inside an item or a block it is the match's share
  of the shown text, so in a long item it lands near the middle. The column's scroll is kept in `this.scroll` (`track_scroll`), which keeps its
  offset while the column is off screen: the rendering keeps its place across the source
  switch, and another file is scrolled to the top with `scroll_to_item(0)`.
- Herdr's `EditorState` gives a script the text, one selection, soft wrap, the tab size and
  the focus, and nothing to paint with: the editor kit's own search paint
  (`set_search_query`) is not passed through (the app's script bridge has no such call).
  So the code view and the sources show the current match as the selection and every match
  as a mark beside the editor.
- The editor scrolls to a selection by its last layout. A source that has just come on
  screen has none, so the first match after the `원문` switch was not scrolled to, and a
  step in a source landed off screen (seen in the app). Selecting the same match again
  after the editor's next frames (50 and 200 ms, file-view.js `reveal`) scrolls to it; a
  selection the user moved meanwhile is left alone.
- `TextView.highlight_range(start, end, color)` takes UTF-16 offsets into the markdown the
  TextView was given, markup included, and paints what renders from it; ranges painted
  later go over earlier ones, so the current match is painted last. Repainting with the
  same id and text keeps the TextView (seen in the app).
- `writeTextFile(path, text, expected)` refuses with `The file changed outside Herdr. …`
  when the file is not `expected`, and with the same words when it is gone; so a refusal is
  followed by a read, and null means deleted (seen in the app, for a change and for a deleted
  file). Over 1 MiB it says `exceeds 1 MiB`, from Herdr's source (`src/mod_files.rs`), not
  seen in the app: the viewer never sends that much.
- Herdr API errors arrive with a `` `herdr.<function>`: `` prefix in front of the wording
  (`` `herdr.writeTextFile`: The file changed outside Herdr. … ``). Code that branches on an
  error's wording strips that prefix first, and its tests expect the exact text the real app
  gave, prefix included, not wording copied from `herdr.d.ts` or Herdr's source.
- Herdr saves through a temporary file in the same folder and a rename. A read-only file
  (`chmod 444`) in a writable folder would therefore be written anyway, so the editor pane's
  save checks `test -w` first on this computer too (local-write.js), and writes nothing when
  that check gives no answer; Herdr's own refusal is a folder without write (`chmod 555`) or
  a file with mode 000.
- An editor keeps empty space below its last line (half its height, at least 3 lines) and
  scrolls into it. A card's editor is drawn `max(2 × rows, rows + 3) + 1` rows tall and
  clipped to its text, so there is nothing to scroll and the wheel reaches the document.
  Wrapped rows are estimated from the card's width and a monospace cell of 0.6 × the font
  size, Korean two cells, minus 8px: an estimate short of the real count cuts the last line.
- A focused editor always draws its cursor, and a mod can't turn it off. A clear layer over
  each card swallows clicks, so a card never takes the keyboard; Tab could still reach it.
- `TextView` draws no local picture given as a `data:` address, hence copies under the app
  home, as for the image view. A web address might be fetched by it, so web pictures
  (a web address, `data:`, another scheme) are dropped instead of handed to it.
- A mod has no per-character style: text inside a block is a `TextView`. Whether a
  wrapping `div`'s size, weight and color reach the `TextView` (headings, quotes, footnotes)
  is not documented; step 29 of Done when checks it on screen.
- `hc keys` can't type `"` `|` `$` `>` `&` `~` or Korean, and `hc send` presses Enter and
  pastes after a draft (waiting up to 60 seconds after the person's last key). So `>_` never
  sends the command as a line: the shell is prepared once with a zle widget on
  `ctrl+alt+f12` (the highest key `hc keys` names, `\e[24;7~`, unbound in zsh), and each
  command goes through a file and that key. Nothing runs, the prepare line is wiped by
  `clear` (and kept out of history by its leading space with `histignorespace`), and the
  widget's push-line works in every keymap, so a vi-keymap draft is never run. zsh only.
  The one line still sent with `hc send` is the prepare line, and it puts that press's command
  in itself (`print -rz`), so no key can arrive while zle is not reading and be echoed as
  `^[[24;7~`. It goes to a shell just opened (no draft yet), or after a key that clears the
  draft when the pane's zsh looks new (`zsh` run there, or `exec zsh` with other argv) or
  left the last file, and `clear` wipes that shell's screen (README, Limits). alt+q is
  push-line in emacs but Esc then q in vi, which can run a draft with the prepare line, so
  alt+q goes only when the last prepare line there left emacs; vi or not known gets ctrl+c,
  which drops the draft without running it. `hc send` waits for the output to settle (about
  200 ms) before it pastes, so the line after ctrl+c needs no wait of its own. The keymap
  is the last prepared zsh's, read when it was prepared: a new zsh with
  vi keys after one prepared with emacs keys (`bindkey -v` run after the prepare, or other
  settings) still gets alt+q (README, Limits). A terminal whose interrupt character was
  changed (`stty intr`) does not clear its input line on ctrl+c, so with vi or not known a
  draft can run along with the prepare line (README, Limits): the viewer checks only that
  `hc keys` succeeded. `exec` keeps the pid, so `exec zsh`
  with the same argv as the zsh prepared is only caught after its press: the unbound key
  leaves `;7~` in the input line and the file stays, which the wait above turns into a
  notification and a prepare on the next press. A shell on another machine reads its file
  there: `writeTextFile` takes no machine, so the file is written by one `sh` command there
  with the text as an argument (a code block is far under Linux's 128 KiB for one), in
  `~/.cache/workbench/shell/` of that machine's home. Its key and reads cross the network
  (a read there took 27 to 151 ms), hence the longer waits (1.5 s after the key, 5 s after
  the prepare line, looking every 100 ms); with the read time added the real wait is a little
  longer. The zsh there is not always `/bin/zsh` (a Linux machine's login `command -v zsh`
  can be `/usr/bin/zsh`), so it is looked for and the found path remembered.
- zsh reports no hc status, so `hc get`'s `status` is always null; `foreground.name` (`zsh`
  at the prompt, `sleep` while it runs) tells a busy shell.
- `pane.split` takes no folder, so the shell starts as a short zsh that `cd`s and becomes
  the login shell. A mod is not told its own pane id: the viewer is the focused editor pane,
  else the tab's only one.
- `tab.new` returns no id and its new tab's place is Herdr's: the tab is found by
  comparing `spaces()`, which must show it within 3 seconds, or it stays where Herdr put it
  and a notification says so. The rename follows `focused().tab`; several windows were not tried.
- Props are saved with a tab, so unsaved edits never go in them, only a handoff id. After an
  app restart an editor pane in its own tab shows its first file under its last name.
- In the viewer `t` is the theme, so the translator is always `tr`. A pure module that needs
  a sentence throws when it gets no `tr`, so its unit tests fail on a call that leaves it out;
  tests pass `translator("en")` or `translator("ko")` themselves. `i18n.test.mjs` also reads
  the sources for the wiring that unit tests do not run (`editor-pane.js`, `file-view.js`, `shell-pane.js`, the views).
- CI (`.github/workflows/check.yml`) runs on macOS for every push to `main` and every pull
  request, with Bun 1.4.5 and Node 26: `bun install --frozen-lockfile`, `bun run check`
  (the lint, then `tools/check.mjs`), then `node layout.test.mjs` and
  `node --test install.test.mjs`, since people install with `node`. `herdr-app check` and the render budget need the app, so
  `tools/check.mjs` reports them as skipped there and they stay local steps.
- `setShared` redraws every mod, which is how one viewer's language read reaches all of
  them; there is no per-copy language. Whether `workbench.lang` survives an app restart
  was not seen: if it doesn't, a viewer can show English for a moment until its own read.
- `workbench.openings` is kept in Herdr's `shared.json` (persisted, `herdr.d.ts`). When
  Herdr starts with it empty (a broken file it set aside), each viewer copy that starts again
  takes its opening once more, and the tab's sent conversation can go back to it.
  The English header (`Changed on disk` with `Reload` and `Overwrite`) in a narrow pane was
  not seen either.
- Herdr 0.1.17 shows a notification's whole message and scrolls it when it does not fit.

Remote machines and the path picker:

- A cmd-click in a remote space reaches the link handler with the path as the terminal
  printed it; the file is looked for on that machine, and a click that passes does
  nothing, since Herdr has no opener for a remote path. A Windows machine has no `sh`, so
  every click there passes. The path picker stays for what a click can't reach: bare file
  names, paths scrolled off the screen (it reads the screen and 1000 lines above), and the
  keyboard alone.
  A mod also can't learn its own pane id, and `panes()`
  doesn't give a mod pane's props, so the opener puts the space value in the props and the
  viewer finds its machine in `spaces()` (ADR 0006). Herdr may not list a remote space yet
  just after the app starts; until it does, the viewer reads and saves nothing, since this
  Mac's file of the same path is another file.
- Herdr's `writeTextFile` and `watchFolder` work on this computer only. A remote save reads the
  file again and then writes it, two steps, so a change that lands between them (well under
  a second) is overwritten. Its text can't go as an `exec` argument (a long one is refused)
  and `exec` has no stdin, hence the copy in `remote-saves/` piped to `hc file write --on`.
- `hc file write` replaces a file even when it is read-only: mode 444 in a writable folder is
  written and stays 444. Hence the `test -w` before a remote save. A folder without write
  permission gives `Permission denied (os error 13)`. A path that is a folder gives `Is a directory (os error 21)`, shown as
  `저장하지 못했습니다`. It also makes missing folders, but the read before it finds no file and
  says `파일이 지워졌습니다` instead.
- `cksum` answers `<sum> <size> <path>` the same on Linux and macOS; the path is left out of
  the mark, so a file opened through a link keeps its mark. No file:
  `No such file or directory`; no permission or a folder: any other refusal.
- `hc exec --on …` passes a picture's bytes through unchanged, but keeps only the first 8 MB
  of what a command prints, says so only on stderr (`[hc] output cut: kept the first 8 MB`)
  and exits 0. Hence the 4 MiB pieces and the size check against the probe: a cut or changed
  file gives no copy, and the picture says `이 파일을 읽을 수 없습니다.` A `.part` left by a
  killed copy goes with the 30-day cleanup.
- The mod's `exec` may not have `~/.local/bin` on its `PATH` (an app opened from Finder runs
  with `/usr/bin:/bin:/usr/sbin:/sbin`), so `hc` is looked for there too. Without it a remote
  save fails with `저장하지 못했습니다` and a remote picture with `이 파일을 읽을 수 없습니다.`
- Herdr's words for a machine it can't reach (`the machine is unreachable`) and for a
  Windows machine (`cannot start sh: program not found`, the line Herdr's Files mod uses)
  come from its documentation and mods, not from a cut connection or a Windows machine here.
  A command that runs past its time gives hc's `[hc] timed out after <n> ms: ended` (exit
  124), counted as out of reach; the words of Herdr's own `exec` timeout are not known.
- `hc read` gives the screen at once, but with `--lines` above 0 it can take 1 to 5 s for a
  terminal left alone a while: herdr-core fetches the history from the terminal's holder. So
  the picker lists the screen's paths first and the history's after.
- The picker reads the terminal with `hc read --lines 1000`, which gives a line the screen
  wrapped back whole, so a path longer than the terminal is wide is found. Outside backticks a path ends at a space or one of `'"()[]{}<>|,;*=`.
- The picker closes only after the pick is settled (up to about 0.4 s while it waits for a
  viewer's answer, or once the file popup opened): a closed popup's tasks are cancelled,
  which would end the wait. A popup Herdr refuses settles nothing, so the picker stays.
- A link handler has no view, yet `openOverlay` works from it: link.js opens the viewer
  popup itself, through open-beside.js.
- `cmd-o` over a file popup opens the path picker on top of it and leaves the popup open.
  A pick that opens a new popup closes the old one through `workbench.popup`.
- A closed overlay's tasks are cancelled, so a file popup closes itself last: after
  `pane.split` for `옆에 두기`, and for `새 탭으로 열기` after the tab has been moved and
  shown, or after the notification that it could not be. `tab.new` runs in the click, not
  in a task, and the tab is placed in the click too
  when `spaces()` lists it already. The tab is made unshown (`focus: false`) so the popup
  stays over the tab it was opened in until then, and the popup's ways out do nothing
  meanwhile (`popupExits`). A click outside the popup, and the next popup, still close it
  then: the placing task is cancelled, and the popup's `close(cx)`, which Herdr gives at
  most 250 ms, takes the placing over and looks for the tab for 200 ms and places it; the
  placing task, should it still wake, stops before its next try at placing. With the popup
  gone the user may pick another tab meanwhile, so `close(cx)` checks `focused()` just
  before `tab.move` and before `tab.select` and runs neither once the clicked tab is no
  longer the shown one, with the notification instead. A tab `spaces()` lists only later
  stays where Herdr put it, unshown, with the notification. The new editor pane in its own tab cannot
  place itself: a copy starts the first time it shows, and an unshown tab has not shown.
- Herdr's Esc closes the top dialog, but the editor of a popup's source or code view may keep
  the key, so the viewer closes the popup on Esc as well.
- `herdr.d.ts` does not say what `closeOverlay` does with another mod copy's id or one
  already closed (Esc, a click beside it); the new popup calls it in a `try` and opens
  whatever it does.
- Overlay props are not stored: a file popup is gone after Herdr restarts, and its props
  keep the conversation's `<machine>/` prefix.
- A popup's `width` in px is a fixed size: Herdr doesn't shrink it to a narrower window, and
  a popup with no width doesn't follow its content either. Hence the whole-window frameless
  popup and the mod's own card, sized from `window.viewport_size()` (pixels) over
  `settings().zoom` on each render. A picker left open while the window is resized keeps its
  card until it is opened again. With `frame: "none"` a click beside the card lands on the
  mod, so the clear backdrop closes the picker and the card stops the click.
- `focused()` is read once as the popup opens, before it could take the focus.
- A remote viewer's header writes the folder with that machine's home as `~` once the
  machine has told its home; until then the folder shows whole.

Change marks:

- The editor gives a mod no line decorations, gutter or visible line range, so the marks are
  absolute boxes over the scrollbar, as the find marks are; nothing goes beside the line
  numbers.
- The editor's `change` event carries no range, and none comes while a Korean syllable is
  being composed (`value()` already holds it) nor on blur; the syllable arrives with the next
  key's `change`. So the marks are counted again from the whole text 300 ms after typing
  stops and on blur, never per event. `set_value` sends no `change`, so a read from disk
  counts again itself.
- HEAD's text is the blob as git stores it (core/app/head-file.js `readHeadFile`): LF in a
  repository with `core.autocrlf` whose working file is CRLF. line-changes.js drops one `\r`
  at each line's end on both sides before comparing, and a rollback puts the base lines back
  with the text's own line end.
- No folder watch is added for HEAD: every mod together may wait on 64 folders. HEAD is read
  (adapters/out/head-watch.js) when a file of the repository opens, on the bus's "changed"
  after Workbench's own writes (the named repository's watches, every one for a "changed"
  without a root), and every 10 seconds (`POLL`) while a tab of the repository shows a body that
  draws marks (the code view, a source, the code rows; not a markdown or svg rendering, which
  keeps its source's editor) and the pane is drawn: a pane behind another Herdr tab keeps its
  timers, but one finding the pane not drawn since the last reads nothing and stops, and the
  pane's next render reads once (head-watch.js `drawn`). Every timer and task of the watch and
  the marks is asked of the cx of the call that wants it; the bus's pokes use the cx of the task
  that hands the pane's `event` its events (main.js `withBus`), which lives as long as the copy. A new commit id reads each open file's HEAD text again, and a read
  of it that failed is made again at the next read of HEAD that works. Every read of a file's
  HEAD text, the rollback key's included, tells the watch the commit it was at, so HEAD moving
  back to the commit the watch saw last still tells. A file read from disk and found changed, gone,
  or turned into a link or back with the same text reads its HEAD text and kind again. When the
  host refuses the task of such a read, it is made at the next read of HEAD that works. A markdown
  or svg rendering asks git nothing until its source shows. A remote space
  reads it with that machine's git, one `exec` per poll. The pane's tabs share one git runner
  per machine, so the reads a commit starts together wait in its queue. A repository lookup git
  failed at, or one the host refused to start, is made again every 10 seconds while the file
  shows, as is the read of a file whose text or rules a partial clone hasn't downloaded.
- Rollback Lines first reads the file's kind on disk, its checkout attributes and its repository,
  then HEAD, last: a commit since the marks were counted or while those reads answer, a
  folder that became a repository of its own, a file no longer a regular file on disk, or an `ident`, `filter` or `working-tree-encoding` attribute the file got
  since, reads the base again (the marks go for a converted file) and puts nothing in, as does a
  text, selection or editor that changed during the reads, or a space that now shows another
  machine than the marks were read on (checked when the key is pressed and again after the reads).
  After a move to another machine the editor holds the text of the one before until the read there
  ends, or for as long as it has unsaved edits the text there differs from: until then there are
  no marks and nothing is put in (file-view.js `onTrack`). A file git doesn't know to be a regular file on disk
  gets no marks (adapters/out/file-git.js `workTreeFile`): a link shows its target, and for a
  path out of the index (`diff-index` gives mode `000000` whatever is on disk) or one marked
  `skip-worktree` or `assume-unchanged` git can't tell what is there. A text past the editor's
  400,000 characters, or with a NUL in it, is not compared.
- The line diff stops past 80,000 steps (`DIFF_STEPS`, about 40 ms in the app's engine) and
  then no marks are drawn, rather than rough ones.
- Each open file holds its HEAD text while it has marks; the heap is shared by every mod.

Limits and assumptions:

- A pick drops its line number: `app.ts:12` picked opens where that file's tab had its cursor, else at the top. A cmd-click keeps it.
- No web addresses, no binary files (`pdf`, `zip`), no keyboard navigation between blocks,
  no cmd+E, no `{{placeholders}}`. A cmd-click on a file outside `extensions.json` whose
  first 4096 bytes aren't UTF-8 text (a `pdf`, text in EUC-KR) opens it in its default app
  on this computer, and in a remote space only shows `이 파일은 보여 줄 수 없습니다`. One that is
  text opens in the viewer even when the system has an app for it (a LaTeX `.cls`), and one
  whose UTF-8 breaks after those bytes opens too.
- The path picker lists only the extensions in `extensions.json`; a text file outside
  them opens only with a cmd-click.
- Herdr 0.1.17 or newer for the link handler (`install.mjs` refuses anything older than
  0.1.19, which the layout needs), and a personal layout whose
  `link_handlers` names `workbench`. In a layout without it a cmd-click goes to Herdr's
  usual opener, and only the path picker reaches the viewer.
- On a Windows computer the viewer shows none of that computer's files: it reads them with
  `sh`, which Windows lacks, and reads that as a Windows machine (remote-results.js `windows`; not checked on a real
  Windows computer). `연결된 애플리케이션에서 열기` and `Finder에서 표시` show on macOS,
  `연결된 애플리케이션에서 열기` alone on Linux.
- Remote spaces on Linux and macOS machines only; a Windows machine gets its notice, and a
  cmd-click there opens nothing but a notification saying so. `>_`
  needs zsh on that machine. No folder watch there (a 3-second check instead). A
  viewer shows only the files of its own space's machine.
- Not drawn: `mermaid` as a diagram, math, GitHub alert boxes, HTML tags, definition lists,
  `html` as a page, web pictures, pictures inside a paragraph. Code in a card can't be
  selected or edited.
- No autosave and no prompt on close: unsaved edits die with the pane. The checkbox click is
  the one save without cmd+S.
- A bare file name (`RECIPE.md`) never reaches the link handler (Herdr opens it in its own
  file preview); the path picker lists it.
- A picture in markdown keeps its first copy while the document's text stays the same: a
  changed picture file shows after the document is opened again or its text changes. Its
  box is 0 high until the block's width is reported, so pictures appear a moment late.
- A request is ignored when its time is more than 5 seconds off, its id is not
  `[A-Za-z0-9_-]+`, or its path is not absolute.
- Two viewers in one tab: whichever creates the answer file first takes the file.
- English and Korean only, from the system's language ("Language" above), with no switch. An open
  viewer doesn't read the language again on its own.

## Done when

Each line is one check: do what it says, see what follows.

**Offline**

1. Run `bun layout.test.mjs` and `bun install.test.mjs` at the root, `bun <file>` for
   every `*.test.mjs` in `mods/workbench` (233 files) and `mods/workbench-commit`
   (`pick-main.test.mjs`), `bun tools/gen-icon-theme.test.mjs`, `bun tools/mod-folders.test.mjs`,
   `bun tools/viewer-modules.test.mjs`,
   `bun tools/test-env.test.mjs`, `bun tools/temp-dir.test.mjs` and `bun tools/docs.test.mjs` (one that imports `node:test`
   as `bun test ./<file>`): each exits 0 and prints `ok` (`docs: pass` for the last; the
   icon theme's after `skip: …` unless `ICON_THEME_SOURCE` is set). `node layout.test.mjs`
   and `node install.test.mjs` pass too: the install runs on node.
2. Run `herdr-app check mods/workbench` and `herdr-app check mods/workbench-commit`: each
   passes. `bun tools/render-budget.mjs` passes too.

`bun tools/check.mjs` runs these steps and prints one line per test file. `bun run lint`
(oxlint with `.oxlintrc.json`, after `bun install` once) reports nothing; `bun run check`
runs it before both steps.

**Install**

3. Run `node install.mjs` with Herdr open: it ends with `Layout workbench is shown.`, the
   window shows the `workbench` layout, `layouts/main.json` is byte for byte as before, the app
   home holds `mods/workbench/` and `mods/workbench-commit/`, and its `keys.json` has
   `cmd-k`, `cmd-shift-g`, `cmd-shift-v` and `cmd-shift-n` under `layout:workbench` and `cmd-o` under `global`
   (or a line saying which key was already taken).
4. Run `node install.mjs` again: it prints `0 files updated, …` for each mod, and
   `layouts/workbench.json` and `keys.json` are byte for byte as after the first run. The
   app home's `mods/workbench/` and `mods/workbench-commit/` hold no `*.test.mjs`.
5. Point `HERDR_APP_HOME` at a copy whose `layouts/main.json` lacks `panel-body`, run
   `node install.mjs`: it names the missing node, prints `Nothing was changed.` and writes
   nothing.

**Local flow** (a practice repository with a remote, in a local space)

6. Change two files and add a new one: within about 2 s the Commit panel lists them,
   modified in `ansi4` under Changes, the new one in `ansi1` under Unversioned Files.
7. Check one modified file and the new file: the group checkboxes show "some".
8. Select a file, press Show Diff: a Diff popup opens over the window (0.8 of its width
   and height) with `HEAD → Working Tree`, red and blue rows and line numbers, and
   the Keep Beside and Open in New Tab icon buttons (each names itself in a tooltip) and `×`
   after Refresh; ↓ scrolls it at once. Press
   Open in New Tab: a tab named after the file opens with the same diff, its pane header
   reading the file's name too, and the popup closes; a double-click there opens one tab. Show Diff again, then Keep Beside: the diff stands in a pane right of the
   pane that had the focus, titled with the file's name, and the popup closes; with that pane focused, the Log panel
   follows the diff's repository. Show Diff again, then Esc, then again and a click
   beside it: each closes it.
   Then open it on the first of three changed files, one with two changes far apart: `↑ ↓ ‹ › 1 / 3` stands
   at the header's left. F7 moves the band to the next change and scrolls to it; at the last one a
   line under the diff names the next file, and F7 again shows that file with `2 / 3`, its row selected in the
   Commit panel. ⇧F7 there names the first file, and again goes back to its last change. Hold F7:
   it stops at the last change. ⌃⇧→ goes straight on, and at `3 / 3` › is faint. Keep Beside
   there: the pane holds the third file, with `↑ ↓` and no `‹ ›`.
   Press `v` in it: the check in its header is lit and the file's row in the Commit panel ends in a faint
   check, `1 read` after the count of Changes. Change the file: within about 2 s the check is off and
   the row ends in an `accent` dot. Put it back: read again. Open the first file and press F7 past its last
   change: the line says it will be marked as read and names the next unread file, and F7 again does both.
   Type `v` there with the Korean input source on: it marks the file too. Right-click Changes → Mark as Read, then Mark as Unread.
9. Type a message, press Commit: `git show --stat HEAD` lists exactly the two checked
   files; the other modified file is still modified; the message and checks clear.
10. The Log panel (`cmd-shift-g`) shows the new commit on top with a ring on its dot,
    without Refresh.
11. Click the commit: Commit details shows its two files, message,
    `<hash> · <date> · <author> <email>`, then `In 1 branch: main` (or the branches).
12. Double-click a file there: a Diff popup opens comparing `<parent> → <hash>`.
13. Turn Amend on with the box empty: it fills with the last message; edit it, Commit:
    the commit count is the same, the hash and message changed. Type `draft`, turn Amend
    on (the last message replaces it) and off again: the box says `draft`; the same after
    going to another repository with Amend on and coming back.
14. Check a file, type a message, Commit and Push…: the commit is made, then the Push
    dialog lists it with its files.
15. Press Push: the dialog closes, the branch's `↑N` in the Branch tree goes away, and the
    remote has the commit.

**Rollback, push, failure**

16. Modify two files, select one, press Rollback…: the dialog opens with only that file
    checked; Rollback restores it, the other stays modified, the dialog closes and the
    Commit panel drops the file.
17. On a branch other than `main`, amend a pushed commit (the warning line shows), open
    Push: Push fails with git's words and the dialog stays; ▾ → Force Push succeeds.
18. On `main`, open the ▾: Force Push is `dim` with `Protected branch`.
19. Set the remote's URL to an unreachable or password-protected one, Push: the dialog
    shows git's error (no prompt, no hang) and stays open; the commit is still there.

**Branches and filters**

20. Click a branch in the Branch tree: the Commit list shows only its commits and the
    Branch button reads `Branch: <name>`. Click it again: both clear.
21. Pick a branch in the Branch filter: the same branch row is highlighted in the tree.
22. Right-click a remote branch → Checkout: a local branch tracking it is current, and the
    Branch tree, Commit list and Commit panel all show the new state without Refresh.
23. New Branch… from the toolbar with a new name: the dialog closes, the branch is current
    in the tree and labeled in the list.
24. Fetch: the button spins, then remote branches pushed elsewhere appear.
25. Delete a branch with an unpushed commit: the Delete Branch dialog says
    `1 unmerged commit on '<name>' will be lost.`; Delete removes it from the tree.
26. Type part of a commit message and Enter: only matching commits remain. Type a 7-char
    hash and Enter: that commit is selected and in view.
27. Set User `me`, Date `Last 7 days`, Path to a folder: each button shows its value and
    the list narrows to commits matching all; Clear all filters restores the full list.
28. Right-click a commit: the menu has Copy Revision Number (the clipboard then holds the
    full hash), Checkout Revision (HEAD row reads `HEAD (<hash>)`), New Branch… (dialog
    titled `Create Branch from <hash>`).
29. Right-click a file in Commit details → Show Diff: its Diff popup opens; → Show Diff in
    a New Tab: its Diff tab opens.

**Elsewhere**

30. In a space on another machine, steps 6 to 16 work against that machine's repository,
    and a change made there shows in the Commit panel within 10 s.
31. In a repository with more than 1,000 commits, scroll to the bottom of the Commit list:
    more commits load and the graph continues without breaks.
32. In a folder outside a repository both panels say `<folder> is not in a git repository.`,
    also on a computer set to Korean whose git has its translations (no error strip). Remove
    a worktree a terminal is still in: both panels showing it turn to
    `<folder> no longer exists.` within 10 s, with no error strip, and say the same when the
    focus comes back to that terminal.
33. In a repository without commits: the Commit panel lists the files, Amend is off with
    `No commits to amend yet`, the Commit list says `No commits yet`.
34. In a clean repository the Commit panel says `No changes`.
35. After Checkout Revision, the Branch tree's top row reads `HEAD (<hash>)`; a Commit and
    Push… there opens the Push dialog with `HEAD is detached: check out a branch to push.`
36. With the side panel at its 280px minimum, the Commit panel's toolbar, Amend line and
    both buttons don't overlap.
37. With the keyboard only: `cmd-k` opens the Commit panel; in its list ↑ ↓ ← → Space
    Enter work; Tab goes to the message, where typed text lands (Shift-Tab goes back to
    the list); `cmd-enter` in the message commits; Esc closes the Rollback and Push
    dialogs; ↑ ↓ Enter work in a popup menu and in the Branch tree.
38. Press `cmd-shift-l` until `main` shows (it moves to the next layout each time):
    Herdr's own Changes shows under the Changes button, Herdr's own Files under the
    Files button, and there is no Log panel.

**Push and Rollback edge cases**

39. Press the ▾ next to Push: the menu opens at the ▾ (its right side may reach past the
    dialog).
40. Open the Push dialog on branch `a`, run `git checkout b` in a terminal, press Push:
    the remote is unchanged, and the dialog shows
    `Nothing was pushed: the current branch is b now. Check the commits shown and push again.`
    in the strip under `b`'s commits, above the buttons.
41. In a repository with a tag `main` as well as the branch `main`, open Push on `main`:
    the line reads `main → origin : main`, and ▾ → Force Push is `dim` with
    `Protected branch`.
42. Commit a file `f`, delete it, create a folder `f` holding `f/x`, then Rollback… with
    `f` checked and press Rollback: `f/x` is still there, and the dialog's and the
    Commit panel's error strips say `Not rolled back, to keep what is there now:` and
    `f: a folder is there now`. Then delete a committed file `g`, create an empty folder
    `g` and roll `g` back: `g` is still an empty folder and the strip says
    `g: something else is there on disk`.
43. Run `git rm f` on a committed file `f`, write a new file `f`, then roll `f` back: the
    new file's content is unchanged and the strip says
    `f: a file git doesn't track is there`.
    Then commit `a/b`, delete the folder `a` and `git add -u`, write a new file `a`, and
    roll `a/b` back: the file `a` is unchanged, `a/b` stays deleted, and the strip says
    `a/b: a file git doesn't track is there at a`. On macOS do the same with `Σ/x` and a
    new file `ς`: `ς` is unchanged and the strip says
    `Σ/x: something else is there on disk`.

**Wide graph and long message**

44. In a repository with 25 branches open at once (26 lanes), open the Log panel: the
    graph part stops at half the Commit list's width and a 3px strip shows under it.
45. Swipe sideways (or Shift and the wheel) over the rows: the lanes past the 16th come
    into view with their dots, lines stay joined from row to row, the strip's thumb
    moves, and the subject, labels, author and time stay where they are.
46. Narrow the Log panel until a row's Ref labels don't fit: whole labels show, then
    `+N`; no label is cut at its left edge. Narrower still, `+N` is whole or gone, never
    half; at every width the HEAD row's author and time line up with the other rows'.
47. Select a commit whose message has 500 lines and scroll the message area: it reaches
    the 500th line, then the hash line and the containing branches.

**One write at a time** (a practice repository whose hooks sleep: pre-commit 60 s,
pre-push 20 s, reference-transaction 12 s, each made to fail when a check says so)

48. Commit there: until it ends, the Log panel's Progress bar says `Committing…` with the
    bar sliding, its tooltip says
    `Another git operation is running: Committing…`, Fetch, `+` and Delete are off, and
    a branch's right-click menu has Checkout, New Branch… and Delete off.
49. Commit from a Commit panel tab (opened with `props.folder`) on that repository, then
    go back to a terminal tab on it: the side panel's Amend, Commit and Commit and Push…
    are off with `Another git operation is running: Committing…` as their tooltip, and
    the Progress bar says `Committing…`.
50. While a commit runs past 15 s, the `git-tools.lock` record in the app home's
    `shared.json` has a `beat` no older than 5 s, and the buttons are still off.
51. When the commit ends: the buttons and menu items come back on without a click, the
    new commit tops the Commit list, and `git-tools.lock` is `{}`.
52. While a commit runs, open a tab on another repository: its Log panel's buttons are
    on and it shows no Progress bar.
53. Press Push (pre-push sleeping 20 s), then Esc: the dialog closes, the Log panel's
    and the Commit panel's Progress bars say `Pushing…`, and 20 s later the remote has the commit, the label reads
    `origin & main` and the buttons come back on.
54. The same with a pre-push hook that fails: after Esc, the Commit panel's error strip
    shows the hook's words and `error: failed to push some refs …`; the remote is
    unchanged.
55. New Branch… → Create (reference-transaction sleeping 12 s), then Esc: the Log panel's
    Progress bar says `Creating branch…`; 12 s later the new branch is current in the tree and
    labeled in the list. With the hook failing: the Log panel's error strip shows
    `fatal: ref updates aborted by hook` and no branch was made.
56. Start the 60 s commit, then move to a tab on another repository: the Commit panel shows
    that repository's files and its own message at once; its Amend, Commit and Commit and
    Push… are off with
    `Another git operation is running in another repository: Committing…` as their
    tooltip, the Progress bar says `Committing… (another repository)`, no spinner shows,
    and they come back on without a click when the commit ends. That
    repository's checks and message are as they were.
57. Go back to the first repository: the commit is there and the message box is empty.
58. Repeat 56 with the pre-commit hook failing: the second repository's error strip shows
    `<first repository's folder>: <git's words>`.
59. Run a Checkout from the Log panel (reference-transaction sleeping 12 s), then move to
    another repository: the Log panel shows that repository at once with
    `Checking out… (another repository)` in its Progress bar, the tooltip
    `Another git operation is running in another repository: Checking out…`, and Fetch
    off; when the checkout ends that repository's selection and filters are
    unchanged.
60. Leave a write error in the Commit panel (step 42), then move to another repository:
    the strip is gone.
61. In the Rollback dialog press Close: the dialog closes.
62. In a repository with 320 local and 1,300 remote branches open the Branch filter: 10
    rows show with a thumb; the wheel scrolls down to the last remote branch. ↓ three
    times puts the highlight on the second local branch (HEAD, then over the `Local`
    heading), Enter limits the list to it.
63. Commit against a pre-commit hook that prints 40 lines and fails: the error strip
    shows the first lines and the wheel scrolls it to the last one.
64. Open a repository with 30,000 annotated tags: the Commit list shows its commits
    without tag labels while Refresh still spins, then the tag labels appear and the
    commit that only a tag reaches is in the list. The Branch tree's Tags group counts
    30,000 and scrolls to the last tag; typing in its filter, folding Tags and opening
    the VCS widget popup never put up `This view could not be re-rendered`. Commit from a
    terminal with the list at its top: the commit shows while Refresh still spins, and no tag
    label blinks. Scrolled down a little first, the list changes once, as Refresh stops.
65. Check out a commit (Checkout Revision): the Commit panel shows
    `HEAD is detached: a commit made here is on no branch. Create a branch to keep it.`
    above the message box; check out a branch and the line is gone.
66. Check a file, move to a tab on another repository and come back: the file is still
    checked and the list shows without the skeleton.
67. Start the 60 s commit (step 56) with a file checked, move to another repository,
    wait for the commit to end, change that file again and go back: it is listed and
    not checked.

**Restore** (a practice repository with three committed files `m`, `d`, `a0`)

68. Modify `m`, delete `d`, create and `git add` a new file `n`, then Rollback… with all
    three checked and `Delete local copies of added files` on: under the Commit panel's
    form a row says `Rolled back 3 files.` with **Restore…** and an `x`, and
    `git log -g --oneline refs/git-tools/rollback` lists one `Rollback: 3 files`.
69. Run `git log --oneline --all`: the snapshot `Rollback: 3 files` and its staging
    `Index of Rollback: 3 files` show as two commits; the Commit list,
    the Branch tree and `git branch -a` don't show them.
70. Press **Restore…**: the Restore dialog opens with the newest snapshot selected and
    `m`, `d`, `n` checked, in their status colors.
71. Double-click `m` there: a Diff tab opens comparing `<parent> → <snapshot>` with the
    modification.
72. Press **Restore**: the dialog stays open and says `Restored 3 files.`; `m` has its
    modification, `d` is gone, `n` is back and staged as it was, the Commit panel lists
    the three without Refresh, and `git status --short` reads as it did before the
    rollback.
73. Roll back `m` again, edit `m` once more, then Restore that snapshot: the dialog and
    the Commit panel's error strip say
    `Restored 0 files. Not restored, to keep what is there now:` and
    `m: it was changed after the rollback`; `m` keeps the new edit.
74. Roll back a new file `n2`, create a folder `n2` in its place, Restore: `n2` stays a
    folder and the reason is `something is there on disk now`. Roll back a new file `n3`
    with `Delete local copies of added files` off, then Restore: `n3` is counted among
    the restored files, not listed as skipped, and its file is unchanged.
75. Press **Restore Rolled-Back Changes…** in the toolbar of a repository never rolled
    back: the dialog says `Nothing has been rolled back in this repository.`
76. Press `x` on the Rollback notice: it goes. Roll back again, then start a commit: it
    goes. Roll back again, then move to another repository: it isn't there; it isn't
    there either after coming back.
77. In a space on another machine, roll back and restore a file: both happen in that
    machine's repository (`git log -g refs/git-tools/rollback` run there lists it).

**Deleted branch**

78. Delete a merged branch `x` from the Branch tree's toolbar: under the Log panel a row
    says `Deleted branch 'x' (<7-char hash>).` with **Restore**; press it: `x` is back in
    the tree at the same commit and the current branch hasn't changed.
79. Delete a branch `y` that tracks `origin/y` and has an unpushed commit, through the
    Delete Branch dialog, then Restore: `git rev-parse y` gives the same hash as before
    and the tree shows its `↑1` again.
80. Delete `x`, then delete `z`: the notice names `z` only. Open the Delete Branch
    dialog for another branch and press Cancel: the notice still names `z`.
81. Delete `x`, create a new branch `x`, press Restore: the error strip shows git's
    `reference already exists` and the new `x` is unchanged.
82. Delete `x`, then move to another repository and back: the notice is gone.

**User filter** (a practice repository with authors `Ann`, `Joann`, `Bob Stone` under
two emails, and one author reached only by a tag)

83. Open User: `me` and the authors by name; `Bob Stone` is one row with
    `<first email> +1`, the `+1` whole even when the email is cut; resting on it shows
    both emails; the tag-only author isn't listed.
84. Type `oan`: only `Joann` remains. Clear it, click `Ann` and `Joann`: both checked,
    the popup stays open, the Commit list holds both one's and the other's commits
    only, and the button reads `2 users` with the tooltip `User: Ann, Joann`.
85. Check `Ann` alone: no commit by `Joann` is listed. With a `.mailmap` that maps an
    old name and email to `Ann`, the Commit list and Commit details show `Ann` and the
    mapped email on that old commit too.
86. With the input empty and no row under the arrows, type `bob` and press Enter: a
    `bob` row with `contains` appears checked and the input empties; `Bob Stone`'s
    commits are listed too. The popup stays open and typing goes on in its input.
87. Press ↓ until `Ann`, press Enter: `Ann` is unchecked and the popup stays open.
    Escape closes it; so do a press outside it and a press on the button. Press the
    button's `x`: the filter is empty.
88. In a repository with 400 authors open User and scroll with the wheel: 10 rows show
    at a time and the last author can be reached.

**Icon theme**

89. Commit panel with `a.ts`, `a.test.ts`, `package.json`, `README.md`, `Dockerfile`,
    `.gitignore` and `x.unknownext` changed: each shows its own icon (TypeScript, Test
    TypeScript, NPM, README, Docker, GitIgnore, the plain file icon), names still in their
    status colors.
90. Group by directory with a folder `src`: it shows the Sources folder icon, closed when
    folded and open when unfolded; a compact row `src/app` shows `app`'s icon.
91. The same files show the same icons in Commit details, the Push, Rollback and Restore
    dialogs, and the Diff tab's header; the Branch tree's folders keep the plain outline.
92. Switch Herdr between a light and a dark look (`appearance`): an icon with a dark
    variant (`README.md`'s: `readme.svg` and `readme_dark.svg`) changes with the panel's
    background, dark ink on light and light on dark.
93. Run
    `herdr-app do tab.new '{"name":"Icon sheet","mod":"workbench","props":{"view":"icon-sheet"}}'`:
    the tab opens at once with `File icons (1714)` and the other three sections, and
    every cell has a visible icon, on Herdr's dark background and on `Dark` too
    (`11ty` and `agents` drawn in their light `_dark` ink). The timing line reads `Lookup: timing…` and, once
    every step has run, `Lookup (performance.now, 16 per step): file rules built … ms,
    3000 distinct paths … ms, …`, the 3,000 distinct paths under 1,500 ms;
    `herdr-app status` shows no `interrupted` error. `Background:` cycles
    Herdr (named `dark` or `light` by Herdr's background), Light, Dark.
94. Change 3,000 files and scroll the Commit panel's list from top to bottom: it follows
    the wheel without stalls.

**Korean**

95. On a computer whose first preferred language is Korean, the three panels, the six
    dialogs, the Diff tab, the popup menus and the tooltips are Korean as in "Words";
    the Commit list's times read like `25분 전`; git's own error words stay as git wrote
    them.
96. Open a Log tab with `props.lang` set to `"en"`
    (`herdr-app do tab.new '{"name":"git en","mod":"workbench","props":{"view":"log","lang":"en"}}'`):
    it and the dialogs and menus it opens are English as above, from their first frame.
97. In a Korean window, open the Push dialog and a right-click menu: they show Korean
    from their first frame, never English first.
98. With the side panel at 280px in Korean: the toolbar, the Amend line, `커밋` and
    `커밋 및 푸시…`, and the Rollback notice with `복원…` and `x` don't overlap.
99. In a folder outside a repository, a Commit panel tab says
    `<folder> 폴더는 git 저장소 안에 있지 않습니다.`; the app home's `shared.json` has
    `"workbench.lang": "ko"`.

**Diff tab follows the file**

100. Open a modified file's Diff tab from the Commit panel (Show Diff, then Open in New
     Tab), then change the file from a
     terminal (`echo more >> <file>`): the tab shows the new line within a few seconds,
     without Refresh. `git checkout -- <file>` there turns it to
     `Contents are identical`.
101. Select another tab, change the file several times, and select the Diff tab again:
     it shows every change.
102. Commit a rename with an edit (`git mv a.txt b.txt`, change one line, commit). Commit
     details lists `b.txt` as renamed; its Diff tab's header reads `renamed from a.txt`
     and the body shows only the changed line with its context. A file the commit only
     renamed reads `Renamed only: contents are identical`.

**Git button** (macOS)

103. A `Git` button stands right of Changes, in a strip that continues the tab bar (same
     height and color, no line under it or between them), level with Files and Changes
     and the same size. Click it: the Log panel
     shows and the button is lit like Changes. Click it again: the panel hides and the
     button reads like Files. The Commit panel's toolbar has no Git Log button.
104. Drag the tab bar where it is empty, then the strip beside the Git button: each
     moves the window.

**Language at the start of Herdr**

105. On a Korean computer, with the Commit panel and the Log panel showing, quit Herdr
     and start it: within about 15 seconds both panels are Korean, and the app home's
     `shared.json` has `"workbench.lang": "ko"`.

**Restore brings back staging** (a practice repository with committed files `a`, `b`,
`c`, `d`)

106. Stage a change to `a`; stage a change to `b`, then change `b` again; `git rm c`;
     change `d` without staging; create and `git add` a new file `n`
     (`git status --short`: `M  a`, `MM b`, `D  c`, ` M d`, `A  n`). Roll back all five
     with `Delete local copies of added files` on: `git status --short` is empty and
     `git log -g -1 --format=%P refs/git-tools/rollback` names two parents.
107. Restore that snapshot with all five checked: `git status --short` reads as in 106,
     and `git diff --cached b` and `git diff b` show what they showed before the
     rollback.
108. Roll back `a` and `b` again. Stage another content for `a` (its file left as HEAD
     has it), then Restore: `a`'s file comes back and its staging stays the new one,
     `b` is `MM` again, and the dialog and the Commit panel's error strip say
     `Restored 2 files. Restored without their staging:` and
     `a: something else is staged for it now`.
109. Run `git log --oneline --all`: the newest snapshot and one `Index of Rollback: …`
     commit show; the Commit list and the Branch tree show neither.
110. Create a new file `m` and only announce it, `git add -N m` (`git status --short`:
     ` A m`). Roll back `m`, then Restore it: `git status --short` reads ` A m` again and
     `git diff --cached --name-only` is empty, so `git commit` without paths commits
     nothing of `m`.

**Deleted Branches dialog** (a practice repository with a remote and several branches)

111. In a repository nothing was ever deleted from, press Deleted Branches… in the Branch
     tree's toolbar: the dialog says `No deleted branches are kept in this repository.`,
     the footer `Deleted branches are kept for about 30 days.`, and Restore is off.
112. Delete four branches, one of them through the Delete Branch dialog (an unpushed
     commit): `git log -g --format=%gs refs/git-tools/deleted-branches` lists a
     `deleted <name>` and a `parked` entry for each; `git log --all --oneline` shows no
     commit it didn't show before. Open the dialog: the four, newest first, each with its
     name, 7-character hash, subject and `Moments ago`; a long name is cut.
113. From a terminal, create a branch of the first name at another commit and one of the
     second name at its own commit, then open the dialog again: the second is gone; the
     first is dim, says `a branch of this name exists now at another commit` (its
     subject as the tooltip) and can't be checked.
114. Check the other two (↓ and Space check one too): `2 branches checked`. Press
     Restore: `Restored 2 branches.`, the dialog reads its list again without them, both
     are back in the Branch tree at their commits (`git rev-parse <name>` as before the
     delete) with the upstreams they tracked, and the current branch and the working
     files haven't changed.
115. Delete a branch, open the dialog, check it, press Restore and Esc at once: the
     branch still comes back and the Branch tree shows it.
116. Delete `x` (the notice under the Log panel names it), then restore `x` from the
     dialog: the notice is gone.
117. Point a Log tab at another worktree of the same repository and open the dialog
     there: it lists the same branches.
118. Check out a branch `w` in another worktree (`git worktree add ../w w`), then Delete
     `w` in the Log panel here: the Delete Branch dialog asks `'w' is checked out in the
     worktree at <path>. Detach that worktree (its files stay as they are) and delete the
     branch?` with Detach and Delete and no other line. Cancel: `w` and `../w` stay. Change a
     tracked file, stage another change and write an untracked file in `../w`, commit once
     there and Delete: the one question adds `1 commit on 'w' is on no other branch or tag. …`;
     before pressing, commit once more there: pressing changes nothing and says `Nothing was
     deleted: branch 'w' has 2 unmerged commits now.`. With `git config branch.w.description x`
     set, Delete again and press the button:
     `git -C ../w status` says HEAD is detached at the same commit and lists the same changed,
     staged and untracked files, `git worktree list` still lists `../w`, `w` is gone,
     `git config --get-regexp '^branch\.w\.'` prints nothing and the Deleted-branch notice
     names it. Ask again on a fresh `../w` and, before pressing,
     `git -C ../w switch -c other`: the button changes nothing and the error strip says
     `Nothing was deleted: branch 'w' is no longer checked out in the worktree at <path>.`.
     In a repository whose folder name has a line break, the same Delete's button says `Nothing was
     deleted: whether a merge, cherry-pick or revert is in progress in the worktree at <path>
     couldn't be read, …` and nothing changes.
     Start a merge with `--no-commit` in `../w` and Delete: pressing the button says
     `Nothing was deleted: a merge is in progress in the worktree at <path>. Finish or abort it
     first.`, the merge is still in progress and the dialog shows only Close. Abort it, run
     `git -C ../w merge --squash <other>` and Delete again: after the button, `../w` is detached,
     its `SQUASH_MSG` is still there and `git -C ../w commit` offers the squash message. Move `../w` away and Delete: the strip says
     `Cannot delete branch 'w': the folder of the worktree at <path> isn't there.` and no
     dialog opens. Ask on `../w`, press Esc at once after the button: the panel still says what
     came of it. With `cd ../w` in a Herdr terminal first, Delete shows `Cannot delete branch
     'w': space '<space>' has a terminal in the worktree at <path>. Close that space first.` in
     the error strip and opens no dialog. From the VCS widget's popup in the Status bar, a
     `../w` goes the same way, a notification says `Detached the worktree at <path> and
     deleted branch 'w'.` and none says the delete failed.
119. Delete a branch that tracks an upstream, create an empty `.git/config.lock`, then
     restore it from the dialog: the result row above the footer (no error strip in the
     dialog) says `Restored 1 branch. Restored without their upstream:` and
     `<name>: error: could not lock config file …`; the branch is back at its commit,
     without its upstream. Remove `.git/config.lock`.

**Last commit group** (a practice repository whose last commit changed a file `b` and
renamed `docs/guide.md` to `manual.md`)

120. Turn Amend on: at the bottom of the Commit panel's list a group appears unfolded:
     the commit glyph, the last commit's subject, `2 files` (`2개 파일` in Korean),
     then its files without checkboxes; its tooltip is the full hash. The buttons read
     `Amend Commit` and `Amend Commit and Push…`. Turn Amend off: the group goes and the
     buttons read `Commit` and `Commit and Push…`.
121. Double-click `manual.md` in the group: a Diff popup `<parent> → <commit>` reading
     `renamed from docs/guide.md`. Select `b`, press Show Diff: its Diff popup of that
     commit.
122. With the keyboard, ↓ from the changed files goes into the group; Space on its rows
     does nothing. With the group row selected, Rollback… opens with every changed file
     checked and none of the group's.
123. Amend with only the message changed: the hash changes, the staging is unchanged,
     Amend goes off and the group with it. Turn Amend on again: the group shows the new
     commit.
124. With Amend on, move the focus to a terminal in another repository: Amend is off
     there and no group shows, at once.
125. At the side panel's 280px, in English and in Korean, with a long subject: the group
     row shows the whole file count and cuts the subject; the two Amend buttons don't
     overlap.

**Files panel** (a practice repository with a modified, a new, an ignored and a
conflicting file, and an ignored folder `node_modules`)

126. Press the Files button: the Files panel shows the folder as a tree, folders first.
     The modified file is `ansi4` with `M`, the new one `ansi2` with `A`, the conflicting
     one semibold with `U`; `node_modules` and the ignored file are dim with half-opacity
     icons and no letter; a folder holding a changed file has the `ansi4` dot, and
     `node_modules` has none.
127. Change a file from a terminal: within about 2 s it shows its mark without a click.
     Delete the folder shown: `<folder> no longer exists.`
128. Press a file: its File popup over the window, with line numbers and syntax colors,
     `Read only` in its header and, for a changed file, Show Diff there; the tree behind
     it stays as it was. A file with a NUL byte says `Binary file · no text to show`; a
     file over 1 MiB says `This file is over 1 MiB and can't be opened`.
129. Type part of a file name: matching files show, those whose name holds the text
     first, each with its folder; Enter opens the first's File popup once; Esc empties the
     box and the tree is back. A text nothing matches: `No matching files`.
130. In a folder outside a repository holding more than 20,000 files, search: the note
     `Searched only the first 20,000 files in this folder`. In a folder with more than
     500 entries: `File list limited to 500 entries per folder and 5,000 total`.
131. Click a row, then ↑ ↓ move, → unfolds a folder or goes to its first child, ← folds
     or goes to the parent, Enter folds or opens a file's File popup.
132. Right-click the modified file: `New File…`, `New Directory…`, a line, `Copy Path`,
     `Copy Relative Path`, `Open in New Tab`, a line, `Rename…`, `Duplicate…`, a line,
     `Move to Trash…`, a line, `Open in Right Split`, `Reveal in Finder`, `Open in Associated
     Application`, a line, `Compare with Same Repository Version`, `Show History`. Compare
     with Same Repository Version opens its Diff popup `HEAD → Working Tree`;
     Copy Path puts its absolute path on the clipboard, Copy Relative Path its path from
     the repository root; Reveal in Finder shows it selected in Finder. An ignored
     file's menu has no Compare with Same Repository Version.
133. In a space on another machine the Files panel shows that machine's folder and marks
     (within 10 s of a change), and its menu has no Move to Trash…, Reveal in Finder or Open in
     Associated Application.
134. Point `HERDR_APP_HOME` at a copy whose `layouts/main.json` lacks the `files` block,
     run `node install.mjs`: it names `files`, prints `Nothing was changed.` and writes
     nothing.
135. Make a folder `locked` unreadable (`chmod 000 locked`) and unfold it: the error
     strip says `locked can't be read: no permission.` and nothing shows under it (no
     `Loading…` row). `chmod 755 locked` afterwards.
136. Move a terminal into a new untracked folder of the repository holding `b.js` and a
     folder `inner` with a file: `b.js` is `ansi2` with `A` and `inner` has the dot. In a
     terminal inside `node_modules`, everything is dim with no letter.
137. In a repository with a submodule `sm`, search `sm`: the submodule itself isn't a
     result.
138. In a repository with more than 20,000 tracked files, search: the note
     `Searched only the first 20,000 files in this folder`.
139. Search for a text, then from a terminal create a file it matches: within about
     20 s the file is in the results, and meanwhile the results stay without blinking
     to the skeleton.

**Windows** (not run yet: no Windows machine was at hand)

140. On a Windows computer whose display language is Korean, the screens are Korean; on
     one in English, English. The Files panel lists folders and searches there.
141. On Windows or Linux, the VCS widget is at the left end of the Commit list's toolbar
     and its popup opens from there.

**Operation in progress and conflicts** (a practice repository with a remote, where
`main` and `feature` both change the first line of `a.txt` and `feature` also adds
`b.txt`; on `main`)

142. In a terminal run `git merge feature`: within about 2 s the Commit panel shows
     `⚠ Merging main`, a `Merge Conflicts` node with `Resolve` above `a.txt` in the conflict
     color, `b.txt` checked and locked, and the message box `Merge branch 'feature'`; the
     commit button and Amend are off, and the button's tooltip says
     `Resolve the conflicts first: 1 file(s) still in conflict.` The VCS widget reads
     `⚠ Merging main` with ≫ and ■.
143. Press Resolve: the `Conflicts` dialog opens with `Merging branch feature into branch
     main`, the columns Name │ `Yours (main)` │ `Theirs (feature)`, `a.txt` as Modified /
     Modified with an Accept per column, `Unresolved 1 file`, and Close, Accept and Finish
     (off), Resolve Manually.
144. Press Resolve Manually: a dialog titled `a.txt` shows `Your version, branch main` │
     `Result a.txt` │ `Changes from feature`, the conflict in red with ✕ ≫ on the left and
     ≪ ✕ on the right, and `No changes, 1 conflict` in its toolbar.
145. Press Accept Left: the dialog closes, `a.txt` holds main's line, and the Conflicts
     dialog reads `✓ All conflicts resolved` with `Resolved 1 file` and Accept and Finish on.
146. Press Accept and Finish, then Commit in the Commit panel: `git log -1 --format=%P`
     prints two parents, and the progress line, the node and the widget's ⚠ are gone.
147. Start the merge again and press ■ in the VCS widget: `Are you sure you want to abort
     the merge?` with Cancel and Abort; Abort puts `main` back where it was and the node
     goes away.
148. Start it again, Resolve Manually, press Edit Result Directly, type a line in the
     middle pane and press it again: the pane is drawn again with the typed line and the
     count no longer lists the conflict you edited.
149. In that dialog with a conflict left, press Apply Changes: `Unprocessed Changes` asks
     with Continue Resolving and Save Current Result; Continue Resolving keeps the dialog.
150. Accept one side in the Conflicts dialog, then right-click the file → Revert Conflict
     Resolution: it is under Unresolved again and `git status` lists it as conflicted.
151. Edit `a.txt` by hand while it is in conflict, then press Accept: `Overwrite Changes`
     asks first, with Discard and Accept.
152. While `a.txt` is still in conflict (`git status` lists it as unmerged), check it and
     press Commit, or Amend: nothing is committed and the reason (`Resolve the conflicts
     first: 1 file(s) still in conflict.`) shows. Once `git add a.txt` marks it resolved,
     its content is not checked: it is committed as it is, conflict markers included.
153. On `feature`, run `git rebase main` in a terminal: the widget reads `⚠ Rebasing
     feature`, the Log panel's HEAD row shows `Detached HEAD`, and the Conflicts dialog's
     Yours column is the commit being rebased (accepting it keeps feature's line). The
     widget popup offers Abort Rebase, Continue Rebase and Skip Commit.
154. Cherry-pick a `feature` commit in a terminal so it stops: the Conflicts dialog reads
     `Conflicts during cherry-picking commit <hash> made by <author>`; after resolving,
     the commit button finishes the cherry-pick with the commit's own message.
155. Make a stash whose pop conflicts and pop it in a terminal: the Commit panel shows the
     node and the file but no progress line, and the commit button is off.

**Smart operation** (same repository, `a.txt` changed and staged on `main`)

156. Check out `feature` from the Branch tree: the `Git Checkout Problem` dialog lists
     `a.txt` with Group By: Directory, Expand All, Collapse All and the buttons Force
     Checkout, Don't Checkout, Smart Checkout. Checkout Revision on `feature`'s commit
     in the Commit list, and Checkout Tag or Revision… with its hash, open the same
     dialog; Smart Checkout there leaves HEAD detached at it with `a.txt` changed again,
     Force Checkout with `a.txt` recorded first and then gone.
157. Press Smart Checkout: `feature` is current and `a.txt` is changed and staged again;
     if the change collides with `feature`'s line, a notification `Local changes came back
     with conflicts` shows and the Conflicts dialog opens with `Conflicts during unstashing
     stash@{0}`.
158. Again with Force Checkout: the checkout happens, and Restore Rolled-Back Changes…
     lists a `Checkout` record with the changed file. With an untracked `b.txt` of your
     own on `main` (`feature` adds one), Force Checkout doesn't run: the error strip names
     `b.txt`, HEAD stays and no record is added.
159. With `a.txt` changed, pick `Merge 'feature' into 'main'`: `Git Merge Problem` with
     Cancel and Smart Merge; Smart Merge merges and `a.txt` is changed again.

**Stash**

160. VCS Operations popup → Uncommitted Changes → Stash Changes…: the `Stash` dialog shows
     Git root, Current branch, Message, Keep index, Include untracked, Cancel and Create
     Stash. Create Stash: the changes are gone and the Commit panel's head shows `Commit`
     and `Stash`.
161. Open the Stash tab: the row shows the message, date and branch; its files show below;
     double-clicking a file opens its Diff popup (an untracked file of an `Include untracked`
     stash too).
162. Press Apply: the changes are back and the stash stays. Press Pop on it: it is gone,
     and with no stash left the tab row goes back to Commit alone.
163. Right-click a stash: Pop, Apply, Unstash…, Drop, Clear │ Show Diff, Show Diff in New
     Tab. Drop asks `Remove Stash stash@{0}?`; Clear asks `Remove All Stashes?`.
164. Unstash… with `As new branch:` filled: Pop stash and Reinstate index stay checked,
     the button reads `Branch`, and pressing it makes that branch current with the changes
     and their staging.
165. Create Stash with nothing changed: `No local changes to save`.
166. Make a stash in a terminal: the Stash tab shows it within about 10 s.

**Merge, rebase, pull, update** (a practice repository with a remote that has one
commit `main` lacks)

167. Right-click `feature` in the Branch tree: Checkout, `New Branch from 'feature'…`,
     `Checkout and Rebase onto 'main'`, Checkout and Update │ `Compare with 'main'`, `Show
     Diff with Working Tree` │ `Rebase 'main' onto 'feature'`, `Merge 'feature' into
     'main'` │ `New Worktree from 'feature'…` │ Update, Push… │ Rename…, Delete; Merge
     merges with no dialog.
168. The same branch's submenu in the VCS widget popup has the same items in the same order.
169. VCS Operations popup → Merge…: `Merge into main` with `git merge`, a branch ▾,
     Modify options ▾ (`--ff-only`, `--no-ff`, `--squash`, `-m`, `--no-commit`,
     `--no-verify`, `--allow-unrelated-histories`), Cancel and Merge; a picked option
     shows as a chip with ×.
170. VCS Operations popup → Rebase…: `Rebase` with `git rebase`, `Branch or hash`, Modify
     options ▾ (`--onto`, another branch to rebase, `--rebase-merges`, `--keep-empty`,
     `--root`, `--update-refs`); Rebase is off until a target is picked.
171. VCS Operations popup → Pull…: `Pull to main` with `git pull` │ origin ▾ │ main ▾,
     Modify options ▾, Cancel and Pull. Pull brings the commit in and an `Update Info` tab
     opens: `1 file(s) updated in 1 commit(s)`, the commit, and its files. With no option
     picked and no `pull.rebase` set, Pull merges (`git pull --no-rebase`): after a local
     commit that origin/main lacks, it makes a merge commit instead of asking how to
     reconcile the branches. With `--no-ff`, `--squash` or `--no-commit` picked, Pull
     merges that way also where `pull.rebase` is set.
172. Pick another remote branch in the Pull dialog, pull, open it again: that branch is
     picked. One that diverged from `main` is merged in the same way.
173. VCS widget → Update Project…: `Update Project` with `Merge incoming changes into the
     current branch` (picked) and `Rebase the current branch on top of incoming changes`,
     Reset to the Remote Branch, Cancel and OK, with no empty space below them. OK
     fetches, merges, and opens the `Update Info` tab (the same tab is reused next time).
174. Update Project with nothing new: a notification `Nothing to update`.
175. Pick Rebase and press OK, then Update Project again: the dialog shows again, with
     Rebase picked.
176. Reset to the Remote Branch: a question first; afterwards `main` is where
     `origin/main` is, and with local changes Restore Rolled-Back Changes… lists a `Reset`
     record.
177. On a branch you aren't on, behind its remote branch, pick Update: it moves to the
     remote branch without a checkout. Diverged: a notification `'<name>' and
     '<upstream>' have diverged: it can only move forward.`
178. On a branch without a tracked branch, Checkout and Update and the Branch tree's
     Update Selected are off.
179. Right-click a remote branch: `Pull into 'main' Using Rebase` and `Pull into 'main'
     Using Merge` pull it into the current branch.
180. Merge a branch that conflicts from its menu: a notification `Merged feature with
     conflicts` and the Conflicts dialog opens by itself. Rebase onto it: `Rebase stopped
     due to conflicts`.
181. Right-click a commit not on the current branch: `Rebase 'main' onto Selected Commit`
     is on; on a commit of the current branch it is off.
182. Set the remote's URL to one that asks for a password and Pull: it fails at once with
     `If the remote asks for a password or passphrase, set up a credential helper or an
     SSH agent: there is nowhere here to type one.` on top, then git's words. Push, Fetch
     and Push Tag to it say the same; a push refused as non-fast-forward shows git's
     words alone.

**Cherry-Pick, Revert, Reset**

183. Right-click a `feature` commit → Cherry-Pick: a new commit on `main` with that
     commit's message and author, without a `cherry picked from` line, and no progress left.
184. Cmd-click two `feature` commits → Cherry-Pick: both land, the older first.
185. On a commit already on `main`, Cherry-Pick is off. Cherry-picking a commit whose
     changes `main` already has shows `Nothing to cherry-pick` with `All changes from
     <hash> have already been applied`.
186. Right-click a commit → Revert Commit: a new commit `Revert "<subject>"` and the
     notification `Revert successful` with `<hash> <subject>`. On a merge commit it is off.
187. The Log toolbar's Cherry-Pick button is off with nothing picked and spins while it
     runs.
188. In Commit details, right-click one file of a two-file commit → Revert Selected
     Changes: a new commit undoes only that file. Cherry-Pick Selected Changes on another
     branch's commit: that file's change is staged, nothing is committed.
189. Right-click a commit → Reset Current Branch to Here…: `Git Reset` shows `main ->
     <hash> "<subject>" by <author>`, Soft, Mixed (picked), Hard, Keep with their notes,
     Hard's in the warning color; picking Hard turns the button into `Hard Reset`.
190. With a staged and an unstaged change, Hard Reset to an older commit: Restore
     Rolled-Back Changes… lists `Reset` with the 3-way note and locked checkboxes; Restore
     brings back both changes and the staging. A changed file the older commit doesn't
     have comes back as it was (staged only if it was staged), with no conflict, and the
     result names it under `Not in HEAD now, so brought back as they were in the rollback:`.
191. Keep with a local change to a file that differs between the commits: git's words show
     and nothing changes.
192. VCS Operations popup → Reset HEAD…: `Reset Head` with Git Root, Current Branch, Reset
     Type [Mixed ▾], To Commit [HEAD] and Validate; a commit that doesn't exist shows `The
     specified commit expression did not pass validation.`

**History edits** (`feature` with three unpushed commits; `main` pushed)

193. Right-click `main`'s pushed HEAD commit: Undo Commit…, Edit Commit Message…,
     Fixup…, Squash Into…, Drop Commits and Interactively Rebase from Here… are off, and
     hovering one shows `Commits from current branch have already been pushed to
     protected branch origin/main`.
194. On `feature`, Undo Commit… on the last commit: the commit is gone and its files are
     in the Commit panel as changes (a new file as added).
195. Edit Commit Message… on the oldest of the three: `Edit Commit Message` with `Edit
     message for commit <hash> by <author>`; OK rewrites it, the later commits keep their
     content, and nothing is left in progress.
196. Drop Commits on one: `Do you want to drop 1 commits from the 'feature' branch?` with
     Don't ask again; OK drops it. With Don't ask again checked, the next Drop asks nothing.
197. Cmd-click two commits → Squash Commits…: `Squashed Commit Message` holds both
     messages, older first; OK leaves one commit.
198. Check a changed file, right-click an older commit → Fixup…: the Commit panel shows
     `Fixup: <hash> <subject>` with Cancel and only `Commit and Rebase…`; pressing it puts
     the file into that commit and notifies `Fixed up commit <hash>`. Squash Into… does the
     same with the commit's message in the box.
199. With nothing changed, Fixup… and Squash Into… are off with `Nothing to commit`.
200. In Commit details, right-click one file of a two-file commit → Extract Selected
     Changes to Separate Commit…: a message dialog; OK splits the commit in two, the new
     one after. Drop Selected Changes takes that file out of the commit. With every file
     selected both are off with their reason.
201. Interactively Rebase from Here… on the oldest: `Rebasing Commits` with Move Up, Move
     Down, Pick, Stop to Edit, Reword, Squash ▾, Drop, Undo, Redo, the commits oldest on
     top, the files and Commit Details on the right, Reset, Cancel and Start Rebasing. Move
     a commit up and Start Rebasing: the order changes and nothing is left in progress.
     Squash's ▾ opens its Fixup menu right under the ▾, inside the dialog.
202. In that dialog Squash, Fixup, Drop and Reword (double-click the subject) a commit
     each and start: the history shows exactly that. A Squash or Fixup right after a
     dropped commit melds into the commit kept before the drop. Pick on a reworded row
     shows the commit's own message again. Closing with changes asks `Cancel
     Rebase` first; Esc on that question closes only the question. Esc in a reword's box
     leaves the reword (asking first when its text changed) and the dialog stays.
203. Mark a commit Stop to Edit and start: the notification `Rebase Stopped for Editing`
     says to continue or abort from the VCS widget or the Commit panel; Continue Rebase
     there finishes. A commit reworded after that stop has its new message once the
     rebase is continued.
204. Drop every commit and start: `Git Rebase` asks first; the branch then sits on the
     picked commit's parent.

**Tags, branch names, remotes**

205. Right-click a commit → New Tag…: the dialog's title is the full hash, with `Enter the
     name of new tag`; OK puts the tag's Ref label on the commit. The same name again shows
     git's error.
206. Right-click a local branch → Rename…: `Rename Branch <name>` with the name filled;
     Rename renames it and `git config branch.<new name>.merge` still names its tracked
     branch. The item shows no `F2`, and F2 in the Branch tree doesn't rename a branch.
207. Right-click an older commit → Push All up to Here…: the Push dialog shows `<hash> →
     origin : feature` and only the commits up to it; Push leaves the remote branch there.
208. Right-click the current branch → `Tracked Branch 'origin/main'`: a second menu with
     the remote branch's items opens.
209. Right-click another local branch → Push…: the Push dialog for that branch opens.
210. Right-click a remote's folder → Edit Remote: `Define Remote` with Name, URL and Fetch
     from the remote; changing the URL changes `git remote -v`. Remove Remote: `Remove the
     remote <name>? Its remote branches are removed too.`; Remove removes both.
211. VCS widget popup → a tag → Push Tag → `Push to origin`: the remote has the tag.

**Compare and browse** (in a local space, then once in a space on another machine)

212. Branch tree `feature` → `Compare with 'main'`: a tab `Compare: main and feature`
     with `Commits in main that are not in feature` above and the other way below, each
     with filters and Commit details.
213. Show Diff with Working Tree: a tab with `Difference between files in feature and
     current working tree on main:`, Swap branches, and files in blue (different), gray
     (only in feature) and green (a tracked file only the working tree has). Only files
     git tracks are compared: an untracked file is not listed. With the tab left open
     over a checkout, the line names the branch checked out now.
214. Right-click a commit → Compare with Local: `Changes Between <hash> and Local
     Version`. Pick two commits → Compare Versions: `Changes Between <a> and <b>`. Opening
     the same kind again replaces that tab; other kinds stay.
215. In Commit details, a file with local changes → Get from Revision: the file is that
     version, and Restore Rolled-Back Changes… lists a record of the change it replaced.
216. Right-click a commit → Show Repository at Revision: a tab `<folder> at <hash>` with
     the tree and a read-only preview.
217. Commit details toolbar → Show History up to Here: `History up to <hash>`; from a file:
     `<name>: History up to <hash>`.
218. Right-click a commit → Create Patch…: `Patch File Settings` with To file, To clipboard,
     Base path, Reverse patch; OK writes `<branch>__<subject>.patch`; To clipboard puts the
     patch on the clipboard.
219. Log toolbar → Go to Hash/Branch/Tag: a small popup; a hash, branch or tag selects that
     commit; an unknown name shows in the error strip.
220. Pick a commit and press ← and →: Go to Child Commit and Go to Parent Commit; a commit
     with two children opens a popup to pick one. The menu items show ← and →.
221. In Commit details, right-click a file: Compare Before with Local, Edit Source, Open
     Repository Version and Show Changes to Parents each open their tab (Edit Source an
     editor pane in a new tab, Open Repository Version a Revision file tab read only with the short hash).

**Branch tree and Commit list options**

222. The Branch tree's Local group reads the current branch, then ★`main`, then the folders
     (`team`), then the rest by name: on `dev`, `dev`, `main`, `team`, `feature`,
     `gone-topic`; inside a folder, and inside each remote, the same order. `origin/main`
     has ★ too.
223. Hover a branch: an empty star shows; click it: the branch is a favorite, moves up, and
     `git config --get-all gittools.favorite` names it. The toolbar's Mark/Unmark As
     Favorite does the same.
224. Show My Branches: only branches holding a commit with your `user.email` stay; without
     `user.email`, `Set user.email in git to see your branches.`
225. Hide Git Branches: the tree narrows to its toolbar; press it again to bring it back.
226. Branches Pane Settings ⋮: On Single Click (Update Branch Filter / Navigate Log to
     Branch Head), Group by Directory, Show Tags, each ticked while on; with Navigate Log, clicking
     a branch selects its head commit.
227. Graph Options ◇: Topologically, First Parent and No Merges each change the list and its
     lines; Collapse Linear Branches draws folded runs as a dotted line.
228. View Options ⊞: Compact References View, Tag Names, Long Edges, Commit Timestamp,
     References on the Left, Columns ▸, and Highlight My Commits (bold), Merge Commits (dim),
     Current Branch; after restarting Herdr the choices stay, and another Log panel follows.
229. Click a commit, Shift-click another, Cmd-click one in between: Commit details reads
     `N commits selected` with one row per commit and their files.

**VCS widget and VCS Operations popup**

230. The VCS widget reads `main` with ↓1 after a fetch that brings a commit, ↑1 after a
     local commit, and the 7-char hash on a detached HEAD, as the Branch tree's `HEAD (…)`.
231. Click it: a 380×520 popup with `Search for branches and actions`, Update Project…,
     Commit…, Push…, New Branch…, New Worktree…, Checkout Tag or Revision…, then Recent,
     Local, Remote and Tags; typing narrows branches and actions together. A branch
     whose remote branch was deleted and pruned (`git fetch --prune`) shows no
     `origin/…` on its right, and its › menu has Update and Checkout and Update off and
     no Tracked Branch; the Branch tree's row and menu say the same.
232. Checkout Tag or Revision… with a tag name: HEAD is detached at it; an unknown name
     shows a notification.
233. New Worktree…: `New Worktree` with Source branch ▾, New branch, Location and Create
     Worktree and Open; a branch checked out elsewhere shows `The selected branch is
     already checked out in another worktree`, which goes as soon as New branch is on (the
     source is then only where the new branch starts); Create opens a new space on that
     folder, with no name of its own, under the repository in the sidebar. Location starts
     at `<worktrees.directory>/<repository>/<branch slug>` as a full path
     (`~/.herdr/worktrees` when Herdr's settings.json has no `worktrees.directory`;
     `Feature/Login` → `Feature-Login`, `한글/브랜치` → `한글-브랜치`, `!.!` → `branch-` and 8 hex
     digits), and follows the branch until edited: pick another Source branch and press Enter
     at once, and the new folder is named after the branch picked. With that folder there and
     holding a file, Location still shows it and Create shows git's words (`already exists`).
     With `"worktrees": { "directory": "rel" }` in Herdr's settings.json the field stays
     empty and the line under it says the value must be a full path or start with `~/`;
     with `"C:/wt"` it says that is a Windows path. A typed path still works. Source
     `origin/<b>` with New branch off shows no warning and opens a space on a detached HEAD at
     `origin/<b>`, even with a local `<b>` checked out in another worktree, and `git branch`
     lists no new branch; with New branch on, `git rev-parse @{upstream}` there fails
     (nothing tracked). With New branch on, type a Location that holds a file: the error says
     the worktree wasn't made and that the new branch git made stays, and the Log panel's
     Branch tree shows it without a refresh; after `git config branch.autoSetupMerge always`,
     from a local Source branch, the error also names that branch as its upstream, and the same
     with `.git/config.lock` created first (`touch`) names no upstream (`git rev-parse
     <new>@{upstream}` fails). With a `post-checkout` hook that ends in `exit 1`, Create
     opens the new space all the same and a notification says the worktree was made but git
     reported an error. With two plugins in `~/.config/herdr/plugins.json` listening for
     `worktree.created` (`"enabled": true`, a `command` that appends its name and
     `$HERDR_PLUGIN_EVENT_JSON` to a file and sleeps 3 seconds), Create opens the space and
     closes the dialog at once, and within a second the file has both plugins' lines (they run
     together), each with `"event":"worktree_created"`, the new folder's `path` and as
     `label` the repository's folder name, also when the dialog was opened from a linked
     worktree's space; with `"enabled": false` on one, only the other's line comes. A command
     that ends in `exit 2` gives a `Worktree setup failed: <plugin>` warning naming exit code 2
     after the space has opened, and the worktree and its space are still there.
     `plugins.json` holding `{` gives one `Worktree setup didn't run` warning and the space
     opens. A space on another machine opens with no
     plugin run (the file gets no line). With a `post-checkout` hook in the repository that runs
     `git update-ref --no-deref HEAD "$(git rev-parse HEAD)"`, a new branch's line has no
     `branch` and `"is_detached":true`. Open as Worktree… on a pull request whose branch isn't
     here: the dialog says it fetches, then New branch holds the branch's name with the line on
     where a push goes, and in the new space `git rev-parse --abbrev-ref @{upstream}` is the
     remote branch; with a local branch of that name one commit behind, the line says so and
     that branch opens where it was; Esc during the fetch closes the dialog and no space opens.
234. Press `cmd-shift-v` with the Commit panel showing: a `VCS Operations` popup with
     group Git and numbered items; press a number to run one, Esc closes it. With only the
     Files panel showing, nothing opens; with `Console` in front of the Git panel and the
     Commit panel closed, nothing opens either, and nothing opens later on its own.
235. Pick Git Console: the Git panel shows with `Console` in front (in a layout without
     the Git panel, a `Console` space tab); it lists the git commands Workbench ran with time,
     repository, command and output, a failure with `Exit code N`; a new commit's commands
     follow at once. A `Today` row stands over today's commands, and records from earlier
     days sit under a row with their date (`Yesterday` for the day before).
236. Make a Workbench write fail (a commit whose pre-commit hook prints a line and exits
     1, or a push from the Push dialog whose pre-push hook prints 80 lines of 60 characters
     and exits 1):
     its error strip has View in Console, which brings the Git panel's Console tab to the
     front, scrolled to its end: the failed command and its exit code show even
     if the console had been scrolled up. A read's failure (Refresh a `Compare` tab after
     deleting one of its branches) shows git's words without View in Console. For that
     push the console shows the hook's first lines, a row `… N characters left out …`, the
     hook's last lines and `error: failed to push some refs to …`; the Push dialog's error
     and the strip of another Commit panel on the repository end with that line too, after
     a line `… N characters left out …` (`… N자 생략 …` in Korean).

**Button and menu icons**

237. Toolbar and menu icons are in color at 16px; a disabled button draws the same shape in
     gray; branch rows show the colored branch, current branch and tag icons; tree arrows,
     folders and the search magnifier are in the text color, in a light and a dark theme.

**Korean, git operations**

238. On a Korean computer the new screens read in Korean: the commit menu (`현재 브랜치를
     여기로 재설정…`, `여기부터 대화식으로 리베이스…`, `여기까지의 내용을 모두 푸시…`), the
     Commit panel's `커밋` and `스태시`, the `충돌` dialog, the `VCS 작업` popup and the
     widget's `⚠ main 병합 중`.

**History edits through Smart, and the rest** (`feature` with three unpushed commits and
a changed, staged tracked file)

239. With that change, run each of Edit Commit Message… on an older commit, Drop Commits,
     Squash Commits…, Interactively Rebase from Here…, Extract Selected Changes to
     Separate Commit… and Drop Selected Changes: each opens `Git Rebase Problem` listing
     the file; `Smart Rebase` rewrites the history, the change comes back staged, and the
     edit's own notification shows (`Dropped 1 commit` and so on). When it stops on a
     conflict, `Local changes are kept in the stash` shows and the Conflicts dialog opens.
240. With the same change, Fixup… and Squash Into… don't open the Smart dialog: they
     commit the checked change into the target.
241. With a local change in the way, Cherry-Pick a commit `main` already has through Smart
     Cherry-Pick: `Nothing to cherry-pick` shows; Revert Commit through Smart Revert:
     `Revert successful` with the hash and subject.
242. Commit details toolbar → View Options: `Group By: Directory` is checked; uncheck it:
     the files are a flat list with their folders dim; another Log panel follows, and after
     restarting Herdr it stays off.
243. VCS widget popup → a branch: the menu opens beside the row clicked, and holds `Compare
     with '<current>'` and `Show Diff with Working Tree`, each opening its tab.
244. `cmd-shift-v` → New Worktree… opens the New Worktree dialog from the Commit panel and
     from the Log panel alike. Branches… opens the VCS widget popup from both too; with
     only the Log panel showing, Push… is there and Rollback… isn't. `cmd-shift-n` opens the
     same dialog at once, on the focused space's repository with its current branch as Source
     branch, one dialog whichever panels show; with the Files panel alone it does nothing.
     Click into a space of another repository and press `cmd-shift-n` at once, with only the
     Commit panel showing: the dialog is for that repository or doesn't open, never for the
     one left.

**Patches and remotes** (a practice repository with a remote, local changes to `a.txt`
and `b.txt` and a new file `c.txt`)

245. Check `a.txt` alone in the Commit panel, type a message, then `cmd-shift-v` → Patch ▸ →
     Create Patch…: `Create Patch` shows the changes with only `a.txt` checked, the
     message box holds the draft, and the counts read `1 modified`. Create Patch… closes
     it and opens Patch File Settings offering `<branch>__<message's first line>.patch`;
     To file writes a patch with `a.txt` only, To clipboard puts it on the clipboard.
     `git status` and the staging are as before.
246. With only the Log panel showing, Create Patch… has every changed file checked.
247. Patch ▸ → Apply Patch…: type that patch's path; within about half a second its files
     show (`modified`); 📁 shows only in a space on this computer. Uncheck nothing and
     press OK: `a.txt` changes and nothing is staged. A patch of two files with one
     unchecked changes only the checked one.
248. Patch ▸ → Apply Patch from Clipboard… with the patch on the clipboard: its files show
     at once. With plain text on the clipboard: `This is not a patch.` and OK is off.
249. Apply a patch that doesn't fit the file but merges: the notification `Patch applied
     with a 3-way merge. Its files are staged.` One that conflicts: the Conflicts dialog
     opens with the file.
250. `cmd-shift-v` → Manage Remotes…: `Git Remotes` lists Name │ URL with `origin`; the
     toolbar has + (Add), the bin (Remove) and the gear (Edit), and OK. A remote whose URL
     is `https://person:secret@host/r.git` or `https://host/r.git?private_token=secret`
     shows as `https://***@host/r.git` or `…?private_token=***`; Edit on it shows the URL
     whole in its URL box.
251. Press +: an empty `Define Remote` with the name box focused; enter `second` and a URL
     with Fetch from the remote checked: `second` is in the table and its remote branches
     are in the Branch tree. The same name again shows git's words; with the name or URL
     empty, OK is off.
252. Double-click `second` (or the gear): `Define Remote` with its name and URL; change the
     URL: `git remote -v` shows it. The bin: `Remove the remote second? …`; Remove takes
     it and its remote branches out, and the table reads again.

**Widget, menus, dialogs** (macOS, a branch `a-rather-long-branch-name-for-the-widget`)

253. The VCS widget sits right after the Changes button with no empty space before the Git
     button. Check out the long branch, then `main`: the block widens and narrows with
     the name, and the long name is cut. With an operation in progress (≫ ■) it still
     fits.
254. Click the widget: the popup opens 2px below it without covering it, inside the
     window.
255. In the popup, branch rows have ›. Click one, right-click it, or press Enter or →: the
     popup stays open and the branch's menu shows beside the row (on the popup's left);
     an item runs when pressed; ← and Esc close the menu and leave the popup open, also
     when the menu was opened with the mouse. Type a name and press ↓: the first matching
     branch is highlighted, not a group's head. On the current branch,
     `Tracked Branch 'origin/main'` turns the menu into `origin/main`'s menu in place.
256. Mark a branch as a favorite: in the popup's Local and Remote groups ★ branches come
     first, then the current branch, then by name; the Branch tree keeps the current
     branch first.
257. Update Project, Pull, Push and Fetch each show the Progress bar at the bottom of the
     Commit panel and of the Log panel, with the operation's name and a sliding bar; with
     the Stash tab showing too; it goes away when the write ends.
258. Right-click the long branch in the Branch tree, and open its menu in the widget popup:
     every item reads to its end, and a branch name longer than 30 characters loses its
     middle (`Rebase 'main' onto 'a-rather-long-b…for-the-widget'`).
259. Open New Branch…, New Tag…, Git Reset and Update Project: each card is as tall as
     what it holds, with rounded corners, a line and a shadow, and no empty space under
     the buttons; the Conflicts, Push, Rollback and Restore dialogs fill their height as
     before. In Korean too.

**Conflicts, Smart and the rest** (the conflict repository of 142)

260. While `a.txt` is in conflict, edit it by hand and press Accept in the Conflicts
     dialog: `Overwrite Changes` is a small card over the dialog with the dialog dim
     behind it; Esc, Enter and Cancel work on it, and Esc closes only the card.
261. Resolve Manually, then edit `a.txt` in a terminal and press Apply Changes (or Save and
     Close): a question says the file was changed on disk, with Overwrite. Edit it by
     hand before opening and press Accept Left: the overwrite question shows first.
     In Resolve Manually, take one side with » and close with ×: no question, `a.txt`
     now holds that result and is still in conflict (`git status` shows it unmerged, the
     staging unchanged); Resolve Manually again shows that result. Close without changing
     anything: the file is untouched.
262. With two simple conflicts, one of them edited by hand, press Resolve All Simple
     Conflicts: the edited file stays as you left it and the bottom reads `1 file edited
     by hand was left as it is.` A file at the repository's top shows no folder beside
     it. The dialog's bottom Close closes it.
263. On `main`, with a commit that changed line 1 of `a.txt` (`feature` has another line
     1), change line 3 and stage it, then Smart Checkout `feature`: a warning `Local
     changes came back unstaged` shows and the change is there, unstaged.
264. Hover a stash row, the Branch tree's ⋮ and the Log toolbar's ⋯ until the tooltip
     shows, then open the menu: no tooltip covers the first item; after the menu closes,
     hovering shows the tooltip again.
265. Update Project with Merge on `main` behind `origin/main`: the merge commit reads
     `Merge remote-tracking branch 'origin/main'`; on another branch it ends with
     ` into <branch>`.
266. In Rebasing Commits, Reword a commit and press ⌘↩ in its new message box: the row
     reads Reword and the message changes. ⌘↩ inside Edit Commit Message, Squashed Commit
     Message and Extract Selected Changes confirms them too. In all four the message box
     has the keyboard as soon as it shows: typing goes into it without a click. Rebasing
     Commits itself takes its keys (↑ ↓, P, R, D) right after it opens from the menu.
267. In Commit details, right-click a file the commit added → Show Changes to Parents: the
     whole file shows as added. On a merge commit's file: one tab per parent, each named
     `<file> (<parent's 8-char hash>)`; with either tab focused, the Branch tree, the
     Commit panel and the VCS widget show that repository, and both tabs' panes are
     under `git-tools.tabs`.
268. In a space whose terminal has `cd`'d into another repository, Pull and look at the
     `Update Info` tab: the Branch tree, the Commit panel and the VCS widget show that
     repository while the tab has the focus; click the terminal: they follow it. The
     same with a Diff tab, a Diff kept beside a pane, a Compare tab, History up to, and
     Show Repository at Revision.
     The app home's `shared.json` has the tab's pane under `git-tools.tabs`; after the tab
     closes, its entry goes once another Workbench tab or pane opens. Keep two files' Diffs
     beside one terminal, quit the app and start it again: with either Diff focused, the
     panels show that Diff's repository, and `git-tools.tabs` still has both panes.
269. With an untracked file at a path an older commit has, Hard Reset to that commit:
     Restore Rolled-Back Changes… lists `Reset` with that file; move HEAD back and Restore
     brings the file back.
270. Set the remote's URL to `https://user:secret@host/repo.git` and Fetch: the Git console
     shows `https://***@host/repo.git` in the command and the output. Set it to
     `https://host/repo.git?private_token=secret` and Fetch, then Push: the console, the
     error strip and the Push dialog's target line show `?private_token=***`.
271. Commit a message whose second line starts with `#` (also with `git config
     commit.cleanup strip`): the line is in the commit. With `merge.autoStash` and
     `rebase.autoStash` set, a merge or rebase blocked by a local change opens the Smart
     dialog and leaves no stash of git's own.
272. In Commit details of an older commit, stage a change to one of its files and pick
     Revert Selected Changes on it: the error strip says `Staged changes to <file> would go
     into the revert commit: unstage or commit them first.`, and nothing changes.
273. With a repository's terminal focused, switch to another layout and back
     (`herdr-app do layout.switch '{"name":"main"}'`, then `'{"name":"workbench"}'`): the Log
     panel, the Commit panel and the VCS widget fill in within about 2 s, three times in a row.
     With Files picked in the right panel, do the same round trip: the focused repository's
     tree fills in without another click.
274. With the Log panel shown, move the focused tab to a repository the panel hasn't shown
     (`cd` there): by the next frame it shows the three columns with their skeletons and
     none of the folder left's commits, and the columns don't move when the commits come.
     At 600px inside the card, with the Branch tree shown, Hide is whole while the panel
     looks and once it has found the repository, the widget on a long branch name
     included. A `cd` into a submodule's folder ends on the submodule's commits, and its
     write buttons write there. In the round trip of 273 the panel shows the three columns
     from its first frame. On a folder outside any repository it ends on the toolbar and
     the notice. Pick a commit, then a tab of the same space on another folder of the same
     repository: the first time there the columns' skeletons show until the search answers,
     then the same rows with that commit picked and its Commit details; back, and between
     the two from then on, nothing on the panel changes. To a tab outside any repository and
     back: the commit is picked again from the first frame back, its subject and author in
     Commit details at once and its files a moment later.

**Git panel**

275. Show the Git panel (Git button): `Git`, `Log` underlined and `Console` above the
     Log panel, Hide at the right; the Log panel's toolbar has no Hide of its own. Press
     `Console`: the console shows at once, underlined; press `Log`: the Log panel is back
     at once as it was (no skeleton, the same commit picked and the list where it was).
276. With `Console` in front, commit from a terminal in the repository the Log panel
     shows and wait 15 s: the Log panel stops its checks meanwhile, as with the panel
     hidden (no `for-each-ref` in a `ps` loop); press `Log`: the new commit shows within a
     second, after one check.
277. Hide the panel with its Hide, `cmd-shift-g` and the Git button: each hides and shows
     it whole, with the tab in front as it was. Show Git Log (`cmd-shift-v`) shows it with
     `Log` in front; Git Console there and View in Console on a failure with `Console` in
     front, at the end. Switch to `main` and back: the tab in front and the height stay.
278. In the console, Clear All: the lines go, `Cleared. Commands run from now on show
     here.`; a commit's commands then show alone under a day row. A `Console` space tab
     opened in another layout still shows the older lines; View in Console on an earlier
     failure shows the whole log again, at its end, and that space tab doesn't move.
279. Over a `workbench` layout from before the Git panel (`git-log` a block), the Log
     panel shows and hides as before, its own Hide included, and Git Console opens a
     `Console` space tab. `node install.mjs` makes it the Git panel with the height and
     shown state kept.
280. In the console, Soft-Wrap: the button shows selected and a line longer than the list
     goes on in the rows under it (a command's under its text, an output's at its indent),
     no row's end hidden, Hangul lines and a commit subject with a few emoji (`✅ ☕ ⭐`)
     included; a row full of emoji may lose its end (README's known limits). Narrow the panel: the rows cut again and
     the top row stays at the top. Another space's console follows, and after a Herdr
     restart it is still on. Off, each line is one row again. With a full log (512 KiB,
     a quarter of its lines Hangul), turning it and narrowing the panel land within a second,
     and no "This view could not be re-rendered" strip shows.
281. In a Log tab in a pane beside a shell, narrow the Commit list to about 400px, in
     English and in Korean: the filter row holds the search box and ⋯, nothing cut. Widen
     it step by step: Branch, User, Date and Path come back into the row in that order,
     and ⋯ goes once all four fit. At about 300px with a Path filter set, the search box
     shows a few letters of its placeholder, its toggles are in ⋯'s popup and nothing is
     drawn over ⋯ or Clear all filters; at about 280px Clear all filters is in ⋯'s popup too.
     Press ⋯, then Date in its popup: Date's popup opens under it with ⋯'s still open.
     Press in its first date box and type: the letters land there and both stay open. Pick
     `Last 7 days`: both close, ⋯ is lit and its tooltip says `Date: Last 7 days`. Open ⋯
     and Date again and press Date's `x`: the filter clears, Date's popup closes and ⋯'s
     stays open. Open Date again and press outside both: both close. Narrow the Herdr
     window until ⋯'s popup can't hold its buttons, values set, in one row: they wrap, every
     `x` in reach. Where the Log panel's toolbar has the VCS widget, on `main`, the four
     stay in a Commit list about 780px wide.
282. In the Log panel, click one commit after another, then hold ↓ through the list:
     Commit details never shows its skeleton or a blank tree between two commits whose
     files come at once, and the message under the tree doesn't jump. With a commit's
     files shown, click another and at once click a file row or press ↓ in the tree:
     nothing happens until the new commit's files are in.

**File popup and Revision file tab** (the Files panel's practice repository)

283. With no editor pane in the focused pane's tab, press a file, then double-click another:
     one File popup each time, and the double-click's popup stays open. Esc, `×` and a click
     beside it close it. With a popup open, double-click another file: the first click
     closes the popup, the second opens the other file's. Type in the search box, Enter,
     then Esc: the popup closes and typing goes on in the box.
284. In a File popup, Keep Beside: an editor pane right of the pane that had the focus, the
     file in a kept tab, and the popup gone. Open in New Tab does the same in a tab. With
     the focus on a layout block's terminal there is no Keep Beside.
285. A changed file's File popup → Show Diff: its Diff popup takes the File popup's place,
     and its Keep Beside opens beside the same pane. A clean file's File popup left open:
     change the file from a terminal, Show Diff comes; commit it, Show Diff goes.
286. Cmd-click (Ctrl-click on Windows and Linux) a file in the tree and in the search
     results: a kept tab in an editor pane beside the focused pane at once, no popup;
     Cmd-click a folder folds it. With the focus on no pane, a Cmd-click opens the popup (no
     Keep Beside). The row menu's Open in Right Split and Open in New Tab open the same; Open in
     Right Split isn't listed with the focus on no pane.
287. With that editor pane in the focused pane's tab, press a file: it opens in the preview
     tab (its name dimmer, in italics); press another: it takes the same tab. Double-click a file:
     its tab stays (upright name, in `foreground` while shown).
288. Commit details → Open Repository Version: a tab titled with the file's name and the
     short hash, read only, the hash in its header, no Open in Editor.
289. Open a Revision file tab of a file on disk by hand (`herdr-app do tab.new` with the
     mod's props `{"view":"compare-file","root":"<repo>","path":"a.txt","rev":null}`): `Read
     only` and `Open in Editor` in its header, nothing can be typed. Change the file from a
     terminal: the tab shows it within about 2 s.
290. In that tab, Open in Editor: a new tab with an editor pane, the file in a kept tab,
     editable.
291. `chmod 000` that file: the tab shows `This file can't be read`; `chmod 644`: the text
     is back within 10 s.
292. Delete that file from a terminal: the tab shows `This file is no longer available`.
293. A Revision file tab of a file over 400,000 characters: code rows with `Showing the first
     … of this file`.
294. Close a Revision file tab: it closes without a question.

**Peek** (an agent whose sub-agent works in another repository, a worktree)

295. Click the sub-agent in the sidebar: the peek opens, and the Log panel, the Commit panel, the
     Files panel and the VCS widget under it go on showing the repository they showed
     (no skeleton, the widget's branch unchanged). Commit in that first repository from
     outside Herdr (another terminal app), then close the peek with ✕: within about 1 s the new commit is in
     the Log panel and the Commit panel, without Refresh.

**File menus** (the Files panel's practice repository, in a macOS window on this computer)

296. Right-click the space below the rows: `New File…`, `New Directory…`, a line, `Copy
     Path`, `Paste`, a line, `Reveal in Finder`. Copy Path puts the panel's folder on the
     clipboard; right-clicked again, the menu has `Paste` off, as the clipboard holds text.
297. Right-click a folder row → New File…: `New File` with an empty `Name`. Type `n.txt`,
     OK: the dialog closes, the folder opens and `n.txt` is selected in it, `A`. New File… on
     that folder again with `n.txt`: `'n.txt' already exists.` under the field in `ansi1`, the
     dialog stays and the file is unchanged. `a/b`: `This name can't be used.` Esc closes it
     with nothing made. New Directory… `d` makes and selects a folder the same way.
298. Rename… on `n.txt`: `Rename` with `n.txt`, `n` selected. `m.txt`: the row is renamed
     and selected. Rename… to `M.txt`: renamed. Rename… to the name of a file beside it: `'<name>'
     already exists.`, both files unchanged.
299. Duplicate… on `M.txt`: `Duplicate` with `M 2.txt`, `M 2` selected; OK makes the copy beside
     it and selects it. Duplicate… on the folder `d` holding a file: `d 2` with that file inside.
300. Move to Trash… on `M 2.txt`: `Move to Trash`, `Move 'M 2.txt' to the Trash?`, Cancel
     and Move to Trash. Cancel, then Esc: nothing moves. Again, picking the item with the keys
     and holding Enter down: the dialog stays. Enter once more: the dialog closes, the row
     goes and the file is in Finder's Trash. On the folder `d 2` the dialog adds `The directory and
     everything in it go to the Trash.` A file in a folder made `chmod 500`: the dialog stays
     with `No permission.` and the file stays; `chmod 755` afterwards. A file deleted from a
     terminal while its dialog is open: `The file is no longer there.`
301. Show History on a tracked file: the Git panel shows the Log tab, its Path filter set to
     the file's path from the repository root and the list to that file's commits. With the Log
     panel on another repository: the notification `The Log panel is showing another
     repository` and the filter unchanged.
302. Open in Associated Application on a file: it opens in its default app.
303. In a space on another machine: New File…, Rename… and Duplicate… make and rename the
     entries on that machine (`ls` there shows them) and the panel selects them at once.
304. Copy on a file row, then Paste on its folder row: `<name> 2.<ext>` is made there and
     selected. Paste below the rows copies it into the panel's folder. In a Finder window of
     another folder, cmd-V: the file is copied there, the original stays. In Finder, select two
     files and cmd-C, then right-click a folder row: `Paste` turns on within a moment; picking
     it copies both and selects the first. Copy a folder, then Paste on a folder inside it,
     once with a folder named in Korean (`폴더`, Paste on `폴더/하위`):
     the notification `A directory can't be pasted into itself.` and nothing is made. No
     macOS permission prompt comes at any step. In a space on another machine, and in a Linux
     window, the menus have no Copy or Paste.

### Editor pane, path picker, file popup and link handler

Each step is one check, done by hand in the app; nothing drives the Herdr window. The
words on screen and the command output are as a Korean screen shows them (macOS's first
preferred language Korean); steps 42 and 43 check English. These steps are on a Mac.

### Editor pane: install and cmd-click on this Mac

Set up: Herdr 0.1.19 or newer, and `node install.mjs` run (it switches to its own personal
layout, `workbench`). Have an agent's conversation
in Herdr print the paths of a markdown file, a code file and an image, as an absolute
path, a relative path, a path with a line number (`app.ts:12`), a `~/` path and a path in
code formatting. Have it also print, each followed by a space or the end of the line, the
absolute paths of a `.diff` file and a `.pdf` file, `/tmp/workbench-nope.md` (no such file), the markdown
file's absolute path with `를` stuck to its end, the same path with ` 를` after a space,
the same path with `-v2` stuck to its end,
its relative path with ` 파일.` after a space, and a bare file name, `RECIPE.md`.

1. `node install.mjs` prints `herdr-app check`'s pass for both mods,
   `mods/workbench: N files updated, M already the same.` and the same for
   `mods/workbench-commit`, `Layout workbench is shown. …`, under `Shortcut keys (…):` the line
   `cmd-o → "mod.open:workbench" (global)` (or the same ending in `: already there.`, or
   why it was left), and `Installed.`. Where the router app of an older version is still in
   `~/Applications`, it also prints the note naming its `--restore` command.
2. `herdr-app status` names the layout in use (`workbench`), and that layout's file under
   `~/.config/herdr-app/layouts/` has `"workbench"` in its root `"link_handlers"` (Herdr
   adds it the first time it sees the mod on that layout).
3. With no editor pane in the tab, cmd-click the markdown path: no pane is added, and a
   file popup shows the document rendered, the file name and folder in its header. Press
   Esc and do the same for the relative path, the line-number path (its rows start at that line, marked), the
   `~/` path and the code-formatted path. On the last popup click `옆에 두기`: a pane
   appears to the right of the clicked conversation with that file, and the popup is gone.
4. Cmd-click the code path with the viewer showing: the pane count stays, the content
   becomes the code with line numbers and syntax colors, in an editor you can type in (step
   18). `←` appears; clicking it shows the markdown again, and `←` is gone.
5. Cmd-click the image path: the picture shows in the same viewer, no wider than the pane,
   and shrinks as the pane is narrowed. A `.txt`, `.log` or `.csv` file shows as code
   without colors, and so does the `.diff` file, whose extension is outside the list.
6. In another tab without a viewer, cmd-click a path: a file popup shows it, and that
   tab's pane count stays. Esc.
7. Clicks that pass, with the viewer showing. The `.pdf` path opens in its default app, and
   the viewer does not change. `/tmp/workbench-nope.md`: no editor pane opens or changes,
   and a `파일이 없습니다` notification shows that path. The markdown file's absolute path
   with `-v2` stuck to its end: `경로로 읽지 못했습니다` with that word.
   The path with `를` stuck to it opens in the viewer, and so do the same path with ` 를`
   after a space and the relative path with ` 파일.`.
   `RECIPE.md` alone: no editor pane or popup opens or changes; Herdr shows the file in its
   own file preview.
8. With a file showing, change it on disk: the content updates without a click. Delete it:
   `이 파일이 없어졌습니다.` Put it back: the content returns.
9. In a markdown document, click a link to another markdown file (relative link): it opens
   in the same viewer and `←` returns. An `https` link opens in the browser. A link to a
   local non-markdown file only shows it in Finder.
10. The `렌더링 | 원문` switch shows for a drawn markdown document (and an svg, step 27)
    only, never on a notice state (an empty markdown or svg rendering keeps it with its
    notice text, step 19), and its other cell flips the view. `연결된 애플리케이션에서 열기` opens the
    file in the app Finder opens it with, and the editor pane does not change.
    `Finder에서 표시` opens a Finder window with the file selected. Narrow the pane: name
    and folder are cut short, the switch and the three buttons stay. Narrower still, the
    buttons go whole from the right end, `Finder에서 표시` first, none drawn over another.
11. Open, one at a time: a text file over 1 MB with a listed extension, an image over
    20 MB, an empty `.png`, a file with mode 000, and a text file renamed to `.png`. Each
    shows its notice (`너무 커서 열 수 없습니다.` for the two large ones,
    `이 파일은 비어 있습니다.`, `이 파일을 읽을 수 없습니다.`,
    `열 수 없는 종류의 파일입니다.`) with `연결된 애플리케이션에서 열기` and `Finder에서 표시`
    working and no `새 탭으로 열기`, and `herdr-app status` reports no mod error. An empty
    markdown, svg or code file opens in its view instead; step 19 checks it.
12. `herdr-app do pane.split --direction right --mod workbench --props '{"file":"/etc/hosts"}'`
    shows `열 수 없는 종류의 파일입니다.` with `연결된 애플리케이션에서 열기` and
    `Finder에서 표시`.
13. In Finder, open one of the markdown files: it opens in its default app, and no side
    viewer opens or changes.
14. `bun tools/check.mjs` (or `bun run check`, which runs the lint first) passes every test
    file and prints `PASS` for `herdr-app check mods/workbench`,
    `herdr-app check mods/workbench-commit` and `render budget`, and exits 0: the
    viewer's column and the largest chunk of a 67 KB document each draw in at most 25 ms.

### Editor pane: editing, cards, tabs and language

Set up. From the repository root, in a terminal:

```sh
mkdir -p ~/workbench-check
cp docs/samples/markdown-sample.md mods/workbench/main.js ~/workbench-check/
printf '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" fill="steelblue"/></svg>\n' > ~/workbench-check/box.svg
gzip -c ~/workbench-check/box.svg > ~/workbench-check/box.svgz
printf '<!doctype html>\n<p>hello</p>\n' > ~/workbench-check/page.html
cp docs/samples/markdown-sample.md ~/workbench-conflict.md
```

The samples in the repository (`docs/samples/markdown-sample.md`,
`docs/samples/code-sample.md`) are only read; every step that writes uses the copies.
`~/workbench-conflict.md` sits directly in the home folder on purpose: such a file is
not watched, only checked every 15 seconds, which leaves time to act before the viewer
notices a change. Have the agent's conversation print the absolute paths of all of these,
each followed by a space or the end of the line. Keep a terminal open for the shell steps.

15. Open `~/workbench-check/markdown-sample.md`, click `원문`. The source has line numbers
    and the long paragraph on line 3 wraps to the pane. Headings, bold text and list markers
    are colored and bold, inline code and quotes have their own colors. Type a word: `편집됨` and `저장`
    appear. Delete the word again: both go.
16. Type a word and press cmd+S: both go, and
    `grep <word> ~/workbench-check/markdown-sample.md` finds it. Type another and click
    `저장`: the same. Press cmd+S with nothing changed: nothing happens, and `stat -f %m` on
    the file prints the same time before and after.
17. In the source change the `## 목록` heading, then click `렌더링`: the rendering shows the
    new heading, `편집됨` stays, and `grep` finds the old heading in the file. Press
    cmd+S while the rendering shows: the file now has the new heading.
18. Open `~/workbench-check/main.js`. Type in it: it changes and `편집됨` appears. Line 38
    is longer than the pane and does not wrap (scroll sideways to its end); there are line
    numbers. Save with cmd+S.
19. Try to type into the markdown rendering, a `.png` picture, a code block card and a notice
    (an empty picture, made with `: > ~/workbench-check/empty.png`): nothing changes and
    no `편집됨` appears. Then make `: > ~/workbench-check/empty.md`,
    `: > ~/workbench-check/empty.svg` and `: > ~/workbench-check/empty.js` and open
    each. The markdown shows its folder and name at the top, `이 파일은 비어 있습니다.`
    under them, and the `렌더링 | 원문` switch; in `원문` type a heading, switch back to
    `렌더링` to see it drawn, press cmd+S, and `cat` shows it in the file. The svg shows the
    same notice and switch; in `원문` (xml colors) type
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18" fill="tomato"/></svg>`,
    switch to `렌더링` to see the circle, and save with cmd+S. The `.js` opens as an empty
    code view with no notice; type and save the same way.
20. Edit `~/workbench-check/main.js` without saving. Cmd-click
    `~/workbench-check/markdown-sample.md`, then `←`: the edit and `편집됨` are back. Do
    it again through a link in the markdown rendering instead of a cmd-click. Then close the
    pane: nothing asks. Cmd-click `~/workbench-check/main.js` again: a file popup shows
    the disk text, no `편집됨`. Click `옆에 두기` to have an editor pane again.
21. With nothing unsaved in `~/workbench-check/markdown-sample.md`, run
    `echo '밖에서 더한 줄' >> ~/workbench-check/markdown-sample.md`: the view reloads by
    itself. Now edit it without saving and run the same `echo` again: the content is not
    replaced, the header's `편집됨` turns into `외부에서 바뀌었습니다` in red, `저장` gives way
    to `다시 읽기` and `덮어쓰기`, there is no bar under the header, and you can keep typing.
    Click `다시 읽기`: the disk text shows, with the new line, and the status is gone.
22. Edit again, `echo` again, and click `덮어쓰기`: the status and its buttons go, and
    `tail -3 ~/workbench-check/markdown-sample.md` shows your text without the last
    `echo`'s line.
23. Open `~/workbench-conflict.md`, click `원문`, type a word. Run
    `echo '밖에서 더한 줄' >> ~/workbench-conflict.md` and press cmd+S within a few
    seconds: the status says `외부에서 바뀌었습니다`, and `tail -2 ~/workbench-conflict.md`
    shows the `echo`'s line and not your word. (If it said so before cmd+S, the 15-second
    check got there first: discard and try again.)
24. No permission: edit `~/workbench-check/main.js`, run `chmod 555 ~/workbench-check`
    (or a read-only file alone, `chmod 444 ~/workbench-check/main.js`), press cmd+S: the
    status says `쓰기 권한이 없습니다` in red, `저장` stays, and the edit stays. Cmd-click
    another file's path, then `←`: the status still says why. `chmod 755
    ~/workbench-check`, cmd+S: saved, the status goes.
25. Deleted: edit `~/workbench-check/main.js`, then
    `mv ~/workbench-check/main.js ~/workbench-check/main.js.bak`: the status says
    `파일이 지워졌습니다` and the edit stays; cmd+S says the same and writes nothing. `mv` it
    back: the status is `편집됨` again, the edit is still there. Then, with the edit unsaved,
    cmd-click `~/workbench-check/markdown-sample.md`, run the same `mv` and press `←`:
    `main.js` comes back in its editor with the edit and `파일이 지워졌습니다`, not the
    `이 파일이 없어졌습니다.` notice. `mv` it back.
26. Too large: `head -c 1100000 /dev/zero | tr '\0' a | pbcopy`, paste it into the source of
    `~/workbench-check/markdown-sample.md`, press cmd+S: the status says `너무 커서 저장할
    수 없습니다`, the file is unchanged, the edit stays. Narrow the pane until the name and
    folder are gone and the status is cut: the buttons stay whole, and hovering the status
    shows all of it. Narrower still, the buttons go whole from the right end and `저장`
    goes last, never drawn over the switch. Undo the paste (cmd+Z, or select it and delete): the status goes. After
    steps 24–26, `herdr-app status` reports no mod error.
27. svg: open `~/workbench-check/box.svg`: a blue box, and the header has `렌더링 | 원문`.
    Click `원문`: the source in `xml` colors, wrapped. Change `steelblue` to `tomato`, click
    `렌더링`: a red box, while `grep steelblue ~/workbench-check/box.svg` still finds it.
    cmd+S: `grep tomato` finds it. Open `~/workbench-check/box.svgz`: a picture with no
    switch.
28. Header: on the markdown and the svg the switch reads `렌더링 | 원문`, the cell shown is
    filled, and cmd+E does nothing.
29. Open `docs/samples/markdown-sample.md` (the repository's copy): the
    document fills the pane's width, body at 13pt, with the folder (dimmed) and the file
    name at the top. Headings in four sizes (the `####` one body size, bold), no underline;
    filled dots, hollow dots one level in, numbers, two checkboxes, and the three lists
    drawn apart; the table as wide as its content, its header bold, lines between rows only,
    `가운데` centered and `오른쪽` right-aligned; a thick rule; the quote with a bar and dim
    text; the footnote as a superscript `1` and a list at the end. Bold, italic,
    strikethrough and inline code show. The `같은 폴더의 문서 링크` link opens
    `code-sample.md` in the viewer, `웹 링크` opens the browser. Also open `README.md`.
30. In the same document the picture under `본문 이미지` shows, centered, no taller than 420
    and no wider than the pane; narrow the pane and it shrinks. In
    `~/workbench-check/markdown-sample.md` (whose relative path leads nowhere) the same
    spot reads `그림을 읽지 못했습니다: ../../preview.png`.
31. Open `docs/samples/code-sample.md`. Labels: `Shell` for `sh`, `bash`
    and the block without a language, `JavaScript`, `TypeScript`, `Python`, `Rust`, `JSON`,
    `Markdown`, and `Code` for `diff`. Syntax colors show, the `Markdown` card's heading
    included. Click a copy button: it becomes a check mark
    for a moment, and `pbpaste` gives the whole block. The `긴 줄` command wraps inside its
    card; the one-line `git status --short` card has no scrollbar; the wheel over any card
    scrolls the document. Click into a card and drag: no cursor, nothing selected, typing
    changes nothing. The card under `1.` starts at the item's text; the card in the quote is
    inside its bar. On a dark theme the cards fade downward; switch Herdr to a light theme:
    flat cards (within 15 seconds).
32. Still in the code sample beside a conversation: `>_` is on the `Shell` cards only. Note
    `pbpaste | shasum`. Click `>_` on `git status --short`: a shell pane opens below the
    viewer, with `git status --short` in its input line, not run, and no other line on its
    screen; its prompt is in the conversation terminal's folder; `pbpaste | shasum` is
    unchanged. Clear the line with ctrl+C, here and in the steps below: ctrl+U clears only
    one line of a command that spans several, and the next Enter runs the rest. Click `>_`
    on the first `Shell` card: the command goes into the same pane, no new one.
33. Busy shell, shown for real: in that shell pane clear the line (ctrl+C) and run
    `sleep 30`. While it runs, click `>_`: the notification's title `터미널에 넣지 않았습니다`
    and its body
    `셸에서 다른 프로그램(sleep)이 실행 중입니다. 끝난 뒤 다시 누르세요.` show whole (the
    body scrolls when it doesn't fit). Nothing is typed. When `sleep` ends,
    click `>_` again: the command goes into the same pane.
34. In that shell clear the line, type `echo draft` without Enter, click `>_`: the input
    line holds the command; clear it (ctrl+C): nothing runs and `echo draft` comes back at
    the next prompt. Clear the line, run ` bindkey -v` and do the same: the draft is not run
    and comes back. Clear the line, run `exec zsh` and click `>_`: the command goes in and
    no other line is left on the screen.
    Clear the line, run `exec zsh` again and click `>_`: a notification
    `터미널에 넣지 못했습니다` comes and the input line may hold `;7~`; clear it and click `>_`
    again: the command goes in.
35. In the editor pane showing `~/workbench-check/markdown-sample.md`, click
    `새 탭으로 열기`: a new tab right after the current one, named `markdown-sample.md`,
    holding only an editor pane, and it is shown; there is no `←`. Go back and click it
    again: a second tab.
36. In an editor pane in its own tab of `docs/samples/markdown-sample.md`, click `같은 폴더의 문서 링크`: the
    tab is renamed `code-sample.md`; `←` names it `markdown-sample.md` again.
37. Edit `~/workbench-check/markdown-sample.md` in the editor pane beside the conversation
    without saving, click `새 탭으로 열기`: the new tab shows the edit and `편집됨`; the
    viewer left behind shows the disk text without it.
    `ls ~/.config/herdr-app/data/workbench/` shows no `handoff-*.json` left. Save or
    discard in the tab.
38. In an editor pane in its own tab of `docs/samples/code-sample.md`, click `>_` on a `Shell` card: the
    shell opens below in `docs/samples`. In it run `echo ~/workbench-check/main.js` and
    cmd-click the printed path: it opens in the editor pane in its own tab, the tab is renamed `main.js`,
    and the tab still has two panes.
39. Checkboxes in `~/workbench-check/markdown-sample.md`, rendered, with nothing unsaved:
    click `남은 할 일`: it checks, no `편집됨` stays, and `grep -n '할 일'` shows `- [x] 남은
    할 일`. Click it again: back to `[ ]`. Then edit the source without saving, return to
    `렌더링` and click the box: `편집됨` stays and the file is unchanged until cmd+S.
40. Checkbox against an outside change: open `~/workbench-conflict.md` rendered, with
    nothing unsaved (discard what step 23 left). Run
    `echo '밖에서 더한 줄' >> ~/workbench-conflict.md` and click `남은 할 일` within a few
    seconds: the status says `외부에서 바뀌었습니다` and
    `grep -n '할 일' ~/workbench-conflict.md` still shows `- [ ] 남은 할 일`. Both buttons
    work as in steps 21–22.
41. `html`: cmd-click `~/workbench-check/page.html`: the code view with `html` colors;
    edit and cmd+S save it. From Finder it still opens in the browser.
42. English screen. With an editor pane showing `~/workbench-check/markdown-sample.md`,
    open System Settings → General → Language & Region and put English first under
    Preferred Languages; `defaults read -g AppleLanguages` now prints an English tag first.
    The viewer stays Korean. Cmd-click `~/workbench-check/main.js` in a tab without a
    viewer: the file popup it opens and the editor pane already open are both English
    within a few seconds. Esc, then, in the editor pane:
    - the markdown's switch reads `Rendered | Source`, and the tooltips read
      `Open in New Tab`, `Open in Associated Application` and `Reveal in Finder`;
    - type in the source: `Edited` and `Save` (tooltip `Save (⌘S)`). Run step 21's `echo`:
      `Changed on disk` with `Reload` and `Overwrite`. Narrow the pane: the name and folder
      are cut first and the buttons stay whole. Click `Reload`;
    - the picture under `본문 이미지` reads `Couldn't read image: ../../preview.png`;
    - `: > ~/workbench-check/empty-en.md` and open it: `This file is empty.`.
      `herdr-app do pane.split --direction right --mod workbench --props '{"file":"/etc/hosts"}'`
      shows `Can't open this kind of file.`;
    - in `docs/samples/code-sample.md` the card labels are still `Shell`, `JavaScript` and
      so on. Run `sleep 30` in the shell pane and click `>_`: the notification's title
      `Not inserted into the terminal` and its body
      `Another program (sleep) is running in the shell. Press again when it ends.` show
      whole (the body scrolls when it doesn't fit).
43. Korean again. Put Korean first again and open a new viewer: every viewer turns Korean,
    with the words quoted in the steps above. Quit Herdr and open it again: the viewers
    come back in Korean (a moment of English first is the gap in Watch out).
44. `herdr-app status` reports no mod error after steps 1–43.

### Editor pane: the path picker and remote spaces

Steps 45–50 are in a space on this Mac, with the setup above. Steps 51–63 are done twice:
in a space on a Linux machine and in a space on another Mac, each a machine connected to
Herdr (`hc machine ls` names them). A Windows machine is not checked here; its notice is
covered by the tests only.

45. `grep -n cmd-o ~/.config/herdr-app/keys.json` shows `"cmd-o": "mod.open:workbench"`
    inside `global`. Note `shasum ~/.config/herdr-app/keys.json`, run `node install.mjs` again:
    under `Shortcut keys` it prints `cmd-o → "mod.open:workbench" (global): already
    there.`, and the `shasum` is unchanged.
46. In the conversation that printed the paths for steps 3–5, run
    `echo /tmp/workbench-nope.md /etc/hosts.txt` in a terminal of that tab, click into the
    conversation's terminal and press `cmd-o`: a card at the top of the window, about
    640px wide, `경로 검색` in a field that takes typing at once, and for a moment a 14px
    turning arc under the field at the left, where a status line's text starts. Then one
    row per file, name and dimmed folder: the files the conversation printed, the one
    printed last on top, each once, the line-number path without its number, the relative,
    `~/` and code-formatted ones too, and `RECIPE.md`, the bare name, when that file is in
    the conversation terminal's folder. Neither `echo`ed path is there. In a conversation
    left alone a few minutes, the rows on its screen come first with a turning arc and
    `이전 기록에서 경로를 더 찾는 중…` under them; within about 5 seconds older rows join below
    and that line goes.
47. Type a few letters of one name, in capitals: only paths holding them stay. Type `zzzz`:
    `맞는 경로가 없습니다`. Clear it. ↓ and ↑ move the highlight, and ↓ on the last row goes to
    the first. Enter: the popup closes and the file shows in the editor pane beside the
    conversation, with the pane count unchanged. `cmd-o` and a click on a row: the same.
    `cmd-o` then Esc, `cmd-o` then the `Esc` button, `cmd-o` then a click beside the card:
    each closes it and nothing else changes.
48. Close the editor pane, click the conversation's terminal, `cmd-o`, pick a file: it
    shows in a file popup, and no pane is added. Click `옆에 두기`: an editor pane opens to
    the right of the conversation.
49. Click the editor pane beside the conversation and press `cmd-o`: the same rows as from
    the terminal. In an editor pane in its own tab (step 35), `cmd-o` shows
    `대화 터미널을 클릭한 뒤 단축키를 다시 누르세요`. In a terminal whose screen is empty (`clear`),
    `cmd-o` shows `이 대화에 열 수 있는 파일 경로가 없습니다`. Narrow the Herdr window below
    640px and `cmd-o`: the card stays inside the window with `Esc` showing, long folders cut
    with an ellipsis; a click beside the card closes it. In a wide window the card is 640px.
50. A viewer with no space value in its props: from a terminal in the
    conversation's tab run
    `herdr-app do pane.split --direction right --mod workbench --props "{\"file\":\"$HOME/workbench-check/markdown-sample.md\"}"`:
    the document shows. Cmd-click `~/workbench-check/main.js` in the conversation: it
    opens in that viewer, with no new pane. Close it.

Set up for each remote machine, from the repository root on this Mac (`m` is the
machine's name from `hc machine ls`):

```sh
m=<machine>
r=/tmp/workbench-remote
put() { hc exec -i --on "$m" sh -c 'mkdir -p "$(dirname "$1")" && cat > "$1"' sh "$r/$1" < "$2"; }
put docs/samples/markdown-sample.md docs/samples/markdown-sample.md
put docs/samples/code-sample.md docs/samples/code-sample.md
put preview.png preview.png
put main.js mods/workbench/main.js
printf '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" fill="steelblue"/></svg>\n' | put box.svg /dev/stdin
printf '# Links\n\n![absolute](%s/box.svg)\n\n[code](docs/samples/code-sample.md) [script](main.js) [picture](preview.png) [pdf](notes.pdf) [home](~/.profile) [web](https://herdr.dev)\n' "$r" | put links.md /dev/stdin
hc exec --on "$m" sh -c 'cd "$1" && printf "echo hi\n" > run.sh && chmod 755 run.sh && ln -s docs/samples/markdown-sample.md link.md && printf "read only\n" > readonly.md && chmod 444 readonly.md && mkdir ro && printf "locked\n" > ro/locked.md && chmod 555 ro && : > "docs/samples/$(printf "%0150d" 0 | tr 0 a).md"' sh "$r"
```

`markdown-sample.md` sits two folders down, so its `../../preview.png` finds the copy. Then
in a space on that machine open a terminal (a shell there) and run:

```sh
cd /tmp/workbench-remote && find "$PWD" -type f | sort
echo "$PWD/link.md $PWD/missing.md"
echo 'docs/samples/code-sample.md:12 and `box.svg`'
printf '# home\n' > ~/workbench-remote.md && echo '~/workbench-remote.md'
```

51. Press `cmd-o` in that terminal: rows for the files `find` printed with a listed
    extension, `workbench-remote.md` (from the `~` path, in that machine's home), then
    `box.svg` and `code-sample.md` (from the relative path, number dropped) on top (on a Mac the relative one may show under `/private/tmp`), `link.md` among them, and
    no `missing.md`. Then narrow the pane until the long `aaa…a.md` path wraps on screen, `clear`,
    run the `find` again and `cmd-o`: the long path is listed too.
52. Cmd-click in that terminal, one at a time, with no editor pane in the tab, pressing Esc
    after each popup; the pane count stays. The absolute path of `markdown-sample.md` from
    the `find` list: a file popup with the document, the folder
    `/tmp/workbench-remote/docs/samples` in its header.
    `docs/samples/code-sample.md:12` (relative, with a line number): `code-sample.md` in a
    popup, from the top. `~/workbench-remote.md`: that machine's file, its heading `home`.
    `$PWD/missing.md`: nothing happens, and no popup shows.
53. Pick `markdown-sample.md`: a file popup with the document rendered, the picture under
    `본문 이미지` drawn, the folder `/tmp/workbench-remote/docs/samples`. Its header has
    `렌더링 | 원문`, `옆에 두기`, `새 탭으로 열기` and `×`, and no `연결된 애플리케이션에서 열기` or
    `Finder에서 표시`. Click `옆에 두기`: an editor pane opens right of the terminal with the
    document; its header has `렌더링 | 원문` and `새 탭으로 열기`, and no
    `연결된 애플리케이션에서 열기` or `Finder에서 표시`. `원문` shows the source.
54. Pick in turn `main.js` (code view, colors, line numbers), `box.svg` (a blue box,
    `렌더링 | 원문`, the source in xml colors) and `preview.png` (the picture). In the terminal
    run `: > empty.md; echo "$PWD/empty.md"` and pick it: folder and name,
    `이 파일은 비어 있습니다.`, and the switch to a source ready to type.
55. Pick `links.md`: the blue box drawn from its absolute path. Click `code`:
    `code-sample.md` in the viewer, and `←` comes back. `script`: `main.js` as code.
    `picture`: `preview.png`. `pdf`: a notification `이 파일은 보여 줄 수 없습니다` with
    `/tmp/workbench-remote/notes.pdf`. `home`: the same notification with that machine's
    home in the path (`/home/…/.profile` on Linux, `/Users/…/.profile` on a Mac). `web`: the
    browser on this Mac.
56. Show `docs/samples/markdown-sample.md` with nothing unsaved. In the terminal run
    `echo '밖에서 더한 줄' >> docs/samples/markdown-sample.md`: the line shows within about 3
    seconds, with no click. Edit the source without saving and run the `echo` again: within
    about 3 seconds the status says `외부에서 바뀌었습니다` with `다시 읽기` and `덮어쓰기`, and
    the edit stays. `다시 읽기`: the disk text with both added lines.
57. Saving. Pick `main.js`, type a word, cmd+S: `편집됨` goes, and `grep <word> main.js` in
    the terminal finds it; on this Mac `ls ~/.config/herdr-app/data/workbench/remote-saves/`
    lists nothing. Pick `run.sh`, add a line `echo bye`, save: `ls -l run.sh` still shows
    `-rwxr-xr-x`, and `./run.sh` prints `hi` and `bye`. Pick `link.md`, add a line, save:
    `ls -l link.md` still shows `-> docs/samples/markdown-sample.md`, and
    `tail -1 docs/samples/markdown-sample.md` is the new line. In the rendering of
    `markdown-sample.md` click `남은 할 일`: `grep -n '할 일' docs/samples/markdown-sample.md`
    shows `- [x] 남은 할 일`.
58. Conflict. Edit `main.js` without saving, run `echo '// outside' >> main.js` in the
    terminal, and press cmd+S at once: the status says `외부에서 바뀌었습니다` (the save was
    refused, or the 3-second check found it first), and `tail -1 main.js` is `// outside`.
    Click `덮어쓰기`: the status goes, and `grep -c '// outside' main.js` prints `0`.
59. Permission. Pick `ro/locked.md`, edit, cmd+S: `쓰기 권한이 없습니다` in red, `저장` and the
    edit stay. Pick `readonly.md`, edit, cmd+S: the same `쓰기 권한이 없습니다` in red, `저장`
    and the edit stay, and `cat readonly.md` still prints `read only` (Watch out, `test -w`).
60. New tab. Edit `markdown-sample.md` without saving, click `새 탭으로 열기`: a tab right
    after the current one, in the same remote space, with the edit and `편집됨`, no
    `연결된 애플리케이션에서 열기` or `Finder에서 표시`, and the picture drawn. Click in the tab, then
    cmd+S: `tail` in the terminal shows the edit.
61. `>_`, on a Linux machine. Show `code-sample.md` beside that terminal (`cmd-o` there)
    and click `>_` on `git status --short`: a shell pane opens below the viewer, with
    `git status --short` in its input line, not run, and no other line on its screen. The
    shell is on that machine: `hc get` on its terminal (the new one in `hc ls`) gives an
    address that starts with `<machine>/`, and its prompt is in `/tmp/workbench-remote`,
    the folder of the terminal beside the viewer there. Then:
    - clear the line with ctrl+C, here and below (ctrl+U clears only one line of a command
      that spans several, and the next Enter runs the rest), click `>_` on the first `Shell`
      card: the command goes into the same pane, no new one;
    - clear the line (ctrl+C), run `sleep 30` and click `>_` while it runs: the
      notification's title `터미널에 넣지 않았습니다` and its body
      `셸에서 다른 프로그램(sleep)이 실행 중입니다. 끝난 뒤 다시 누르세요.` show whole (the
      body scrolls when it doesn't fit). Nothing is typed. When `sleep` ends,
      click `>_` again: the command goes into the same pane;
    - clear the line, type `echo draft` without Enter, click `>_`: the input line holds the
      command; clear it (ctrl+C): nothing runs and `echo draft` comes back at the next
      prompt;
    - clear the line and run `ls -la ~/.cache/workbench/shell/` in that shell: the folder
      is `drwx------` and holds no file. On this Mac
      `ls ~/.config/herdr-app/data/workbench/shell/` lists no file starting with
      `<machine>_`;
    - click `새 탭으로 열기`, then `>_` on a `Shell` card in that tab: a shell pane opens below
      it on that machine, its prompt in `/tmp/workbench-remote/docs/samples`.
    The copy button still copies.
62. Out of reach, only with a way to cut that machine off that you choose (its network off,
    say); otherwise note it as not checked. Edit `main.js` without saving and cut it: the
    editor and the edit stay, and within a few seconds the status says
    `<machine> 기계에 연결할 수 없습니다` in red with the save button; cmd+S keeps it, and
    `cmd-o` in that space shows `<machine> 기계에 연결할 수 없습니다.` Reconnect: within a few
    seconds the status is `편집됨` again, and cmd+S saves. Show
    `markdown-sample.md` with nothing unsaved and cut it again: within a few seconds the
    viewer shows `<machine> 기계에 연결할 수 없습니다.` Reconnect: the document comes back by
    itself within a few seconds.
63. `herdr-app status` reports no mod error. Clean up that machine and check it is gone.
    The handoff files go only for the shells 61 opened (their terminals as `hc ls` shows
    them, `<machine>/t…`); the folders go only when nothing else is left in them:

    ```sh
    hc exec --on "$m" sh -c 'chmod 755 "$1/ro"; rm -rf "$1"' sh /tmp/workbench-remote
    hc exec --on "$m" ls /tmp/workbench-remote   # No such file or directory
    hc exec --on "$m" sh -c 'rm -f "$HOME/workbench-remote.md"'
    for t in <shell terminal> <new tab's shell terminal>; do
      hc exec --on "$m" sh -c 'rm -f -- "$HOME/.cache/workbench/shell/$1.txt"' sh "$(printf %s "$t" | tr -c 'A-Za-z0-9_-' _)"
    done
    hc exec --on "$m" sh -c 'cd "$HOME/.cache" && rmdir workbench/shell workbench 2>/dev/null; ls -A workbench/shell'
    # No such file or directory, or only other terminals' files
    ```

### Editor pane: shell pane keymaps

Step 64 is in a space on this Mac, in the shell pane below the editor pane beside the
conversation (step 32).

64. A new zsh is prepared by the keymap of the one prepared before it. Clear the line
    (ctrl+C) here and below. The draft is a command that leaves a marker file only if it
    runs, since the prepare line's `clear` would wipe anything it printed. It ends with `;`
    so that, if it runs joined to the prepare line, `touch` still runs and leaves the file.
    - Run `rm -f /tmp/workbench-check-draft-ran` first.
    - Run `zsh -f -o emacs` and click `>_` with the line empty: the command goes in. Clear
      the line, then run `ls ~/.config/herdr-app/data/workbench/shell/`: there is no
      `.keymap` file for this pane's terminal, as the viewer read and deleted it.
    - Run `zsh -f -o emacs` again, type `touch /tmp/workbench-check-draft-ran;` without
      Enter and click `>_`: the input line holds the command. Clear it: the `touch` draft
      comes back at the next prompt. Clear that too, then run `ls
      /tmp/workbench-check-draft-ran`: no such file, so the draft did not run.
    - Clear the line, run `zsh -f -o vi` and click `>_` with the line empty: the command
      goes in. Clear the line.
    - Run `zsh -f -o vi` again, type `touch /tmp/workbench-check-draft-ran;` without Enter
      (insert mode) and click `>_`: the input line holds the command. Clear it: the next
      prompt is empty, as the draft was erased. Run `ls /tmp/workbench-check-draft-ran`: no
      such file, so the draft did not run.
    - Clear the line, run `rm -f /tmp/workbench-check-draft-ran`, and run `exit` four
      times, back to the shell pane's first zsh.

### Editor pane: two conversations in one tab

Step 65 is in a space on this Mac, with the mod installed from this checkout (`node install.mjs`).
In one tab put two agent conversations side by side, A started in `~/workbench-check` and
B in the repository, and have each print the absolute path of the repository's
`docs/samples/code-sample.md` and one path of its own that the other did not print. Close
any editor pane and shell pane in that tab first.

65. An editor pane follows the conversation that last sent it a file.
    - In B, cmd-click the code sample: a file popup shows it; click `옆에 두기`: a side
      viewer opens right of B. Click `>_` on a
      `Shell` card, clear the line (ctrl+C) and run `pwd`: B's folder. Click the editor pane
      and press `cmd-o`: the rows hold B's own path, not A's. Esc.
    - Close the shell pane. In A, cmd-click the code sample: the editor pane takes it (the
      pane count stays). `>_`, ctrl+C, `pwd`: A's folder. Click the viewer, `cmd-o`: A's
      own path is listed, not B's. Esc.
    - Close the shell pane, then close A's pane. Click the viewer, `>_`, ctrl+C, `pwd`: B's
      folder (the tab's agent). Click the viewer, `cmd-o`: B's own path is listed.
    - Close the shell pane and the tab. `herdr-app status` reports no mod error.

### Editor pane: the file popup

Steps 66–75 are in a space on this Mac, with the mod installed from this checkout
(`node install.mjs`) and the copies in `~/workbench-check` from "Editing, cards, tabs and
language". Step 76 is in a space on another machine, with the setup of "The path picker and
remote spaces". Each step starts in a tab with an agent's conversation and no editor pane;
close any first. Have the conversation print the absolute paths of the repository's
`docs/samples/markdown-sample.md` and `docs/samples/code-sample.md`, of
`~/workbench-check/markdown-sample.md` and `~/workbench-check/main.js`, of a `.pdf`
file, and `/tmp/workbench-nope.md`, each followed by a space or the end of the line. The
popup's own handling of an editor pane that takes no request within 0.4 s, of a popup or
tab move Herdr refuses, and of a tab the user picks after a popup went while its new tab was
being placed, is checked by open-file.test.mjs, viewer-popup.test.mjs and viewer-tab.test.mjs,
not here.

66. Opening and closing. Cmd-click the repository's `markdown-sample.md`: the pane count
    stays, and a dialog shows in the middle of the window, about 0.8 of its width and height,
    over the dimmed window, with the document rendered and its name and folder in the
    header. Its buttons, left to right: `옆에 두기`, `새 탭으로 열기`, `연결된 애플리케이션에서 열기`,
    `Finder에서 표시`, `×`; no `편집됨` or `저장`. Esc closes it. Open it again and click
    outside it: it closes. Again, and `×`: it closes. `herdr-app status` reports no mod
    error and `"overlays": []`.
67. Clicks that pass. The `.pdf` path opens in its default app and no popup shows.
    `/tmp/workbench-nope.md`: no popup, and a `파일이 없습니다` notification shows that path.
68. Read only. Cmd-click `~/workbench-check/markdown-sample.md` and note
    `stat -f %m ~/workbench-check/markdown-sample.md` first. Click `원문`, click into the
    source and type: nothing changes and no `편집됨` shows. cmd+S: nothing happens. Press
    Esc with the source still holding the cursor: the popup closes. Open it again, and in the
    rendering click `남은 할 일`: the box stays empty. `stat -f %m` prints the same time as
    before. Cmd-click `~/workbench-check/main.js`: typing in the code view changes nothing.
69. Cards and links. Cmd-click the repository's `code-sample.md`: the `Shell` cards have
    no `>_`; a card's copy button puts its code on the clipboard (`pbpaste` in a terminal
    after the popup is closed). Cmd-click the repository's `markdown-sample.md` and click
    `같은 폴더의 문서 링크`: `code-sample.md` shows in the same popup, and `←` returns.
70. Reload. In a terminal of another tab run
    `sleep 8; echo '밖에서 더한 줄' >> ~/workbench-check/markdown-sample.md`, go back and
    cmd-click `~/workbench-check/markdown-sample.md`: once the 8 seconds are up, the line
    shows at the end of the popup's document without a click.
71. One popup, and `cmd-o` over it. With a popup open, press `cmd-o`: the path picker
    shows over the popup, listing the conversation's paths. Pick `main.js`: one popup is
    left, showing `main.js`; `herdr-app status` lists one overlay. Esc.
72. Keep beside. Cmd-click the repository's `markdown-sample.md`, click `원문` and scroll
    down, then `옆에 두기`: the popup closes and an editor pane opens right of the clicked
    conversation with the document rendered from the top. Cmd-click `main.js`: the side
    viewer takes it, the pane count stays, and no popup shows. Click the editor pane and
    press `cmd-o`: the rows are that conversation's paths. Esc, then close the editor pane.
73. Keep beside fails. With no editor pane in the tab, open a second terminal pane in it
    and run `echo ~/workbench-check/markdown-sample.md; sleep 10; exit` there. Cmd-click
    the printed path in that pane: a popup. Once that pane has closed, click `옆에 두기`: a
    notification `옆에 둘 수 없습니다`, `대화 pane이 닫혀서 그 옆에 열 수 없습니다. 팝업은 그대로
    둡니다.`, and the popup stays with no `옆에 두기` in its header. Esc.
74. New tab. Cmd-click the repository's `markdown-sample.md`, click `원문` and scroll down,
    then `새 탭으로 열기`: a tab named `markdown-sample.md` opens right after the current
    one and shows, with the document rendered from the top, and the popup is gone. Again,
    and click `새 탭으로 열기` twice quickly: one tab opens. Again from a tab that is not the
    first one, with tabs after it: the new tab lands right after the current one. Close the
    tabs.
75. No conversation. In a layout with a terminal block (a terminal drawn without a pane),
    with no editor pane on screen, cmd-click a markdown path there: a file popup with no
    `옆에 두기`. With an editor pane showing in that space, one the layout placed too, the
    same click goes to it and no popup shows. Skip this step when the layout in use has no
    terminal block.
76. Remote. In a space on the other machine, in its terminal from step 51's setup, cmd-click
    the absolute path of `markdown-sample.md`: a file popup with that machine's file, the
    folder `/tmp/workbench-remote/docs/samples`, and the buttons `옆에 두기`,
    `새 탭으로 열기` and `×` only. `새 탭으로 열기`: a tab in the same remote space with the
    document, and the popup is gone. Close that tab. In that terminal run
    `sleep 8; echo '밖에서 더한 줄' >> /tmp/workbench-remote/docs/samples/markdown-sample.md`
    and cmd-click the path at once: once the 8 seconds are up, the line shows at the end of
    the popup's document within a few seconds, without a click. Then
    `옆에 두기`: an editor pane opens right of that terminal. Close it.
    `herdr-app status` reports no mod error.

### Editor pane: find

77. Code view. Cmd-click the repository's `mods/workbench/adapters/in/logic/editor-keys.js`
    path so an editor pane shows it, click in the code and press cmd+F: a find bar under the
    header, `검색` in it, with `Cc`, `W` and `.*` off. Type `closefind`: the first match from
    the cursor on is selected and in view, and the count reads like `1/5`. Enter: the next one
    is selected and scrolled to; Shift-Enter: back. At the last match Enter goes to the first.
    `↓`, `↑`, cmd+G, F3 and Shift+F3 do the same. Hover `↑`: `이전 찾은 항목 (⇧F3)`. Type
    `zzqq`: `결과 0개`. Options: click `Cc` and type `CLOSEFIND`: `결과 0개`; click `Cc` off. Click
    `W` and type `find`: fewer matches than with `W` off, none inside `findNext`. Click `.*`
    and type `find(Next|Previous)`: both names are found; type `(`: `잘못된 패턴` in red; `a*`:
    `모호한 패턴`. Turn `W` and `.*` off. cmd-shift-g still shows or hides the Git panel.
78. Seed, edit and Esc. Double-click a word in the code and press cmd+F: the bar holds that
    word. Type a letter in the code next to a match: the count changes. Esc: the bar closes
    and an arrow key moves the editor's cursor. Undo the letter. With the bar closed press
    cmd+G: the bar opens on that word, the next match is selected, and a typed letter goes
    into the code (undo it). Esc.
79. Source. Open `docs/samples/markdown-sample.md`, click `원문` and press cmd+F: the bar
    opens over the source. Type `항목`: the first match from the cursor is selected. Press
    cmd+R: a replace row under it, `바꾸기` in its box. Type `X` there and click `바꾸기`: that
    match becomes `X`, the next one is selected and the header reads `편집됨`. Click `모두 바꾸기`:
    no prompt, every other match becomes `X` and the count reads `결과 0개`. cmd+Z once: the
    matches Replace All changed come back; cmd+Z again: the first one too. Click `렌더링` and
    press cmd+R: the find row only. Don't save; close the tab, with `저장 안 함` if it asks.
80. Popup. With no editor pane in the tab, cmd-click the `main.js` path: a popup. Without a
    click, press cmd+F: the bar opens. Type `import`: the matches are painted in the rows, the
    current one's line is marked, and marks show on the right edge. cmd+R: no replace row.
    Esc: only the bar closes. Esc again: the popup closes. `herdr-app status` reports no mod
    error.
81. Rendering. Cmd-click the repository's `RECIPE.md` by its absolute path, click the
    rendered text and press cmd+F, then type `popup`: every match is painted, the first
    from the top of the view in the current color, in the middle of the view, and the count
    reads like `1/80`. Enter a few times: the current paint moves on and the column follows
    it. Shift-Enter: back. Type `zzqq`: `결과 0개` and no paint.
82. Shown text. In `docs/samples/markdown-sample.md`'s rendering, find a word in a link's
    text: it is painted; a word only in that link's address, or only inside a code block
    card: `결과 0개`. Find a word set in bold: the whole word is painted.
83. Switch and close. With the bar open over the rendering, click `원문`: the bar stays with
    its words and the source's first match from the cursor is selected. Click `렌더링`: the
    paint is back. Esc: the paint goes and the bar closes. `herdr-app status` reports no
    mod error.
84. Marks. In `RECIPE.md`'s source, find `popup`: a thin `ansi3` mark per match on the
    editor's right edge and a thicker `accent` one for the current match. Enter a few times:
    the thick mark moves down, the match is on screen each time and the scrollbar's thumb
    is near the mark. Drag the scrollbar over the marks: it scrolls as usual. Click
    `렌더링` and `원문` again: the first match is on screen right after the switch. Large
    preview: press `mods/workbench/adapters/in/viewer/file-view.js` once in the Files panel
    (a preview over 15 KB, drawn as rows), click in it, press cmd+F and type `findStep`: the
    matches are painted and counted, and Enter moves the marked line. Press cmd+R: the tab is
    pinned, the rows become the editor, the replace row shows and the same match is selected.
85. Two kinds of pane in one tab. Keep a file beside a conversation, then open the Git
    console and a Compare tab from the Log panel: neither takes the viewer's pane, and closing
    the Compare tab leaves the viewer. Name an editor pane in its own tab `Console`: the Git console opens a tab
    of its own. Split a viewer beside a conversation by hand (`herdr-app do pane.split` with
    `props.file` only): cmd-o in it reads the conversation, a path clicked in the conversation
    opens in it, and `>_` opens a shell below it. With an editor pane in its own tab of `a.js` open, open Show
    Diff of a file `a.js` in a new tab: the editor pane in its own tab keeps its file and the Diff tab's
    panels follow the repository.
86. A failed opening. Open a file in the viewer, delete it from a terminal, then press
    `Open in Associated Application` and `Reveal in Finder`: each shows a warning with what `open` said
    (`파일을 열지 못했습니다`, `파일을 폴더에서 보여 주지 못했습니다`).
87. Keyboard on the Git button. With the terminal just below the Git button, run
    `herdr-app do pane.go --direction up` from a terminal: note where the keyboard lands and
    whether Enter does anything there.
88. Focus with no search box. Type in the Files panel's search box, then delete the
    space's folder from a terminal so the panel shows its error with no search box. Move the
    keyboard away and back with `pane.go`: the keys go to the panel, not to the hidden box.

### Editor pane: tab and body menus

89. In an editor pane, right-press the tab of a changed file in a repository: `탭 닫기`,
    `다른 탭 닫기`, `모든 탭 닫기`, `왼쪽 탭 닫기`, `오른쪽 탭 닫기`, a line, `경로 복사`, a line,
    `탭을 열린 상태로 유지` (off on a kept tab), a line, `파일 패널에서 파일 선택`, `Finder에서 표시`,
    `연결된 애플리케이션에서 열기`, a line, `동일한 저장소 버전과 비교` and `기록 표시`, the last two off
    and on within a moment. `경로 복사` puts the file's absolute path on the clipboard;
    `동일한 저장소 버전과 비교` opens its Diff popup `HEAD → Working Tree`; `기록 표시` brings the
    Log tab forward with its Path filter on the file. On a clean file outside a repository the
    last two stay off.
90. `파일 패널에서 파일 선택` on a file under the Files panel's folder: the Files panel comes
    forward with the folders down to the file open and the file selected. On a file outside that
    folder: the notification `이 파일은 파일 패널에 표시된 폴더 밖에 있습니다.`; on a file deleted from a
    terminal: `파일이 더 이상 없습니다.`
91. A tab in a space on another machine: no `Finder에서 표시` and no `연결된 애플리케이션에서 열기`;
    `경로 복사` puts that machine's path on the clipboard.
92. Right-press on a few selected words in a code file's editor, and again in a markdown
    source: the menu `잘라내기`, `복사`, `붙여넣기` comes, and no menu of the editor's own.
    `복사` puts the words on the clipboard, `잘라내기` takes them out (cmd-Z puts them back in
    one step), `붙여넣기` puts the clipboard's text in their place. With the cursor at the end of
    line 3, right-press before the first letter of line 1 and pick `붙여넣기`: the text goes in
    at the start of line 1, not at line 3. A press outside the selection, or with nothing
    selected: `잘라내기` and `복사` are off. Close the menu with Esc: the cursor shows and
    shift-→ selects. With only files copied in Finder, `붙여넣기` puts their paths in as the
    clipboard's text gives them (a known limit, `docs/design.md`).

### Editor pane: change marks

93. In `~/workbench-check`, open a committed code file in an editor pane, change a word on one
    line, add a line below another and delete a third: within about a second of the last key an
    `ansi4`, an `ansi2` and a short `muted` mark show on the right edge, at those lines' shares
    of the height. Indent a fourth line by two spaces: an `ansi3` mark. Save and commit from
    the Commit panel: the marks go at once. Change a line again and commit from a terminal:
    the mark goes within 10 seconds.
94. With changes in three places and the cursor on line 1, press ctrl+alt+shift+↓ three times:
    the cursor goes to each change in turn, and a fourth press does nothing. ctrl+alt+shift+↑
    walks back and stops at the first. On the changed word's line press cmd+alt+Z: the line is
    as the commit has it and its mark goes; cmd+Z brings the change and the mark back. Select
    across two changes and press cmd+alt+Z: both go back in one step. Change a line, save,
    commit it in a terminal and at once, before the mark goes, press cmd+alt+Z on it: the line
    stays as typed and its mark goes. Type on another line and
    at once press ctrl+alt+shift+↑ from below it: the cursor lands on that line. Open a large file
    with changes in the preview tab: its rows show the marks, and the three keys do nothing.
95. In a repository with `core.autocrlf=true` whose file has CRLF line ends, open the file with
    no edits: no marks. Change one line and roll it back with cmd+alt+Z: the file is CRLF
    throughout (`git diff` shows nothing).
96. Open `README.md`'s source (committed, and under the 400,000 characters past which a file
    gets no change marks), change two lines that hold `popup` and two that don't, and find
    `popup`: the find marks are drawn over the change marks where they meet, and the change
    marks show between them. Scroll with the wheel and, just after, press the scrollbar on a mark
    and drag: it scrolls, as it does beside a mark. Close the bar: every change mark shows.
97. In a space on another machine, open a changed file of a repository there: its marks show,
    and they go within 10 seconds of a commit made in that machine's terminal.
98. A new file, a file outside any repository, a repository with no commit, a committed file
    replaced on disk by a symbolic link (`ln -sf` to another file), and one taken out of the
    index and then replaced by a link (`git rm --cached`, then `ln -sf`) show no marks. Replace
    an open committed file by a link from a terminal: its marks go; put the file back: they come
    back. Open a markdown file's rendering: no HEAD read every 10 seconds until you switch to the
    source;
    `herdr-app status` reports no mod error after steps 93–97.

Clean up: `rm -rf ~/workbench-check ~/workbench-conflict.md`.

### Status bar, System popup and Settings popup

Each step is one check, done by hand in the app, on a Mac whose first preferred language is
English (step 11 checks Korean), in the `workbench` layout after `node install.mjs`. Keep the
app home's `workbench/settings.json` aside first (`cp` it), and put it back at the end.

1. The window ends in a 26px bar across its whole width, under the sidebar too, and the
   window's own buttons are where they were. At its right: CPU, memory, memory pressure and
   disk, each an icon, 6 cells and a value, then the sliders icon. Switch to `main` and back
   (`cmd-shift-l`): `main` has no bar, and back in `workbench` the values are there within
   6 seconds.
2. Point at each item: `CPU <n>% in use`, `Memory <used> of <total> GB in use`,
   `Memory pressure normal · swap <used> of <total> GB in use` and
   `Disk <n>% in use · <free> GB free`, with this Mac's numbers. In a terminal, `yes >
   /dev/null &`: the CPU value goes up within 5 seconds; `kill %1`.
3. In a terminal of a space on this computer, run
   `while sleep 0.5; do pgrep -f 'iostat -n 0 -c 2 -w 1'; done`: with the Herdr window in front a
   new pid about every 5 seconds; with another app in front, about every 30 seconds; with the
   window minimized (cmd-M), none. Bring it back: a new pid within 5 seconds. Stop the loop.
4. Press the CPU item: the System popup opens right above it, its right edge on the item's
   and its bottom 2px above the bar, with `This Mac` and the memory size, four rows, and a chart in the CPU and memory rows whose
   newest bar stands out. Move the pointer along the CPU chart: the bar under it lights up and the
   header's right end reads its percent and age at once; off the bars it empties. The swap has its own line and bar beside the pressure. Its
   values change as the bar's do. Esc closes it. Open it again and click outside it: it closes.
   Open it again and press the CPU item: it closes and doesn't open again; the next press opens
   it. Run `herdr-app do app.zoom_out` and press the CPU item again: smaller, still on the item
   and 2px above the bar; `herdr-app do app.zoom_reset` after.
5. Right-click the bar's empty middle: the Settings popup opens over the press, its right edge
   at the pointer and its bottom 2px above the bar, `Status bar`
   and `14 of 14 on` in its header, three columns: Agent (six items), Git (four) and System
   (four), and the account folders under them. Press the sliders icon while it is open: it closes and nothing opens. Press the sliders icon again: it
   opens.
6. Uncheck `Disk`: the disk item leaves the bar at once, the header says `13 of 14 on`, and
   `statusItems` in `workbench/settings.json` holds `"disk": false` with the file's other
   settings still there. Run `node install.mjs`: the bar is still there, without disk. Check
   `Disk` again.
7. Uncheck CPU, memory, memory pressure and disk: the System Section leaves the bar and step
   3's loop prints nothing. Check them again: the values are back within 5 seconds.
8. Write `x` into `workbench/settings.json` and open the Settings popup: every item is checked,
   and the note under the header says the file `isn't one JSON object`. Press a row: its item
   leaves the bar and comes back at once, and the note now says `Couldn't save the choice:`, still
   naming the file. Put the kept file back
   and open the popup again: no note.
9. Set `"statusItems": [false]` in `workbench/settings.json`, its other settings kept, and open
   the Settings popup: the note names `statusItems`. Press a row: the item comes back at once, the
   note says `Couldn't save the choice: statusItems in …`, and the file is byte for byte
   as it was. Do the same with `"accountFolders": [1]` and untick a folder: the note over the
   folders says `accountFolders in … isn't an object`, and the file is as it was. Put the kept
   file back.
10. Open the Settings popup, uncheck `Disk` and press Esc at once: the disk item stays off, and
   `workbench/settings.json` holds `"disk": false`. Open it again and check `Disk`. Untick
   `~/.codex` and press Esc at once: `accountFolders` holds it under `remove`; tick it again.
   Press `Add Folder…` and, with the picker open, press outside the popup: if the popup closes,
   pick a folder with session records anyway, and it is added (`accountFolders` `add`); take it
   off the list again.
11. With Korean first: the tooltips say `CPU <n>% 사용 중`, the System popup `이 Mac`, the
   Settings popup `Status bar`, `14개 중 14개 켬`, `에이전트`, `계정 폴더` and `시스템`, the Agent
   popup's tabs `이 세션`, `오늘` and `계정`.
12. In a new space on this computer, start Claude Code: before the first message the bar's left
    side shows `Claude Code` with its icon, the usage limits and the version, and a press on the
    name opens the Agent popup, whose This session says `The session has no record yet`. Send it a
    prompt: within 5 seconds the model and effort show, before the answer comes; within 5 seconds of the
    answer the bar's left side shows the model and effort, the context with a meter, the cache
    counting down from `5m` or `60m`, the tokens with dollars, the usage limits and the version
    `claude --version` prints. The tokens' tooltip ends `at API list prices (<date>)`.
    Ask it to read a file larger than 512 KiB, and while it works on, focus another agent's
    space and come back: the model, context, cache and tokens still show. In a session whose
    record has more than 4 `"model":"<synthetic>"` lines after its last answer (`grep -c` on
    the record's tail), the model still shows.
13. Focus a shell pane in the same space: the Agent items stay. Close the Claude Code pane: the
    Agent Section empties within 5 seconds. A space where no agent was focused has none.
    Reinstall, then move between two spaces, each with an agent in a repository: the left side
    never shows `—`; it keeps the space before's items, not pressable, and then changes the
    Agent and Git items and the pull request in the same frame, within about 2 seconds. With
    the network cut off (so gh answers late), move from a repository showing a pull request to one
    the bar never showed: after about 2 seconds its branch shows with no pull request beside it.
    From that repository, focus a pane with no folder, then a folder that holds no repository:
    each time the Git Section empties, with no pull request left in it. Focus another space, run
    `git switch -c other` in a repository that showed a pull request, and focus it again with the
    network still cut off: `other` shows with no pull request beside it.
14. In a space on this computer, start Codex and send it a prompt: the model and effort, the
    context, the cache as `<n>m ago`, the tokens without dollars, the limits Codex sent and
    `codex --version`'s version. Step 3's loop with `pgrep -f 'lsof -p'` prints a new pid about
    every 5 seconds while Codex is the Active session. Then start omp with a prompt: the model and
    thinking level, the context as omp's own footer shows it (before its estimate of later
    messages), the cache as `<n>m ago`, the tokens without dollars (the tooltip says amounts
    aren't counted for the agent), no limits and no version; This session sums the record up in
    tokens. omp's `/clear` empties the context until the next response, the tokens stay. An omp
    started with `--no-session` in the same terminal shows its name alone, and a press opens This
    session on why; so does one started with `--no-session=true` or `--profile work`, and an omp
    before its first message, with no token item. An omp started in `/tmp` shows its model.
    Then start Pi in a folder whose name holds Korean letters and send it a prompt: the model and
    thinking level, the context as Pi's own footer shows it (before its estimate of later
    messages), the cache as `<n>m ago`, the tokens without dollars, no limits and no version; This
    session sums it up in tokens. Before its first message it shows its name alone. `/new` there and
    a prompt: the bar moves to the new record. `/tree` back to the first response with a summary: the
    context goes back to that response's, as Pi's footer shows it. A second Pi in the same folder: both terminals show
    the name alone, and a press in either opens This session on the two sessions running there;
    send a prompt in the second and close it: the first shows its own record again, not the
    second's. Suspend a Pi with ctrl-z, start another Pi in that terminal, send it a prompt, quit
    it and `fg`: the bar shows the first Pi's record, not the second's. `pi -c` while another Pi
    runs in its folder shows the name alone. `pi --no-session` shows its name alone, and a press opens This session on why.
    Then start OpenCode in another folder and send it a prompt: the model and its variant, the
    context as OpenCode's sidebar shows it, the cache as `<n>m ago`, the tokens without dollars,
    no limits and no version; This session sums it up in tokens. Before its first message it shows
    its name alone. A second OpenCode in the same folder: both terminals show the name alone, and a
    press in either opens This session on the two sessions running there; close the second, and the
    first shows its own session again, and stays on it after a new session there. Do it again with
    focus moved from the first straight to the second, the first not focused while both ran: the
    same. Start OpenCode in a folder whose name holds Korean letters and send a prompt: the bar
    shows its session. From a folder with a newer session, `opencode run -s <id> "hi"` shows
    `<id>`, and `opencode run -s <id> --fork "hi"` the new fork, not `<id>`. In a fresh
    OpenCode alone in its folder, open a new session and send it a prompt: the bar moves to it
    (its tokens start over); switch back to the first session and send a prompt there: the bar
    moves back.
15. Point at the usage limits: the bar shows `7d <n>%`, the share left, the same as the Accounts
    tab's `Weekly` row (the 5-hour share after it only from 25% left; the meter full when none
    is used; yellow from 25% left, red from 10% left), the tooltip starts with the 7-day limit's
    share left and its reset (`tomorrow 06:59` or a date when not today) and ends `Fetched by
    <agent> <age> ago`, in hours from an hour; however old, the item is not dim, and a window
    whose reset has passed says `<n>% left before the <time> reset`.
16. Press the model item: the Agent popup opens right above it, 560×470, the model, effort,
    agent, version and the session's tokens in its header; resting the pointer on the money
    there shows `<amount> at API list prices`. This session fills within 20 seconds, with no
    dollar sign in the tab's body: `Context` with the tokens sent, `/ 1M` and a bar with a mark at
    the compaction point, `about <tokens> to compaction` at its right, or from 200K `compacts in <tokens> or 55m idle`;
    after a compaction with no request since, `Compacted <time>` alone; beside it `Prompt cache` with
    `input hits <n>%` and `Kept (est.) · about <n> min left`, the minutes counting down as the
    minute turns, `Expired (est.)` once the lifetime has passed with no new request. Under them
    `New tokens` with a band of three colors and a dot, name and tokens for cache write, output and
    input, and `Cache read` with `<n>% of all`; resting the pointer on the circled `i`s shows the
    amounts. The chart: `Main thread: <n> requests`, `largest of every <n>` when a column holds more
    than one, the sub-agents' tokens apart when there are any, and after a compaction `<n>
    compactions` with a magenta square at the right; two rows, `Cache write` and `Output`, each
    with `max <tokens>` at its left, the columns whose largest request came right after a
    compaction in magenta. Move the pointer along the bars: the column under it gets a band behind
    it and the row under the chart reads it out (`21:00 · Cache write 380,000 tokens · after a
    compaction`); off the bars the two times and `request order` come back. Press → and ←: the
    tabs change as a press on them does, and ← here and → on `Accounts` change nothing. Back on
    This session press ↓: a thin frame in the accent color goes round the `Cache write` bars,
    the newest column gets the band and the row under the chart reads it out; ← and → move it one
    column and stop at the ends, Home and End go to the first and the last, ↓ takes the frame and
    the band to `Output`, cmd-← moves nothing. Move the pointer onto a `Cache write` bar: the band
    and the frame follow it; off the chart, they go back to the `Output` column the keys lit, and
    Home lights its first column. ↑ takes them to `Cache write`, ↑ again takes the frame away, and
    → changes the tab again. Press ↓, then Esc: the popup closes. No time on the tab has
    a month or a day of the month: a time of an earlier day reads `yesterday 21:26`, `2 days ago
    21:26`. Under the chart `Cache write` and `Output`, `top 3` each, side by side: the writes with
    their time and why, the outputs with a bar of their share, no request number. Open
    `Today`: while the first index runs it says `Indexing the agents' records:` with a
    percentage, then (over an index made before models, right after an install, the sums show after
    the first run's new records, not after a run of the lent reading, and the note stays while the
    models are read) `Today <tokens>` with `7-day average <tokens>` at the right, a bar a day
    with today's whole, a blank for a day without use and `today` under it (the pointer on a bar
    reads `3 days ago · 9M tok · $12.30`), then the projects and the sessions side by side in cards
    with their tokens, and `workbench/usage-index.json` is in the app home; resting the pointer on
    today's tokens shows the agents counted and `<amount> at API list prices`, on a row its folder in
    full with its tokens and amount. Open
    `Accounts`: no dollar sign anywhere in the tab; the limits first, under `Limits left` (`남은 한도`) with a circled `i` whose tooltip says
    the shares are what was left at each reading and how the forecasts are made; each account in a bordered card: the agent's icon as Herdr draws it for
    Claude Code and Codex, the folder semibold, `2 days ago` (`2일 전`) only for values older than 30
    minutes, the plan in a pill at the right, no email; a row a window with its name (`Weekly`,
    `5-hour`, a model's name such as `Fable` for a Claude account whose `.claude.json` has a model's own
    weekly limit), a bar filling the row, filled by the share left, the share left right-aligned (the same
    percent as the Status bar shows for the same window, and the same marks: yellow from 25% left, red
    from 10% left; the Status bar item takes the color of its window with the least left, so it can
    differ from this row's) and the
    reset at the right as `today 06:56`, `tomorrow 06:56`, `Wed 06:56` or `Dec 28 06:56` (`오늘`, `내일`,
    `수`, `12월 28일`); `runs out in about <time>` in yellow between the share and the reset only when
    the forecast says so; resting on a row shows `Weekly 85% left · resets Wed 06:56 · about 32% left at
    reset`; a window whose reset has passed shows `—` and `reset` (`초기화됨`) with no bar groove, unlike
    a window at `0%` whose empty groove shows, its tooltip `Weekly · 4% left before the reset · use since
    the reset unknown`; then `Usage on this computer` and one card headed `Model`: a row per agent
    and model name, the agent's icon and the name with no `Claude ·` or `Codex ·` (`Opus 5.5` once
    however many dated ids it ran under, a Codex model by its id such as `gpt-6.3-astra`), the most
    used in 30 days first, four token counts each; resting on a row shows the agent and its ids;
    `Other models` (`그 밖의 모델`) holds the models unused in 30 days and those the summary summed past its limits, its tooltip naming the models unused in 30 days and only counting the ones the summary summed (`외 1개`), and
    `Unknown model` (`모델 미상`) the tokens of no model named or counted without one from records not read again yet or gone since; under them `Counted since <date> · with records left from <date>` and `– no use recorded` at
    the right when a dash shows; the shares and the resets stand in the same columns in every card; a
    model with billions of tokens reads `9.2B` on one line, no cell wraps onto the row under it;
    no row runs past its card in English or Korean. With more rows than the tab is tall, the scrollbar
    shows at the popup's right edge and the wheel brings the last model row and the notes into view. Esc closes it.
    Press the usage limits item: the popup opens on `Accounts`, faint blocks first when nothing was
    kept, then the sums and the limits; press it again and it closes.
    Before This session's first summary, faint blocks stand where its parts go, and the parts
    take their places without moving when it comes. Press the model
    item again: This session shows the summary at once, with no blocks, and `Today` shows the
    sums it showed before at once, not faint, then the new ones when its run answers. Untick or
    add an account folder in the Settings popup and open it again: `Today` starts from faint
    blocks. Switching tabs moves no label: the shown tab has the selected background, no line
    under it. Leave `Today` open across midnight: at midnight the day before's sums give way to
    faint blocks, then today's come.
17. Press the model item for a Codex session of this computer: This session sums its rollout up
    in tokens: the context now as `<used>` and `/ <window>` with `compaction point unknown` (the
    Agent Section's context number, apart for a moment until Codex writes `token_count` after the
    last request), `Whether it's kept: unknown` for the cache, no tooltip with an amount, the
    writes without `cold (est.)` (or `not recorded` in place of 0 when the rollout names no
    cache writes), and its numbers grow within
    30 seconds of a new response; Today and Accounts work as in step 16. In a terminal of another agent Herdr knows
    (neither Claude Code nor Codex), and for Codex in a space of another machine: the Agent Section
    is the model item alone, Herdr's name and icon for the program, not dim; Step 3's loop with
    `pgrep -f 'lsof -p'` prints no pid while it is the Active session; a press opens the Agent popup, whose header shows the name once and whose This session says `This tab doesn't
    read {name} records` with that name. From a Claude Code terminal whose session is idle and whose
    count holds responses older than the last 512 KiB of its record (it grew past that while the bar followed it),
    focus that agent's terminal and come back: the tokens item shows the count it showed before, not less. In a Claude Code terminal, quit Claude Code, start `codex` and
    press the model item at once, before the bar reads again: nothing opens, and the read of Codex's
    items starts then, without waiting for the next 5-second read. With two agents Herdr's table doesn't list, quit
    one in its terminal and start the other there: the model item shows the new one's name within
    5 seconds, never the first one's beside the new icon.
18. In the Settings popup, `Account folders` lists `~/.claude` with `Claude Code` and `~/.codex`
    with `Codex`. Untick `~/.claude`: a Claude Code Active session of that
    account leaves the bar within 5 seconds, and `accountFolders` in `workbench/settings.json`
    holds its path under `remove`; the Agent popup's `Accounts` shows no card for it, and its
    tokens still count in `Usage on this computer`. Tick it again: it comes back and the key is gone. Press
    `Add Folder…` and pick `~/Documents`: it isn't added, and the note over the list says `Not
    added · no session records · ~/Documents`, its tooltip the whole sentence. With six or more
    folders listed, a scrollbar shows at the list's right edge and the wheel brings the last one
    into view, while the items, the header and `Add Folder…` stay where they are; add a folder with
    records then, and its row is in sight. A path too long for its row loses its start, never its
    last folder, and its tooltip has it whole.
19. In a space on another machine with Claude Code (when you have one): the model, context,
    cache and version show; the tokens and usage limits don't. This session sums it up on that
    machine. With that machine cut off as in step 62, focus a terminal there in a repository you
    read before: the Git items stay, dim with the reason on hover, and a press on them opens
    nothing; they don't go away as for a folder with no repository.
20. In a space on this computer, focus a terminal in a throwaway clone whose branch tracks a
    remote: after the Agent items the bar shows the branch, `Branch <name>` on hover. Run
    `git commit --allow-empty -m check`: `↑1` comes beside it at once, `1 commit to push` on
    hover; `git reset --soft HEAD~1` takes it away. Press the branch: the VCS widget's popup opens
    right above it, its left edge on the item's; press the branch again: it closes. Check out a
    branch with a 120-character name and narrow the window to about 900px: the name ends in `…`
    about 240px after the icon, the tooltip shows it whole, and the System items and the sliders
    icon stay at the right end. Check out the first branch again.
21. Start a merge that conflicts there: the branch and the counts give way to `Merging <name>`
    with a yellow icon at once; `git merge --abort`: the branch comes back.
22. In a clone of a GitHub repository with `gh` signed in, on a branch with a pull request:
    within a few seconds `#<n>` shows with its state's icon color and the checks' badge, and the
    tooltip says the state and the checks (`Pull request #<n> · open · checks passed`). Press
    it: the pull request opens in the browser. Check out a branch with none: the item leaves the
    bar, and the Settings popup's Pull request row says `No pull request · <branch>` under
    its name.
23. In a terminal, run `while sleep 0.5; do pgrep -fl 'gh api --hostname'; done`: a gh about every 60
    seconds. Uncheck Pull request: none for 2 minutes, and its row has no reason line. Check it
    again: one within 60 seconds. Stop the loop.
24. With the Git panel closed, run `git config --global trace2.eventTarget /tmp/git-events.json`
    and count the VCS widget reads, `grep -c '"--format=%gs"' /tmp/git-events.json`, over 60 seconds with the window in
    front (each read of the VCS widget's runs it once). Uncheck Branch, Ahead and behind, Operation in progress and Pull request: the Git
    Section leaves the bar, and the next 60 seconds count about half as many, the VCS widget
    block's alone. Check them again, then `git config --global --unset trace2.eventTarget` and
    remove the file.
25. Read the bar in a space with Claude Code, then switch to a space with another Claude Code
    session never focused before: the Agent items show `—` at full strength with no tooltip, and
    within 5 seconds that session's values. Switch back: the first session's values show at
    once, full strength, and a press on the model item opens nothing until they are read again
    (within 5 seconds); then it opens the Agent popup. Focus a terminal in a folder that holds no
    repository and back: the branch goes and comes back without a `—` in between. Focus a
    terminal in a folder inside a repository, run `git init` there from another space's terminal
    and focus the first terminal again: the branch shown then, and the popup a press on it opens,
    are the new repository's.
26. `herdr-app status` reports no mod error after steps 1–25.

### PR button and PR popup

Each step is one check, by hand, in the `workbench` layout after `node install.mjs`, with `gh`
signed in to two accounts on github.com that have open pull requests. Keep the app home's
`workbench/settings.json` aside first and put it back at the end.

1. On a Mac, `PR` and a number stand between the VCS widget and the Git button, as tall as the Git
   button, with no empty space around them; `PR` alone shows until the first read answers. Dragging
   the strip above the button moves the window. Switch to `main` and back: the number is there
   within 60 seconds.
2. Press it: the popup opens right under it, inside the window, with rows at once. The number is
   `Your turn`'s. The icon is the blue of the Git button's icon and `PR` is as bright as the branch's name in the VCS widget, before
   the press and while the popup is open. Press the button again: it only closes.
3. Point at rows one after another: the … button comes and goes and no title moves. The tooltip
   holds the whole title.
4. Right-click a row near the popup's right and bottom edges, and press … on the last row: the menu
   stays whole inside the popup. Esc closes the menu alone, a second Esc the popup. A press beside
   the menu only closes the menu.
5. Copy Link and Copy Branch Name, each pasted in a terminal, give the address and the branch.
6. Hide Until It Changes on a row of Your turn: the row leaves, the number on the button goes down
   by one, and `Hidden PRs 1` ends the list. Open it, right-click the row, Show Again: both are back.
7. The account menu, opened with the list scrolled down: a login shows its pull requests only, from
   the first, and the button's number stays. Close and open the popup: the login is still chosen.
   Choose All accounts.
8. Keys: ↓ through the whole list with a team's group open (the list scrolls along), ← on a row,
   ← and → on a header, → on a row: its menu opens under its …, Tab: the account menu opens, Space on
   a long title, Enter: the browser opens and the popup closes.
9. Scroll with the wheel and drag the thumb with a team's group open.
10. Narrow the window under 900px: the icon and the number stay, the word goes.
11. Turn the network off and press Refresh: the rows stay, the line under the header names the
    accounts and the reason, and the button's number goes dim. Turn it on and press Refresh.
12. `gh auth status` names the same active account as before step 1, and `ps -axo args` during a
    Refresh shows no token.
13. With the first preferred language Korean, the groups read `내 차례`, `기다리는 중`, `초안`,
    `<이름> 팀` for each team and `봇`.
14. With a space on a repository that has open pull requests, on the branch of one, and a second worktree of
    it on another's branch: the first row says `Current branch`, the same branch as the VCS widget, the
    second the worktree's folder name. Neither row is taller than the rest. Narrowed by a long login or name, the
    folder's name is cut before the login.
15. Point at the second row: a button stands left of …, and no title moves. Press it with a terminal of another space
    in that worktree: the focus goes there. Close that space and press it again: a new space opens on the
    folder. Check another branch out there with the popup open and press it: nothing opens and a notification
    says that the folder isn't on the branch any more.
16. With an agent working in the second worktree, open the popup: a dot in the sidebar's color stands right after the folder's name, and the
    tooltip ends with the agent's name and `working`. Let it ask something, with the popup open: the dot turns to the color of
    `blocked` within a second, and no row moves. Have an agent start another one in a worktree no terminal is in, and press Refresh: that
    worktree's row has a dot, and Go to Work there opens a new space.
17. Right-click a pull request of that repository that no worktree has: Open as Worktree… opens New Worktree
    on its branch. A fork's pull request has no such item.
18. On Windows or Linux, the PR button is right of the VCS widget in the Commit list's toolbar; on
    Linux its popup opens from there inside the window.
19. In an account asked to review as a member of two teams or more: each team with a request has a group, by name, between
    Drafts and Bots, shut at first. Open one, close the popup and open it again: it is open. A row that asks two of the teams names both in
    its tooltip. A long team name is cut with … and its number stays.
20. On your own pull request with a failed check and open conversations, one on earlier code and one a page long or more: right-click its row, Show What's
    Blocking. The popup keeps its size and lists both. Open the long one and read it to its end with the wheel, then with ↓: no line is cut and none jumps.
    A row without either has no such item.
21. Untick one, press Copy What to Fix and paste it in a terminal: the unticked one isn't there, and the button says Copied for a moment. Refresh: it is
    still unticked. Untick all: the button is off.
22. Esc: the list is back as you left it, scrolled and with the keyboard on the same row. Esc again closes the popup. In the view, a line's button opens the
    browser at that conversation or check and closes the popup.
23. On your own pull request where only one GitHub Actions check failed: Show What's Blocking opens it by itself, and within a few seconds the end of its log stands at the
    popup's end with the error in red, in the terminal's font. ↑ reads upward to `Earlier lines are left out` and the check's line, ← shuts it, Enter opens it at the end again,
    at once. Copy What to Fix with it open holds the same lines, each after `> `; shut, only its name and address.
24. A check canceled because no runner took it says why in its annotation and `This check has no log`. Turn the network off, open another check: the reason stands under
    it. Turn it on and press Refresh: its log comes.
25. `herdr-app status` reports no mod error after these steps.
