// Which lines a text changed against a base text (the file as the last commit has it), moving
// between those changes, and the edit that puts a change's base lines back. Pure: no "herdr",
// so node tests it as is (line-changes.test.mjs).
//
// Both texts are cut at "\n" and each line loses one "\r" at its end, so a CRLF text and its LF
// base (a repository that converts line ends) have the same lines. A text's last newline makes
// no line: "a\nb" and "a\nb\n" are the same two lines. So a change of line ends alone, or of
// the last newline alone, shows no change.
//
// Lines are counted from 0 and a range is [start, end) of the text's lines and [baseStart,
// baseEnd) of the base's:
//   added       text lines with no base lines
//   deleted     base lines with no text lines: start === end, the line they went before
//   modified    text lines in place of base lines
//   whitespace  a modified range whose lines on both sides, joined without any whitespace,
//               are the same text
// A deletion holds the line after it (start), as that is where it is shown and acted on.
//
//   sameRuns(a, b) → [[x, y, length]] or null
//   lineChanges(base, text) → { ranges } or null
//   nextChange(ranges, line), prevChange(ranges, line) → a range or null
//   rollbackEdit(base, text, ranges, from, to) → { from, to, text } or null

// The lines `a` and `b` share, as runs [x, y, length] in order (Myers' diff: the fewest lines
// put in and taken out), or null past DIFF_STEPS: the lines read and compared, about 0.5 µs a
// step in the app's engine, so the diff stops within about 40 ms (a text can be 400,000
// characters).
const DIFF_STEPS = 80000;
export function sameRuns(a, b) {
  if (a.length + b.length > DIFF_STEPS) return null;
  const ids = new Map(), id = (s) => { let v = ids.get(s); if (v === undefined) ids.set(s, v = ids.size); return v; };
  const A = Int32Array.from(a, id), B = Int32Array.from(b, id);
  const n = A.length, m = B.length, off = n + m + 1;
  const v = new Int32Array(2 * off + 2);
  // trace[d]: v for the diagonals -d..d as it was when round d began.
  const trace = [];
  let steps = n + m, end = -1;
  for (let d = 0; d <= n + m && end < 0; d++) {
    trace.push(v.slice(off - d, off + d + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && A[x] === B[y]) { x += 1; y += 1; steps += 1; }
      steps += 1;
      if (steps > DIFF_STEPS) return null;
      v[off + k] = x;
      if (x >= n && y >= m) { end = d; break; }
    }
  }
  if (end < 0) return null;
  const runs = [];
  let x = n, y = m;
  for (let d = end; d > 0; d--) {
    const t = trace[d], at = (k) => t[k + d];
    const k = x - y;
    const down = k === -d || (k !== d && at(k - 1) < at(k + 1));
    const px = at(down ? k + 1 : k - 1), py = px - (down ? k + 1 : k - 1);
    const sx = down ? px : px + 1;
    if (x > sx) runs.push([sx, sx - k, x - sx]);
    x = px; y = py;
  }
  if (x > 0) runs.push([0, 0, x]);
  return runs.reverse();
}

// The lines of a text, without their "\n", and with a missing last newline told apart.
function linesOf(text) {
  const raw = text.split("\n");
  const closed = text === "" || text.endsWith("\n");
  return { raw, closed, count: closed ? raw.length - 1 : raw.length };
}

const bare = (line) => (line.endsWith("\r") ? line.slice(0, -1) : line);
const squeezed = (lines) => lines.join("").replace(/\s+/g, "");

// lineChanges(base, text) → { ranges } in order of their lines, or null when the line diff would
// take more than DIFF_STEPS. Lines the two texts share at the top and the bottom are set aside
// first, so a long file with a few changes stays well under the limit.
export function lineChanges(base, text) {
  const a = base.split("\n").slice(0, linesOf(base).count).map(bare);
  const b = text.split("\n").slice(0, linesOf(text).count).map(bare);
  let top = 0, bottom = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top += 1;
  while (bottom < a.length - top && bottom < b.length - top && a[a.length - 1 - bottom] === b[b.length - 1 - bottom]) bottom += 1;
  const runs = sameRuns(a.slice(top, a.length - bottom), b.slice(top, b.length - bottom));
  if (!runs) return null;
  const ranges = [];
  let x0 = 0, y0 = 0;
  for (const [x, y, length] of [...runs, [a.length - bottom - top, b.length - bottom - top, 0]]) {
    if (x > x0 || y > y0) {
      const baseStart = top + x0, baseEnd = top + x, start = top + y0, end = top + y;
      const kind = baseStart === baseEnd ? "added" : start === end ? "deleted"
        : squeezed(a.slice(baseStart, baseEnd)) === squeezed(b.slice(start, end)) ? "whitespace" : "modified";
      ranges.push({ kind, start, end, baseStart, baseEnd });
    }
    x0 = x + length; y0 = y + length;
  }
  return { ranges };
}

// Whether a range is on the lines [from, to].
const touches = (range, from, to) => (range.start === range.end ? range.start >= from && range.start <= to : range.start <= to && range.end > from);

// nextChange(ranges, line) → the first range that starts below line `line` and doesn't hold it,
// or null after the last one: the move stops there.
export function nextChange(ranges, line) {
  return ranges.find((range) => range.start > line) ?? null;
}

// prevChange(ranges, line) → the last range that starts above line `line` and doesn't hold it,
// or null before the first one.
export function prevChange(ranges, line) {
  for (let i = ranges.length - 1; i >= 0; i--) if (ranges[i].start < line && !touches(ranges[i], line, line)) return ranges[i];
  return null;
}

// rollbackEdit(base, text, ranges, from, to = from) → the edit { from, to, text } (UTF-16
// offsets in `text`) that puts back the base lines of every range of lineChanges(base, text)
// on the lines [from, to], or null when none is. Lines between two such ranges stay as they
// are. The base lines go in with the text's own line end, its first one ("\n" when it has
// none): a CRLF text stays CRLF though its base is LF. A base line that ends in "\r" of its own
// goes in with "\r\n" after it, as that "\r" would be read as part of the line end. A deletion
// after a last line without a newline has no line of its own, so that last line holds it too.
// An empty text has no last newline to keep, so it takes the base's.
export function rollbackEdit(base, text, ranges, from, to = from) {
  const lines = linesOf(text);
  const last = lines.raw.length - 1;
  const picked = ranges.filter((range) => touches(range, from, to) || (range.start > last && to >= last && range.start === range.end));
  if (!picked.length) return null;
  const baseLines = base.split("\n").slice(0, linesOf(base).count).map(bare);
  const end = /\r?\n/.exec(text)?.[0] ?? /\r?\n/.exec(base)?.[0] ?? "\n";
  // The edit is worked out on the text with a newline after every line, its last one too, so
  // every piece it puts together ends in one; a missing last newline is dealt with after.
  // A last line without a newline that ends in "\r" loses it as a line end would: "\n" after it
  // keeps it that, where "\r\n" would make it a letter of the line.
  const tail = !lines.closed && text.endsWith("\r") ? "\n" : end;
  const whole = lines.closed ? text : text + tail;
  const endOf = (line) => (end === "\n" && line.endsWith("\r") ? "\r\n" : end);
  const raw = linesOf(whole).raw;
  const offsets = [0];
  for (const line of raw) offsets.push(offsets[offsets.length - 1] + line.length + 1);
  const first = picked[0], final = picked[picked.length - 1];
  let put = "";
  for (let i = 0; i < picked.length; i++) {
    const range = picked[i];
    if (i > 0) put += whole.slice(offsets[picked[i - 1].end], offsets[range.start]);
    for (const line of baseLines.slice(range.baseStart, range.baseEnd)) put += line + endOf(line);
  }
  let start = offsets[first.start], stop = offsets[final.end];
  if ((!lines.closed || (text === "" && !linesOf(base).closed)) && final.end === lines.count) {
    // The edit reaches a last line without a newline, so the text it leaves has none after its
    // last line either. That line is the last base line put in, or else the text's line before
    // the edit. An empty last line keeps its newline: without one it would be no line at all.
    stop = text.length;
    if (start > text.length) { start = text.length; put = tail + put; }
    const fromBase = final.baseEnd > final.baseStart;
    // A base line has lost its line end's "\r" already; a text line has not.
    const lastLine = fromBase ? baseLines[final.baseEnd - 1] : final.start > 0 ? raw[final.start - 1] : "";
    const lastText = fromBase ? lastLine : bare(lastLine);
    if (lastText !== "") {
      // A last line without a newline loses one "\r" at its end too, so a line whose own last
      // letter is "\r" keeps the "\r" of its line end; else a CRLF line end goes whole.
      const own = lastText.endsWith("\r");
      const cut = own ? 1 : fromBase ? end.length : lastLine.endsWith("\r") ? 2 : 1;
      if (put === "") start -= cut;
      else put = put.slice(0, -cut);
    }
  }
  // The editor moves a selection end inside a CRLF to before its "\r" (docs/herdr-mod-platform.md,
  // set_selected_range), so an end there takes the whole CRLF and puts back the part that stays.
  if (text[start - 1] === "\r" && text[start] === "\n") { start -= 1; put = "\r" + put; }
  if (text[stop - 1] === "\r" && text[stop] === "\n") { stop += 1; put += "\n"; }
  return { from: start, to: stop, text: put };
}
