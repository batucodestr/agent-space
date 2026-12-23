/** People-facing agent names come from the backend (each agent's display_name: Turkish for the seeded agents, the agent's own name otherwise). */
type Named = { id: string; name: string; display_name?: string };
export const agentName = (a: Named | undefined | null, fallback = "") => (a ? a.display_name ?? a.name : fallback);
export const agentNameById = (agents: Record<string, Named>, id: string) => (agents[id] ? agentName(agents[id]) : id);
