// Where code rows (code-rows.js) start when a file opens at a line: a cmd-click on
// `src/app.ts:42:7` that no editor pane takes opens a viewer popup whose props carry the line
// (open-file.js popupOpening), and its code or source rows show that line, marked. No Herdr
// imports, so it runs under `node --test`.
import { openingOf } from "../../../core/app/request.js";

// The line a viewer popup's props ask its rows to start at, as { line, column } (1-based, column
// null for none), or null: no line, or one request.js openingOf refuses, which the popup then
// shows from the top. The writer (open-file.js popupOpening) and this reader check it alike.
export function popupStart(props) {
  if (props?.line === undefined || props.line === null) return null;
  try {
    const { line, column } = openingOf({ how: "preview", line: props.line, column: props.column ?? null });
    return { line, column };
  } catch {
    return null;
  }
}

// The rows shown for 1-based `line` among `count` rows of which `fit` whole ones fit the view
// (windowed-list.js): { mark, top }, 0-based. `mark` is the line's row, the last row for a line
// past the end, null with no rows. `top`, the first row drawn, puts the mark in the middle of
// the view, as far as the rows above and below allow: never past the last screenful.
export function aimedRows({ line, count, fit }) {
  if (count < 1) return { mark: null, top: 0 };
  const mark = Math.min(Math.max(line, 1), count) - 1;
  const rows = Math.max(1, fit);
  const top = Math.max(0, Math.min(mark - Math.floor((rows - 1) / 2), count - rows));
  return { mark, top };
}
