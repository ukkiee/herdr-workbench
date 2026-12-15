// The Active session: the agent the Agent Section follows. The focused pane's agent; on a pane
// that isn't one, the agent focused last in the same space; nothing once that agent's pane
// closes or the agent moves to another space. Herdr keeps no focus history, so the Status bar
// calls this on every draw (focus changes redraw it) and keeps the memory it returns. Pure: no
// `herdr`, tested by active-session.test.mjs.

// followAgent(memory, { focused, agents, spaces }) → { memory, agent }
//   memory: per space id, the address of the agent focused last there ({} at first). The same
//           object comes back when nothing changed.
//   focused, agents, spaces: Herdr's focused(), agents() and spaces()
//   agent: the AgentInfo followed, or null
export function followAgent(memory, { focused, agents, spaces }) {
  const kept = forgetSpaces(memory ?? {}, spaces ?? []);
  if (!focused?.space) return { memory: kept, agent: null };
  const space = focused.space;
  const list = agents ?? [];
  const here = list.find((one) => one.space === space && focusedOn(one, focused));
  if (here) return { memory: kept[space] === here.address ? kept : { ...kept, [space]: here.address }, agent: here };
  const remembered = kept[space];
  if (remembered === undefined) return { memory: kept, agent: null };
  const still = list.find((one) => one.address === remembered && one.space === space);
  if (still) return { memory: kept, agent: still };
  const { [space]: _gone, ...rest } = kept;
  return { memory: rest, agent: null };
}

// A layout terminal block has the focus with no pane: its terminal, or the agent an agent block
// shows, names the agent then.
function focusedOn(agent, focused) {
  if (focused.pane) return agent.pane === focused.pane;
  return agent.address === focused.terminal || agent.address === focused.agent;
}

function forgetSpaces(memory, spaces) {
  const listed = new Set(spaces.map((space) => space.id));
  const gone = Object.keys(memory).filter((id) => !listed.has(id));
  if (!gone.length) return memory;
  const kept = { ...memory };
  for (const id of gone) delete kept[id];
  return kept;
}

// agentKind(agent) → "claude" | "codex" | null: which agent's records it has, by what the agent
// reported (AgentInfo.app) or the program Herdr knows it runs.
export function agentKind(agent) {
  if (!agent) return null;
  if (agent.app === "claude-code" || agent.program?.key === "claude") return "claude";
  if (agent.app === "codex" || agent.program?.key === "codex") return "codex";
  return null;
}
