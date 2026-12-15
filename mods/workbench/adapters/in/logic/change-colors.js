// The theme color of each kind of changed line range (core/domain/line-changes.js), for the
// change marks beside the editor. Added, modified and deleted are a file's status colors in the
// Git screens; a range changed only in whitespace has its own.
export const CHANGE_COLORS = Object.freeze({ added: "ansi2", modified: "ansi4", whitespace: "ansi3", deleted: "muted" });

// The color of `kind` in theme `t`; a kind that isn't one of CHANGE_COLORS' is refused.
export function changeColor(t, kind) {
  if (!Object.prototype.hasOwnProperty.call(CHANGE_COLORS, kind)) throw new Error(`no change kind ${String(kind)}`);
  return t[CHANGE_COLORS[kind]];
}
