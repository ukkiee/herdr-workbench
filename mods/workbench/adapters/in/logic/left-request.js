// A request one screen posts on the bus for a side panel (log-path.js, files-reveal.js), as the
// panel's copy that starts after it was posted finds it. The sender brings the panel forward and
// then posts, and Herdr starts a copy the first time it shows: such a copy's side of the bus
// starts past every event posted before it (bus.js makeCopy), so it looks among the events the
// bus still keeps (leftFor). A copy that acted on a request posts "<type>-taken" with the
// request's key (tookEvent), so a copy started later doesn't act on it again; the key also keeps
// a copy that gets a request both ways from acting twice (takenAlready).
//
// A request carries { type, key, space }: key tells it from every other; space is the active
// space of the window that asked, so only that window's panel takes it.

// The type of the event a copy posts once it has acted on a request of `type`.
export const takenType = (type) => `${type}-taken`;

// tookEvent(e) → { type: "<e.type>-taken", key }: the event a copy posts once it acted on `e`.
export const tookEvent = (e) => ({ type: takenType(e.type), key: e.key });

// Whether `e` is the request whose key a copy kept as the one it acted on last (`taken`). A
// request with no key is never taken for it.
export const takenAlready = (e, taken) => typeof e?.key === "string" && e.key === taken;

// leftFor(events, type, space) → the newest request of `type` in `events` (what the bus still
// keeps, oldest first: bus.js take) for the window whose active space is `space` that no copy has
// said it took, or null. A request with no key is never found: nothing could say it was taken.
// Its time is not checked here: the panel's own rule does, when the copy takes it.
export function leftFor(events, type, space) {
  const list = Array.isArray(events) ? events : [];
  const done = takenType(type);
  const taken = new Set(list.filter((e) => e?.type === done && typeof e.key === "string").map((e) => e.key));
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (e?.type === type && typeof e.key === "string" && (e.space ?? null) === (space ?? null)) return taken.has(e.key) ? null : e;
  }
  return null;
}
