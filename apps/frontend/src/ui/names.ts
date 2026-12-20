/** Turkish display names for the seeded agents (the backend keeps the stable English ids/names). Custom agents show their own name. */
const TR: Record<string, string> = {
  ceo: "CEO / Orkestratör", project_manager: "Proje Yöneticisi", developer: "Yazılım Geliştirici", senior_developer: "Kıdemli Geliştirici",
  researcher: "Araştırmacı", designer: "Tasarımcı", devops: "DevOps Mühendisi", qa: "QA Mühendisi",
  content_researcher: "İçerik Araştırmacısı", content_strategist: "İçerik Stratejisti", scriptwriter: "Senaryo Yazarı",
  visual_director: "Görsel Yönetmen", media_producer: "Medya Yapımcısı", content_qa: "İçerik Kalite Kontrol",
};
export const agentName = (a: { id: string; name: string } | undefined | null, fallback = "") => (a ? TR[a.id] ?? a.name : fallback);
export const agentNameById = (agents: Record<string, { id: string; name: string }>, id: string) => (agents[id] ? agentName(agents[id]) : id);
