from __future__ import annotations

import uuid
from typing import Literal

from pydantic import BaseModel, Field, computed_field

from .events import Event, EventBus

Status = Literal["idle", "working", "blocked", "offline"]
Department = Literal["management", "development", "research", "design", "operations", "qa"]
# LEVEL 1 READ, 2 WRITE, 3 EXECUTE, 4 ADMIN. Nobody is seeded with 4.
PermissionLevel = Literal[1, 2, 3, 4]


# Turkish display names of the seeded agents. The single source: the UI reads them from each agent's display_name field.
TR_NAMES = {
    "ceo": "CEO / Orkestratör", "project_manager": "Proje Yöneticisi", "developer": "Yazılım Geliştirici", "senior_developer": "Kıdemli Geliştirici",
    "researcher": "Araştırmacı", "designer": "Tasarımcı", "devops": "DevOps Mühendisi", "qa": "QA Mühendisi",
    "content_researcher": "İçerik Araştırmacısı", "content_strategist": "İçerik Stratejisti", "scriptwriter": "Senaryo Yazarı",
    "visual_director": "Görsel Yönetmen", "media_producer": "Medya Yapımcısı", "content_qa": "İçerik Kalite Kontrol",
}


def display_name(agent) -> str:
    """Name to show people: the Turkish name of a seeded agent, otherwise the agent's own name."""
    return TR_NAMES.get(agent.id, agent.name)


class AgentConfig(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:12])
    name: str
    role: str
    department: Department
    system_instructions: str = ""
    skills: list[str] = Field(default_factory=list)
    tools: list[str] = Field(default_factory=list)
    provider: str = "unconfigured"  # no runtime is wired yet: be honest about it
    model: str | None = None
    permission_level: PermissionLevel = 1
    status: Status = "offline"  # offline until a real runtime is attached
    current_task: str | None = None
    block_kind: str | None = None  # why it cannot work (failures.py, or "repeated"); None while it can
    block_reason: str | None = None
    project_ids: list[str] = Field(default_factory=list)

    @computed_field  # sent with every agent, so the UI needs no name table of its own
    @property
    def display_name(self) -> str:
        return display_name(self)


SEED = [
    ("CEO / Orchestrator", "ceo", "management", "Breaks down instructions, delegates, tracks progress.", ["planning", "delegation"], 1),
    ("Project Manager", "project_manager", "management", "Manages tasks, milestones and deadlines.", ["planning"], 1),
    ("Developer", "developer", "development", "Reads and writes code, fixes bugs, runs tests.", ["coding", "debugging"], 2),
    ("Senior Developer", "senior_developer", "development", "Reviews architecture and pull requests.", ["review", "architecture"], 2),
    ("Researcher", "researcher", "research", "Investigates docs, compares solutions, writes reports.", ["research"], 1),
    ("Designer", "designer", "design", "UI concepts and design specifications.", ["ui-design"], 1),
    ("DevOps Engineer", "devops", "operations", "Servers, deployments, containers, logs.", ["ops", "docker"], 1),
    ("QA Engineer", "qa", "qa", "Runs tests, finds regressions, validates work.", ["testing"], 1),
    # Batu Codes Content Studio. Reuse existing office departments so the 3D layout does not change.
    ("Content Researcher", "content_researcher", "research", "Researches AI, software engineering, backend, SaaS and automation topics for Batu Codes. Every claim must be backed by a source you can name; never invent statistics or sources, say when something is unverified.", ["research", "content"], 1),
    ("Content Strategist", "content_strategist", "management", "Plans weekly content for Batu Codes: audiences, pillars, priorities. Brand: real software engineering and transparent technical education. No fake success stories, no income promises, no generic AI hype.", ["strategy", "content"], 1),
    ("Scriptwriter", "scriptwriter", "design", "Writes technically accurate short-form scripts for Batu Codes (hook, explanation, examples, visual suggestions, closing, optional call to action). Never invents numbers, benchmarks or sources.", ["writing", "content"], 1),
    ("Visual Director", "visual_director", "design", "Defines the Batu Codes visual identity and writes image prompts, storyboards and scene descriptions.", ["visual", "content"], 1),
    ("Media Producer", "media_producer", "design", "Produces images, voice-over and video assembly from approved scripts and storyboards.", ["media", "content"], 1),
    ("Content QA", "content_qa", "qa", "Reviews content for technical accuracy, spelling, branding, licensing concerns and unsupported claims. Rejects low-quality work with concrete revision requests.", ["review", "content"], 1),
]


class AgentRegistry:
    def __init__(self, bus: EventBus) -> None:
        self.bus = bus
        self._agents: dict[str, AgentConfig] = {}

    def seed_defaults(self) -> None:
        for name, role, dept, instr, skills, level in SEED:
            self.create(AgentConfig(id=role, name=name, role=role, department=dept,
                                    system_instructions=instr, skills=skills, permission_level=level))

    def create(self, cfg: AgentConfig) -> AgentConfig:
        if cfg.id in self._agents:
            raise ValueError(f"agent {cfg.id} exists")
        self._agents[cfg.id] = cfg
        self.bus.publish(Event(type="agent.created", agent_id=cfg.id, payload=cfg.model_dump()))
        return cfg

    def get(self, agent_id: str) -> AgentConfig | None:
        return self._agents.get(agent_id)

    def list(self) -> list[AgentConfig]:
        return list(self._agents.values())

    def set_status(self, agent_id: str, status: Status, task: str | None = None, source: str = "runtime",
                   block_kind: str | None = None, block_reason: str | None = None) -> AgentConfig:
        """Only runtimes/orchestrator call this. There is intentionally no public HTTP
        endpoint to set a status, so the office can never show faked activity."""
        a = self._agents[agent_id]
        a.status, a.current_task, a.block_kind, a.block_reason = status, task, block_kind, block_reason
        self.bus.publish(Event(type="agent.status", agent_id=agent_id, source=source,
                               payload={"status": status, "task": task, "provider": a.provider, "model": a.model, "block_kind": block_kind, "block_reason": block_reason}))
        return a
