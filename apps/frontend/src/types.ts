export type Status = "idle" | "working" | "blocked" | "offline";
export type Department = "management" | "development" | "research" | "design" | "operations" | "qa";
export interface Agent {
  id: string; name: string; display_name?: string; role: string; department: Department; status: Status;
  current_task: string | null; block_kind?: string | null; block_reason?: string | null; permission_level: 1 | 2 | 3 | 4; provider: string; model: string | null;
  skills: string[]; tools: string[]; system_instructions: string;
}
export interface BusEvent { id: string; ts: number; type: string; source: string; agent_id: string | null; payload: Record<string, any>; }
export interface SystemInfo {
  info: { os: string; os_version: string; arch: string; hostname: string; python: string; cpu_count: number };
  tools: Record<string, { installed: boolean; path: string | null; version: string | null }>;
  metrics: Metrics;
}
export interface Metrics { cpu_percent: number; mem_percent: number; mem_used: number; mem_total: number; disk_percent: number }
