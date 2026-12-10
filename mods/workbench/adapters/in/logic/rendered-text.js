// What a TextView shows of one block's inline markdown, with the source span each shown
// character came from: a find matches the words a person sees and paints them through
// TextView highlight_range, which takes source offsets. It follows CommonMark as far as a
// find needs: escapes, code spans, emphasis and strikethrough marks, links and images,
// autolinks, inline HTML and entities (every HTML named one, html-entities.js). A line break
// shows as one space. No Herdr imports, so it runs under `node --test`.
//
//   visibleOf(source, labels) -> { text, from, to }
//     text: the shown characters; text[i] came from source.slice(from[i], to[i]).
//     labels: the document's reference link labels, normalized (labelOf), so [text][ref]
//     and [ref] are links only when that reference exists, as in CommonMark.
import { namedEntity } from "./html-entities.js";

const PUNCT = /[!-/:-@[-`{-~]/;
const SPACE = /\s/u;
const PUNCTUATION = /[\p{P}\p{S}]/u;
const AUTOLINK = /^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/;
const EMAIL = /^<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*)>/;
const TAG = /^(?:<!--[\s\S]*?-->|<\/?[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][\w.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>)/;
const ENTITY = /^&(?:#(\d{1,7})|#[xX]([0-9A-Fa-f]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));/;

// A reference label as CommonMark compares them: case and runs of white space don't count.
export const labelOf = (label) => String(label).trim().replace(/\s+/g, " ").toLowerCase();

export function visibleOf(source, labels = new Set()) {
  const s = String(source ?? "");
  const atoms = atomsOf(s, 0, s.length, labels);
  let text = "";
  const from = [];
  const to = [];
  for (const atom of atoms) {
    if (atom.hidden) continue;
    text += atom.ch;
    from.push(atom.from);
    to.push(atom.to);
  }
  return { text, from, to };
}

// The atoms of s[start, end): one per source character or escape, each shown or hidden.
function atomsOf(s, start, end, labels) {
  const atoms = [];
  const runs = [];
  const shown = (ch, from, to) => atoms.push({ ch, from, to, hidden: false });
  const hidden = (from, to) => {
    for (let i = from; i < to; i++) atoms.push({ ch: s[i], from: i, to: i + 1, hidden: true });
  };
  let i = start;
  while (i < end) {
    const ch = s[i];
    if (ch === "\\" && i + 1 < end && (PUNCT.test(s[i + 1]) || s[i + 1] === "\n")) {
      shown(s[i + 1] === "\n" ? " " : s[i + 1], i, i + 2);
      i += 2;
      if (s[i - 1] === "\n") i = skipIndent(s, i, end, atoms);
      continue;
    }
    if (ch === "`") {
      const span = codeSpanAt(s, i, end);
      if (span) {
        hidden(i, span.open);
        const inner = s.slice(span.open, span.close);
        // One space on each side of the code is dropped, as CommonMark does.
        const strip = /^[ \n]/.test(inner) && /[ \n]$/.test(inner) && /[^ \n]/.test(inner) ? 1 : 0;
        hidden(span.open, span.open + strip);
        for (let k = span.open + strip; k < span.close - strip; k++) shown(s[k] === "\n" ? " " : s[k], k, k + 1);
        hidden(span.close - strip, span.end);
        i = span.end;
        continue;
      }
      let k = i;
      while (k < end && s[k] === "`") shown("`", k, ++k);
      i = k;
      continue;
    }
    if (ch === "<") {
      const rest = s.slice(i, end);
      const link = rest.match(AUTOLINK) ?? rest.match(EMAIL);
      if (link) {
        hidden(i, i + 1);
        for (let k = i + 1; k < i + 1 + link[1].length; k++) shown(s[k], k, k + 1);
        hidden(i + 1 + link[1].length, i + link[0].length);
        i += link[0].length;
        continue;
      }
      const tag = rest.match(TAG);
      if (tag) {
        hidden(i, i + tag[0].length);
        i += tag[0].length;
        continue;
      }
    }
    if (ch === "&") {
      const entity = s.slice(i, end).match(ENTITY);
      const decoded = entity && decode(entity);
      if (decoded) {
        for (const unit of decoded.split("")) shown(unit, i, i + entity[0].length);
        i += entity[0].length;
        continue;
      }
    }
    if (ch === "[" || (ch === "!" && s[i + 1] === "[")) {
      const link = linkAt(s, ch === "!" ? i + 1 : i, end, labels);
      if (link) {
        if (ch === "!") hidden(i, link.end);
        else {
          hidden(i, i + 1);
          atoms.push(...atomsOf(s, i + 1, link.textEnd, labels));
          hidden(link.textEnd, link.end);
        }
        i = link.end;
        continue;
      }
    }
    if (ch === "*" || ch === "_" || ch === "~") {
      let k = i;
      while (k < end && s[k] === ch) k++;
      const prev = i > start ? s[i - 1] : " ";
      const next = k < end ? s[k] : " ";
      const left = !SPACE.test(next) && (!PUNCTUATION.test(next) || SPACE.test(prev) || PUNCTUATION.test(prev));
      const right = !SPACE.test(prev) && (!PUNCTUATION.test(prev) || SPACE.test(next) || PUNCTUATION.test(next));
      const open = ch === "_" ? left && (!right || PUNCTUATION.test(prev)) : left;
      const close = ch === "_" ? right && (!left || PUNCTUATION.test(next)) : right;
      const first = atoms.length;
      for (let m = i; m < k; m++) shown(ch, m, m + 1);
      runs.push({ ch, open, close, left: first, right: atoms.length });
      i = k;
      continue;
    }
    if (ch === "\n") {
      // Spaces before a line break and the next line's indent show as nothing: the break is
      // one space.
      for (let k = atoms.length - 1; k >= 0 && !atoms[k].hidden && (atoms[k].ch === " " || atoms[k].ch === "\t") && atoms[k].to === atoms[k].from + 1; k--) {
        atoms[k].hidden = true;
      }
      shown(" ", i, i + 1);
      i = skipIndent(s, i + 1, end, atoms);
      continue;
    }
    shown(ch, i, i + 1);
    i += 1;
  }
  pairRuns(runs, atoms);
  return atoms;
}

function skipIndent(s, i, end, atoms) {
  let k = i;
  while (k < end && (s[k] === " " || s[k] === "\t")) {
    atoms.push({ ch: s[k], from: k, to: k + 1, hidden: true });
    k++;
  }
  return k;
}

// A code span opening at s[i]: a run of backticks closed by the next run of the same length.
function codeSpanAt(s, i, end) {
  let open = i;
  while (open < end && s[open] === "`") open++;
  const size = open - i;
  let k = open;
  while (k < end) {
    if (s[k] !== "`") {
      k++;
      continue;
    }
    let close = k;
    while (close < end && s[close] === "`") close++;
    if (close - k === size) return { open, close: k, end: close };
    k = close;
  }
  return null;
}

// A link whose text starts at s[i] ("["): its text's end and the link's end, or null when
// the brackets close nothing CommonMark reads as a link.
function linkAt(s, i, end, labels) {
  const textEnd = closingOf(s, i, end, "[", "]");
  if (textEnd < 0) return null;
  const after = textEnd + 1;
  if (s[after] === "(") {
    const close = closingOf(s, after, end, "(", ")");
    if (close >= 0) return { textEnd, end: close + 1 };
  }
  if (s[after] === "[") {
    const close = closingOf(s, after, end, "[", "]");
    if (close >= 0) {
      const label = close === after + 1 ? s.slice(i + 1, textEnd) : s.slice(after + 1, close);
      if (labels.has(labelOf(label))) return { textEnd, end: close + 1 };
    }
  }
  if (labels.has(labelOf(s.slice(i + 1, textEnd)))) return { textEnd, end: after };
  return null;
}

// Where the bracket opened at s[i] closes, past nested pairs, escapes and code spans; -1
// when it doesn't.
function closingOf(s, i, end, open, close) {
  let depth = 0;
  for (let k = i; k < end; k++) {
    if (s[k] === "\\") {
      k++;
      continue;
    }
    if (s[k] === "`") {
      const span = codeSpanAt(s, k, end);
      if (span) {
        k = span.end - 1;
        continue;
      }
    }
    if (s[k] === open) depth++;
    else if (s[k] === close && --depth === 0) return k;
  }
  return -1;
}

function decode([, decimal, hex, name]) {
  if (name) return namedEntity(name);
  const code = decimal ? Number(decimal) : parseInt(hex, 16);
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "\ufffd";
}

// Emphasis and strikethrough: a closing run takes the nearest opening run of the same mark
// before it, and both hide the marks they share (at most two for * and _, all of a ~ run of
// the same length). Runs left without a partner show as written.
function pairRuns(runs, atoms) {
  for (let c = 0; c < runs.length; c++) {
    const closer = runs[c];
    if (!closer.close) continue;
    while (closer.right > closer.left) {
      let o = c - 1;
      for (; o >= 0; o--) {
        const opener = runs[o];
        if (opener.ch !== closer.ch || !opener.open || opener.right <= opener.left) continue;
        if (closer.ch === "~" && opener.right - opener.left !== closer.right - closer.left) continue;
        break;
      }
      if (o < 0) break;
      const opener = runs[o];
      const size = closer.ch === "~"
        ? closer.right - closer.left
        : Math.min(opener.right - opener.left, closer.right - closer.left, 2);
      for (let k = 0; k < size; k++) {
        atoms[--opener.right].hidden = true;
        atoms[closer.left++].hidden = true;
      }
      for (let m = o + 1; m < c; m++) runs[m].open = false;
    }
  }
}
