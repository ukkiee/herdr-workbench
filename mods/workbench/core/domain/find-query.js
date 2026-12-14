// The find bar's rules, the same on every surface that finds (the editor, the rendering, the
// rows): what a query means with its options, which matches it has, and what a replacement
// string puts in their place. No Herdr imports, so it runs under `node --test` and in QuickJS.
// Offsets are UTF-16 code units, as JS strings index them; a "character" below is a code point.

// The characters a whole word is made of: what the words option looks at on each side of a match.
const WORD = /^[\p{L}\p{N}_]$/u;

// Each character the u flag treats as syntax; any other escape is an error there.
const SYNTAX = /[.*+?^${}()|[\]\\]/g;

const OPTIONS = ["matchCase", "words", "regex"];

const NO_CAPTURES = Object.freeze([]);

// queryOf({ text, matchCase, words, regex }) → what the find bar's input means:
//   { ok: true, pattern, words, regex }  pattern is a RegExp, or null for an empty text (no
//                                        matches and nothing to say)
//   { ok: false, error: "invalid" }      the regex does not compile
//   { ok: false, error: "vague" }        the regex matches the empty string, so it would
//                                        match at every place
// The flags are always g and u, m with regex (^ and $ at every line), i without matchCase.
// An option that is not a boolean, or a text that is not a string, throws: that is a caller's
// mistake, not something the user typed.
export function queryOf(query) {
  const { text } = query;
  if (typeof text !== "string") throw new TypeError(`find text must be a string, not ${typeof text}`);
  for (const name of OPTIONS) {
    if (typeof query[name] !== "boolean") throw new TypeError(`find option ${name} must be a boolean, not ${String(query[name])}`);
  }
  const { matchCase, words, regex } = query;
  if (!text) return { ok: true, pattern: null, words, regex };
  const flags = `g${regex ? "m" : ""}${matchCase ? "" : "i"}u`;
  let pattern;
  try {
    pattern = new RegExp(regex ? text : text.replace(SYNTAX, "\\$&"), flags);
  } catch (error) {
    if (error instanceof SyntaxError) return { ok: false, error: "invalid" };
    throw error;
  }
  // A non-global copy: test on the global one would read and move its lastIndex.
  if (regex && new RegExp(pattern.source, flags.replace("g", "")).test("")) return { ok: false, error: "vague" };
  return { ok: true, pattern, words, regex };
}

// The length in code units of the character that starts at `at` (0 at the end).
function unitsAt(text, at) {
  if (at >= text.length) return 0;
  return text.codePointAt(at) > 0xffff ? 2 : 1;
}

// The character that starts at `at`, or "" at the end.
function charAt(text, at) {
  return text.slice(at, at + unitsAt(text, at));
}

// The character that ends at `at`, or "" at the start. A low surrogate with its high one
// before it is one character with it.
function charBefore(text, at) {
  if (at <= 0) return "";
  const low = text.charCodeAt(at - 1);
  const high = at >= 2 ? text.charCodeAt(at - 2) : 0;
  const pair = low >= 0xdc00 && low <= 0xdfff && high >= 0xd800 && high <= 0xdbff;
  return text.slice(pair ? at - 2 : at - 1, at);
}

const isWord = (char) => char !== "" && WORD.test(char);

// Whether the match start..end is cut out of a longer word: its first character and the one
// before it are both word characters, or its last and the one after it are.
function insideWord(text, start, end) {
  return (isWord(charAt(text, start)) && isWord(charBefore(text, start)))
    || (isWord(charBefore(text, end)) && isWord(charAt(text, end)));
}

// matchesFrom(text, query, { from, limit, stop }) → { matches, next, done }: the matches of
// `query` (an ok result of queryOf) in `text` that start at or after `from`, in order, at
// most `limit`. Each is { start, end, captures, groups }: captures the numbered groups
// (undefined where a group took no part), groups the named ones (null when the pattern
// names none).
//   done   true when the search reached the end of the text; false when it stopped at
//          `limit` or because `stop()` said so, and then `next` is where to go on
//   next   where the next call starts (from: next) so the calls together find what one
//          call over the whole text finds
// `stop`, when given, is asked after every attempt (a kept, skipped or missing match), so a
// caller can stop between attempts on its own clock. Every call makes at least one attempt,
// so `next` moves forward or `done` is true.
// A zero-length match is skipped. With words on, a match cut out of a longer word is skipped
// and the search goes on one character after that match's start, so a shorter match inside
// it can still be found.
export function matchesFrom(text, query, { from = 0, limit = Infinity, stop } = {}) {
  if (typeof text !== "string") throw new TypeError(`find needs a string, not ${typeof text}`);
  if (!query || query.ok !== true) throw new TypeError("find needs an ok result of queryOf");
  if (!Number.isInteger(from) || from < 0 || from > text.length) throw new RangeError(`find from ${String(from)} is outside the text`);
  if (!(limit === Infinity || (Number.isInteger(limit) && limit >= 1))) throw new RangeError(`find limit ${String(limit)} is not a count`);
  const matches = [];
  const { pattern, words } = query;
  if (!pattern) return { matches, next: from, done: true };
  let at = from;
  while (at <= text.length) {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (!found) return { matches, next: text.length, done: true };
    const start = found.index;
    const end = start + found[0].length;
    if (start === end) {
      at = start + Math.max(1, unitsAt(text, start));
    } else if (words && insideWord(text, start, end)) {
      at = start + unitsAt(text, start);
    } else {
      at = end;
      matches.push({ start, end, captures: found.length > 1 ? found.slice(1) : NO_CAPTURES, groups: found.groups ?? null });
      if (matches.length >= limit) return { matches, next: at, done: false };
    }
    if (stop && stop()) return { matches, next: at, done: at > text.length };
  }
  return { matches, next: text.length, done: true };
}

// The case changes a replacement can hold (\l, \u, \L, \U, \E).
const CASES = "luLUE";

// replacementOf(query, text) → { ok: true, replacement } to pass to replacedText and
// replaceAllSpan, or { ok: false, error: "malformed", at } with `at` the offset in `text`
// where the fault starts. `query` is an ok result of queryOf.
// With regex off the text goes in as written. With regex on it reads:
//   $1 to $99   a numbered group. Two digits are one number when that group exists, else
//               the first digit is the number and the second is text ($10 with one group is
//               group 1, then "0"), as String.prototype.replace reads them
//   $<name>     a named group
//   $&          the whole match;  $$  a $
//   \n \t \\    a line break, a tab, a backslash
//   \l \u      the next character in lower or upper case, from the text or a group
//   \L \U      what follows in lower or upper case, up to \E or the end
// A $ not followed by one of those ($ at the end, $x, $` or $') is a $.
// Malformed: a group number or name the pattern does not have ($0 included), $< with no >,
// a backslash before any other character, and a backslash at the end.
export function replacementOf(query, text) {
  if (!query || query.ok !== true) throw new TypeError("a replacement needs an ok result of queryOf");
  if (typeof text !== "string") throw new TypeError(`a replacement must be a string, not ${typeof text}`);
  if (!query.regex) return { ok: true, replacement: [text] };
  // The groups a pattern has: an empty alternative makes it match "" so exec lists them all.
  const empty = query.pattern ? new RegExp(`${query.pattern.source}|`, query.pattern.flags.replace("g", "")).exec("") : [""];
  const count = empty.length - 1;
  const names = empty.groups ? Object.keys(empty.groups) : [];
  const parts = [];
  let literal = "";
  const push = (part) => {
    if (literal) parts.push(literal);
    literal = "";
    parts.push(part);
  };
  const malformed = (at) => ({ ok: false, error: "malformed", at });
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    const after = text[i + 1];
    if (char === "\\") {
      if (after === undefined) return malformed(i);
      if (after === "n") literal += "\n";
      else if (after === "t") literal += "\t";
      else if (after === "\\") literal += "\\";
      else if (CASES.includes(after)) push({ case: after });
      else return malformed(i);
      i += 2;
    } else if (char === "$" && after === "$") {
      literal += "$";
      i += 2;
    } else if (char === "$" && after === "&") {
      push({ whole: true });
      i += 2;
    } else if (char === "$" && after === "<") {
      const close = text.indexOf(">", i + 2);
      if (close < 0) return malformed(i);
      const name = text.slice(i + 2, close);
      if (!names.includes(name)) return malformed(i);
      push({ name });
      i = close + 1;
    } else if (char === "$" && after >= "0" && after <= "9") {
      const two = text.slice(i + 1, i + 3);
      const both = /^\d\d$/.test(two) ? Number(two) : 0;
      if (both >= 1 && both <= count) {
        push({ group: both });
        i += 3;
      } else if (Number(after) >= 1 && Number(after) <= count) {
        push({ group: Number(after) });
        i += 2;
      } else {
        return malformed(i);
      }
    } else {
      literal += char;
      i += 1;
    }
  }
  if (literal) parts.push(literal);
  return { ok: true, replacement: parts };
}

const caseOf = (text, how) => (how === "l" || how === "L" ? text.toLowerCase() : text.toUpperCase());

// replacedText(source, match, replacement) → what goes in place of `match` (from matchesFrom
// over `source`), `replacement` an ok result's replacement of replacementOf.
export function replacedText(source, match, replacement) {
  let out = "";
  let next = null;
  let span = null;
  const put = (text) => {
    if (!text) return;
    let shown = span ? caseOf(text, span) : text;
    if (next) {
      const first = charAt(shown, 0);
      shown = caseOf(first, next) + shown.slice(first.length);
      next = null;
    }
    out += shown;
  };
  for (const part of replacement) {
    if (typeof part === "string") put(part);
    else if (part.whole) put(source.slice(match.start, match.end));
    else if (part.group) put(match.captures[part.group - 1] ?? "");
    else if (part.name !== undefined) put(match.groups?.[part.name] ?? "");
    else if (part.case === "l" || part.case === "u") next = part.case;
    else span = part.case === "E" ? null : part.case;
  }
  return out;
}

// replaceAllSpan(source, matches, replacement) → { start, end, text }: one span from the first
// match's start to the last one's end, each match replaced and the text between them kept,
// so replacing it at once is one edit and one undo. null when there are no matches.
export function replaceAllSpan(source, matches, replacement) {
  if (!matches.length) return null;
  const pieces = [];
  spanPieces(source, matches, replacement, pieces);
  return spanOf(matches, pieces);
}

// spanPieces(source, matches, replacement, pieces, { from, stop }) → the index of the next
// match still to do: the pieces of replaceAllSpan's text for the matches from `from` on, pushed
// onto `pieces` (the text before each match, then its replacement), so the span can be made a
// part at a time. `stop`, when given, is asked after each match, as matchesFrom asks it.
export function spanPieces(source, matches, replacement, pieces, { from = 0, stop } = {}) {
  let k = from;
  while (k < matches.length) {
    const match = matches[k];
    pieces.push(source.slice(k ? matches[k - 1].end : match.start, match.start), replacedText(source, match, replacement));
    k++;
    if (stop && stop()) break;
  }
  return k;
}

// spanOf(matches, pieces) → replaceAllSpan's span once spanPieces has done every match. The
// pieces are joined once, at the end, so the text is copied once.
export function spanOf(matches, pieces) {
  return { start: matches[0].start, end: matches.at(-1).end, text: pieces.join("") };
}
