// What the Status bar knows of Claude models by their id alone: a short name to show, the
// context window and where Claude Code compacts on its own, and the API list prices the
// tokens item turns tokens into money with. Pure: no `herdr`, tested by claude-models.test.mjs.
//
// Gotchas:
// - The window is not in the session record. It follows Claude Code's model configuration
//   page: Fable models, Sonnet 5 and later, Haiku 5.5 and Opus 4.7 and later run with a 1M
//   window by default. That page says they compact near 400K, but the records show Claude Code
//   starting about 35K earlier, so NATIVE_COMPACT_AT is what the records show. Opus 4.6 and
//   Sonnet 4.6 reach 1M only as their "[1m]" variant and otherwise have 200K. A window lowered
//   by an environment variable (CLAUDE_CODE_DISABLE_1M_CONTEXT, CLAUDE_CODE_AUTO_COMPACT_WINDOW)
//   can't be seen from here.
// - The records also show those models compacting after about 55 minutes without a request, before
//   an hour's cache runs out, from about IDLE_COMPACT_FROM on. Claude Code documents no such rule
//   and doesn't always do it, so it is only ever said as something that may happen.
// - The prices are the list prices of the date in PRICES_AS_OF, not what a subscription is
//   billed. A model missing here, and a request in fast mode, get no amount.

const K = 1000;
const M = 1000 * K;
const NATIVE_COMPACT_AT = 365 * K, IDLE_COMPACT_FROM = 200 * K;

// claude-<family>-<major>[-<minor>][-<yyyymmdd>][[1m]]
const MODEL_ID = /^claude-(opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(\[1m\])?$/;
const FAMILY_NAMES = { opus: "Opus", sonnet: "Sonnet", haiku: "Haiku", fable: "Fable", mythos: "Mythos" };

function parse(model) {
  const found = MODEL_ID.exec(String(model ?? ""));
  if (!found) return null;
  const major = Number(found[2]), minor = found[3] === undefined ? 0 : Number(found[3]);
  return { family: found[1], major, minor, oneM: Boolean(found[4]), key: `${found[1]}-${major}.${minor}` };
}

const atLeast = (one, major, minor) => one.major > major || (one.major === major && one.minor >= minor);

// modelName("claude-opus-5-5") → "Opus 5.5"; an id it doesn't know stays as it is.
export function modelName(model) {
  const one = parse(model);
  if (!one) return String(model ?? "");
  return `${FAMILY_NAMES[one.family]} ${one.major}${one.minor ? `.${one.minor}` : ""}`;
}

// windowOf(model, requested) → { window, compactAt, idleFrom } in tokens, or null for a model the
// rules don't cover. idleFrom: the context from which an idle session may be compacted too, null
// for a model not seen to. requested: the model the session asked for (the record's
// requestedModel), which alone carries a "[1m]" suffix.
export function windowOf(model, requested) {
  const one = parse(model);
  if (!one || one.family === "mythos") return null;
  const native = one.family === "fable"
    || (one.family === "sonnet" && atLeast(one, 5, 0))
    || (one.family === "haiku" && atLeast(one, 5, 5))
    || (one.family === "opus" && atLeast(one, 4, 7));
  if (native) return { window: M, compactAt: NATIVE_COMPACT_AT, idleFrom: IDLE_COMPACT_FROM };
  const asked = parse(requested);
  const oneM = one.oneM || Boolean(asked?.oneM && asked.key === one.key);
  if (oneM && (one.family === "opus" || one.family === "sonnet") && one.major === 4 && one.minor === 6) return { window: M, compactAt: M, idleFrom: null };
  return { window: 200 * K, compactAt: 200 * K, idleFrom: null };
}

// nameRules() → what modelName names by, as plain data, for a helper that names models apart from
// the mod (usage-index.js): pattern is the model id pattern's source, as in priceRules; families
// the name of each family. A helper's copy of the naming is checked against modelName by
// usage-index.test.mjs.
export function nameRules() {
  return { pattern: MODEL_ID.source, families: { ...FAMILY_NAMES } };
}

// The day the prices below were read from the API pricing page.
export const PRICES_AS_OF = "2026-12-11";

// Dollars per million tokens: input, a 5-minute cache write, a 1-hour cache write, a cache
// read, output. Haiku 5.5 costs more for a prompt over LONG_PROMPT tokens.
const price = (input, write5m, write1h, read, output) => ({ input, write5m, write1h, read, output });
const PRICES = {
  "fable-5.2": price(8, 10, 16, 0.2, 40),
  "mythos-5.2": price(8, 10, 16, 0.2, 40),
  "fable-5.1": price(10, 12.5, 20, 0.25, 50),
  "mythos-5.1": price(10, 12.5, 20, 0.25, 50),
  "fable-5.0": price(10, 12.5, 20, 1, 50),
  "mythos-5.0": price(10, 12.5, 20, 1, 50),
  "opus-5.5": price(4, 5, 8, 0.2, 20),
  "opus-5.0": price(5, 6.25, 10, 0.5, 25),
  "opus-4.8": price(5, 6.25, 10, 0.5, 25),
  "opus-4.7": price(5, 6.25, 10, 0.5, 25),
  "opus-4.6": price(5, 6.25, 10, 0.5, 25),
  "opus-4.5": price(5, 6.25, 10, 0.5, 25),
  "opus-4.1": price(15, 18.75, 30, 1.5, 75),
  "opus-4.0": price(15, 18.75, 30, 1.5, 75),
  "sonnet-5.5": price(2, 2.5, 4, 0.1, 10),
  "sonnet-4.6": price(3, 3.75, 6, 0.3, 15),
  "sonnet-4.5": price(3, 3.75, 6, 0.3, 15),
  "sonnet-4.0": price(3, 3.75, 6, 0.3, 15),
  "haiku-5.5": price(0.1, 0.125, 0.2, 0.01, 0.5),
  "haiku-4.5": price(1, 1.25, 2, 0.1, 5),
};
const LONG_PROMPT = 100 * K;
const LONG_PRICES = { "haiku-5.5": price(0.5, 0.625, 1, 0.05, 2.5) };
// US-only inference costs this much more on every kind of token.
const US_ONLY = 1.1;

// priceRules() → the prices and rules costOf goes by, as plain data, for a helper that prices
// requests apart from the mod (session-helper.js): pattern is the model id pattern's source,
// whose groups are family, major, minor; prices and long by "<family>-<major>.<minor>"; long
// applies past longPrompt prompt tokens; usOnly multiplies a US-only request.
export function priceRules() {
  return { pattern: MODEL_ID.source, prices: PRICES, long: LONG_PRICES, longPrompt: LONG_PROMPT, usOnly: US_ONLY };
}

// tokenCount(value) → a usage field's tokens: a finite positive number, else 0 (a string, an array
// or an object counts nothing).
export const tokenCount = (value) => (Number.isFinite(value) && value > 0 ? value : 0);

// tokensOf(usage) → { input, write5m, write1h, read, output } from a record's message.usage.
// A cache write the record doesn't split by lifetime counts as a 5-minute one.
export function tokensOf(usage) {
  const n = tokenCount;
  const written = n(usage?.cache_creation_input_tokens);
  const split = usage?.cache_creation;
  const write1h = n(split?.ephemeral_1h_input_tokens);
  const write5m = split ? n(split.ephemeral_5m_input_tokens) : written;
  return { input: n(usage?.input_tokens), write5m, write1h, read: n(usage?.cache_read_input_tokens), output: n(usage?.output_tokens) };
}

// costOf(model, usage) → dollars at list prices for one request, or null when the model has no
// price here or the request ran in fast mode. usage: the record's message.usage.
export function costOf(model, usage) {
  const one = parse(model);
  if (!one || (usage?.speed && usage.speed !== "standard")) return null;
  const tokens = tokensOf(usage);
  const prompt = tokens.input + tokens.write5m + tokens.write1h + tokens.read;
  const rate = (prompt > LONG_PROMPT && LONG_PRICES[one.key]) || PRICES[one.key];
  if (!rate) return null;
  const dollars = (tokens.input * rate.input + tokens.write5m * rate.write5m + tokens.write1h * rate.write1h
    + tokens.read * rate.read + tokens.output * rate.output) / M;
  return usage?.inference_geo === "us" ? dollars * US_ONLY : dollars;
}
